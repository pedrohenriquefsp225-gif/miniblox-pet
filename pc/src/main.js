// Processo principal: uma janela transparente por tela, painel, menu, atalhos e avatar.
const { app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage, globalShortcut, nativeTheme, desktopCapturer, session, shell, dialog, clipboard, powerMonitor, net: web } = require('electron');
const fs = require('fs');
const path = require('path');
const net = require('./network');
const { execFile } = require('child_process');
const native = require('./native');
const desk = require('./desk');
const { Care, FOODS } = require('./care');
const { Sync, newCode, valid, pretty, phrase, note } = require('./sync');
const { Brain } = require('./brain');
const update = require('./update');
const LINKS = require('./links');
const VERSION = require('../package.json').version;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const HIDDEN = process.argv.includes('--quieto'); // aberto junto com o Windows: sem painel

const DEFAULTS = {
  username: '', scale: 1, follow: false, calm: false, catching: true, holdSeconds: 10, useMood: true, gameMode: true, listen: false, kills: true, care: true, needs: null,
  blocked: [{ exe: 'robloxplayerbeta.exe', name: 'Roblox' }], // apps em que ele não entra
  freq: { walk: 6, run: 2, climb: 4, dance: 6, sit: 4, sleep: 2, shoot: 2, react: 4 },
  weapon: 'pistola', chair: 'escritorio', volume: 0, screensOff: [], favorites: [], recent: [], skins: [],
  theme: 'sistema', accent: 'rosa', danceSeconds: 15, link: '', look: 0,
  keys: { panel: 'Ctrl+Alt+P', follow: 'Ctrl+Alt+S', come: 'Ctrl+Alt+B', shoot: '' },
};
let config = structuredClone(DEFAULTS);
let windows = [], tray, loginWin, panel, brain, room = null, roomBig = null;
let avatar = null, account = null, emotes = [], dances = [], playing = '';
let asking = false, freshLogin = false, busyScreens = [], hiddenForGame = false, badKeys = [];
const portraits = new Map();

const configPath = () => path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  try {
    const saved = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    config = { ...config, ...saved, freq: { ...config.freq, ...saved.freq }, keys: { ...config.keys, ...saved.keys } };
  } catch {}
  if (!config.look) { config.look = 1; if (config.accent === 'azul') config.accent = 'rosa'; } // visual novo, igual ao do celular
}
let saving;
function saveConfig() {
  clearTimeout(saving);
  saving = setTimeout(() => { try { fs.writeFileSync(configPath(), JSON.stringify(config)); } catch {} }, 200);
}
// Registro para achar problemas. Não guarda senha nem sessão.
function log(...items) {
  try { fs.appendFileSync(path.join(process.resourcesPath, '..', 'boneco-log.txt'), `${new Date().toLocaleTimeString('pt-BR')} ${items.join(' ')}\n`); } catch {}
}
// Danças do arquivo do usuário: só nomes e números; o Roblox entrega cada uma na hora de tocar.
function loadDances() {
  const mine = path.join(app.getPath('userData'), 'dancas.json'), old = path.join(process.resourcesPath, 'dancas.json');
  try { if (!fs.existsSync(mine) && fs.existsSync(old)) fs.copyFileSync(old, mine); } catch {} // a lista acompanha quem passa a usar o instalador
  try { dances = JSON.parse(fs.readFileSync(fs.existsSync(mine) ? mine : old, 'utf8')).filter((d) => /^\d+$/.test(d.id)); } catch { dances = []; }
  dances = [...new Map([...require('./dancas-xnexus.json'), ...dances].map((d) => [d.id, d])).values()]; // as da X-NEXUS vêm com o programa
}

// ---------- telas ----------
const alive = () => windows.filter((w) => !w.isDestroyed());
const send = (channel, data) => alive().forEach((w) => w.webContents.send(channel, data));
const primary = () => alive()[0];
const displays = () => {
  const first = screen.getPrimaryDisplay();
  return [first, ...screen.getAllDisplays().filter((d) => d.id !== first.id)];
};

function refreshAreas() {
  const all = displays();
  let free = all.filter((d) => !config.screensOff.includes(d.id));
  if (!free.length) free = all;
  free = free.filter((d) => !busyScreens.includes(d.id));
  hiddenForGame = !free.length; // só há a tela do jogo: ele some até o jogo acabar
  if (hiddenForGame) { brain.letGo(); return; }
  const taskbar = free.map((d) => d.bounds.y + d.bounds.height - d.workArea.y - d.workArea.height >= 24);
  brain.setAreas(free.map((d) => d.workArea), taskbar);
}

function createWindows() {
  alive().forEach((w) => w.destroy());
  // A janela cobre também a barra de tarefas. Fica 1 px menor para o Windows não achar que é um jogo em tela cheia.
  windows = displays().map(({ bounds: b }) => {
    const area = { x: b.x, y: b.y + 1, width: b.width, height: b.height - 1 };
    const win = new BrowserWindow({
      ...area, transparent: true, frame: false, resizable: false, movable: false, focusable: false, // clicar nele não tira o foco do que você está usando
      skipTaskbar: true, alwaysOnTop: true, hasShadow: false, fullscreenable: false, enableLargerThanScreen: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
    });
    win.setBounds(area); // repetir corrige telas com escalas diferentes no Windows
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.loadFile(path.join(__dirname, 'index.html'));
    return win;
  });
}

// A barra de tarefas da tela principal volta sozinha para a frente; sem isto ela corta o boneco.
function stayOnTop() {
  if (hiddenForGame || inRoom()) return;
  for (const win of alive()) {
    const b = win.getBounds();
    if (brain.x < b.x - 50 || brain.x > b.x + b.width + 50) continue;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }
}

// ---------- conta e avatar ----------
function openLogin() {
  if (loginWin) return loginWin.focus();
  loginWin = new BrowserWindow({ width: 520, height: 760, title: 'Entrar no Roblox', autoHideMenuBar: true, alwaysOnTop: true, webPreferences: { partition: 'persist:roblox' } });
  loginWin.loadURL('https://www.roblox.com/login');
  const done = () => { if (loginWin && /roblox\.com\/([a-z-]+\/)?home/i.test(loginWin.webContents.getURL())) loginWin.close(); };
  loginWin.webContents.on('did-navigate', done);
  loginWin.webContents.on('did-navigate-in-page', done);
  loginWin.on('closed', () => { loginWin = null; if (config.username) loadAvatar(config.username, false); });
}

async function switchAccount() {
  await net.robloxSession().clearStorageData();
  account = avatar = null;
  freshLogin = true;
  panelState();
  openLogin();
}

function portraitOf(userId) {
  if (portraits.has(userId)) return portraits.get(userId);
  portraits.set(userId, null);
  net.portrait(userId).then((p) => { portraits.set(userId, p); panelState(); }).catch(() => portraits.delete(userId));
  return null;
}

async function loadAvatar(username, askLogin = true) {
  send('status', 'Montando seu avatar...');
  try {
    const user = await net.findUser(username);
    account = await net.loggedUser();
    config.username = user.name;
    saveConfig();
    if (!account) {
      panelState();
      if (!askLogin) return send('status', 'Sem login, o Roblox não libera o avatar. Entre pela parte Ajustes do painel.');
      send('status', 'Entre na sua conta na janela do Roblox que abriu.');
      freshLogin = true;
      return openLogin();
    }
    avatar = { userId: user.id, name: user.name, own: account.id === user.id };
    portraits.delete(user.id);
    log(`skin @${user.name} (${user.id}), conta @${account.name} (${account.id}), animacoes da conta: ${avatar.own}`);
    panelState();
    if (panel && !panel.isDestroyed()) panel.webContents.send('avatar', avatar);
    if (inRoom()) room.reload();
    if (freshLogin) { // os moldes de roupa só baixam com login: recarrega as janelas, que pedem o avatar ao abrir
      freshLogin = false;
      return alive().forEach((w) => w.reload());
    }
    // Uma tela carrega primeiro; as outras, logo depois.
    alive().forEach((w, i) => setTimeout(() => !w.isDestroyed() && w.webContents.send('avatar', avatar), i * 6000));
  } catch (err) {
    send('status', err.message);
    if (panel && !panel.isDestroyed()) panel.webContents.send('toast', err.message); else askUsername();
  }
}

function askUsername() {
  const win = primary();
  if (!win) return;
  asking = true;
  win.setFocusable(true);
  win.setIgnoreMouseEvents(false);
  win.focus();
  win.webContents.send('ask-username', config.username);
}
function stopAsking() {
  asking = false;
  const win = primary();
  if (!win) return;
  win.setFocusable(false);
  win.setSkipTaskbar(true);
  win.setIgnoreMouseEvents(true);
}

// Segurança: longe do boneco, nenhuma janela pode segurar o mouse.
const catching = new Map();
function freeMouse(view) {
  const c = brain.cursor;
  if (brain.state === 'held' || Math.hypot(c.x - view.x, c.y - view.y) < view.size * 1.9) return;
  for (const win of alive()) {
    if (catching.get(win) && !(asking && win === primary())) { catching.set(win, false); win.setIgnoreMouseEvents(true); }
  }
}

// ---------- painel ----------
function openPanel() {
  if (panel && !panel.isDestroyed()) { panel.show(); return panel.focus(); }
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(940, a.width - 40), height = Math.min(640, a.height - 40);
  panel = new BrowserWindow({
    width, height, minWidth: 760, minHeight: 520, x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2),
    frame: false, title: 'MiniBlox Pet', backgroundColor: '#17191d', show: false, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'panel-preload.js') },
  });
  panel.once('ready-to-show', () => panel.show());
  panel.loadFile(path.join(__dirname, 'panel.html'));
  panel.on('closed', () => { panel = null; }); // fechar libera a memória da prévia em 3D
}

const NAMES = { idle: 'Parado', walk: 'Passeando', run: 'Correndo', chase: 'Caçando o mouse', leap: 'Pulando no mouse', hold: 'Segurando o mouse', held: 'No seu mouse', fall: 'Caindo', jump: 'Pulando', chair: 'Na cadeira', ledge: 'Sentado na barra', sleep: 'Dormindo', shoot: 'Atirando', wave: 'Acenando', cheer: 'Comemorando', laugh: 'Rindo' };
function doing() {
  if (inRoom()) return 'No quarto';
  if (hiddenForGame) return 'Escondido por causa de um app aberto';
  const s = brain.state;
  if (s.startsWith('emote')) return emotes[+s.slice(5)]?.name || 'Dançando';
  if (s.startsWith('anim:')) return dances.find((d) => d.id === s.slice(5))?.name || 'Dançando';
  if (s === 'walk' && brain.surface !== 'floor') return brain.surface === 'ceil' ? 'Andando no teto' : 'Escalando a parede';
  return NAMES[s] || 'Dançando';
}

function live() {
  if (!panel || panel.isDestroyed()) return;
  panel.webContents.send('live', { doing: doing(), mood: brain.mood(), joy: brain.joy, state: brain.state, needs: config.care ? care.v : null, tool: brain.tool, queue: brain.queue && { at: brain.queue.at, total: brain.queue.list.length }, music: brain.music });
}
function panelState() {
  if (!panel || panel.isDestroyed()) return;
  panel.webContents.send('state', {
    config, emotes, dances, playing, badKeys, avatar, account: account && { id: account.id, name: account.name },
    photo: avatar && portraitOf(avatar.userId), skins: config.skins.map((s) => ({ ...s, photo: portraitOf(s.id) })),
    displays: displays().map((d, i) => ({ id: d.id, ...d.bounds, main: i === 0, name: d.label || `Tela ${i + 1}` })),
    startup: app.getLoginItemSettings({ args: ['--quieto'] }).openAtLogin, mouse: native.available(), version: VERSION, update: updating, inRoom: inRoom(),
    link: { code: config.link, note: config.care ? note(sync?.text, sync?.other, 'PC') : 'Ligue os cuidados para usar.' },
  });
}

const RULES = {
  scale: (v) => Math.max(0.4, Math.min(2.4, +v || 1)), volume: (v) => Math.max(0, Math.min(1, +v || 0)), holdSeconds: (v) => Math.max(3, Math.min(30, +v || 10)), danceSeconds: (v) => Math.max(5, Math.min(60, +v || 15)),
  follow: Boolean, calm: Boolean, catching: Boolean, useMood: Boolean, gameMode: Boolean, kills: Boolean, care: Boolean, listen: Boolean,
  weapon: String, chair: String, theme: String, accent: String,
  blocked: (v) => v.filter((b) => b && /^[^\\/]{1,80}\.exe$/i.test(b.exe)).slice(0, 60).map((b) => ({ exe: b.exe.toLowerCase(), name: String(b.name).slice(0, 60) })),
  screensOff: (v) => v.filter(Number.isFinite), favorites: (v) => v.map(String).slice(0, 500),
};
function setOption(key, value) {
  if (key.startsWith('freq.')) {
    const k = key.slice(5);
    if (k in DEFAULTS.freq) config.freq[k] = Math.max(0, Math.min(10, +value || 0));
  } else if (RULES[key]) config[key] = RULES[key](value);
  else return;
  applyConfig(key);
  saveConfig();
  panelState();
}
function applyConfig(key) {
  for (const k of ['scale', 'follow', 'calm', 'holdSeconds', 'useMood', 'freq']) brain[k] = config[k];
  brain.catching = config.catching && native.available();
  if ((key === 'follow' && !config.follow) || (key === 'catching' && !config.catching)) brain.letGo();
  if (key === 'screensOff') refreshAreas();
  if (key === 'gameMode' || key === 'blocked') watchScreens(true);
  if (key === 'listen' || key === undefined) listen();
  brain.needs = config.care && care ? care.v : null;
  if (key === 'care' || key === '') sync?.start(config.care ? config.link : '');
  if (!config.care) setTool(null);
  nativeTheme.themeSource = { claro: 'light', escuro: 'dark' }[config.theme] || 'system';
  send('settings', { weapon: config.weapon, chair: config.chair, volume: config.volume, kills: config.kills, who: avatar?.name || config.username });
}
// ---------- cuidar dele ----------
let care = null, toolAt = 0, kicksSeen = 0;
function setTool(name) {
  if (brain.tool === name) return;
  brain.tool = name;
  toolAt = Date.now();
  if (name) { brain.queue = null; brain.ball = null; if (brain.holding) brain.letGo(); }
  try { if (name) globalShortcut.register('Escape', () => setTool(null)); else if (!brain.holding) globalShortcut.unregister('Escape'); } catch {}
  live();
}
const tell = (text) => { send('status', text); if (panel && !panel.isDestroyed()) panel.webContents.send('toast', text); };
function careFor(what) { // vindo do painel ou da barrinha
  if (!config.care) setOption('care', true);
  if (inRoom()) { room.show(); room.focus(); return room.webContents.executeJavaScript(`zanza.tab('${what === 'banho' ? 'banho' : what === 'bola' ? 'brincar' : 'comida'}')`).catch(() => {}); }
  if (hiddenForGame) return tell('Ele está escondido por causa de um app aberto.');
  if (what === 'largar') return setTool(null);
  if (what === 'comida') what = ['hamburguer', 'pizza', 'maca', 'sorvete'][Math.floor(Math.random() * 4)];
  if (FOODS[what]) return care.full() ? tell('Ele está cheio, não quer comer agora.') : (setTool(what), tell('Leve a comida até a boca dele com o mouse. Esc larga.'));
  if (what === 'banho') return care.v.clean > 96 ? tell('Ele já está limpinho.') : (setTool('esponja'), tell('Esfregue ele com o mouse. Esc larga.'));
  if (what === 'bola') { setTool(null); kicksSeen = 0; brain.throwBall(); return tell('Bata na bolinha com o mouse para jogar com ele.'); }
}
function careEvent(e) { // o que a janela dele percebeu
  if (!e || !config.care) return;
  if (e.type === 'ate' && FOODS[brain.tool]) { const food = brain.tool, ok = care.feed(food); if (ok) sync.push(food); setTool(null); brain.please(0.15); if (ok) { send('care', 'fed'); if (brain.surface === 'floor') brain.set('cheer', 2); } }
  if (e.type === 'scrub' && brain.tool === 'esponja') {
    care.add({ clean: 2.4 * Math.max(0, Math.min(3, +e.n || 0)) });
    if (care.v.clean >= 99.5) { setTool(null); brain.please(0.15); care.add({ clean: 100, fun: 6 }); send('care', 'washed'); sync.push('banho'); if (brain.surface === 'floor') brain.set('cheer', 3); }
  }
  if (e.type === 'pet') { care.add({ fun: 2.5 }); sync.push(null); brain.please(0.04); }
}
function careTick(dt) {
  if (!config.care) return;
  care.tick(dt, brain.state);
  const b = brain.ball;
  if (b && b.kicks !== kicksSeen) { kicksSeen = b.kicks; care.add({ fun: 4, food: -0.4 }); if (kicksSeen) sync.push(kicksSeen === 1 ? 'bola' : null); if (kicksSeen % 4 === 0) send('care', 'love'); }
  if (brain.tool && Date.now() - toolAt > 60000) setTool(null);
}

// ---------- o mesmo boneco no celular ----------
let sync = null;
function makeSync() {
  sync = new Sync({
    device: 'PC', state: () => care.save(), status: () => { if (care) panelState(); },
    merge: (d) => { const better = care.merge(d); if (inRoom()) room.webContents.executeJavaScript(`window.zanza&&zanza.merge(${JSON.stringify(care.save())})`).catch(() => {}); return better; },
    did: (what, device) => {
      const text = phrase(what, device);
      if (!text) return;
      if (inRoom()) return room.webContents.executeJavaScript(`window.zanza&&zanza.remote(${JSON.stringify(what)},${JSON.stringify(device)})`).catch(() => {});
      send('status', text); setTimeout(() => send('status', ''), 6000);
      if (panel && !panel.isDestroyed()) panel.webContents.send('toast', text);
      send('care', what === 'banho' ? 'washed' : 'fed');
      if (brain.surface === 'floor' && !brain.holding && !brain.tool && !['sleep', 'held'].includes(brain.state)) brain.set('cheer', 2.5);
    },
    open: (topic, query, signal) => web.fetch(LINKS.RELAY + topic + '/' + query, { signal, cache: 'no-store', credentials: 'omit' }),
    post: async (topic, text, delay) => { const r = await web.fetch(LINKS.RELAY + topic, { method: 'POST', body: text, credentials: 'omit', headers: { Firebase: 'no', ...(delay ? { Delay: delay } : {}) } }); if (!r.ok) throw new Error('ntfy ' + r.status); },
  });
}
function setLink(code) {
  if (code && !valid(code)) return panel && panel.webContents.send('toast', 'Este código não está certo. São 12 letras e números.');
  if (code && !config.care) setOption('care', true);
  config.link = code ? pretty(code) : '';
  saveConfig();
  sync.start(config.link);
  panelState();
}

// ---------- quarto ----------
const inRoom = () => !!room && !room.isDestroyed();
const roomPartition = () => { // só o quarto pode usar a câmera, e só a imagem
  const s = session.fromPartition('quarto');
  s.setPermissionRequestHandler((wc, name, done, d) => done(name === 'media' && inRoom() && wc === room.webContents && !d.mediaTypes?.includes('audio')));
  return 'quarto';
};
function openRoom(then) {
  if (inRoom()) { room.show(); room.focus(); if (then) roomCommand(then); return; }
  if (!avatar) return tell('Entre no Roblox pela parte Ajustes do painel.');
  setTool(null); brain.ball = null; brain.queue = null; brain.letGo();
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, width = Math.min(560, a.width - 40), height = Math.min(780, a.height - 40);
  roomBig = null; roomStart = then || null;
  room = new BrowserWindow({
    width, height, minWidth: 210, minHeight: 280, x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), title: 'Quarto do MiniBlox Pet', backgroundColor: '#17111a', show: false, icon: path.join(__dirname, 'icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#17111a', symbolColor: '#ffffff', height: 33 }, fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, 'room-preload.js'), partition: roomPartition(), backgroundThrottling: false },
  });
  const mine = room;
  let spot = room.getBounds();
  room.once('ready-to-show', () => mine.show());
  room.on('move', () => { spot = mine.getBounds(); });
  room.on('closed', () => { // saiu do quarto: cai de volta na tela, onde a janela estava
    room = null;
    brain.area = brain.nearest(spot.x + spot.width / 2, spot.y + spot.height / 2);
    brain.surface = 'air'; brain.blend = null; brain.x = spot.x + spot.width / 2; brain.y = Math.min(spot.y + spot.height, brain.A.y + brain.A.height - 1); brain.vx = brain.vy = 0;
    brain.set('fall', 99);
    if (roomNext) { const name = roomNext; roomNext = null; setTimeout(() => command(name), 900); }
    panelState(); live();
  });
  room.loadFile(path.join(__dirname, 'room.html'));
  panelState(); live();
}
let roomStart = null, roomNext = null;
const roomCommand = (name) => room.webContents.executeJavaScript(`window.zanza&&zanza.command(${JSON.stringify(name)})`).catch(() => {});
const DESK_ONLY = ['come', 'shoot', 'catch', 'ledge']; // só fazem sentido na área de trabalho
const ROOM_ASK = {
  start: () => JSON.stringify({ config: { username: avatar?.name || '', scale: 0.55, calm: config.calm, care: config.care, freq: config.freq }, area: { x: 0, y: 34, width: 560, height: 500 }, needs: care.save(), dances: JSON.stringify(dances), command: roomStart }),
  who: () => avatar,
  float: () => {
    const a = screen.getDisplayMatching(room.getBounds()).workArea, width = 240, height = 330;
    roomBig = room.getBounds();
    room.setAlwaysOnTop(true, 'floating');
    room.setBounds({ x: a.x + a.width - width - 24, y: a.y + a.height - height - 24, width, height });
    return true;
  },
  photo: (data) => {
    try {
      const dir = path.join(app.getPath('pictures'), 'MiniBlox Pet'), t = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `MiniBloxPet_${t}.jpg`), Buffer.from(String(data), 'base64'));
      return true;
    } catch (err) { log('foto: ' + err.message); return false; }
  },
};
const ROOM = {
  needs: (json) => { try { const d = JSON.parse(json); for (const k in care.v) if (Number.isFinite(d[k])) { care.v[k] = Math.max(0, Math.min(100, d[k])); care.s[k] = Math.max(care.s[k], +d.s?.[k] || 0); } } catch {} live(); },
  did: (what) => sync.push(FOODS[what] || ['banho', 'bola'].includes(what) ? what : null),
  emotes: (json) => { try { emotes = JSON.parse(json); brain.emotes = emotes.length; panelState(); } catch {} },
  back: () => room.close(),
  grow: () => { room.setAlwaysOnTop(false); if (roomBig) room.setBounds(roomBig); roomBig = null; },
};

// ---------- o que está na tela ----------
let windowsNow = [], freeSince = 0;
function watchScreens(now) {
  if (!native.available()) return;
  let busy = [];
  try {
    windowsNow = native.windows();
    busy = desk.busyDisplays(windowsNow, displays(), config);
  } catch (err) { if (!watchScreens.told) { watchScreens.told = true; log('janelas: ' + err.message); } return; }
  const same = busy.length === busyScreens.length && busy.every((id) => busyScreens.includes(id));
  if (same) { freeSince = 0; return; }
  // Sai na hora, mas só volta depois de um instante, para não ficar pulando enquanto você troca de janela.
  if (!now && busyScreens.some((id) => !busy.includes(id)) && busy.every((id) => busyScreens.includes(id)) && ++freeSince < 3) return;
  freeSince = 0;
  busyScreens = busy;
  refreshAreas();
}

let icons = [], iconsAt = 0, targetsAt = 0;
function readIcons() {
  if (process.platform !== 'win32' || Date.now() - iconsAt < 60000) return;
  iconsAt = Date.now();
  execFile(process.execPath, [path.join(__dirname, 'icons.js'), path.join(process.resourcesPath, 'native', 'node_modules', 'koffi')],
    { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 8000, windowsHide: true, maxBuffer: 1e6 }, (err, out) => {
      try { icons = JSON.parse(out).map((i) => ({ name: i.name || 'Ícone', ...screen.screenToDipRect(null, { x: i.x, y: i.y, width: i.width, height: i.height }) })); } catch { icons = []; }
      if (err || !icons.length) log('icones da area de trabalho: ' + (err ? err.message.slice(0, 120) : 'nenhum'));
      targetsAt = 0;
    });
}
function sendTargets(now) {
  if (!config.kills || now - targetsAt < 1500) return;
  targetsAt = now;
  readIcons();
  const spot = brain.body(), bounds = displays().map((d) => d.bounds).find((b) => spot.x >= b.x && spot.x < b.x + b.width && spot.y >= b.y && spot.y < b.y + b.height);
  if (bounds) send('targets', desk.targets(windowsNow, icons, bounds, config.blocked));
}

async function appList() {
  try { windowsNow = native.windows(); } catch {}
  const open = desk.openApps(windowsNow);
  const list = await Promise.all(open.map(async (a) => ({ exe: a.exe, name: a.name, photo: await app.getFileIcon(a.file, { size: 'normal' }).then((i) => i.toDataURL(), () => '') })));
  if (panel && !panel.isDestroyed()) panel.webContents.send('apps', list);
}

// Lista de danças (nome e número) que a pessoa escolhe no computador.
async function addDances() {
  const pick = await dialog.showOpenDialog(panel, { title: 'Escolha a lista de danças', filters: [{ name: 'Lista de danças', extensions: ['json'] }], properties: ['openFile'] });
  if (pick.canceled) return;
  try {
    const more = JSON.parse(fs.readFileSync(pick.filePaths[0], 'utf8')).filter((d) => /^\d+$/.test(d.id)).slice(0, 2000)
      .map((d) => ({ id: String(d.id), name: String(d.name || 'Dança').slice(0, 80), kind: d.kind === 'pose' ? 'pose' : 'danca' }));
    if (!more.length) throw new Error('vazia');
    dances = [...new Map([...dances, ...more].map((d) => [d.id, d])).values()];
    fs.writeFileSync(path.join(app.getPath('userData'), 'dancas.json'), JSON.stringify(dances));
    brain.dances = dances.filter((d) => d.kind === 'danca').map((d) => d.id);
    panelState();
    panel.webContents.send('toast', `${more.length} danças e poses na sua lista.`);
  } catch { panel.webContents.send('toast', 'Este arquivo não é uma lista de danças.'); }
}

function listen() {
  brain.music = false;
  const win = primary();
  if (win && !win.webContents.isLoading()) win.webContents.executeJavaScript(`window.__listen?.(${!!config.listen}).catch((e) => pet.send('log', 'musica: ' + e.message))`, true).catch(() => {});
}

function command(name) {
  if (inRoom()) {
    if (!DESK_ONLY.includes(name)) { playing = /^(emote|anim:|dance\d)/.test(name) ? name : ''; roomCommand({ 'quick-sit': 'chair', fall: 'fall' }[name] || name); return panelState(); }
    roomNext = name; return room.close();
  }
  if (hiddenForGame) return;
  setTool(null);
  if (name !== 'come') brain.ball = null;
  playing = /^(emote|anim:|dance\d)/.test(name) ? name : '';
  if (playing) { config.recent = [playing, ...config.recent.filter((r) => r !== playing)].slice(0, 20); saveConfig(); }
  if (name === 'quick-sit') name = brain.seat();
  brain.command(name);
  panelState();
}

const ACTIONS = { panel: openPanel, follow: () => setOption('follow', !config.follow), come: () => command('come'), shoot: () => command('shoot') };
function registerKeys() {
  globalShortcut.unregisterAll();
  badKeys = [];
  for (const [name, key] of Object.entries(config.keys)) {
    if (!key || !ACTIONS[name]) continue;
    let ok = false;
    try { ok = globalShortcut.register(key, ACTIONS[name]); } catch {}
    if (!ok) badKeys.push(name);
  }
}

const PANEL = {
  state: () => { panelState(); live(); if (avatar) panel.webContents.send('avatar', avatar); },
  close: () => panel.close(), minimize: () => panel.minimize(), quit: () => app.quit(), switchAccount,
  command: (v) => command(String(v)), option: (v) => setOption(String(v.key), v.value),
  username: (v) => loadAvatar(String(v).trim()), refresh: () => config.username && loadAvatar(config.username),
  useLogged: () => account && loadAvatar(account.name),
  playList: (v) => { if (inRoom()) room.close(); playing = ''; brain.playList(v.map(String).filter((x) => /^(emote\d+|anim:\d+|dance\d)$/.test(x)), config.danceSeconds); panelState(); },
  next: () => brain.next(), stop: () => command('idle'),
  saveSkin: () => { if (avatar && !config.skins.some((s) => s.id === avatar.userId)) { config.skins.push({ id: avatar.userId, name: avatar.name }); saveConfig(); panelState(); } },
  dropSkin: (id) => { config.skins = config.skins.filter((s) => s.id !== id); saveConfig(); panelState(); },
  key: (v) => { if (v.name in DEFAULTS.keys) { config.keys[v.name] = String(v.key || ''); saveConfig(); registerKeys(); panelState(); } },
  pauseKeys: () => globalShortcut.unregisterAll(), resumeKeys: registerKeys,
  map: (v) => openMap(String(v)), community: () => shell.openExternal(LINKS.COMMUNITY), discord: () => shell.openExternal(LINKS.DISCORD), care: (v) => careFor(String(v)), apps: appList, addDances, room: () => openRoom(),
  linkNew: () => setLink(newCode()), linkUse: (v) => setLink(String(v)), linkOff: () => setLink(''), linkCopy: () => clipboard.writeText(config.link), site: () => shell.openExternal(LINKS.SITE),
  update: () => (updating.next ? installUpdate() : checkUpdate(true)),
  startup: (v) => { app.setLoginItemSettings({ openAtLogin: !!v, args: ['--quieto'] }); panelState(); },
};

// ---------- mapas, site e atualização ----------
// Com o Roblox instalado entra direto no mapa; sem ele, abre a página do mapa no navegador.
function openMap(name) {
  const id = LINKS.MAPS[name];
  if (!id) return;
  const direct = !!app.getApplicationNameForProtocol('roblox://');
  shell.openExternal(direct ? `roblox://experiences/start?placeId=${id}` : `https://www.roblox.com/games/start?placeId=${id}`).catch((err) => log('mapa: ' + err.message));
}

let updating = { text: '', next: null, busy: false };
function setUpdate(data) { updating = { ...updating, ...data }; panelState(); }
async function checkUpdate(asked) {
  if (!LINKS.UPDATE) return asked && setUpdate({ text: 'A atualização pelo programa ainda não foi ligada nesta versão.' });
  if (updating.busy) return;
  if (asked) setUpdate({ text: 'Procurando...', busy: true });
  try {
    const next = await update.check(LINKS.UPDATE, VERSION);
    setUpdate({ next, busy: false, text: next ? `Versão ${next.version} disponível. ${next.notes}` : 'Você já está na versão mais nova.' });
  } catch (err) {
    log('atualizacao: ' + err.message);
    setUpdate({ busy: false, text: asked ? 'Não consegui procurar agora. ' + err.message : updating.text });
  }
}
async function installUpdate() {
  if (updating.busy) return;
  setUpdate({ busy: true, text: 'Baixando...' });
  try {
    await update.install(updating.next);
    log('atualizado para ' + updating.next.version);
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--quieto') });
    app.exit(0);
  } catch (err) {
    log('atualizacao: ' + err.message);
    setUpdate({ busy: false, text: 'Não consegui atualizar. ' + err.message });
  }
}

// Quem atualiza pelo botão continua com o .exe antigo; o atalho passa a usar o ícone novo mesmo assim.
function freshIcon() {
  if (process.platform !== 'win32') return;
  try {
    const link = path.join(app.getPath('desktop'), 'MiniBlox Pet.lnk'), file = path.join(app.getPath('userData'), 'icone-711.ico');
    if (!fs.existsSync(link)) return;
    const now = shell.readShortcutLink(link);
    if (now.target.toLowerCase() !== process.execPath.toLowerCase() || now.icon === file) return;
    fs.writeFileSync(file, fs.readFileSync(path.join(__dirname, 'icon.ico')));
    shell.writeShortcutLink(link, 'update', { target: now.target, icon: file, iconIndex: 0 });
  } catch (err) { log('icone: ' + err.message); }
}

function menuTemplate() {
  const act = (label, name) => ({ label, click: () => command(name) });
  return [
    { label: 'Abrir painel', click: openPanel },
    { type: 'separator' },
    { label: 'Caçar o mouse', type: 'checkbox', checked: config.follow, click: () => setOption('follow', !config.follow) },
    { label: 'Modo calmo', type: 'checkbox', checked: config.calm, click: () => setOption('calm', !config.calm) },
    { type: 'separator' },
    act('Vem cá', 'come'), act('Dançar', 'dance'), act('Atirar', 'shoot'), act('Sentar', 'quick-sit'), act('Dormir', 'sleep'), act('Parar', 'idle'),
    { type: 'separator' },
    { label: 'Ir para o quarto', click: () => openRoom() },
    { label: 'Dar comida', click: () => careFor('comida') }, { label: 'Dar banho', click: () => careFor('banho') }, { label: 'Jogar bolinha', click: () => careFor('bola') },
    { type: 'separator' },
    { label: 'Entrar no 6º Andar', click: () => openMap('sexto') },
    { label: 'Comunidade X-NEXUS', click: PANEL.community },
    { label: 'Discord', click: PANEL.discord },
    { label: 'Abrir o site', click: PANEL.site },
    { type: 'separator' },
    { label: 'Fechar o boneco', click: () => app.quit() },
  ];
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => brain && openPanel());

app.whenReady().then(() => {
  loadConfig();
  loadDances();
  brain = new Brain(displays().map((d) => d.workArea));
  care = new Care(config.needs);
  makeSync();
  setInterval(() => { config.needs = care.save(); saveConfig(); }, 60000);
  brain.dances = dances.filter((d) => d.kind === 'danca').map((d) => d.id);
  refreshAreas();
  brain.surface = 'floor';
  brain.y = brain.A.y + brain.A.height;
  brain.set('idle', 3);
  // Som do computador para "dançar com a música": só o áudio, medido localmente.
  session.defaultSession.setDisplayMediaRequestHandler((_req, done) => {
    if (!config.listen) return done({});
    desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }).then((s) => done({ video: s[0], audio: 'loopback' })).catch(() => done({}));
  });
  createWindows();
  applyConfig('');
  registerKeys();
  if (!HIDDEN) openPanel();
  if (!native.available()) log('sem funcoes do Windows', native.error || '');

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.setToolTip('MiniBlox Pet');
  const popup = () => tray.popUpContextMenu(Menu.buildFromTemplate(menuTemplate()), screen.getCursorScreenPoint());
  tray.on('click', openPanel);
  tray.on('right-click', popup);

  ipcMain.handle('request', (_e, url, options) => net.request(String(url), options));
  ipcMain.on('panel', (e, action, value) => { if (panel && e.sender === panel.webContents && Object.hasOwn(PANEL, action)) PANEL[action](value); });
  ipcMain.on('ready', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    applyConfig('');
    if (win === primary()) listen();
    if (avatar) return e.sender.send('avatar', avatar);
    if (win !== primary()) return;
    if (config.username) loadAvatar(config.username); else askUsername();
  });
  ipcMain.on('avatar-ready', (_e, info) => {
    emotes = info.emotes;
    brain.emotes = emotes.length;
    brain.studs = info.height;
    log(`pronto: altura ${info.height.toFixed(1)}, emotes ${emotes.length}`);
    panelState();
  });
  ipcMain.on('avatar-error', (_e, err) => {
    log('erro', err.status, err.type || '');
    if (err.status === 401 || err.status === 403) { freshLogin = true; return openLogin(); }
    send('status', `O Roblox não entregou o avatar (${err.type || 'erro ' + err.status}). Tente "Atualizar" no painel.`);
  });
  ipcMain.on('log', (_e, text) => log(String(text).slice(0, 300)));
  ipcMain.on('username', (_e, name) => { stopAsking(); loadAvatar(String(name).trim()); });
  ipcMain.on('ask-closed', stopAsking);
  ipcMain.on('mouse', (e, over) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win && !(asking && win === primary())) { catching.set(win, over); win.setIgnoreMouseEvents(!over); }
  });
  ipcMain.on('grab', () => brain.grab());
  ipcMain.on('release', (e) => {
    brain.release();
    if (brain.clicked) { brain.clicked = false; e.sender.send('bar'); }
  });
  ipcMain.on('dance', () => command(brain.randomDance()));
  ipcMain.on('quick', (_e, key) => (key === 'panel' ? openPanel() : key === 'room' ? openRoom() : key === 'map' ? openMap('sexto') : ['comida', 'banho', 'bola'].includes(key) ? careFor(key) : command({ chair: 'quick-sit' }[key] || key)));
  ipcMain.on('menu', popup);
  ipcMain.on('care', (_e, e) => careEvent(e));
  ipcMain.on('room', (e, name, value) => { if (inRoom() && e.sender === room.webContents && Object.hasOwn(ROOM, name)) ROOM[name](value); });
  ipcMain.on('room-ask', (e, name, value) => { e.returnValue = inRoom() && e.sender === room.webContents && Object.hasOwn(ROOM_ASK, name) ? ROOM_ASK[name](value) : null; });
  ipcMain.on('turn', () => { if (brain.state === 'shoot') brain.dir *= -1; }); // o alvo está atrás dele
  ipcMain.on('music', (_e, on) => {
    if (brain.music === !!on) return;
    brain.music = !!on && config.listen;
    if (brain.music && brain.surface === 'floor' && !brain.holding && !brain.queue && brain.state !== 'held') brain.set(brain.randomDance(), 10);
    else if (!brain.music && !brain.queue && /^(emote|anim:|dance)/.test(brain.state)) brain.left = Math.min(brain.left, 1);
  });

  let last = Date.now(), escOn = false;
  setInterval(() => {
    const now = Date.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (hiddenForGame || inRoom()) { for (const win of alive()) win.webContents.send('pet', { ...brain.view(), x: -1e6, mouse: { x: 0, y: 0 }, origin: win.getBounds() }); return; }
    brain.cursor = screen.getCursorScreenPoint();
    brain.step(dt);
    careTick(dt);
    const spot = brain.carry(dt);
    if (spot) { native.moveMouse(spot); brain.cursor = spot; }
    if (brain.holding !== escOn) { // Esc solta o mouse, só enquanto ele está preso
      escOn = brain.holding;
      if (escOn) globalShortcut.register('Escape', () => brain.letGo()); else if (!brain.tool) globalShortcut.unregister('Escape');
    }
    if (brain.state === 'shoot') sendTargets(now);
    const ball = brain.ball && { x: brain.ball.x, y: brain.ball.y, r: brain.ball.r, spin: brain.ball.spin };
    const view = { ...brain.view(), mouse: brain.cursor, tool: brain.tool, ball, care: config.care ? { dirt: Math.max(0, 1 - care.v.clean / 45), low: brain.state === 'sleep' ? null : care.low() } : null };
    freeMouse(view);
    for (const win of alive()) win.webContents.send('pet', { ...view, origin: win.getBounds() });
  }, 16);
  setInterval(live, 500);
  setInterval(() => sync.drift(), 20000);
  setInterval(() => { if (config.link) panelState(); }, 60000);
  powerMonitor.on('resume', () => sync.retry());
  setTimeout(update.confirm, 20000);
  setTimeout(freshIcon, 4000);
  setTimeout(checkUpdate, 8000);
  setInterval(checkUpdate, 6 * 3600e3);
  setInterval(stayOnTop, 600);
  watchScreens(true);
  setInterval(watchScreens, 800, false);

  let rebuild;
  const onDisplays = () => {
    clearTimeout(rebuild);
    rebuild = setTimeout(() => { refreshAreas(); createWindows(); panelState(); }, 800);
  };
  screen.on('display-added', onDisplays);
  screen.on('display-removed', onDisplays);
  screen.on('display-metrics-changed', onDisplays);
});

// Antes de fechar, manda para o celular o que ainda não foi (espera no máximo 2,5 s).
let leaving = false;
app.on('before-quit', (e) => {
  if (leaving || !sync?.keys) return;
  leaving = true;
  e.preventDefault();
  if (inRoom()) room.close();
  Promise.race([sync.leave(), new Promise((r) => setTimeout(r, 2500))]).finally(() => app.quit());
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); if (!care) return; config.needs = care.save(); clearTimeout(saving); try { fs.writeFileSync(configPath(), JSON.stringify(config)); } catch {} });
app.on('window-all-closed', () => {});

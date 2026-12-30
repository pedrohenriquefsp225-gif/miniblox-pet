const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS(s.namespaceURI, 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; };
const send = (action, value) => window.panel.do(action, value);
const option = (key, value) => send('option', { key, value });
const PAGES = { home: 'Início', dance: 'Danças', care: 'Cuidar', maps: 'Mapas', mind: 'Comportamento', setup: 'Ajustes' };
const FREQ = [['walk', 'Passear'], ['run', 'Correr'], ['climb', 'Escalar'], ['dance', 'Dançar'], ['sit', 'Sentar'], ['sleep', 'Dormir'], ['shoot', 'Atirar'], ['react', 'Acenar e rir']];
const KEYS = [['panel', 'Abrir este painel'], ['follow', 'Caçar o mouse'], ['come', 'Vem cá'], ['shoot', 'Atirar']];
const MOODS = { calmo: 'Tranquilo', animado: 'Animado', sonolento: 'Com sono', entediado: 'Entediado, brinque com ele', fome: 'Com fome', cansado: 'Cansado', sujo: 'Precisa de banho', sozinho: 'Querendo brincar' };
let state = null, filter = 'all', shownList = [], listKey = '';

function go(page) {
  $$('nav button').forEach((b) => (b.dataset.page === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $$('main section').forEach((s) => { s.hidden = s.id !== page; });
  $('#where').textContent = PAGES[page];
  $('main').scrollTop = 0;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.page) { go(b.dataset.page); if (b.dataset.page === 'mind') send('apps'); }
  if (b.dataset.cmd) send('command', b.dataset.cmd);
  if (b.dataset.do) { send(b.dataset.do); if (b.dataset.do === 'linkCopy') toast('Código copiado'); }
  if (b.dataset.care) send('care', b.dataset.care);
  if (b.dataset.map) { send('map', b.dataset.map); toast('Abrindo o Roblox'); }
  if (b.dataset.filter) { filter = b.dataset.filter; $$('#filters button').forEach((f) => f.setAttribute('aria-pressed', f === b)); drawList(); }
  const pick = b.closest('[data-pick]');
  if (pick) option(pick.dataset.pick, b.dataset.value);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.dataset.opt) return;
  option(t.dataset.opt, t.type === 'checkbox' ? t.checked : +t.value);
  label(t);
});
function label(t) {
  const o = document.querySelector(`output[data-for="${t.dataset.opt}"]`);
  if (!o) return;
  if (t.dataset.opt.startsWith('freq.')) o.textContent = +t.value === 0 ? 'Nunca' : t.value < 3 ? 'Pouco' : t.value < 7 ? 'Às vezes' : 'Muito';
  else o.textContent = 'percent' in t.dataset ? Math.round(t.value * 100) + '%' : t.value + (t.dataset.unit || '');
}
$('#search').addEventListener('input', drawList);
$('#user').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#name').value.trim(); if (v) { send('username', v); toast('Puxando @' + v); } });
$('#startup').addEventListener('change', (e) => send('startup', e.target.checked));
$('#secs').addEventListener('change', (e) => option('danceSeconds', +e.target.value));
$('#playAll').addEventListener('click', () => { if (shownList.length) send('playList', shownList.map((t) => t.cmd)); });

$('#haveCode').addEventListener('click', () => { $('#linkForm').hidden = false; $('#linkCode').focus(); });
$('#linkForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#linkCode').value.trim(); if (v) send('linkUse', v); });
function drawLink(l) {
  const on = !!l.code;
  $('#linkCard .none').hidden = on || !$('#linkForm').hidden; $('#linkCard .have').hidden = !on;
  if (on) { $('#linkForm').hidden = true; $('#linkCode').value = ''; }
  $('#code').textContent = l.code;
  $('#linkNote').textContent = on ? l.note : 'Cuidou em um, vale no outro. Crie um código aqui e coloque o mesmo no app do celular.';
}

function toast(text) { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 4500); }

// ---------- danças ----------
const clean = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Emotes da conta mudam de posição, então os favoritos guardam o id deles.
const favKey = (t) => (t.kind === 'own' ? 'own:' + t.id : t.cmd);
function tracks() {
  return [...state.emotes.map((e, i) => ({ name: e.name, cmd: 'emote' + i, kind: 'own', id: e.id })),
    ...state.dances.map((d) => ({ name: d.name, cmd: 'anim:' + d.id, kind: d.kind, id: d.id })),
    ...[1, 2, 3, 4].map((n) => ({ name: 'Dança do Roblox ' + n, cmd: 'dance' + n, kind: 'danca', id: 'd' + n }))];
}
function drawList() {
  const q = clean($('#search').value), favs = new Set(state.config.favorites), all = tracks();
  let list = all.filter((t) => clean(t.name).includes(q));
  if (filter === 'fav') list = list.filter((t) => favs.has(favKey(t)));
  else if (filter === 'recent') list = state.config.recent.map((c) => list.find((t) => t.cmd === c)).filter(Boolean);
  else if (filter !== 'all') list = list.filter((t) => t.kind === filter);
  shownList = list;
  $('#count').textContent = list.length === 1 ? '1 item' : `${list.length} itens`;
  $('#playAll').hidden = list.length < 2;
  const empty = q ? 'Nada com esse nome. Tente só um pedaço da palavra.' : { fav: 'Clique na estrela de uma dança para guardar ela aqui.', own: 'Entre com a conta desta skin para ver os seus emotes.', recent: 'O que você tocar aparece aqui.' }[filter] || 'Nada por aqui.';
  $('#list').replaceChildren(...(list.length ? list.map((t) => {
    const on = favs.has(favKey(t)), row = el('div', { className: 'track' + (state.playing === t.cmd ? ' on' : '') });
    const play = el('button', { textContent: t.name, title: t.name }); play.dataset.cmd = t.cmd;
    const star = el('button', { className: 'star' + (on ? ' on' : ''), ariaLabel: on ? 'Tirar dos favoritos' : 'Favoritar' }, icon('star'));
    star.onclick = () => option('favorites', on ? state.config.favorites.filter((f) => f !== favKey(t)) : [...state.config.favorites, favKey(t)]);
    row.append(play, star);
    return row;
  }) : [el('p', { className: 'empty', textContent: empty })]));
}

// ---------- partes fixas ----------
$('#freq').append(...FREQ.map(([k, name]) => {
  const input = el('input', { type: 'range', min: 0, max: 10, step: 1 }); input.dataset.opt = 'freq.' + k;
  const out = el('output'); out.dataset.for = 'freq.' + k;
  return el('label', { className: 'freq' }, el('span', { textContent: name }), input, out);
}));

const NEEDS = [['food', 'Comida', 'hamburguer'], ['clean', 'Limpeza', 'esponja'], ['fun', 'Diversão', 'bola'], ['rest', 'Energia', 'sono']];
const FOODS = [['hamburguer', 'Hambúrguer'], ['pizza', 'Pizza'], ['maca', 'Maçã'], ['bolo', 'Bolo'], ['sorvete', 'Sorvete'], ['suco', 'Suco']];
const thing = (name) => { const c = el('canvas', { width: 112, height: 112 }); c.dataset.thing = name; return c; };
$('#needs').append(...NEEDS.map(([k, name, pic]) => { const bar = el('i'), row = el('div', { className: 'need' }, thing(pic), el('span', { textContent: name }), el('div', { className: 'gauge' }, bar), el('output')); row.dataset.need = k; return row; }));
$('#foods').append(...FOODS.map(([k, name]) => { const b = el('button', {}, thing(k), el('b', { textContent: name })); b.dataset.care = k; return b; }));
$('#rings').append(...NEEDS.map(([k, name, pic]) => { const n = el('span', {}, el('i', {}, thing(pic)), name); n.dataset.need = k; return n; }));
function drawThings() { if (window.drawThing) for (const c of $$('[data-thing]')) { const g = c.getContext('2d'); g.clearRect(0, 0, 112, 112); window.drawThing(g, c.dataset.thing, 56, 56, 100); } }
addEventListener('things-ready', drawThings); drawThings();
function drawNeeds(l) {
  $('#rings').hidden = !l.needs;
  if (l.needs) for (const r of $$('#rings [data-need]')) { const v = Math.round(l.needs[r.dataset.need]); r.style.setProperty('--v', v + '%'); r.dataset.level = v < 20 ? 'bad' : v < 45 ? 'mid' : 'ok'; r.title = v + '%'; }
  $('#needs').hidden = !l.needs; $('#holding').hidden = !l.tool;
  if (l.tool) $('#holding span').textContent = l.tool === 'esponja' ? 'Esfregue ele com o mouse até ficar limpo.' : 'Leve a comida até a boca dele com o mouse.';
  if (l.needs) for (const r of $$('.need')) { const v = Math.round(l.needs[r.dataset.need]); r.querySelector('i').style.width = v + '%'; r.dataset.level = v < 20 ? 'bad' : v < 45 ? 'mid' : 'ok'; r.querySelector('output').textContent = v + '%'; }
}

let recording = null;
function drawKeys() {
  $('#keys').replaceChildren(...KEYS.map(([k, name]) => {
    const b = el('button', { textContent: recording === k ? 'Aperte as teclas' : state.config.keys[k] || 'Nenhum', className: recording === k ? 'rec' : '', title: 'Clique e aperte o novo atalho. Backspace remove.' });
    b.onclick = () => { recording = recording === k ? null : k; send(recording ? 'pauseKeys' : 'resumeKeys'); drawKeys(); };
    const text = el('span', { textContent: name });
    if (state.badKeys.includes(k)) text.append(el('small', { className: 'bad', textContent: 'Outro programa já usa este atalho' }));
    return el('div', { className: 'key' }, text, b);
  }));
}
addEventListener('keydown', (e) => {
  if (!recording) return;
  e.preventDefault();
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
  const name = recording;
  if (e.key === 'Escape') { recording = null; send('resumeKeys'); return drawKeys(); }
  if (e.key === 'Backspace') { recording = null; return send('key', { name, key: '' }); }
  const main = /^Key[A-Z]$/.test(e.code) ? e.code[3] : /^Digit\d$/.test(e.code) ? e.code[5] : /^F\d+$/.test(e.key) ? e.key : null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!main || (!mods.length && !/^F\d/.test(main))) return toast('Use Ctrl, Alt ou Shift junto com uma letra ou número.');
  recording = null;
  send('key', { name, key: [...mods, main].join('+') });
});

function drawMap() {
  const d = state.displays, x0 = Math.min(...d.map((s) => s.x)), y0 = Math.min(...d.map((s) => s.y));
  const w = Math.max(...d.map((s) => s.x + s.width)) - x0, h = Math.max(...d.map((s) => s.y + s.height)) - y0, box = $('#map');
  const k = Math.min(300 / w, 128 / h), off = state.config.screensOff;
  box.replaceChildren(...d.map((s) => {
    const on = !off.includes(s.id), b = el('button', { textContent: s.main ? 'Principal' : s.name });
    b.setAttribute('aria-pressed', on);
    Object.assign(b.style, { left: (s.x - x0) * k + 'px', top: (s.y - y0) * k + 'px', width: s.width * k - 4 + 'px', height: s.height * k - 4 + 'px' });
    b.onclick = () => { if (on && d.length - off.length <= 1) return toast('Ele precisa de pelo menos uma tela.'); option('screensOff', on ? [...off, s.id] : off.filter((i) => i !== s.id)); };
    return b;
  }));
}

let openNow = [];
function drawApps() {
  const no = state.config.blocked, all = [...openNow, ...no.filter((b) => !openNow.some((a) => a.exe === b.exe))];
  $('#apps').replaceChildren(...all.sort((a, b) => a.name.localeCompare(b.name)).map((a) => {
    const off = no.some((b) => b.exe === a.exe), box = el('input', { type: 'checkbox', checked: off });
    box.onchange = () => option('blocked', box.checked ? [...no, { exe: a.exe, name: a.name }] : no.filter((b) => b.exe !== a.exe));
    const name = el('span', {}, a.photo ? el('img', { src: a.photo, alt: '' }) : icon('pad'), a.name);
    return el('label', { className: 'row app' }, name, box);
  }));
}
window.panel.on('apps', (list) => { openNow = list; if (state) drawApps(); });

function drawSkins() {
  const a = state.avatar, cards = state.skins.map((s) => {
    const x = el('i', { title: 'Remover' }, icon('x')); x.onclick = (e) => { e.stopPropagation(); send('dropSkin', s.id); };
    const card = el('button', { className: 'skin' + (a && a.userId === s.id ? ' on' : ''), title: '@' + s.name }, el('img', { alt: '', src: s.photo || 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' }), el('span', { textContent: s.name }), x);
    card.onclick = () => { send('username', s.name); toast('Trocando para @' + s.name); };
    return card;
  });
  if (a && !state.skins.some((s) => s.id === a.userId)) { const add = el('button', { className: 'skin add', textContent: 'Salvar esta' }); add.onclick = () => send('saveSkin'); cards.push(add); }
  $('#skins').replaceChildren(...cards);
}

window.panel.on('state', (s) => {
  state = s;
  const { config: c, avatar: a, account } = s;
  document.documentElement.dataset.accent = c.accent;
  $('#skinName').textContent = c.username ? '@' + c.username : 'Nenhuma skin ainda';
  $('#accName').textContent = account ? '@' + account.name : 'Sem conta';
  $('#accNote').textContent = account ? (a && a.own ? 'Suas animações ativas' : 'Conta logada') : 'Entrar no Roblox';
  $('#face').hidden = !s.photo; if (s.photo) $('#face').src = s.photo;
  $('#notice').hidden = !(account && a && !a.own);
  $('#notice p').textContent = a && account ? `A skin é de @${a.name}, mas a conta logada é @${account.name}. Por isso as animações são as padrão do Roblox.` : '';
  for (const i of $$('[data-opt]')) {
    const k = i.dataset.opt, v = k.startsWith('freq.') ? c.freq[k.slice(5)] : c[k];
    if (i.type === 'checkbox') i.checked = !!v; else if (document.activeElement !== i) i.value = v;
    label(i);
  }
  for (const p of $$('[data-pick]')) for (const b of p.children) b.setAttribute('aria-pressed', b.dataset.value === c[p.dataset.pick]);
  $('#startup').checked = s.startup;
  if (document.activeElement !== $('#name')) $('#name').value = c.username;
  if (document.activeElement !== $('#secs')) $('#secs').value = c.danceSeconds;
  $('#about').textContent = `Versão ${s.version}. Usa RoAvatar-Renderer (GPLv3) e Koffi (MIT).`;
  const u = s.update;
  $('#upText').textContent = u.text; $('#upText').hidden = !u.text;
  $('#upBtn').textContent = u.next ? 'Atualizar para a ' + u.next.version : 'Procurar atualização'; $('#upBtn').disabled = u.busy;
  $('#upBtn').className = u.next ? 'btn full' : 'btn quiet full';
  $('#upNav').hidden = !u.next; $('#upNav').disabled = u.busy; $('#upNav').textContent = u.busy ? 'Atualizando' : 'Atualizar';
  const key = JSON.stringify([s.emotes, c.favorites, c.recent, s.playing, s.dances.length]);
  if (key !== listKey) { listKey = key; drawList(); }
  drawLink(s.link); $('#toRoom span').textContent = s.inRoom ? 'Voltar para o quarto' : 'Ir para o quarto';
  drawKeys(); drawMap(); drawSkins(); drawApps();
});
window.panel.on('live', (l) => {
  $('#doing').textContent = l.doing;
  drawNeeds(l);
  $('#mood').textContent = MOODS[l.mood] || '';
  $('#player').hidden = !(l.queue || /^(emote|anim:|dance)/.test(l.state));
  $('#now').textContent = l.doing;
  $('#pos').textContent = l.queue ? `${l.queue.at + 1} de ${l.queue.total}` : l.music ? 'no ritmo da música' : '';
  $('#player [data-do=next]').hidden = !l.queue;
  $('#player label').hidden = !l.queue;
});
window.panel.on('toast', toast);
let who = null, stage = null;
async function showPreview() { if (!who || !window.preview) return; stage ??= window.preview.setup($('#stage')); if (await stage) window.preview.show(who).catch(() => { $('.load').textContent = 'A prévia não carregou. Clique em Atualizar nos Ajustes.'; }); }
window.panel.on('avatar', (a) => { who = a; showPreview(); });
addEventListener('preview-ready', showPreview);
send('state');

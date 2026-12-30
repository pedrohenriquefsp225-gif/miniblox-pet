// O quarto dele: comida, banho, bolinha, danças, sono e câmera. É o mesmo no celular (com o dedo) e no PC (com o mouse).
import { start, emit, brain, config, care, pc, begin, configure, careTick, saveNeeds, cared, remote, resize, far } from './core.js';
import { FOODS } from '../../pc/src/care.js';
import { draw } from '../../pc/ui/things.js';

const $ = (s) => document.querySelector(s), A = window.Android;
const FLOOR = 46; // chão que sobra embaixo dos pés
const TOP = pc ? 34 : 0; // no PC, a faixa de cima é a barra da janela
let hover = null, finger = null, mode = null, small = false, emotes = [];
const pages = { comida: 'Arraste até a boca dele', banho: 'Arraste a esponja e esfregue ele', brincar: pc ? 'Bata na bolinha com o mouse' : 'Toque na bolinha para rebater', dancar: '', dormir: '' };

function area() {
  small = innerHeight < 360 + TOP || innerWidth < 260;
  document.body.classList.toggle('small', small);
  const dock = small ? 0 : $('#dock').offsetHeight, bottom = innerHeight - dock - (small ? Math.round(innerHeight * 0.1) : FLOOR);
  document.body.style.setProperty('--chao', innerHeight - bottom + 'px');
  return { x: 0, y: TOP, width: innerWidth, height: bottom - TOP };
}
function fit() { brain.calm = small || !!config.calm; // na janelinha não escala: não cabe
  const h = brain.A.height, w = brain.A.width; brain.scale = small ? Math.min(h * 0.64, w * 0.72) / 230 : Math.min(1.25, h * 0.4 / 230, w * 0.62 / 230) * Math.max(0.6, Math.min(1.35, (+config.scale || 0.55) / 0.55)); }

function tool(name) { brain.tool = name; if (name) { brain.queue = null; brain.ball = null; } }
function say(text, seconds = 3) { const n = $('#say'); n.textContent = text; n.hidden = !text; clearTimeout(say.t); if (text && seconds) say.t = setTimeout(() => { n.hidden = true; }, seconds * 1000); }

begin({
  fit,
  say: (text) => say(text, text.startsWith('Montando') ? 0 : 9),
  remote: (text) => say(text + '.', 5),
  ready: (list) => { emotes = list; drawDances(); if (start.command) brain.command(start.command); },
  care: (e) => {
    if (e.type === 'ate' && FOODS[brain.tool]) { const food = brain.tool; if (care.feed(food)) { emit('care', 'fed'); cared(food); } finger = null; tool(null); brain.please(0.15); brain.set('cheer', 2); }
    if (e.type === 'scrub' && brain.tool === 'esponja') { care.add({ clean: 3 * Math.min(3, +e.n || 0) }); if (care.v.clean >= 99.5) { care.add({ clean: 100, fun: 6 }); finger = null; tool(null); emit('care', 'washed'); cared('banho'); brain.please(0.15); brain.set('cheer', 3); say('Limpinho!'); } }
    if (e.type === 'pet') { care.add({ fun: 3 }); cared(null); brain.please(0.04); navigator.vibrate?.(12); }
    drawNeeds(); saveNeeds();
  },
});

// ---- dedo ----
const at = (e) => ({ x: e.clientX, y: e.clientY });
const body = () => { const v = brain.view(); return { x: v.x - Math.sin(v.angle) * v.size / 2, y: v.y - Math.cos(v.angle) * v.size / 2, r: v.size * 0.55 }; };
addEventListener('pointerdown', (e) => {
  const thing = e.target.closest('[data-tool]');
  if (thing) {
    if (FOODS[thing.dataset.tool] && care.full()) return say('Ele está cheio, não quer comer agora.');
    if (thing.dataset.tool === 'esponja' && care.v.clean > 96) return say('Ele já está limpinho.');
    mode = 'tool'; finger = at(e); tool(thing.dataset.tool); return;
  }
  if (e.target.closest('#dock, #top, #shot, #hello, #strip, #grow')) return;
  finger = at(e);
  const b = body();
  mode = brain.ball && Math.hypot(finger.x - brain.ball.x, finger.y - brain.ball.y) < brain.ball.r + 34 ? 'ball' : Math.hypot(finger.x - b.x, finger.y - b.y) < b.r ? 'touch' : 'free';
  brain.lastCursor = { x: finger.x, y: finger.y + 7 }; // um toque na bolinha joga ela para cima
  if (mode === 'ball') { brain.ball.x += (finger.x - brain.ball.x) * 0.4; }
});
addEventListener('pointermove', (e) => {
  if (pc) hover = e.target.closest?.('#dock, #top, #strip') ? null : at(e); // passar o mouse já faz carinho e rebate a bolinha
  if (!finger) return;
  finger = at(e);
  if (mode === 'touch') { const b = body(); if (Math.hypot(finger.x - b.x, finger.y - b.y) > b.r * 1.15) { mode = 'hold'; brain.cursor = finger; brain.grab(); } } // saiu do corpo: carrega ele
});
function up() {
  if (mode === 'tool') tool(null);
  if (mode === 'hold') { brain.release(); brain.clicked = false; }
  if (mode === 'touch' && brain.state === 'sleep') brain.set('idle', 2);
  mode = null; finger = null;
}
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
document.addEventListener('pointerleave', () => { hover = null; });

// ---- botões ----
function open(name) {
  for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-selected', b.dataset.tab === name);
  for (const p of document.querySelectorAll('.tray')) p.hidden = p.dataset.page !== name;
  $('#tip').textContent = pages[name];
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) open(b.dataset.tab);
  if (b.dataset.c) { tool(null); brain.ball = null; brain.command(b.dataset.c); if (b.dataset.c === 'sleep') say(`Boa noite. Ele acorda quando descansar, ou com um ${pc ? 'clique' : 'toque'}.`); }
  if (b.id === 'ball') { tool(null); brain.throwBall(); kicks = 0; say(pages.brincar + '.'); }
  if (b.id === 'back') { saveNeeds(); A.back(); }
  if (b.id === 'float') { saveNeeds(); if (!A.floating()) say('Este celular não deixou abrir a janelinha.', 6); }
  if (b.id === 'grow') A.grow();
  if (b.id === 'cam') camera();
  if (b.id === 'flip') { face = face === 'user' ? 'environment' : 'user'; camera(true); }
  if (b.id === 'snap') snap = true;
  if (b.id === 'hello') { $('#hello').hidden = true; A.openNotice(); }
});
function drawDances() {
  const mine = emotes.map((x, i) => ({ name: x.name, c: 'emote' + i }));
  let list = []; try { list = JSON.parse(start.dances) || []; } catch {}
  const all = [...mine, ...list.map((d) => ({ name: d.name, c: 'anim:' + d.id }))];
  $('#dances').replaceChildren(...(all.length ? all : [1, 2, 3, 4].map((n) => ({ name: 'Dança ' + n, c: 'dance' + n }))).map((d) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = d.name; b.dataset.c = d.c; return b; }));
}
function drawNeeds() {
  $('#needs').hidden = !config.care;
  for (const n of document.querySelectorAll('#needs [data-need]')) { const v = Math.round(care.v[n.dataset.need]); n.style.setProperty('--v', v + '%'); n.dataset.level = v < 20 ? 'bad' : v < 45 ? 'mid' : 'ok'; n.setAttribute('aria-label', n.title + ' ' + v + '%'); }
}
for (const c of document.querySelectorAll('canvas[data-thing]')) { const g = c.getContext('2d'); c.width = c.height = 168; draw(g, c.dataset.thing, 84, 84, 150); }

// ---- câmera ----
let stream = null, face = pc ? 'user' : 'environment', snap = false;
const video = $('#video');
async function camera(turning) {
  const was = !!stream;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  if (was && !turning) { video.srcObject = null; document.body.classList.remove('camera'); return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: face, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    video.srcObject = stream;
    video.style.transform = face === 'user' ? 'scaleX(-1)' : '';
    await video.play();
    document.body.classList.add('camera');
  } catch (err) { document.body.classList.remove('camera'); say(pc ? 'Não achei uma câmera livre. Se outro programa estiver usando, feche ele.' : err.name === 'NotAllowedError' ? 'Para usar a câmera, permita quando o celular perguntar.' : 'Não consegui abrir a câmera.', 6); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) camera(); });
// A foto junta a imagem da câmera, o boneco e os efeitos, e fica só no celular.
function photo() {
  snap = false;
  const k = Math.min(2.5, Math.max(1.5, devicePixelRatio)), W = innerWidth, H = innerHeight, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = W * k; c.height = H * k; g.scale(k, k);
  const cover = Math.max(W / video.videoWidth, H / video.videoHeight), w = video.videoWidth * cover, h = video.videoHeight * cover;
  g.save(); if (face === 'user') { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(video, (W - w) / 2, (H - h) / 2, w, h); g.restore();
  const R = window.__test.RBXRenderer, box = R.canvasContainer, pic = R.renderer.domElement, m = new DOMMatrix(getComputedStyle(box).transform), o = getComputedStyle(box).transformOrigin.split(' ').map(parseFloat);
  g.save(); g.translate(o[0], o[1]); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.translate(-o[0], -o[1]); g.drawImage(pic, 0, 0, box.offsetWidth, box.offsetHeight); g.restore();
  const flash = $('#flash'); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  c.toBlob((blob) => { const r = new FileReader(); r.onload = () => say(A.savePhoto(r.result.split(',')[1]) ? (pc ? 'Foto salva na pasta Imagens, em MiniBlox Pet.' : 'Foto salva na galeria.') : 'Não consegui salvar a foto.', 4); r.readAsDataURL(blob); }, 'image/jpeg', 0.92);
}

window.zanza = {
  config: configure,
  command: (name) => { tool(null); brain.ball = null; brain.command(name); },
  tab: open,
  remote,
  merge: (data) => { care.merge(data); drawNeeds(); },
  notice: (app, who, text) => {
    $('#hello b').textContent = who || app; $('#hello span').textContent = text ? `${app}: ${text}` : `Mandou mensagem no ${app}`;
    $('#hello').hidden = false; clearTimeout(say.h); say.h = setTimeout(() => { $('#hello').hidden = true; }, 8000);
    if (brain.surface === 'floor' && brain.state !== 'sleep' && !brain.tool) brain.command('wave');
  },
};

let last = performance.now(), kicks = 0, ticks = 0;
function place() { const was = small, a = area(); if (was !== small) brain.setAreas([a]); else resize(a); fit(); }
addEventListener('resize', place);
$('#hour').className = (() => { const h = new Date().getHours(); return h >= 6 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'tarde' : 'noite'; })();
document.body.classList.toggle('pc', pc);
open('comida'); drawDances(); drawNeeds(); place();
brain.y = brain.A.y + brain.A.height; brain.x = brain.A.width / 2;

function step(now) {
  const box = window.__test?.RBXRenderer.canvasContainer;
  if (box && box.style.zIndex !== '1') box.style.zIndex = 1; // na frente do quarto, atrás dos botões
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  brain.cursor = finger || hover || far;
  brain.step(dt);
  const look = careTick(dt), b = brain.ball;
  if (b && b.kicks !== kicks) { kicks = b.kicks; care.add({ fun: 4, food: -0.4 }); if (kicks) cared(kicks === 1 ? 'bola' : null); }
  if (++ticks % 45 === 0) { drawNeeds(); document.body.classList.toggle('sleeping', brain.state === 'sleep'); }
  emit('pet', { ...brain.view(), care: look, tool: brain.tool, ball: b && { x: b.x, y: b.y, r: b.r, spin: b.spin }, mouse: finger || hover || far, origin: { x: 0, y: 0 } });
  requestAnimationFrame(step);
  if (snap) requestAnimationFrame(() => { if (snap) { window.__test.RBXRenderer.renderScene(window.__test.RBXRenderer.firstScene); photo(); } });
}
requestAnimationFrame(step);

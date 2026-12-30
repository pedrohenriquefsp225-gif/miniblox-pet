// Faz no celular o papel do processo principal do PC: rede, cérebro do boneco e a janelinha que anda.
import { Brain } from '../../pc/src/brain.js';

const start = JSON.parse(window.Android.start());
const on = {};
const emit = (channel, data) => on[channel]?.(data);
let room = start.area, config = {}, dpr = window.devicePixelRatio || 1, brain = null, side = 0, loaded = '', asked = 0;
const queue = [];
let active = 0;

async function request(url, { method = 'GET', format } = {}) {
  if (method !== 'GET') return { status: 403, type: 'text/plain', body: '' };
  if (active >= 10) await new Promise((r) => queue.push(r));
  active++;
  try {
    const r = await fetch(`/net?u=${encodeURIComponent(url)}${format ? '&f=' + format : ''}`);
    return { status: r.status, type: r.headers.get('content-type') || 'application/octet-stream', body: await r.arrayBuffer() };
  } catch (err) { return { status: 503, type: 'text/plain', body: String(err.message) }; } finally { active--; queue.shift()?.(); }
}

async function loadAvatar(name) {
  if (!name) return window.Android.message('Escreva o seu nome de usuário do Roblox no painel.');
  const turn = ++asked;
  try {
    window.Android.message('Montando o avatar...');
    const user = await (await fetch('/user?name=' + encodeURIComponent(name))).json();
    if (user.error) throw new Error(user.error);
    const res = await fetch('/me'), me = res.ok ? await res.json() : null;
    if (turn !== asked) return;
    if (!me) return window.Android.message('Entre na sua conta do Roblox no painel. Sem isso o Roblox não libera o avatar.');
    loaded = name;
    emit('avatar', { userId: user.id, name: user.name, own: me.id === user.id });
  } catch (err) { window.Android.message(err.message.includes('JSON') || err.message === 'Failed to fetch' ? 'Sem internet agora. Tente de novo.' : err.message); }
}

// Na janelinha flutuante ele encolhe para caber.
function fit() { brain.scale = Math.min(Math.max(0.35, Math.min(1.1, +config.scale || 0.55)), Math.max(0.2, room.height * 0.5 / 230), Math.max(0.2, room.width * 0.62 / 230)); }

function apply(data) {
  config = { username: '', scale: 0.55, calm: false, weapon: 'brinquedo', chair: 'madeira', volume: 0, ...data };
  fit();
  brain.calm = !!config.calm;
  Object.assign(brain.freq, { walk: 6, run: 2, climb: 4, dance: 6, sit: 4, sleep: 2, react: 4 }, config.freq, { shoot: 0 }); // os tiros não cabem na janelinha
  emit('settings', { weapon: 'brinquedo', chair: 'madeira', volume: 0 });
}

brain = new Brain([start.area]);
brain.catching = false;
brain.follow = false;
brain.cursor = { x: -1e6, y: -1e6 };
brain.command('fall');
apply(start.config);
brain.surface = 'floor';
brain.y = brain.A.y + brain.A.height;
brain.set('idle', 2);

window.pet = {
  request,
  on: (channel, fn) => { on[channel] = fn; },
  send: (channel, data) => {
    if (channel === 'ready') { apply(config); loadAvatar(config.username); }
    if (channel === 'avatar-ready') {
      brain.emotes = data.emotes.length;
      brain.studs = data.height;
      window.Android.emotes(JSON.stringify(data.emotes));
      window.Android.message('');
    }
    if (channel === 'avatar-error') window.Android.message([401, 403].includes(data.status) ? 'O Roblox pediu para entrar de novo na sua conta.' : `O Roblox não entregou o avatar (${data.type || 'erro ' + data.status}).`);
  },
};

window.zanza = {
  config: (data) => { const before = loaded; apply(data); if (config.username !== before) loadAvatar(config.username); },
  area: (a) => { room = a; fit(); brain.setAreas([a]); },
  command: (name) => brain.command(name),
  touch: (kind, x, y) => {
    brain.cursor = { x, y };
    if (kind === 'down') brain.grab();
    if (kind !== 'up') return;
    brain.release();
    if (brain.clicked) { brain.clicked = false; const v = brain.view(); window.Android.bar(Math.round(v.x * dpr), Math.round((v.y - v.size) * dpr)); }
  },
};

// Parado ele desenha metade dos quadros, para poupar bateria.
const raf = window.requestAnimationFrame.bind(window);
let odd = false, resting = false;
window.requestAnimationFrame = (fn) => raf((t) => (odd && resting ? window.requestAnimationFrame(fn) : fn(t)));

let last = performance.now(), sent = '';
function step(now) {
  odd = !odd;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  brain.step(dt);
  const v = brain.view();
  resting = ['idle', 'sleep', 'chair'].includes(v.state) && !brain.blend;
  // A janela fica centrada no corpo; assim ele só ocupa um pedacinho da tela e o resto continua livre para tocar.
  const w = Math.round(v.size * 1.45 * dpr), cx = v.x - Math.sin(v.angle) * v.size / 2, cy = v.y - Math.cos(v.angle) * v.size / 2;
  const px = Math.round(cx * dpr - w / 2), py = Math.round(cy * dpr - w / 2), key = px + ' ' + py + ' ' + w;
  if (key !== sent) { sent = key; window.Android.move(px, py, w); }
  emit('pet', { ...v, mouse: { x: -1e6, y: -1e6 }, origin: { x: px / dpr, y: py / dpr } });
  raf(step);
}
raf(step);

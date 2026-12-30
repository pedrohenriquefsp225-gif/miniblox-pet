// O que o boneco do celular tem em comum, solto na tela ou no quarto: rede, conta, ajustes e cuidados.
import { Brain } from '../../pc/src/brain.js';
import { Care } from '../../pc/src/care.js';

const A = window.Android;
export const start = JSON.parse(A.start());
const on = {};
export const emit = (channel, data) => on[channel]?.(data);
export const dpr = window.devicePixelRatio || 1;
export const far = { x: -1e6, y: -1e6 };
export let config = {}, care = null;
let loaded = '', asked = 0, active = 0, hooks = {};
const queue = [];

const tell = (text) => { A.message(text); hooks.say?.(text); };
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
  if (!name) return tell('Escreva o seu nome de usuário do Roblox no painel.');
  const turn = ++asked;
  try {
    tell('Montando o avatar...');
    const user = await (await fetch('/user?name=' + encodeURIComponent(name))).json();
    if (user.error) throw new Error(user.error);
    const res = await fetch('/me'), me = res.ok ? await res.json() : null;
    if (turn !== asked) return;
    if (!me) return tell('Entre na sua conta do Roblox no painel. Sem isso o Roblox não libera o avatar.');
    loaded = name;
    emit('avatar', { userId: user.id, name: user.name, own: me.id === user.id });
  } catch (err) { tell(err.message.includes('JSON') || err.message === 'Failed to fetch' ? 'Sem internet agora. Tente de novo.' : err.message); }
}

export const brain = new Brain([start.area]);
brain.catching = brain.follow = false;
brain.cursor = { ...far };
const read = (text) => { try { return JSON.parse(text) || []; } catch { return []; } };
brain.dances = read(start.dances).filter((d) => d.kind !== 'pose').map((d) => String(d.id));

export function apply(data) {
  config = { username: '', scale: 0.55, calm: false, care: true, ...data };
  brain.calm = !!config.calm;
  Object.assign(brain.freq, { walk: 6, run: 2, climb: 4, dance: 6, sit: 4, sleep: 2, react: 4 }, config.freq, { shoot: 0 }); // tiro só no PC
  brain.needs = config.care ? care.v : null;
  hooks.fit?.();
  emit('settings', { weapon: 'brinquedo', chair: 'madeira', volume: 0 });
}

export function begin(more) {
  hooks = more;
  care = new Care(start.needs || null);
  apply(start.config);
  brain.surface = 'floor';
  brain.y = brain.A.y + brain.A.height;
  brain.set('idle', 2);
  setInterval(saveNeeds, 20000);
  document.addEventListener('visibilitychange', saveNeeds);
}
export function saveNeeds() { if (config.care) A.needs(JSON.stringify(care.save())); }
export function configure(data) { const before = loaded; apply(data); if (config.username !== before) loadAvatar(config.username); }

// Passa o tempo das necessidades e diz o que o desenho precisa saber delas.
export function careTick(dt) {
  if (!config.care) return null;
  care.tick(dt, brain.state);
  return { dirt: Math.max(0, 1 - care.v.clean / 45), low: brain.state === 'sleep' ? null : care.low() };
}

window.pet = {
  request,
  on: (channel, fn) => { on[channel] = fn; },
  send: (channel, data) => {
    if (channel === 'ready') { apply(config); loadAvatar(config.username); }
    if (channel === 'avatar-ready') {
      brain.emotes = data.emotes.length;
      brain.studs = data.height;
      A.emotes(JSON.stringify(data.emotes));
      tell('');
      hooks.ready?.(data.emotes);
    }
    if (channel === 'avatar-error') tell([401, 403].includes(data.status) ? 'O Roblox pediu para entrar de novo na sua conta.' : `O Roblox não entregou o avatar (${data.type || 'erro ' + data.status}).`);
    if (channel === 'care') hooks.care?.(data);
  },
};

// Muda o espaço dele sem susto: se está no chão, desliza até o chão novo.
export function resize(a) {
  if (brain.surface !== 'floor' || brain.holding) return brain.setAreas([a]);
  const old = brain.A;
  if (old.width === a.width && old.height === a.height && old.y === a.y) return;
  brain.startBlend(0.4);
  brain.areas = [a]; brain.area = 0; brain.ball = null;
  brain.y = a.y + a.height;
  brain.x = Math.max(a.x + brain.margin, Math.min(a.x + a.width - brain.margin, brain.x));
}

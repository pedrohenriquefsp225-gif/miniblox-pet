// O que o boneco tem em comum, solto na tela do celular ou no quarto (celular e PC): rede, conta, ajustes, cuidados e a ligação entre os dois.
import { Brain } from '../../pc/src/brain.js';
import { Care } from '../../pc/src/care.js';
import { Sync, phrase } from '../../pc/src/sync.js';
import { relay } from './relay.js';

const A = window.Android;
export const start = JSON.parse(A.start());
const on = {};
export const emit = (channel, data) => on[channel]?.(data);
export const dpr = window.devicePixelRatio || 1;
export const far = { x: -1e6, y: -1e6 };
export let config = {}, care = null;
export const pc = !!A.pc; // no PC, a rede e a ligação ficam com o programa principal
let sync = null, loaded = '', asked = 0, active = 0, hooks = {};
const queue = [];

const tell = (text) => { A.message(text); hooks.say?.(text); };
async function request(url, { method = 'GET', format } = {}) {
  if (method !== 'GET') return { status: 403, type: 'text/plain', body: '' };
  if (pc) return A.request(url, { method, format });
  if (active >= 10) await new Promise((r) => queue.push(r));
  active++;
  try {
    const r = await fetch(`/net?u=${encodeURIComponent(url)}${format ? '&f=' + format : ''}`);
    return { status: r.status, type: r.headers.get('content-type') || 'application/octet-stream', body: await r.arrayBuffer() };
  } catch (err) { return { status: 503, type: 'text/plain', body: String(err.message) }; } finally { active--; queue.shift()?.(); }
}

async function loadAvatar(name) {
  if (pc) { const who = A.who(); return who ? emit('avatar', who) : tell('Entre no Roblox pela parte Ajustes do painel.'); }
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
  config = { username: '', scale: 0.55, calm: false, care: true, link: '', ...data };
  brain.calm = !!config.calm;
  Object.assign(brain.freq, { walk: 6, run: 2, climb: 4, dance: 6, sit: 4, sleep: 2, react: 4 }, config.freq, { shoot: 0 }); // tiro só no PC
  brain.needs = config.care ? care.v : null;
  sync?.start(config.care ? config.link : '');
  hooks.fit?.();
  emit('settings', { weapon: 'brinquedo', chair: 'madeira', volume: 0 });
}

export function begin(more) {
  hooks = more;
  care = new Care(start.needs || null);
  if (!pc) sync = new Sync({ ...relay, device: 'celular', state: () => care.save(), merge: (d) => care.merge(d), did: remote, status: saveNeeds });
  apply(start.config);
  brain.surface = 'floor';
  brain.y = brain.A.y + brain.A.height;
  brain.set('idle', 2);
  setInterval(saveNeeds, 20000);
  document.addEventListener('visibilitychange', saveNeeds);
}
export function saveNeeds() {
  if (!config.care) return;
  A.needs(JSON.stringify({ ...care.save(), link: sync && { status: sync.text, other: sync.other } }));
  sync?.drift();
  if (document.hidden) sync?.leave();
}
// Um cuidado feito aqui: guarda e avisa o outro aparelho. Sem nome, é o que muda aos poucos.
export function cared(what) { saveNeeds(); if (pc) A.did(what || ''); else sync.push(what || null); }
// Um cuidado feito no outro aparelho.
export function remote(what, device) {
  const text = phrase(what, device);
  if (!text) return;
  hooks.remote?.(text);
  emit('care', what === 'banho' ? 'washed' : 'fed');
  if (brain.surface === 'floor' && !brain.holding && !brain.tool && brain.state !== 'sleep') brain.set('cheer', 2.5);
  saveNeeds();
}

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

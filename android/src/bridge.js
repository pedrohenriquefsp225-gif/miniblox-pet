// O boneco solto na tela: uma janelinha do tamanho dele, que anda por cima dos outros apps.
import { start, emit, brain, config, begin, configure, careTick, resize, dpr, far } from './core.js';

begin({ remote: (text) => window.Android.say?.(text), fit: () => { brain.scale = Math.max(0.35, Math.min(1.1, +config.scale || 0.55)); } });

let whole = start.area, keys = 0;
const free = () => (keys ? { ...whole, height: Math.max(180, whole.height - keys - 62) } : whole);

window.zanza = {
  config: configure,
  area: (a) => { whole = a; brain.setAreas([free()]); },
  keyboard: (h) => { keys = h; resize(free()); }, // digitando: ele sobe e sai da frente
  command: (name) => brain.command(name),
  notice: () => { if (brain.surface === 'floor' && brain.state !== 'sleep') brain.command('wave'); }, // chegou mensagem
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
  const care = careTick(dt), v = brain.view();
  resting = ['idle', 'sleep', 'chair'].includes(v.state) && !brain.blend;
  // A janela fica centrada no corpo; assim ele só ocupa um pedacinho da tela e o resto continua livre para tocar.
  const w = Math.round(v.size * 1.45 * dpr), cx = v.x - Math.sin(v.angle) * v.size / 2, cy = v.y - Math.cos(v.angle) * v.size / 2;
  const px = Math.round(cx * dpr - w / 2), py = Math.round(cy * dpr - w / 2), key = px + ' ' + py + ' ' + w;
  if (key !== sent) { sent = key; window.Android.move(px, py, w); }
  emit('pet', { ...v, care, mouse: far, origin: { x: px / dpr, y: py / dpr } });
  raf(step);
}
raf(step);

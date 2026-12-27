// Prévia em 3D do painel: o mesmo avatar, que gira arrastando com o mouse.
import { Authentication, OutfitRenderer, RBXRenderer } from 'roavatar-renderer';
import { connect, fetchModel } from './engine.js';

connect(window.panel);
let avatar = null, box = null, yaw = 0.35, spin = 0, drag = null, last = 0, height = 5.5, floor = 0, shown = false;

async function setup(host) {
  box = host;
  RBXRenderer.createLoadingIcon = false;
  if (!await RBXRenderer.fullSetup(true, false, false)) return false;
  RBXRenderer.setBackgroundTransparent(true);
  const s = RBXRenderer.firstScene;
  s.wellLitDirectionalLightIntensity *= 2.2;
  s.shadowPlane.material.opacity = 0.35;
  s.camera.fov = 18;
  host.append(RBXRenderer.canvasContainer);
  const fit = () => host.clientWidth && RBXRenderer.setRendererSize(host.clientWidth, host.clientHeight);
  new ResizeObserver(fit).observe(host);
  fit();
  host.addEventListener('pointerdown', (e) => { drag = e.clientX; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', (e) => { if (drag !== null) { spin = (drag - e.clientX) * 0.012; yaw += spin; drag = e.clientX; } });
  host.addEventListener('pointerup', () => { drag = null; });
  host.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') yaw += 0.25; if (e.key === 'ArrowRight') yaw -= 0.25; });
  requestAnimationFrame(loop);
  return true;
}

function measure() {
  let low = Infinity, high = -Infinity;
  for (const p of avatar.currentRig.GetChildren()) {
    if (!/Part$/.test(p.className) || p.Prop('Name') === 'HumanoidRootPart') continue;
    const y = p.Prop('CFrame').Position[1], h = p.Prop('Size').Y / 2;
    low = Math.min(low, y - h); high = Math.max(high, y + h);
  }
  floor = low; height = Math.max(1, high - low);
}

function loop(now) {
  requestAnimationFrame(loop);
  if (!shown || !box.offsetParent || document.hidden || now - last < 30) return;
  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  if (drag === null) { yaw += spin; spin *= 0.92; }
  avatar.animateOnce(dt);
  const s = RBXRenderer.firstScene, world = height * 1.5, d = world / 2 / Math.tan(9 * Math.PI / 180), y = floor + height * 0.6;
  const wide = Math.max(1, 0.8 / (box.clientWidth / box.clientHeight));
  s.camera.position.set(Math.sin(yaw) * d * wide, y + height * 0.12, -Math.cos(yaw) * d * wide);
  s.camera.near = d / 4; s.camera.far = d * 6;
  s.camera.lookAt(0, y, 0);
  const c = Math.cos(yaw), n = Math.sin(yaw);
  s.directionalLight.position.set(-5 * c + 8 * n, 15, -5 * n - 8 * c);
  RBXRenderer.renderScene(s);
}

window.preview = {
  setup,
  async show(who) {
    const { model } = await fetchModel(who);
    if (avatar) return avatar.setOutfitModel(model);
    avatar = new OutfitRenderer(new Authentication(), model);
    avatar.doCameraUpdateOnLoad = false;
    const ready = () => { if (!avatar.currentRig) return; measure(); shown = true; avatar.setMainAnimation('idle'); box.classList.add('ready'); };
    avatar.onSuccess.Connect(ready);
    avatar.onError.Connect(ready);
  },
};
window.dispatchEvent(new Event('preview-ready'));

// Desenhos da página Cuidar.
import { draw as drawThing } from './things.js';
window.drawThing = drawThing;
dispatchEvent(new Event('things-ready'));

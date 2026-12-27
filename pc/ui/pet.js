// Desenha o avatar com o RoAvatar-Renderer (peças, roupas 3D, rosto e animações do próprio Roblox).
import { CFrame, Authentication, OutfitRenderer, RBXRenderer } from 'roavatar-renderer';
import { connect, fetchModel } from './engine.js';
import { Armory } from './weapons.js';
import { Effects } from './effects.js';
import { Chair } from './chair.js';
import { QuickBar } from './quickbar.js';
import { CareLayer } from './care.js';
import './ears.js';
import { BoxGeometry, Matrix4, Mesh, MeshStandardMaterial } from 'three';

const $ = (id) => document.getElementById(id);
const bridge = window.pet;
connect(bridge);

const FOV = 16;
const VIEW = 3.4;      // o quadro mostra 3,4 alturas do boneco
const FEET = 0.27;     // pés a 27% da base do quadro
const TURN = 1.15;     // quanto ele vira ao andar

let view = null, avatar = null, info = null, ready = false;
let yaw = 0, angle = 0, squash = 0, lastState = '', canvasPx = 0, playing = '';
let over = false, dragging = false, tick = 0, drop = 0;
const auth = new Authentication();
let armory, effects, chair, bar, settings = { weapon: 'pistola', chair: 'escritorio', volume: 0 }, aim = 0, reload = 0, shotAt = null, hooked = null, sight = null, wait = 0, twoHands = false;
let targets = [], prey = null, turned = 0;
const hurt = new Map(); // vida e morte dos alvos: some depois de um tempo

// Estados do cérebro → animações. As do pacote do usuário vêm pelo nome; as outras são as grátis do Roblox.
const SIT = 'id.2506281703';
const FREE = { chair: SIT, ledge: SIT, sleep: 'id.11600209531', wave: 'id.507770239', cheer: 'id.507770677', laugh: 'id.507770818',
  dance1: 'id.507771019', dance2: 'id.507776043', dance3: 'id.507777268', dance4: 'id.507772104' };
const SAME = { hop: 'jump', leap: 'jump', held: 'fall', hold: 'idle', shoot: 'idle' };
const animationFor = (state) => (state.startsWith('anim:') ? 'id.' + state.slice(5) : state.startsWith('emote') ? 'emote.' + (info?.emotes[+state.slice(5)]?.id ?? 0) : FREE[state] || SAME[state] || state);

async function setup() {
  RBXRenderer.createLoadingIcon = false;
  const ok = await RBXRenderer.fullSetup(true, false, false);
  if (!ok) return showStatus('Sua placa de vídeo não conseguiu abrir o 3D (WebGL2).', 60);
  RBXRenderer.setBackgroundTransparent(true);
  const s = RBXRenderer.firstScene;
  s.shadowPlane.visible = false;
  s.wellLitDirectionalLightIntensity *= 2.2;
  s.camera.fov = FOV;
  const box = RBXRenderer.canvasContainer;
  box.id = 'stage';
  document.body.prepend(box);
  box.style.position = 'fixed';
  box.style.left = box.style.top = '0';
  box.style.display = 'none';
  armory = new Armory(s.scene, (t) => bridge.send('log', t));
  effects = new Effects();
  effects.layer = new CareLayer({ bridge, onScreen, hits: hitsPet, view: () => view, visible: () => shown });
  chair = new Chair(s.scene);
  bar = new QuickBar(bridge);
  bridge.send('ready');
  requestAnimationFrame(loop);
}

function parts() {
  return avatar.currentRig.GetChildren().filter((c) => c.className === 'MeshPart' || c.className === 'Part');
}

// Altura do boneco em studs, para manter o tamanho escolhido em qualquer avatar.
function measure() {
  let low = Infinity, high = -Infinity;
  for (const p of parts()) {
    if (p.Prop('Name') === 'HumanoidRootPart') continue;
    const y = p.Prop('CFrame').Position[1], h = p.Prop('Size').Y / 2;
    low = Math.min(low, y - h);
    high = Math.max(high, y + h);
  }
  info.floor = low;
  const wide = (n) => (avatar.currentRig.FindFirstChild(n)?.Prop('Size').X || 0) / 2;
  info.side = Math.max(wide('UpperTorso'), wide('Head'), wide('Torso')) || 1;
  info.height = Math.max(1, high - low);
}

// Ponto mais baixo do corpo agora (para sentar no chão em vez de no ar).
function lowest() {
  let low = Infinity;
  for (const p of parts()) {
    if (p.Prop('Name') === 'HumanoidRootPart') continue;
    const m = p.Prop('CFrame').getMatrix(), s = p.Prop('Size');
    const half = (Math.abs(m[1]) * s.X + Math.abs(m[5]) * s.Y + Math.abs(m[9]) * s.Z) / 2;
    low = Math.min(low, m[13] - half);
  }
  return low;
}

// ---- braço direito apontando (mouse na mão ou pistola) ----
function joint(name) {
  return avatar.currentRig.GetDescendants().find((d) => (d.className === 'AnimationConstraint' || d.className === 'Motor6D') && d.Prop('Name') === name);
}

// A animação roda primeiro; logo antes de desenhar, o braço é redirecionado.
function hookArm() {
  const rig = avatar.currentRig;
  if (hooked === rig) return;
  hooked = rig;
  const original = rig.preRender;
  rig.preRender = function (...args) {
    if (aim > 0.01 && armAngle !== null) {
      for (const [name, x] of [['RightShoulder', armAngle], ['RightElbow', 0], ['RightWrist', 0]]) {
        const j = joint(name);
        if (j) j.setProperty('Transform', CFrame.Angles(-x, 0, 0), true);
      }
      if (twoHands) { // a outra mão apoia o cano
        const j = joint('LeftShoulder'), e = joint('LeftElbow');
        if (j) j.setProperty('Transform', CFrame.Angles(0, -0.62, 0).multiply(CFrame.Angles(armAngle - 0.12, 0, 0)).inverse(), true);
        if (e) e.setProperty('Transform', CFrame.Angles(-0.15, 0, 0), true);
      }
    }
    if (bend > 0.01) { // sentado; na beirada os pezinhos balançam, um de cada vez
      const t = Math.sin(performance.now() / 300) * 0.5 * swing;
      for (const [name, x] of [['RightHip', 1.5], ['LeftHip', 1.5], ['RightKnee', -1.45 + 0.2 * swing + t], ['LeftKnee', -1.45 + 0.2 * swing - t], ['RightAnkle', 0], ['LeftAnkle', 0]]) {
        const j = joint(name);
        if (j) j.setProperty('Transform', CFrame.Angles(-x * bend, 0, 0), true);
      }
    }
    if (lay > 0.01) {
      const breath = Math.sin(performance.now() / 700) * 0.03;
      for (const [name, [x, y, z]] of Object.entries(SLEEP)) {
        const j = joint(name);
        if (j) j.setProperty('Transform', CFrame.Angles((x + breath) * lay, y * lay, z * lay).inverse(), true);
      }
      const face = rig.FindFirstChild('Head')?.FindFirstChildOfClass('FaceControls');
      for (const eye of ['LeftEyeClosed', 'RightEyeClosed']) if (face?.HasProperty(eye)) face.setProperty(eye, lay);
    }
    return original.apply(this, args);
  };
}
let armAngle = null;

// Dormindo de lado: braço direito embaixo da cabeça, o outro solto e os joelhos dobrados.
const SLEEP = { RightShoulder: [0.25, 0, 3.0], RightElbow: [0.35, 0, 0], LeftShoulder: [0.95, 0, 0.75], LeftElbow: [0.7, 0, 0],
  RightHip: [0.5, 0, 0.05], RightKnee: [-0.9, 0, 0], LeftHip: [0.8, 0, -0.05], LeftKnee: [-1.25, 0, 0], Neck: [0, 0, 0.12] };
let lay = 0, bend = 0, swing = 0, feet = { x: 0, y: 0 }, turn = 0;

// Posição de uma peça do corpo na tela.
function onScreen(name) {
  const part = avatar.currentRig.FindFirstChild(name);
  if (!part) return null;
  const [px, py, pz] = part.Prop('CFrame').Position;
  const k = view.size / info.height;
  const lx = -(px * Math.cos(yaw) + pz * Math.sin(yaw)) * k, ly = -(py - info.floor - drop) * k;
  const c = Math.cos(turn), s = Math.sin(turn);
  return { x: feet.x + lx * c + ly * s, y: feet.y - lx * s + ly * c };
}

function pointArm(target) {
  const from = onScreen('RightUpperArm');
  if (!from || !target) return;
  const dx = target.x - from.x, dy = target.y - from.y, c = Math.cos(angle), s = Math.sin(angle);
  const forward = (dx * c - dy * s) * view.dir, down = dx * s + dy * c;
  armAngle = Math.PI / 2 + Math.atan2(-down, forward);
}

function shooting(dt) {
  const hand = onScreen('RightHand') || onScreen('Right Arm');
  if (!hand) return;
  const { sniper, tip } = armory.info;
  if (!shotAt && settings.kills) prey = choosePrey(hand);
  if (!shotAt && prey) {
    const miss = !sniper && Math.random() < 0.15, off = miss ? 46 + Math.random() * 40 : 7, a = Math.random() * 6.28;
    shotAt = { x: prey.x - view.origin.x + Math.cos(a) * off, y: prey.y - view.origin.y + Math.sin(a) * off, miss };
    reload = wait = sniper ? 1.7 : 0.38 + Math.random() * 0.35;
    sight = sight || { x: shotAt.x + (Math.random() - 0.5) * 260, y: Math.max(40, shotAt.y - 120) };
  } else if (!shotAt) { // próximo alvo: um ponto qualquer da tela, à frente dele
    const c = Math.cos(angle), s = Math.sin(angle), far = 250 + Math.random() * 650, side = (Math.random() - 0.62) * 420;
    const lx = far * view.dir;
    const clampX = (v) => Math.max(40, Math.min(innerWidth - 40, v)), clampY = (v) => Math.max(40, Math.min(innerHeight - 80, v));
    shotAt = { x: clampX(hand.x + lx * c + side * s), y: clampY(hand.y - lx * s + side * c) };
    reload = wait = sniper ? 1.7 : 0.38 + Math.random() * 0.35;
    sight = sight || { x: shotAt.x + (Math.random() - 0.5) * 260, y: clampY(shotAt.y - 120) };
  }
  reload -= dt;
  let point = shotAt;
  if (sniper) { // a luneta procura o alvo, trava e atira
    const k = Math.min(1, dt * 3.2), shake = Math.max(0, reload) * 5;
    sight.x += (shotAt.x - sight.x) * k; sight.y += (shotAt.y - sight.y) * k;
    point = { x: sight.x + Math.sin(view.t * 9) * shake, y: sight.y + Math.cos(view.t * 7) * shake };
    effects.scope(point, view.size / 230, reload < 0.35);
  }
  pointArm(point);
  if (reload <= 0 && view.t > 0.5) {
    const d = Math.hypot(point.x - hand.x, point.y - hand.y) || 1, out = view.size * tip;
    effects.shoot({ x: hand.x + (point.x - hand.x) / d * out, y: hand.y + (point.y - hand.y) / d * out }, point, view.size, settings.volume, sniper, strike(prey, shotAt.miss, sniper));
    armory.kick();
    shotAt = null;
  }
}

// O mais perto entre os alvos vivos à frente dele; se só houver atrás, ele se vira.
function choosePrey(hand) {
  const now = performance.now(), c = Math.cos(angle), s = Math.sin(angle);
  for (const [id, h] of hurt) if (now > h.until) hurt.delete(id);
  if (prey && targets.some((t) => t.id === prey.id) && !hurt.get(prey.id)?.dead) return prey; // termina o que começou
  const alive = targets.filter((t) => !hurt.get(t.id)?.dead).map((t) => {
    const dx = t.x - view.origin.x - hand.x, dy = t.y - view.origin.y - hand.y;
    return { ...t, ahead: (dx * c - dy * s) * view.dir > view.size * 0.35, far: Math.hypot(dx, dy) * (0.6 + Math.random() * 0.8) * (t.icon ? 0.6 : 1) };
  }).sort((a, b) => a.far - b.far);
  const next = alive.find((t) => t.ahead);
  if (!next && alive.length && now - turned > 1500) { turned = now; bridge.send('turn'); }
  return next || null;
}

// O que acontece quando a bala chega.
function strike(target, miss, sniper) {
  if (!target || miss) return undefined;
  const head = Math.random() < (sniper ? 0.6 : 0.28), was = hurt.get(target.id)?.damage || 0, damage = head || sniper ? 100 : Math.ceil(100 / target.hp) + Math.floor(Math.random() * 9);
  const dead = was + damage >= 100;
  hurt.set(target.id, { damage: was + damage, dead, until: performance.now() + (dead ? 25000 : 12000) });
  const at = { x: target.x - view.origin.x, y: target.y - view.origin.y };
  return () => (dead ? effects.kill(at, { name: target.name, who: settings.who, head, sniper, volume: settings.volume, icon: target.icon }) : effects.damage(at, damage));
}

async function loadAvatar(who) {
  let got;
  try { got = await fetchModel(who); } catch (err) { return bridge.send('avatar-error', { status: err.status ?? 0, type: err.status ? '' : err.message }); }
  const { model, emotes } = got;
  info = { emotes, height: 5.5, floor: 0 };
  playing = '';
  if (avatar) return avatar.setOutfitModel(model);

  avatar = new OutfitRenderer(auth, model);
  avatar.doCameraUpdateOnLoad = false;
  const show = () => {
    measure();
    ready = true;
    playing = '';
    bridge.send('avatar-ready', { height: info.height, emotes: info.emotes });
  };
  avatar.onSuccess.Connect(show);
  let announced = false;
  avatar.onRenderSuccess.Connect(() => { if (!announced) { announced = true; showStatus('Pronto! Clique com o botão direito em mim.', 5); } });
  avatar.onError.Connect((type) => {
    // Se só um item falhou (ex.: acessório apagado da loja), mostra o boneco assim mesmo.
    if (type !== 'rig' && avatar.currentRig) {
      show();
      showStatus('Um item da sua skin não veio do Roblox, mas o resto está aí.', 8);
    } else bridge.send('avatar-error', { status: 0, type });
  });
}

function resizeStage(size) {
  const px = Math.round(size * VIEW);
  if (px === canvasPx) return;
  canvasPx = px;
  RBXRenderer.setRendererSize(px, px);
}

function placeCamera(state) {
  const cam = RBXRenderer.firstScene.camera;
  const world = info.height * VIEW;
  const d = world / 2 / Math.tan(FOV * Math.PI / 360);
  const y = info.floor + drop + world * (0.5 - FEET);
  cam.position.set(Math.sin(yaw) * d, y, -Math.cos(yaw) * d);
  cam.near = d / 4;
  cam.far = d * 3;
  cam.lookAt(0, y, 0);
  // A luz acompanha a câmera para o rosto nunca ficar no escuro.
  const sun = RBXRenderer.firstScene.directionalLight;
  const c = Math.cos(yaw), n = Math.sin(yaw);
  sun.position.set(-5 * c + 8 * n, 15, -5 * n - 8 * c);
}

function update(dt) {
  if (!ready || !view || !avatar.currentRig) return false;
  const { state, size, dir } = view;
  const x = view.x - view.origin.x, y = view.y - view.origin.y;
  const reach = size * 2;
  if (x < -reach || x > innerWidth + reach || y < -reach || y > innerHeight + reach) return false; // está na outra tela
  resizeStage(size);

  const early = state === 'chair' && view.t < 0.6; // espera a cadeira chegar
  const want = early ? 'idle' : animationFor(state);
  if (want !== playing) {
    playing = want;
    avatar.setMainAnimation(want).catch((err) => bridge.send('log', 'animacao ' + want + ': ' + err.message));
  }
  hookArm();
  lay += ((state === 'sleep' ? 1 : 0) - lay) * Math.min(1, dt * 5);
  const armed = state === 'shoot', reaching = view.holding || state === 'leap';
  aim = armed || reaching ? 1 : 0;
  twoHands = armed && !!armory.info.sniper;
  if (armed) shooting(dt); else if (shotAt || sight) { shotAt = sight = prey = null; effects.scope(null); }
  if (reaching) pointArm({ x: view.mouse.x - view.origin.x, y: view.mouse.y - view.origin.y });
  avatar.animateOnce(dt * (state === 'walk' ? 0.9 : 1));
  armory.update(armed ? avatar.currentRig.FindFirstChild('RightHand') || avatar.currentRig.FindFirstChild('Right Arm') : null, info.height, dt);

  // Na cadeira os pés tocam o chão; na beirada quem encosta é o bumbum, e os pés ficam pendurados.
  const hip = avatar.currentRig.FindFirstChild('LowerTorso') || avatar.currentRig.FindFirstChild('Torso');
  const seat = hip.Prop('CFrame').Position[1] - hip.Prop('Size').Y / 2;
  const goal = early ? 0 : state === 'chair' ? lowest() - info.floor : state === 'ledge' ? seat - info.floor : 0;
  bend += (((state === 'ledge' || (state === 'chair' && !early)) ? 1 : 0) - bend) * Math.min(1, dt * 8);
  swing += ((state === 'ledge' ? 1 : 0) - swing) * Math.min(1, dt * 5);
  drop += (goal - drop) * Math.min(1, dt * 12);

  const moving = ['walk', 'run', 'leap', 'shoot'].includes(state) || view.holding;
  yaw += ((moving ? dir * TURN : state === 'chair' ? dir * 0.8 : state === 'ledge' ? dir * 0.35 : 0) - yaw) * Math.min(1, dt * 8);
  angle += Math.atan2(Math.sin(view.angle - angle), Math.cos(view.angle - angle)) * Math.min(1, dt * 20);
  if (lastState === 'fall' && state === 'idle') squash = 1;
  lastState = state;
  squash = Math.max(0, squash - dt * 4);
  placeCamera(state);
  chair.update(state === 'chair', early ? info.floor + info.height * 0.27 : seat, info.floor + drop, hip.Prop('CFrame').Position[2] + (early ? info.height * 0.12 : 0), dt, info.side * 2, info.height);

  const lift = state === 'jump' ? Math.max(0, Math.sin(view.t * Math.PI / 0.9)) * 0.35 * size : 0;
  const box = RBXRenderer.canvasContainer;
  const feetY = canvasPx * (1 - FEET);
  // Deitado, ele gira 90° e descansa sobre o lado do corpo.
  turn = angle + lay * Math.PI / 2;
  const sx = lay * size * 0.45, sy = -lay * info.side * size / info.height, ca = Math.cos(angle), sa = Math.sin(angle);
  feet = { x: x + sx * ca + sy * sa, y: y - sx * sa + sy * ca };
  box.style.transformOrigin = `${canvasPx / 2}px ${feetY}px`;
  box.style.transform = `translate(${feet.x - canvasPx / 2}px, ${feet.y - feetY}px) rotate(${-turn}rad) translateY(${-lift}px) scale(${1 + squash * 0.12}, ${1 - squash * 0.18})`;
  box.style.display = '';
  const dirt = view.care ? Math.round(view.care.dirt * 10) / 10 : 0;
  if (box.dirt !== dirt) { box.dirt = dirt; box.style.filter = dirt ? `sepia(${dirt * 0.5}) brightness(${1 - dirt * 0.2})` : ''; }

  $('zzz').hidden = state !== 'sleep';
  $('zzz').style.transform = `translate(${x - size * 0.45}px, ${y - size * 0.55}px)`;
  return true;
}

// Em vez de cálculos pesados, olha se o ponto sob o mouse está pintado.
function hitsPet() {
  if (!ready || !view) return false;
  const dx = view.mouse.x - view.origin.x - feet.x, dy = view.mouse.y - view.origin.y - feet.y;
  const c = Math.cos(turn), s = Math.sin(turn);
  const px = canvasPx / 2 + dx * c - dy * s, py = canvasPx * (1 - FEET) + dx * s + dy * c;
  if (px < 3 || py < 3 || px > canvasPx - 3 || py > canvasPx - 3) return false;
  const r = RBXRenderer.renderer, gl = r.getContext(), k = r.getPixelRatio();
  r.setRenderTarget(null);
  const n = 7, data = new Uint8Array(n * n * 4);
  gl.readPixels(Math.round(px * k) - 3, Math.round((canvasPx - py) * k) - 3, n, n, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (let i = 3; i < data.length; i += 4) if (data[i] > 40) return true;
  return false;
}

function setOver(value) {
  if (value === over) return;
  over = value;
  bridge.send('mouse', value);
  document.body.style.cursor = value ? 'grab' : 'default';
}

let last = performance.now(), shown = false;
function frame(dt) {
  const visible = shown = update(dt);
  if (visible) {
    RBXRenderer.renderScene(RBXRenderer.firstScene);
    if (!dragging && $('ask').hidden && ++tick % 3 === 0) setOver(bar.contains(view.mouse.x - view.origin.x, view.mouse.y - view.origin.y) || (!view.tool && hitsPet()));
    if (bar.open) { const head = onScreen('Head'); if (head) bar.place(head.x, head.y - view.size * 0.3); }

  } else {
    if (RBXRenderer.canvasContainer.style.display !== 'none') { RBXRenderer.canvasContainer.style.display = 'none'; $('zzz').hidden = true; }
    if (!dragging && $('ask').hidden) setOver(false);
  }
}
function loop(now) {
  if (window.TEST_ASSETS) return;
  try { const dt = Math.min(0.05, (now - last) / 1000); frame(dt); effects.draw(dt); } catch (err) { console.error(err); if (!loop.told) { loop.told = true; bridge.send('log', 'quadro: ' + err.message); } }
  last = now;
  requestAnimationFrame(loop);
}

function showStatus(text, seconds = 20) {
  $('status').textContent = text;
  $('status').hidden = !text;
  clearTimeout(showStatus.timer);
  if (text) showStatus.timer = setTimeout(() => { $('status').hidden = true; }, seconds * 1000);
}

// ---- mouse ----
function release() {
  if (!dragging) return;
  dragging = false;
  bridge.send('release');
}
addEventListener('mousemove', (e) => { if (dragging && !(e.buttons & 1)) release(); });
addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !$('ask').hidden || !over || e.target.closest('#bar')) return;
  bar.hide();
  dragging = true;
  bridge.send('grab');
});
addEventListener('mouseup', release);
addEventListener('dblclick', (e) => { if (over && !e.target.closest('#bar')) bridge.send('dance'); });
addEventListener('contextmenu', (e) => { e.preventDefault(); if (over) bridge.send('menu'); });

// ---- pergunta do nome de usuário ----
function closeAsk() {
  $('ask').hidden = true;
  bridge.send('ask-closed');
  over = true;
  setOver(false);
}
$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  closeAsk();
  bridge.send('username', name);
});
$('cancel').addEventListener('click', closeAsk);

bridge.on('pet', (data) => { view = data; });
bridge.on('bar', () => bar.show());
bridge.on('settings', (data) => { settings = data; armory.choose(data.weapon); chair.choose(data.chair); });
bridge.on('avatar', (data) => loadAvatar(data).catch((err) => { console.error(err); bridge.send('avatar-error', { status: 0, type: err.message }); }));
bridge.on('status', (text) => showStatus(text));
bridge.on('care', (e) => effects.layer.event(e));
bridge.on('targets', (list) => { targets = list; });
bridge.on('ask-username', (name) => { $('ask').hidden = false; $('name').value = name || ''; $('name').focus(); });

window.__boxes = () => { // só nos testes: caixas no lugar das peças
  for (const p of parts()) {
    if (p.Prop('Name') === 'HumanoidRootPart') continue;
    if (!p.__box) { const s = p.Prop('Size'); p.__box = new Mesh(new BoxGeometry(s.X, s.Y, s.Z), new MeshStandardMaterial({ color: /Left/.test(p.Prop('Name')) ? 0x4a86d8 : /Right/.test(p.Prop('Name')) ? 0x58b368 : /Head/.test(p.Prop('Name')) ? 0xf0c090 : 0xd05048 })); p.__box.matrixAutoUpdate = false; RBXRenderer.firstScene.scene.add(p.__box); }
    p.__box.matrix.copy(new Matrix4().fromArray(p.Prop('CFrame').getMatrix())); p.__box.matrixWorldNeedsUpdate = true;
  }
};
window.__test = { frame, onScreen, get effects() { return effects; }, setView: (v) => { view = v; }, get avatar() { return avatar; }, get info() { return info; }, get ready() { return ready; }, RBXRenderer };
setup();

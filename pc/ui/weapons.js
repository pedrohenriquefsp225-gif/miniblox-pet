// Armas na mão dele. barrel/up: direções do cano e do topo na malha; grip: onde a mão segura; long: tamanho em alturas do corpo.
import { Group, Matrix4, Vector3 } from 'three';
import { Blaster } from './blaster.js';
import { loadMesh } from './engine.js';

export const WEAPONS = {
  pistola: { mesh: 1470036430, texture: 1470036477, barrel: [0, 0, -1], up: [0, 1, 0], grip: [0, -6, 19], size: 60.3, long: 0.27, tip: 0.24 },
  awp: { mesh: 4711574250, texture: 4711574306, barrel: [-1, 0, 0], up: [0, 1, 0], grip: [11, -2.4, 0], size: 50, long: 0.78, tip: 0.6, sniper: true },
  camuflada: { mesh: 13638912834, texture: 13638913124, barrel: [0, 0, 1], up: [0, 1, 0], grip: [0, -2.4, -11], size: 50, long: 0.78, tip: 0.6, sniper: true },
  vermelha: { mesh: 15895623789, texture: 15895623852, barrel: [1, 0, 0], up: [0, 1, 0], grip: [-1.4, -0.3, 0], size: 6.28, long: 0.78, tip: 0.6, sniper: true },
  brinquedo: { tip: 0.2 },
};

export class Armory {
  constructor(scene, log) {
    this.scene = scene;
    this.log = log;
    this.toy = new Blaster(scene);
    this.root = new Group();
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
    scene.add(this.root);
    this.loaded = {};
    this.recoil = 0;
    this.name = 'brinquedo';
  }

  get info() { return this.loaded[this.name]?.holder ? WEAPONS[this.name] : WEAPONS.brinquedo; }

  choose(name) {
    if (!WEAPONS[name]) name = 'pistola';
    this.name = name;
    const w = WEAPONS[name];
    if (!w.mesh || this.loaded[name]) return;
    const slot = this.loaded[name] = {};
    loadMesh(w.mesh, w.texture).then((mesh) => {
      // Gira a malha para: cano = -Y da mão, topo = -Z da mão.
      const b = new Vector3(...w.barrel), u = new Vector3(...w.up);
      const from = new Matrix4().makeBasis(new Vector3().crossVectors(b, u), b, u);
      const to = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, -1, 0), new Vector3(0, 0, -1));
      const turn = new Group(), holder = new Group();
      mesh.position.set(...w.grip).negate();
      turn.add(mesh);
      turn.quaternion.setFromRotationMatrix(to.multiply(from.transpose()));
      holder.add(turn);
      holder.visible = false;
      this.root.add(holder);
      slot.holder = holder;
    }).catch((err) => { this.log('arma ' + name + ': ' + err.message); });
  }

  kick() { this.recoil = 1; this.toy.kick(); }

  update(hand, height, dt) {
    this.recoil = Math.max(0, this.recoil - dt * (this.info.sniper ? 2.6 : 7));
    const ready = this.loaded[this.name]?.holder;
    this.toy.update(ready ? null : hand, height, dt);
    this.root.visible = !!(hand && ready);
    if (!this.root.visible) return;
    const w = WEAPONS[this.name];
    for (const [name, slot] of Object.entries(this.loaded)) if (slot.holder) slot.holder.visible = name === this.name;
    ready.scale.setScalar((w.long * height) / w.size);
    const push = this.recoil * height * (w.sniper ? 0.05 : 0.025);
    ready.position.set(0, push, 0);
    ready.rotation.x = this.recoil * (w.sniper ? 0.12 : 0.3);
    this.root.matrix.copy(new Matrix4().fromArray(hand.Prop('CFrame').getMatrix()));
    this.root.matrixWorldNeedsUpdate = true;
  }
}

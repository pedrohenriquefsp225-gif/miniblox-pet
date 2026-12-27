// Pistola de brinquedo modelada aqui mesmo, sem modelos de terceiros. Cano em -Y, topo em -Z (acompanha a mão).
import { BoxGeometry, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial } from 'three';

export class Blaster {
  constructor(scene) {
    this.root = new Group();
    this.gun = new Group();
    this.root.add(this.gun);
    this.root.matrixAutoUpdate = false;
    this.recoil = 0;
    const mat = (color, roughness = 0.45) => new MeshStandardMaterial({ color, roughness, metalness: 0.05 });
    const red = mat(0xe8352b), dark = mat(0x23262d), yellow = mat(0xffc52e), white = mat(0xf2f2f2);
    const box = (m, x, y, z, w, h, d, rx = 0) => {
      const b = new Mesh(new BoxGeometry(w, h, d), m);
      b.position.set(x, y, z); b.rotation.x = rx; this.gun.add(b);
    };
    const tube = (m, y, z, r, h) => { const c = new Mesh(new CylinderGeometry(r, r, h, 20), m); c.position.set(0, y, z); this.gun.add(c); };
    box(dark, 0, 0.02, 0.1, 0.24, 0.34, 0.62, 0.22);      // cabo
    box(red, 0, -0.35, -0.24, 0.34, 1.15, 0.36);           // corpo
    box(white, 0, -0.3, -0.24, 0.36, 0.5, 0.12);           // faixa
    tube(dark, -1.08, -0.26, 0.13, 0.42);                  // cano
    tube(yellow, -1.33, -0.26, 0.17, 0.14);                // ponta
    box(yellow, 0, -0.1, -0.46, 0.1, 0.22, 0.12);          // mira
    box(yellow, 0, -0.34, 0.06, 0.08, 0.1, 0.24);          // gatilho
    this.root.visible = false;
    scene.add(this.root);
  }

  kick() { this.recoil = 1; }

  update(hand, height, dt) {
    this.root.visible = !!hand;
    if (!hand) return;
    this.recoil = Math.max(0, this.recoil - dt * 7);
    const size = hand.Prop('Size').Y, k = height / 5.5;
    this.gun.scale.setScalar(k * 0.95);
    this.gun.position.set(0, (hand.className === 'Part' ? -size / 2 : 0) + this.recoil * 0.18 * k, -this.recoil * 0.05 * k);
    this.gun.rotation.x = this.recoil * 0.3;
    this.root.matrix.copy(new Matrix4().fromArray(hand.Prop('CFrame').getMatrix()));
    this.root.matrixWorldNeedsUpdate = true;
  }
}

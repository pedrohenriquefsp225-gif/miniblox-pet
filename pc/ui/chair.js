// Cadeira modelada aqui: surge "do além" girando, e some quando ele levanta.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, MeshBasicMaterial } from 'three';
import { loadMesh } from './engine.js';

// Cadeira de escritório da loja de criadores: assento a 42% da altura, encosto em +Z.
const OFFICE = { mesh: 13157185697, tall: 50, wide: 32, deep: 33, seat: 0.42 };

export class Chair {
  constructor(scene) {
    this.root = new Group();
    this.model = new Group();
    this.root.add(this.model);
    const wood = new MeshStandardMaterial({ color: 0xb9743a, roughness: 0.7 }), dark = new MeshStandardMaterial({ color: 0x8a5227, roughness: 0.75 });
    const pad = new MeshStandardMaterial({ color: 0xd6322c, roughness: 0.9 });
    this.base = new Group();  // do chão ao assento
    this.back = new Group();  // encosto
    this.model.add(this.base, this.back);
    const box = (g, m, x, y, z, w, h, d) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); };
    box(this.base, wood, 0, 0.94, 0, 1.1, 0.1, 1.1);
    box(this.base, pad, 0, 0.99, -0.02, 1.0, 0.06, 0.98);
    for (const x of [-0.48, 0.48]) for (const z of [-0.47, 0.47]) box(this.base, dark, x, 0.45, z, 0.12, 0.9, 0.12);
    for (const x of [-0.5, 0.5]) box(this.back, dark, x, 0.5, 0, 0.12, 1, 0.12);
    box(this.back, pad, 0, 0.62, -0.01, 0.9, 0.5, 0.09);
    for (const y of [0.24, 0.95]) box(this.back, wood, 0, y, 0, 1.0, 0.13, 0.1);
    this.ring = new Mesh(new TorusGeometry(0.8, 0.05, 8, 40), new MeshBasicMaterial({ color: 0x7be0ff, transparent: true }));
    this.ring.rotation.x = Math.PI / 2;
    this.root.add(this.ring);
    this.root.visible = false;
    this.grow = 0;
    scene.add(this.root);
  }

  choose(kind) {
    this.kind = kind;
    if (kind !== 'escritorio' || this.asked) return;
    this.asked = true;
    loadMesh(OFFICE.mesh, null, { color: 0x30343d, roughness: 0.7 }).then((mesh) => {
      mesh.position.y = OFFICE.tall / 2;
      this.office = new Group();
      this.office.add(mesh);
      this.model.add(this.office);
    }).catch(() => {});
  }

  update(on, seat, ground, z, dt, width, height) {
    this.grow = Math.max(0, Math.min(1, this.grow + (on ? dt * 2.2 : -dt * 4)));
    this.root.visible = this.grow > 0;
    if (!this.root.visible) return;
    if (on || !this.h) this.h = Math.max(0.3, seat - ground);
    const k = this.grow, pop = Math.max(0.01, on ? 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 : k); // passa um pouco do tamanho e volta
    const w = width * 1.3, deep = width * 1.05;
    this.root.position.set(0, ground, z);
    this.base.scale.set(w, this.h, deep);
    this.back.position.set(0, this.h, deep * 0.5);
    this.back.scale.set(w, height * 0.5, width * 0.9);
    const office = this.kind === 'escritorio' && this.office;
    this.base.visible = this.back.visible = !office;
    if (this.office) {
      this.office.visible = !!office;
      this.office.scale.set((width * 1.75) / OFFICE.wide, (this.h / OFFICE.seat) / OFFICE.tall, (width * 1.7) / OFFICE.deep);
    }
    this.model.scale.setScalar(pop);
    this.model.rotation.y = (1 - k) * 5;
    this.ring.scale.setScalar(width * (0.6 + k * 0.9));
    this.ring.position.y = this.h * (0.05 + (1 - k) * 0.4);
    this.ring.material.opacity = on ? 1 - k : 0;
  }
}

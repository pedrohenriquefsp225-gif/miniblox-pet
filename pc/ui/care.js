// Camada de cuidados: comida na mão, mordidas, banho com espuma, bolinha, carinho, sujeira e pedidos.
import { draw } from './things.js';
const NEED = { food: 'hamburguer', clean: 'esponja', fun: 'bola', rest: 'sono' };
const BITES = [[84, 22], [70, 62], [34, 30], [30, 74], [60, 40]];

export class CareLayer {
  constructor({ bridge, onScreen, hits, view, visible, box }) {
    Object.assign(this, { bridge, onScreen, hits, view, visible, box });
    this.foam = []; this.bits = []; this.hearts = []; this.drops = [];
    this.bites = 0; this.chew = 0; this.rub = 0; this.love = 0; this.clock = 0; this.last = null; this.rinse = 0;
    this.meal = document.createElement('canvas'); this.meal.width = this.meal.height = 200;
  }

  busy() { const v = this.view(); return !!(v && (v.tool || v.ball || (v.care && this.visible() && (v.care.dirt > 0.3 || v.care.low)))) || this.foam.length + this.bits.length + this.hearts.length + this.drops.length > 0 || this.rinse > 0; }

  event(e) { // vem do programa principal
    const v = this.view(), head = v && this.visible() && this.onScreen('Head');
    if (!head) return;
    if (e === 'washed') { this.rinse = 1.6; }
    if (e === 'fed') this.burst(head, 4);
    if (e === 'love') this.burst(head, 1);
  }
  burst(p, n) { for (let i = 0; i < n; i++) this.hearts.push({ x: p.x + (Math.random() - 0.5) * 60, y: p.y - 20, vx: (Math.random() - 0.5) * 40, t: -i * 0.09, s: 18 + Math.random() * 12 }); }

  local(p) { const v = this.view(), o = v.origin; return { x: p.x - o.x, y: p.y - o.y }; }

  draw(g, dt) {
    const v = this.view();
    if (!v) return;
    this.clock += dt;
    const here = this.visible(), size = v.size, m = this.local(v.mouse), k = size / 230;
    const moved = this.last ? Math.hypot(m.x - this.last.x, m.y - this.last.y) : 0;
    this.last = m;
    const head = here && this.onScreen('Head');

    if (here && v.care) this.dirt(g, v, k);
    if (v.ball) draw(g, 'bola', v.ball.x - v.origin.x, v.ball.y - v.origin.y, v.ball.r * 2, v.ball.spin);

    if (v.tool === 'esponja') this.wash(g, dt, m, moved, k, here);
    else if (v.tool) this.eat(g, dt, m, head, v.tool, k);
    else {
      this.bites = this.chew = 0;
      // Carinho: passar o mouse nele sem clicar.
      if (here && moved > 2 && moved < 120 && v.care && this.hits()) { this.love += moved; if (this.love > 420) { this.love = 0; this.bridge.send('care', { type: 'pet' }); if (head) this.burst(head, 2); } }
    }

    if (this.rinse > 0) this.water(g, dt, k);
    this.particles(g, dt, k);
    if (head && v.care?.low && !v.tool && this.clock % 14 < 5) this.wish(g, head, v.care.low, k, this.clock % 14);
  }

  eat(g, dt, m, head, food, k) {
    const near = head && Math.hypot(m.x - head.x, m.y - head.y) < 62 * k + 14;
    if (near) {
      this.chew += dt;
      if (this.chew > 0.42) {
        this.chew = 0; this.bites++;
        for (let i = 0; i < 9; i++) this.bits.push({ x: m.x, y: m.y, vx: (Math.random() - 0.5) * 220, vy: -60 - Math.random() * 160, t: 0, s: 3 + Math.random() * 4, c: ['#e79a3c', '#ffd45e', '#f0353f', '#7ed957'][i % 4] });
        if (this.bites >= BITES.length) { this.bites = 0; this.bridge.send('care', { type: 'ate' }); return; }
      }
    }
    const c = this.meal.getContext('2d');
    c.clearRect(0, 0, 200, 200); draw(c, food, 100, 100, 170);
    c.globalCompositeOperation = 'destination-out';
    for (const [x, y] of BITES.slice(0, this.bites)) { for (const [a, b] of [[0, 0], [16, 8], [-14, 10]]) { c.beginPath(); c.arc(x * 1.7 + 15 + a, y * 1.7 + 15 + b, 27, 0, 7); c.fill(); } }
    c.globalCompositeOperation = 'source-over';
    const s = 74, wob = near ? Math.sin(this.clock * 30) * 0.08 : Math.sin(this.clock * 3) * 0.06;
    g.save(); g.translate(m.x + 14, m.y + 14); g.rotate(wob); g.drawImage(this.meal, -s / 2, -s / 2, s, s); g.restore();
  }

  wash(g, dt, m, moved, k, here) {
    const on = here && moved > 1.5 && this.hits();
    if (on) {
      this.rub += moved;
      const v = this.view(), feet = { x: v.x - v.origin.x, y: v.y - v.origin.y };
      if (this.foam.length < 70 && Math.random() < 0.7) this.foam.push({ x: m.x - feet.x + (Math.random() - 0.5) * 34 * k, y: m.y - feet.y + (Math.random() - 0.5) * 34 * k, r: (6 + Math.random() * 13) * k, t: 0 });
      if (this.rub > 90) { this.bridge.send('care', { type: 'scrub', n: Math.min(3, this.rub / 90) }); this.rub = 0; }
    }
    this.suds(g);
    draw(g, 'esponja', m.x + 6, m.y + 6, 78, on ? Math.sin(this.clock * 24) * 0.2 : 0.05);
  }
  suds(g) {
    const v = this.view(), fx = v.x - v.origin.x, fy = v.y - v.origin.y;
    for (const b of this.foam) {
      const r = b.r * (1 + Math.sin(this.clock * 3 + b.x) * 0.06);
      g.beginPath(); g.arc(fx + b.x, fy + b.y, r, 0, 7); g.fillStyle = '#ffffffe0'; g.fill(); g.strokeStyle = '#9fd3e8cc'; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); g.arc(fx + b.x - r * 0.3, fy + b.y - r * 0.3, r * 0.22, 0, 7); g.fillStyle = '#ffffff'; g.fill();
    }
  }
  water(g, dt, k) {
    this.rinse -= dt;
    const v = this.view(), fx = v.x - v.origin.x, fy = v.y - v.origin.y;
    for (let i = 0; i < 5; i++) this.drops.push({ x: fx + (Math.random() - 0.5) * 130 * k, y: fy - 300 * k, vy: 500 + Math.random() * 260, t: 0, end: fy });
    this.foam = this.foam.filter(() => Math.random() > dt * 2.4);
    this.suds(g);
    if (this.rinse <= 0) { this.foam = []; for (let i = 0; i < 8; i++) this.bits.push({ x: fx + (Math.random() - 0.5) * 120 * k, y: fy - Math.random() * 230 * k, vx: 0, vy: -20, t: -Math.random() * 0.4, s: 11, star: true }); }
  }

  particles(g, dt, k) {
    g.strokeStyle = '#56c4ee'; g.lineCap = 'round'; g.lineWidth = 3 * k;
    for (const d of this.drops) { d.y += d.vy * dt; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x, d.y + 15 * k); g.stroke(); }
    this.drops = this.drops.filter((d) => d.y < d.end);
    for (const b of this.bits) {
      b.t += dt; if (b.t < 0) continue;
      if (!b.star) b.vy += 900 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; g.globalAlpha = Math.max(0, 1 - b.t / 0.8);
      if (b.star) { g.fillStyle = '#fff'; g.strokeStyle = '#1fb6d6'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? b.s * 0.32 : b.s; g.lineTo(b.x + Math.cos(i * 0.785) * r, b.y + Math.sin(i * 0.785) * r); } g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = b.c; g.fillRect(b.x, b.y, b.s, b.s); }
    }
    this.bits = this.bits.filter((b) => b.t < 0.8);
    for (const h of this.hearts) { h.t += dt; if (h.t < 0) continue; h.x += h.vx * dt; h.y -= 62 * dt; g.globalAlpha = Math.max(0, 1 - h.t / 1.3); draw(g, 'coracao', h.x, h.y, h.s * (0.7 + Math.min(0.3, h.t))); }
    this.hearts = this.hearts.filter((h) => h.t < 1.3);
    g.globalAlpha = 1;
  }

  dirt(g, v, k) {
    const d = v.care.dirt;
    if (d < 0.3) return;
    const spots = [['UpperTorso', -7, -4, 9], ['LowerTorso', 8, 2, 7], ['Head', 9, 5, 6], ['LeftUpperLeg', 0, 4, 6], ['RightUpperLeg', 2, -6, 7], ['LeftLowerArm', 0, 0, 5], ['Torso', 5, 6, 10]];
    g.fillStyle = `rgba(74,48,22,${0.35 + d * 0.4})`;
    for (const [part, dx, dy, r] of spots.slice(0, Math.ceil(d * spots.length))) {
      const p = this.onScreen(part);
      if (p) for (const [a, b, q] of [[0, 0, 1], [5, 3, 0.6], [-4, 4, 0.5]]) { g.beginPath(); g.ellipse(p.x + (dx + a) * k, p.y + (dy + b) * k, r * q * k, r * q * 0.75 * k, 0.5, 0, 7); g.fill(); }
    }
    if (d < 0.6) return;
    const h = this.onScreen('Head'); if (!h) return; // mosquinhas
    for (let i = 0; i < 3; i++) {
      const t = this.clock * (2.6 + i * 0.7) + i * 2, x = h.x + Math.cos(t) * (44 + i * 9) * k, y = h.y - 6 * k + Math.sin(t * 1.7) * 26 * k;
      g.fillStyle = '#ffffffaa'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 2.6, y - 2.4, 3, 1.8, s * (0.5 + Math.sin(this.clock * 60) * 0.4), 0, 7); g.fill(); }
      g.fillStyle = '#17111a'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
    }
  }

  // Balãozinho pedindo o que falta.
  wish(g, head, need, k, t) {
    const a = Math.min(1, t / 0.25, (5 - t) / 0.3), r = 31 * Math.max(0.75, k), side = head.x > innerWidth - 120 ? -1 : 1, x = head.x + side * 62 * k, y = Math.max(r + 6, head.y - 66 * k);
    g.save(); g.globalAlpha = a; g.fillStyle = '#fff'; g.strokeStyle = '#17111a'; g.lineWidth = 3;
    for (const [dx, dy, q] of [[-26, 34, 5], [-36, 46, 3]]) { g.beginPath(); g.arc(x + side * dx * k, y + dy * k, q * k, 0, 7); g.fill(); g.stroke(); }
    g.beginPath(); g.ellipse(x, y, r * 1.12, r, 0, 0, 7); g.fill(); g.stroke();
    draw(g, NEED[need], x, y, r * 1.2, Math.sin(this.clock * 4) * 0.08); g.restore();
  }
}

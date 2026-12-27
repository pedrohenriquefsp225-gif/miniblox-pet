// Tiros na tela: clarão, dardo, marca de vidro trincado e faíscas. Tudo some sozinho.
const LIFE = 5;

export class Effects {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2';
    document.body.appendChild(this.canvas);
    this.g = this.canvas.getContext('2d');
    this.darts = []; this.holes = []; this.sparks = []; this.flashes = [];
    this.clean = true;
    const fit = () => {
      const k = devicePixelRatio;
      this.canvas.width = innerWidth * k; this.canvas.height = innerHeight * k;
      this.canvas.style.width = innerWidth + 'px'; this.canvas.style.height = innerHeight + 'px';
      this.g.setTransform(k, 0, 0, k, 0, 0);
    };
    addEventListener('resize', fit); fit();
  }

  // Mira de luneta passeando até o alvo antes do tiro de sniper.
  scope(p, k, ready) { this.sight = p && { ...p, k, ready }; }

  shoot(from, to, size, sound, sniper) {
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    this.darts.push({ from, to, t: 0, time: sniper ? 0.05 : Math.max(0.05, d / 2600), k: size / 230 * (sniper ? 2 : 1), sniper });
    this.flashes.push({ ...from, t: 0, k: size / 230 * (sniper ? 2 : 1) });
    if (sound) this.pew(sound, sniper);
  }

  pew(volume, sniper) {
    const a = this.audio = this.audio || new AudioContext(), t = a.currentTime, long = sniper ? 0.9 : 0.22;
    // Estouro: ruído que fecha rápido, com um grave por baixo.
    const buffer = a.createBuffer(1, a.sampleRate * long, a.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * (sniper ? 7 : 9));
    const n = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain();
    n.buffer = buffer; f.type = 'lowpass'; f.frequency.setValueAtTime(sniper ? 4200 : 5200, t); f.frequency.exponentialRampToValueAtTime(260, t + long);
    v.gain.value = volume * (sniper ? 0.5 : 0.28);
    n.connect(f).connect(v).connect(a.destination); n.start(t);
    const o = a.createOscillator(), w = a.createGain();
    o.frequency.setValueAtTime(sniper ? 120 : 170, t); o.frequency.exponentialRampToValueAtTime(38, t + long * 0.5);
    w.gain.setValueAtTime(volume * 0.4, t); w.gain.exponentialRampToValueAtTime(0.001, t + long * 0.6);
    o.connect(w).connect(a.destination); o.start(t); o.stop(t + long);
  }

  hit(p, k) {
    // Vidro trincado: raios quase retos ligados por anéis quebrados.
    const n = 13, rays = Array.from({ length: n }, (_, i) => ({ a: ((i + Math.random() * 0.7) / n) * Math.PI * 2, r: (24 + Math.random() * 38) * k }));
    const at = (ray, r) => [Math.cos(ray.a) * r, Math.sin(ray.a) * r];
    const cracks = rays.map((ray) => [at(ray, 5 * k), at({ a: ray.a + (Math.random() - 0.5) * 0.16 }, ray.r * 0.55), at(ray, ray.r)]);
    for (const ring of [13, 23]) rays.forEach((ray, i) => {
      const next = rays[(i + 1) % n], r = (ring + Math.random() * 5) * k;
      if (Math.random() < 0.72 && r < ray.r && r < next.r) cracks.push([at(ray, r), at(next, r * (0.9 + Math.random() * 0.2))]);
    });
    this.holes.push({ ...p, k, cracks, t: 0 });
    if (this.holes.length > 30) this.holes.shift();
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * 6.28, v = (90 + Math.random() * 260) * k;
      this.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, t: 0, s: (2 + Math.random() * 3) * k });
    }
  }

  draw(dt) {
    const busy = !!this.sight + this.darts.length + this.holes.length + this.sparks.length + this.flashes.length;
    if (!busy && this.clean) return;
    const g = this.g;
    g.clearRect(0, 0, innerWidth, innerHeight);
    this.clean = !busy;
    for (const h of this.holes) {
      h.t += dt;
      g.save(); g.translate(h.x, h.y); g.globalAlpha = Math.min(1, (LIFE - h.t) / 1.2);
      for (const [color, w] of [['rgba(10,20,30,.45)', 2.4], ['rgba(240,250,255,.95)', 0.9]]) {
        g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round';
        for (const c of h.cracks) { g.beginPath(); c.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      }
      g.fillStyle = '#111'; g.beginPath(); g.arc(0, 0, 5.5 * h.k, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    }
    if (this.sight) {
      const { x, y, k, ready } = this.sight, R = 34 * Math.max(0.8, k);
      g.save(); g.translate(x, y); g.strokeStyle = ready ? '#ff3b30' : 'rgba(20,24,30,.9)'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
      g.lineWidth = 1; g.beginPath(); g.moveTo(-R, 0); g.lineTo(-6, 0); g.moveTo(6, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, -6); g.moveTo(0, 6); g.lineTo(0, R); g.stroke();
      g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(0, 0, 2.2, 0, 7); g.fill();
      g.restore();
    }
    for (const d of this.darts) {
      d.t += dt;
      const k = Math.min(1, d.t / d.time), a = Math.atan2(d.to.y - d.from.y, d.to.x - d.from.x);
      g.save(); g.translate(d.from.x, d.from.y); g.rotate(a);
      const L = Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y), end = L * k, start = d.sniper ? 0 : Math.max(0, end - 70 * d.k);
      const trail = g.createLinearGradient(start, 0, end + 1, 0); trail.addColorStop(0, 'rgba(255,214,120,0)'); trail.addColorStop(1, 'rgba(255,240,190,.95)');
      g.fillStyle = trail; g.fillRect(start, -1.2 * d.k, end - start, 2.4 * d.k);
      g.restore();
      if (k >= 1) this.hit(d.to, d.k);
    }
    for (const f of this.flashes) {
      f.t += dt;
      g.save(); g.translate(f.x, f.y); g.globalAlpha = Math.max(0, 1 - f.t / 0.08); g.fillStyle = '#fff3b0'; g.beginPath();
      for (let i = 0; i < 12; i++) { const r = (i % 2 ? 7 : 20) * f.k; g.lineTo(Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r); }
      g.fill(); g.restore();
    }
    for (const s of this.sparks) {
      s.t += dt; s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      g.globalAlpha = Math.max(0, 1 - s.t / 0.6); g.fillStyle = '#ffd45e'; g.fillRect(s.x, s.y, s.s, s.s);
    }
    g.globalAlpha = 1;
    this.holes = this.holes.filter((h) => h.t < LIFE);
    this.darts = this.darts.filter((d) => d.t < d.time);
    this.flashes = this.flashes.filter((f) => f.t < 0.08);
    this.sparks = this.sparks.filter((s) => s.t < 0.6);
  }
}

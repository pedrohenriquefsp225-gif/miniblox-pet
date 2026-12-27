// Tiros na tela: clarão, dardo, marca de vidro trincado e faíscas. Tudo some sozinho.
const LIFE = 5;

export class Effects {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2';
    document.body.appendChild(this.canvas);
    this.g = this.canvas.getContext('2d');
    this.darts = []; this.holes = []; this.sparks = []; this.flashes = []; this.pops = []; this.feed = []; this.dead = [];
    this.streak = 0; this.lastKill = -99; this.clock = 0;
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

  shoot(from, to, size, sound, sniper, done) {
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    this.darts.push({ from, to, t: 0, time: sniper ? 0.05 : Math.max(0.05, d / 2600), k: size / 230 * (sniper ? 2 : 1), sniper, done });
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

  damage(p, n) { this.pops.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y - 14, t: 0, life: 0.9, text: '-' + n, size: 19, color: '#fff' }); }

  kill(p, { name, who, head, sniper, volume, icon }) {
    this.streak = this.clock - this.lastKill < 6 ? this.streak + 1 : 1;
    this.lastKill = this.clock;
    const y = Math.max(74, p.y - (icon ? 46 : 20)), x = Math.max(130, Math.min(innerWidth - 130, p.x));
    this.pops.push({ x, y, t: 0, life: 1.9, text: head ? 'HEADSHOT' : 'KILL', sub: name, size: head ? 40 : 36, color: head ? '#ff3478' : '#c6ff3d', big: true });
    const more = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUADRA KILL', 5: 'PENTA KILL' }[this.streak] || (this.streak > 5 ? 'IMPARÁVEL' : '');
    if (more) this.pops = this.pops.filter((o) => !o.streak);
    if (more) this.pops.push({ x: innerWidth / 2, y: innerHeight * 0.24, t: -0.25, life: 2.1, text: more, size: 54, color: '#fff', big: true, streak: true });
    this.dead.push({ ...p, t: 0, k: icon ? 1 : 1.5 });
    this.feed.push({ who: who ? '@' + who : 'Boneco', name, head, sniper, t: 0 });
    if (this.feed.length > 5) this.feed.shift();
    if (volume) this.ding(volume, head);
  }

  ding(volume, head) {
    const a = this.audio = this.audio || new AudioContext();
    (head ? [1320, 1980] : [880]).forEach((f, i) => {
      const o = a.createOscillator(), v = a.createGain(), t = a.currentTime + i * 0.07;
      o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(volume * 0.22, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(v).connect(a.destination); o.start(t); o.stop(t + 0.36);
    });
  }

  skull(g, x, y, r, color = '#fff') {
    g.save(); g.translate(x, y); g.fillStyle = color;
    g.beginPath(); g.arc(0, -r * 0.15, r * 0.85, 0, 7); g.fill(); g.fillRect(-r * 0.45, r * 0.3, r * 0.9, r * 0.6);
    g.fillStyle = '#17111a'; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * r * 0.34, -r * 0.08, r * 0.24, 0, 7); g.fill(); }
    for (const s of [-0.18, 0.12]) g.fillRect(r * s, r * 0.55, r * 0.09, r * 0.35);
    g.restore();
  }

  // Avisos por cima dos tiros: dano, KILL, sequência e a lista no canto.
  signs(g, dt) {
    const font = (n) => `800 ${n}px "Segoe UI Variable Display", "Segoe UI", sans-serif`;
    for (const d of this.dead) {
      d.t += dt;
      const show = Math.min(1, d.t / 0.12), r = 21 * d.k * (1.5 - 0.5 * show);
      g.globalAlpha = show * Math.min(1, (4 - d.t) / 0.6);
      g.fillStyle = '#17111ad9'; g.beginPath(); g.arc(d.x, d.y, r, 0, 7); g.fill();
      g.strokeStyle = '#ff3478'; g.lineWidth = 2.5; g.stroke();
      this.skull(g, d.x, d.y, r * 0.58);
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const p of this.pops) {
      p.t += dt;
      if (p.t < 0) continue;
      const enter = Math.min(1, p.t / 0.13), k = p.big ? 1.7 - 0.7 * enter : 1;
      g.save(); g.globalAlpha = Math.min(enter, Math.max(0, (p.life - p.t) / 0.35)); g.translate(p.x, p.y - (p.big ? 0 : p.t * 46)); g.scale(k, k);
      if (p.streak) g.rotate(-0.03);
      g.font = font(p.size); g.strokeStyle = '#17111a'; g.lineWidth = p.size * 0.24; g.strokeText(p.text, 0, 0); g.fillStyle = p.color; g.fillText(p.text, 0, 0);
      if (p.sub) { g.font = font(16); g.lineWidth = 5; const t = p.sub.length > 26 ? p.sub.slice(0, 25) + '…' : p.sub; g.strokeText(t, 0, p.size * 0.78); g.fillStyle = '#fff'; g.fillText(t, 0, p.size * 0.78); }
      g.restore();
    }
    g.textAlign = 'left';
    this.feed.forEach((f, i) => {
      f.t += dt;
      const name = f.name.length > 24 ? f.name.slice(0, 23) + '…' : f.name;
      g.font = '600 14px "Segoe UI", sans-serif';
      const a = g.measureText(f.who).width, b = g.measureText(name).width, w = a + b + (f.head ? 92 : 68), x = innerWidth - 16 - w * Math.min(1, f.t / 0.15), y = 20 + i * 38;
      g.globalAlpha = Math.min(1, (6 - f.t) / 0.5);
      g.fillStyle = '#17111ae6'; g.beginPath(); g.roundRect(x, y, w, 32, 8); g.fill();
      if (f.head) { g.strokeStyle = '#ff3478'; g.lineWidth = 1.5; g.stroke(); }
      g.fillStyle = '#c6ff3d'; g.fillText(f.who, x + 12, y + 17);
      const gx = x + 20 + a; g.fillStyle = '#fff'; // arma
      g.fillRect(gx, y + 12, f.sniper ? 26 : 18, 4); g.fillRect(gx, y + 12, 6, 10); if (f.sniper) g.fillRect(gx + 8, y + 8, 9, 3);
      if (f.head) this.skull(g, gx + 38, y + 17, 8, '#ff3478');
      g.fillStyle = '#fff'; g.fillText(name, x + w - b - 12, y + 17);
    });
    g.globalAlpha = 1;
    this.dead = this.dead.filter((d) => d.t < 4);
    this.pops = this.pops.filter((p) => p.t < p.life);
    this.feed = this.feed.filter((f) => f.t < 6);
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
    this.clock += dt;
    const busy = !!this.sight + !!this.layer?.busy() + this.pops.length + this.feed.length + this.dead.length + this.darts.length + this.holes.length + this.sparks.length + this.flashes.length;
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
      if (k >= 1) { this.hit(d.to, d.k); d.done?.(); }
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
    this.layer?.draw(g, dt);
    this.signs(g, dt);
    this.holes = this.holes.filter((h) => h.t < LIFE);
    this.darts = this.darts.filter((d) => d.t < d.time);
    this.flashes = this.flashes.filter((f) => f.t < 0.08);
    this.sparks = this.sparks.filter((s) => s.t < 0.6);
  }
}

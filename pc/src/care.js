// Necessidades do boneco, no estilo bichinho virtual. De 0 (péssimo) a 100 (ótimo). Ele nunca morre.
const LOSS = { food: 20, clean: 12, fun: 26, rest: 9 }; // quanto cai por hora com o programa aberto
const FOODS = { maca: { food: 18 }, hamburguer: { food: 38 }, pizza: { food: 30 }, suco: { food: 12, rest: 6 }, sorvete: { food: 14, fun: 10 }, bolo: { food: 22, fun: 8 } };
const clamp = (v) => Math.max(0, Math.min(100, v));

class Care {
  constructor(saved, now = Date.now()) {
    this.v = { food: 80, clean: 85, fun: 70, rest: 85 };
    for (const k in this.v) if (Number.isFinite(saved?.[k])) this.v[k] = clamp(saved[k]);
    // Com o programa fechado cai bem devagar, e nunca abaixo de 20 por isso.
    const hours = saved?.at ? Math.max(0, Math.min(72, (now - saved.at) / 3600e3)) : 0;
    for (const k in this.v) { const low = Math.min(this.v[k], 20); this.v[k] = Math.max(low, k === 'rest' ? this.v[k] + hours * 20 : this.v[k] - LOSS[k] * hours * 0.2); this.v[k] = clamp(this.v[k]); }
  }
  save(now = Date.now()) { return { ...Object.fromEntries(Object.entries(this.v).map(([k, v]) => [k, Math.round(v * 10) / 10])), at: now }; }
  add(changes) { for (const k in changes) if (k in this.v) this.v[k] = clamp(this.v[k] + changes[k]); }
  tick(dt, state) {
    const h = dt / 3600;
    for (const k in LOSS) this.v[k] = clamp(this.v[k] - LOSS[k] * h * (k === 'clean' && /^(run|chase|climb)/.test(state) ? 2 : 1));
    if (state === 'sleep') this.add({ rest: 760 * h });
    if (/^(emote|anim:|dance)/.test(state)) this.add({ fun: 130 * h, rest: -14 * h });
  }
  feed(name) { const f = FOODS[name]; if (!f || this.full()) return false; this.add(f); return true; }
  full() { return this.v.food > 96; }
  // A necessidade mais urgente, ou null.
  low(limit = 30) {
    const [k, v] = Object.entries(this.v).sort((a, b) => a[1] - b[1])[0];
    return v < limit ? k : null;
  }
}
module.exports = { Care, FOODS };

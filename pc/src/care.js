// Necessidades do boneco, no estilo bichinho virtual. De 0 (péssimo) a 100 (ótimo). Ele nunca morre.
const LOSS = { food: 20, clean: 12, fun: 26, rest: 9 }; // quanto cai por hora com o programa aberto
const FOODS = { maca: { food: 18 }, hamburguer: { food: 38 }, pizza: { food: 30 }, suco: { food: 12, rest: 6 }, sorvete: { food: 14, fun: 10 }, bolo: { food: 22, fun: 8 } };
const clamp = (v) => Math.max(0, Math.min(100, v));

class Care {
  constructor(saved, now = Date.now()) {
    this.v = { food: 80, clean: 85, fun: 70, rest: 85 };
    this.s = { food: 0, clean: 0, fun: 0, rest: 0 }; // hora do último cuidado de cada tipo, para juntar PC e celular
    for (const k in this.s) if (Number.isFinite(saved?.s?.[k])) this.s[k] = saved.s[k];
    for (const k in this.v) if (Number.isFinite(saved?.[k])) this.v[k] = clamp(saved[k]);
    // Com o programa fechado cai bem devagar, e nunca abaixo de 20 por isso.
    const hours = saved?.at ? Math.max(0, Math.min(72, (now - saved.at) / 3600e3)) : 0;
    for (const k in this.v) { const low = Math.min(this.v[k], 20); this.v[k] = Math.max(low, k === 'rest' ? this.v[k] + hours * 20 : this.v[k] - LOSS[k] * hours * 0.2); this.v[k] = clamp(this.v[k]); }
  }
  save(now = Date.now()) { return { ...Object.fromEntries(Object.entries(this.v).map(([k, v]) => [k, Math.round(v * 10) / 10])), s: { ...this.s }, at: now }; }
  add(changes) { for (const k in changes) if (k in this.v) { if (changes[k] > 0 && this.v[k] < 100) this.s[k] = Date.now(); this.v[k] = clamp(this.v[k] + changes[k]); } }
  // Junta com o que veio do outro aparelho: em cada barra vale o cuidado mais recente. Devolve o que melhorou.
  merge(other, now = Date.now()) {
    const changed = [], hours = Math.max(0, Math.min(72, (now - other.at) / 3600e3));
    for (const k in this.v) {
      const at = Math.min(+other.s?.[k] || 0, now), v = Number(other[k]);
      if (other[k] === null || !Number.isFinite(v)) continue;
      const then = clamp(v), aged = Math.max(Math.min(then, 20), then - LOSS[k] * hours * 0.2);
      if (at > this.s[k]) { if (aged > this.v[k] + 1) changed.push(k); this.v[k] = aged; this.s[k] = at; } else if (at === this.s[k]) this.v[k] = Math.min(this.v[k], aged);
    }
    return changed;
  }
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

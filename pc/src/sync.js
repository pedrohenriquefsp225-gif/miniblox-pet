// O mesmo boneco no PC e no celular. Os dois guardam o mesmo código; dele saem a chave e o endereço.
// O ntfy (https://ntfy.sh) só repassa a mensagem, que vai criptografada. Ela leva as barras e o último cuidado, mais nada.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', SIZE = 12;
const clean = (code) => String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const valid = (code) => { const c = clean(code); return c.length === SIZE && [...c].every((l) => LETTERS.includes(l)); };
const pretty = (code) => clean(code).replace(/(.{4})(?=.)/g, '$1-');
function newCode() {
  let out = '';
  while (out.length < SIZE) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && out.length < SIZE) out += LETTERS[b % 31];
  return pretty(out);
}
const pack = (bytes) => btoa(String.fromCharCode(...bytes)), unpack = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function keys(code) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clean(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 200000, salt: new TextEncoder().encode('MiniBlox Pet, PC e celular') }, base, 384));
  return { topic: 'mbp' + [...bits.slice(32)].map((b) => b.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
async function seal(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data))));
  return pack(new Uint8Array([...iv, ...body]));
}
async function unseal(key, text) {
  const all = unpack(text);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
}

const QUICK = 1500, SLOW = 150000, STORE = 10 * 60000, DAILY = 100; // o ntfy aceita 250 mensagens por dia de cada casa

class Sync {
  // state(): o que mandar. merge(dados): o que chegou. did(o quê, de onde): cuidado feito agora no outro. status(texto)
  // open(topico, busca, sinal): Response com as linhas. post(topico, texto, atraso): envia.
  constructor({ device, state, merge, did = () => {}, status = () => {}, open, post }) {
    this.text = '';
    Object.assign(this, { device, state, merge, did, status: (t) => { this.text = t; status(t); }, open, post });
    this.id = pack(crypto.getRandomValues(new Uint8Array(6))); this.known = {}; this.code = ''; this.turn = 0; this.sent = []; this.stored = 0; this.lastSlow = 0; this.other = 0; this.mine = 0;
  }

  async start(code) {
    code = valid(code) ? clean(code) : '';
    if (code === this.code) return;
    this.stop();
    if (!code) return;
    this.code = code;
    const turn = ++this.turn;
    this.status('ligando');
    const k = await keys(code);
    if (turn !== this.turn) return;
    this.keys = k;
    for (let fails = 0; turn === this.turn;) {
      try { await this.listen(turn, () => { fails = 0; }); } catch (err) { if (turn === this.turn) this.status('sem conexão'); this.error = err; }
      if (turn !== this.turn) return;
      await new Promise((r) => { this.wake = r; this.waiting = setTimeout(r, Math.min(120000, 3000 * 2 ** fails++)); });
    }
  }
  stop() {
    this.turn++; this.code = ''; this.keys = null; this.known = {}; this.stored = 0; this.what = null; this.other = this.mine = 0;
    clearTimeout(this.timer); clearTimeout(this.waiting); clearTimeout(this.silence); clearTimeout(this.saving); this.timer = this.saving = null;
    this.abort?.abort(); this.wake?.();
    this.status('');
  }
  retry() { this.wake?.(); }

  async listen(turn, fine) {
    this.abort = new AbortController();
    const { signal } = this.abort, { topic } = this.keys, alive = () => { clearTimeout(this.silence); this.silence = setTimeout(() => this.abort.abort(), 150000); };
    alive();
    // Primeiro ouve ao vivo, depois busca o que passou: assim nada se perde no meio.
    const live = await this.open(topic, 'json', signal);
    if (!live.ok) throw new Error('ntfy ' + live.status);
    const old = await this.open(topic, 'json?poll=1&since=all&sched=1', signal);
    if (!old.ok) throw new Error('ntfy ' + old.status);
    for (const line of (await old.text()).split('\n')) await this.read(line, false);
    if (turn !== this.turn) return;
    fine();
    this.status('ligado');
    this.catchUp();
    const reader = live.body.getReader(), text = new TextDecoder();
    for (let rest = ''; ;) {
      const { done, value } = await reader.read();
      if (done || turn !== this.turn) return;
      alive();
      const lines = (rest + text.decode(value, { stream: true })).split('\n');
      rest = lines.pop();
      for (const line of lines) await this.read(line, true);
    }
  }

  async read(line, live) {
    let data;
    try { const m = JSON.parse(line); if (m.event !== 'message' || !this.keys) return; data = await unseal(this.keys.key, m.message); } catch { return; } // não é nosso
    if (!data || typeof data !== 'object' || !(data.at <= Date.now() + 300000)) return;
    for (const k in data.s) this.known[k] = Math.max(this.known[k] || 0, +data.s[k] || 0);
    if (data.id === this.id) { this.mine = Math.max(this.mine, data.at); return; }
    if (data.device === this.device) this.mine = Math.max(this.mine, data.at);
    else { this.other = Math.max(this.other, data.at); this.status('ligado'); }
    const better = this.merge(data);
    if (live && data.what && Date.now() - data.at < 60000) this.did(String(data.what), String(data.device), better);
  }

  // Cuidou sem internet, ou o outro ainda não sabe deste aparelho: manda agora.
  catchUp() { const s = this.state().s; if (Date.now() - this.mine > 10 * 60000 || Object.keys(s).some((k) => s[k] > (this.known[k] || 0))) this.push(null, true); }

  // what: 'pizza', 'banho', 'bola'... ou null para o que muda aos poucos (dança, sono, carinho).
  push(what, soon = !!what) {
    if (!this.keys) return;
    if (what) this.what = what;
    if (!soon && this.timer) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, soon ? QUICK : Math.max(QUICK, this.lastSlow + SLOW - Date.now()));
  }
  // Mudou aos poucos desde a última vez?
  drift() { const s = this.state().s; if (this.keys && Object.keys(s).some((k) => s[k] > (this.known[k] || 0))) this.push(null); }

  // Cópia que fica guardada por até 3 dias, para o aparelho que está desligado agora.
  async keep() {
    clearTimeout(this.saving); this.saving = null;
    if (!this.keys || this.sent.length >= DAILY + 20) return;
    const { topic, key } = this.keys;
    this.stored = Date.now(); this.sent.push(this.stored);
    try { await this.post(topic, await seal(key, { ...this.state(), id: this.id, device: this.device }), '71h'); } catch (err) { this.error = err; }
  }
  // Fechando: manda o que falta.
  async leave() { if (!this.keys) return; if (this.timer) { clearTimeout(this.timer); this.timer = null; await this.flush(); } if (this.saving) await this.keep(); }

  async flush() {
    if (!this.keys) return;
    const now = Date.now(), { topic, key } = this.keys;
    this.sent = this.sent.filter((t) => now - t < 24 * 3600e3);
    if (this.sent.length >= DAILY) return;
    const data = { ...this.state(), id: this.id, device: this.device, what: this.what || undefined }, body = await seal(key, data);
    this.what = null; this.lastSlow = now;
    try {
      this.sent.push(now);
      await this.post(topic, body, '');
      for (const k in data.s) this.known[k] = Math.max(this.known[k] || 0, data.s[k]);
      if (!this.saving) this.saving = setTimeout(() => this.keep(), Math.max(60000, this.stored + STORE - now));
      this.status('ligado');
    } catch (err) { this.error = err; this.status('sem conexão'); clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 30000); }
  }
}

// "Ele comeu pizza no celular."
const ATE = { hamburguer: 'comeu hambúrguer', pizza: 'comeu pizza', maca: 'comeu maçã', bolo: 'comeu bolo', sorvete: 'tomou sorvete', suco: 'tomou suco', banho: 'tomou banho', bola: 'jogou bolinha' };
const phrase = (what, device) => (Object.hasOwn(ATE, what) ? `Ele ${ATE[what]} no ${device === 'PC' ? 'PC' : 'celular'}` : '');
function ago(at, now = Date.now()) {
  const m = Math.round((now - at) / 60000);
  return m < 1 ? 'agora mesmo' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`;
}
// O que mostrar embaixo do código.
function note(status, other, device) {
  const them = device === 'PC' ? 'celular' : 'PC';
  if (status === 'ligado') return other ? `Ligados. Último sinal do ${them}: ${ago(other)}.` : `Pronto deste lado. Falta colocar este código no ${them}.`;
  return status === 'ligando' ? 'Ligando...' : status ? 'Sem conexão agora. Ele tenta de novo sozinho.' : '';
}

module.exports = { phrase, note, Sync, newCode, valid, pretty, clean, keys, seal, unseal };

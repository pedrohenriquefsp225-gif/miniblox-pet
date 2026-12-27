// "Cérebro" do boneco: decide o que fazer e onde ele está, em coordenadas de todas as telas.
// x,y = posição dos pés (y cresce para baixo). dir=+1 dá a volta: chão→direita→teto→esquerda.
const SURFACES = ['floor', 'right', 'ceil', 'left'];
const ANGLE = { floor: 0, right: Math.PI / 2, ceil: Math.PI, left: -Math.PI / 2, air: 0 };
const GRAVITY = 2200;
const REST = 6;        // descanso antes de caçar de novo
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Brain {
  constructor(areas, random = Math.random) {
    this.random = random;
    this.areas = areas;
    this.scale = 1;
    this.follow = false;
    this.calm = false;
    this.emotes = 0;     // quantos emotes da conta foram baixados
    this.dances = [];    // ids das danças do arquivo do usuário
    this.catching = true; // na caça, agarra o mouse de verdade
    this.holding = false;
    this.holdSeconds = 10;
    this.tired = 0;
    // De 0 a 10: quanto ele gosta de cada coisa quando está por conta própria.
    this.freq = { walk: 6, run: 2, climb: 4, dance: 6, sit: 4, sleep: 2, shoot: 2, react: 4 };
    this.useMood = true;
    this.joy = 0.4;      // sobe quando brincam com ele, cai com o tempo
    this.music = false;  // está tocando música no computador
    this.needs = null;   // fome, banho, diversão e sono (0 a 100), quando ligados
    this.tool = null;    // comida ou esponja na mão da pessoa
    this.ball = null;    // bolinha na tela
    this.queue = null;   // danças em sequência
    this.ledges = [];    // telas que têm barra de tarefas embaixo
    this.studs = 6;      // altura do avatar em studs, a medida do Roblox
    const a = areas[0];
    Object.assign(this, { area: 0, surface: 'floor', x: a.x + a.width / 2, y: a.y + a.height,
      dir: 1, state: 'idle', t: 0, left: 2, vx: 0, vy: 0, climbing: false, blend: null, cursor: null, trail: [] });
  }

  get size() { return 230 * this.scale; }
  get margin() { return this.size * 0.3; }
  get A() { return this.areas[this.area] || this.areas[0]; }

  // Telas liberadas mudaram (monitor novo, jogo em tela cheia, escolha no painel).
  setAreas(areas, ledges = []) {
    const old = this.A;
    this.areas = areas;
    this.ledges = ledges;
    const same = areas.findIndex((a) => a.x === old.x && a.y === old.y && a.width === old.width && a.height === old.height);
    if (same >= 0) { this.area = same; return; }
    if (this.holding) this.letGo();
    this.area = 0;
    this.blend = null;
    this.climbing = false;
    const a = areas[0]; // cai do alto na tela nova
    this.surface = 'air';
    this.x = a.x + a.width * (0.25 + this.random() * 0.5);
    this.y = a.y + this.size;
    this.vx = this.vy = 0;
    this.set('fall', 99);
  }

  mood(hour = new Date().getHours()) {
    if (this.needs) for (const [k, name] of [['food', 'fome'], ['rest', 'cansado'], ['clean', 'sujo'], ['fun', 'sozinho']]) if (this.needs[k] < 20) return name;
    if (!this.useMood) return 'calmo';
    if (this.joy > 0.7) return 'animado';
    if (hour < 6 || hour >= 23) return 'sonolento';
    return this.joy < 0.12 ? 'entediado' : 'calmo';
  }

  please(amount) { this.joy = clamp(this.joy + amount, 0, 1); }

  set(state, seconds) {
    this.state = state;
    this.t = 0;
    this.left = seconds ?? { walk: 7, run: 4, idle: 3, wave: 2.5, cheer: 3, laugh: 3, jump: 0.9, chair: 12, ledge: 12, sleep: 20 }[state] ?? 8;
  }

  // Ações pedidas pelo menu.
  command(name) {
    this.please(0.08);
    if (!/^(emote|anim:|dance)/.test(name) && name !== 'come') this.queue = null;
    if (name === 'dance') name = this.randomDance();
    if (name === 'letgo') return this.letGo();
    if (name === 'ledge' && !this.ledges[this.area]) name = 'chair';
    this.climbing = false;
    if (this.holding) this.letGo();
    if (name === 'catch') { this.tired = 0; this.hunting = 25; return; }
    this.hunting = 0;
    if (name === 'climb') {
      this.climbing = true;
      if (this.surface === 'floor') this.dir = this.x > this.A.x + this.A.width / 2 ? 1 : -1;
      return this.set('walk', 60);
    }
    if (name === 'come' && this.cursor) {
      this.area = this.nearest(this.cursor.x, this.cursor.y);
      this.x = this.cursor.x;
      this.y = this.cursor.y + this.size / 2;
      return this.fall(0, 0);
    }
    if (name === 'fall') return this.surface === 'floor' ? this.set('idle') : this.fall();
    if (['chair', 'ledge', 'sleep', 'jump', 'run', 'walk', 'shoot'].includes(name) && this.surface !== 'floor' && name !== 'walk' && name !== 'run') {
      return this.fall();
    }
    if (this.surface === 'air') return;
    this.set(name, { walk: 20, run: 10, jump: 0.9, wave: 3, sleep: 60, shoot: 12 }[name] ?? 30);
  }

  // Toca uma lista de danças, uma atrás da outra.
  playList(list, seconds) {
    this.queue = list.length ? { list, seconds, at: -1 } : null;
    if (this.queue) this.next();
  }

  next() {
    const q = this.queue;
    if (!q) return this.choose();
    q.at = (q.at + 1) % q.list.length;
    if (this.surface === 'air') { this.set('fall', 99); return; }
    this.set(q.list[q.at], q.seconds);
  }

  choose() {
    const r = this.random;
    this.climbing = false;
    if (this.queue) return this.next();
    if (this.state === 'sleep' && this.needs && this.needs.rest < 92) return this.set('sleep', 30); // só acorda descansado
    if (this.music && this.surface === 'floor') return this.set(this.randomDance(), 10);
    const mood = this.mood(), f = this.freq;
    const boost = { sonolento: { sleep: 6, sit: 2, dance: 0.3, run: 0.2, shoot: 0.3 }, animado: { dance: 1.8, run: 2, climb: 1.4, react: 1.5, sleep: 0.1 },
      fome: { sit: 2.5, dance: 0.2, run: 0.2, climb: 0.3, shoot: 0.4 }, cansado: { sleep: 14, sit: 2, dance: 0.1, run: 0.1, climb: 0.1, shoot: 0.2 }, sujo: { dance: 0.6 }, sozinho: { sit: 2, react: 2, idle: 2 },
      entediado: { sit: 2, sleep: 1.5, idle: 2 } }[mood] || {};
    const weights = { ...f, idle: 3 };
    if (this.calm) weights.climb = weights.shoot = 0;
    let total = 0;
    for (const k in weights) total += (weights[k] *= boost[k] ?? 1);
    let n = r() * total, s = 'idle';
    for (const k in weights) { n -= weights[k]; if (n < 0) { s = k; break; } }

    if (this.surface !== 'floor') { // na parede ou no teto só algumas coisas fazem sentido
      if (s === 'dance') return this.set(this.randomDance(), 5);
      if (s === 'react') return this.set('wave', 3);
      return r() < 0.2 ? this.fall() : this.set('walk', 6);
    }
    if (s === 'dance') return this.set(this.randomDance(), 9);
    if (s === 'sit') return this.set(this.seat());
    if (s === 'react') return this.set(['wave', 'cheer', 'laugh', 'jump'][Math.floor(r() * 4)]);
    if (s === 'climb') { this.command('climb'); this.please(-0.08); return; }
    if (s === 'shoot') return this.set(s, 7);
    if (s === 'walk' || s === 'run') this.dir = r() < 0.5 ? -1 : 1;
    this.set(s);
  }

  // Cadeira ou beirada da barra de tarefas.
  seat() { return this.ledges[this.area] && this.random() < 0.5 ? 'ledge' : 'chair'; }

  // Primeiro os emotes equipados na conta, depois as danças do arquivo e, sem nenhum, as do Roblox.
  randomDance() {
    const n = this.random();
    if (this.emotes && (n < 0.6 || !this.dances.length)) return 'emote' + Math.floor(this.random() * this.emotes);
    if (this.dances.length) return 'anim:' + this.dances[Math.floor(this.random() * this.dances.length)];
    return 'dance' + (1 + Math.floor(this.random() * 4));
  }

  startBlend(duration, arc = 0) {
    this.blend = { from: this.view(), t: 0, duration, arc };
  }

  fall(vx = 0, vy = 0) {
    if (this.surface !== 'air') {
      // Reposiciona os pés para o corpo não "pular" ao desvirar.
      const before = this.view();
      if (this.surface === 'ceil') this.y += this.size;
      if (this.surface === 'right') { this.x -= this.size / 2; this.y += this.size / 2; }
      if (this.surface === 'left') { this.x += this.size / 2; this.y += this.size / 2; }
      this.blend = before.angle ? { from: before, t: 0, duration: 0.25, arc: 0 } : null;
    }
    this.surface = 'air';
    this.climbing = false;
    this.vx = vx;
    this.vy = vy;
    this.set('fall', 99);
  }

  grab() {
    if (this.holding) return this.letGo(); // clicar nele solta o mouse
    if (!this.cursor || this.state === 'held') return;
    const v = this.view();
    const upright = this.surface === 'floor' || this.surface === 'air';
    this.hold = upright ? { dx: v.x - this.cursor.x, dy: v.y - this.cursor.y } : { dx: 0, dy: this.size / 2 };
    this.trail = [];
    this.moved = false;
    this.start = { ...this.cursor };
    this.set('held', 1e9);
  }

  release() {
    if (this.state !== 'held') return;
    if (!this.moved) { // foi só um clique: mostra a barrinha
      if (this.surface === 'air') return this.fall();
      this.clicked = true;
      this.queue = null;
      return this.set('idle', 7);
    }
    this.please(0.12);
    const first = this.trail[0];
    const last = this.trail[this.trail.length - 1];
    const dt = first && last ? last.time - first.time : 0;
    const vx = dt > 0.01 ? clamp((last.x - first.x) / dt, -1800, 1800) : 0;
    const vy = dt > 0.01 ? clamp((last.y - first.y) / dt, -1800, 1800) : 0;
    this.fall(vx, vy);
  }

  contains(a, x, y) {
    return x >= a.x && x <= a.x + a.width && y >= a.y && y <= a.y + a.height;
  }

  nearest(x, y) {
    let best = 0, dist = Infinity;
    this.areas.forEach((a, i) => {
      const d = Math.hypot(x - clamp(x, a.x, a.x + a.width), y - clamp(y, a.y, a.y + a.height));
      if (d < dist) { dist = d; best = i; }
    });
    return best;
  }

  // Existe outra tela encostada deste lado? side = +1 direita, -1 esquerda.
  neighbor(side) {
    const a = this.A;
    const edge = side > 0 ? a.x + a.width : a.x;
    const i = this.areas.findIndex((b, n) => n !== this.area
      && Math.abs((side > 0 ? b.x : b.x + b.width) - edge) < 80
      && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > this.size * 0.5);
    return i < 0 ? null : i;
  }

  crossTo(index, side, surface) {
    this.startBlend(0.7, this.size * (surface === 'floor' ? 0.7 : -0.5));
    this.area = index;
    const b = this.A;
    this.x = side > 0 ? b.x + this.margin + 5 : b.x + b.width - this.margin - 5;
    this.y = surface === 'floor' ? b.y + b.height : b.y;
  }

  speed() {
    // Mesmas velocidades do jogo: 16 studs por segundo correndo.
    return this.size / this.studs * (this.state === 'run' || this.state === 'chase' ? 16 : 7);
  }

  // Andar sobre a borda atual; vira no canto.
  move(dt) {
    const a = this.A, m = this.margin, step = this.speed() * dt;
    const horizontal = this.surface === 'floor' || this.surface === 'ceil';
    if (horizontal) {
      const side = this.surface === 'floor' ? this.dir : -this.dir;
      this.x += side * step;
      const past = side > 0 ? this.x > a.x + a.width - m : this.x < a.x + m;
      if (!past) return;
      const next = this.neighbor(side);
      if (next !== null) return this.crossTo(next, side, this.surface);
      this.x = side > 0 ? a.x + a.width - m : a.x + m;
      const wantsUp = this.climbing || this.surface === 'ceil' || (!this.calm && this.state !== 'chase' && this.random() < 0.35);
      if (!wantsUp) { this.dir *= -1; return; }
      this.turnCorner(side);
    } else {
      const up = this.surface === 'right' ? this.dir : -this.dir; // +1 subindo
      this.y -= up * step;
      const past = up > 0 ? this.y < a.y + m : this.y > a.y + a.height - m;
      if (past) this.turnCorner();
    }
  }

  turnCorner() {
    const a = this.A, m = this.margin;
    this.startBlend(0.35);
    const i = SURFACES.indexOf(this.surface);
    this.surface = SURFACES[(i + this.dir + 4) % 4];
    const d = this.dir;
    if (this.surface === 'floor') { this.y = a.y + a.height; this.x = d > 0 ? a.x + m : a.x + a.width - m; this.climbing = false; }
    if (this.surface === 'ceil') { this.y = a.y; this.x = d > 0 ? a.x + a.width - m : a.x + m; this.left = Math.max(this.left, 6); }
    if (this.surface === 'right') { this.x = a.x + a.width; this.y = d > 0 ? a.y + a.height - m : a.y + m; }
    if (this.surface === 'left') { this.x = a.x; this.y = d > 0 ? a.y + m : a.y + a.height - m; }
  }

  // Centro do corpo, qualquer que seja a borda em que ele esteja.
  body() {
    const h = this.size / 2;
    const off = { floor: [0, -h], air: [0, -h], ceil: [0, h], right: [-h, 0], left: [h, 0] }[this.surface];
    return { x: this.x + off[0], y: this.y + off[1] };
  }

  // Salto certeiro até um ponto, já descontando a gravidade.
  leap(x, y) {
    const from = this.body();
    const time = clamp(Math.hypot(x - from.x, y - from.y) / 1100, 0.32, 1);
    this.fall();
    const now = this.body();
    this.vx = (x - now.x) / time;
    this.vy = (y - now.y) / time - GRAVITY * time / 2;
    this.dir = this.vx >= 0 ? 1 : -1;
    this.set('leap', 99);
  }

  // Caça o mouse por chão, paredes e teto.
  chase() {
    const c = this.cursor;
    if (!c || (this.blend && this.blend.arc)) return;
    const a = this.A, size = this.size, b = this.body();
    if (Math.hypot(c.x - b.x, c.y - b.y) < size * 0.62) return this.catchCursor();
    if (this.chasing > 15) { this.chasing = 0; return this.leap(c.x, c.y); } // cansou de rodear: pula de onde estiver
    const run = (dir) => { this.dir = dir; if (this.state !== 'chase') this.set('chase', 1e9); };
    const target = this.nearest(c.x, c.y);

    if (target !== this.area) { // o mouse está em outra tela
      const side = c.x > a.x + a.width / 2 ? 1 : -1;
      if (this.surface === 'ceil' && this.neighbor(side) !== null) return run(-side);
      if (this.surface !== 'floor') return this.fall();
      if (this.neighbor(side) === null) return this.leap(c.x, c.y);
      return run(side);
    }

    const height = a.y + a.height - c.y; // altura do mouse em relação ao chão
    const nearTop = c.y - a.y < size * 1.3;
    if (this.surface === 'floor') {
      if (height < size * 2.2) {
        if (Math.abs(c.x - this.x) < size * 0.5) return this.leap(c.x, c.y);
        return run(c.x > this.x ? 1 : -1);
      }
      // Mouse no alto: vai para a parede livre mais perto dele e sobe.
      const sides = [-1, 1].filter((q) => this.neighbor(q) === null);
      if (!sides.length) return Math.abs(c.x - this.x) < size ? this.leap(c.x, c.y) : run(c.x > this.x ? 1 : -1);
      const cost = (q) => { const wall = q > 0 ? a.x + a.width : a.x; return Math.abs(wall - this.x) + Math.abs(wall - c.x); };
      const side = sides.sort((p, q) => cost(p) - cost(q))[0];
      this.climbing = true;
      return run(side);
    }
    if (this.surface === 'ceil') {
      if (nearTop && Math.abs(c.x - this.x) > size * 0.5) return run(c.x > this.x ? -1 : 1);
      return this.leap(c.x, c.y);
    }
    // Na parede: sobe até a altura do mouse e se joga; se ele está no alto e longe, segue pelo teto.
    const up = this.surface === 'right' ? 1 : -1;
    if (nearTop && Math.abs(c.x - this.x) > size * 1.5) return run(up);
    if (this.y - c.y > size * 0.35) return run(up);
    return this.leap(c.x, c.y);
  }

  catchCursor() {
    if (!this.catching) { // só encosta e comemora
      this.tired = REST;
      return this.surface === 'air' ? this.fall(this.vx, this.vy) : this.set('cheer', 2.5);
    }
    this.holding = true;
    this.please(0.25);
    this.holdTime = 0;
    this.shaken = 0;
    this.last = null;
    this.climbing = false;
    if (this.surface !== 'air') this.set('hold', 1e9);
    else this.state = 'hold';
  }

  letGo() {
    if (!this.holding) return;
    this.holding = false;
    this.hunting = 0;
    this.tired = REST;
    if (this.surface === 'air') this.fall(this.vx, this.vy);
    else this.set(this.surface === 'floor' ? 'laugh' : 'idle', 2.5);
  }

  // Onde fica a mão que segura o mouse (levemente balançando).
  hand() {
    const s = this.size, sway = Math.sin(this.holdTime * 3) * 0.05;
    const ahead = (0.42 + sway) * s * this.dir, up = (0.82 + sway) * s;
    return { floor: { x: this.x + ahead, y: this.y - up }, air: { x: this.x + ahead, y: this.y - up },
      ceil: { x: this.x - ahead, y: this.y + up }, right: { x: this.x - up, y: this.y - ahead }, left: { x: this.x + up, y: this.y + ahead } }[this.surface];
  }

  // Devolve onde o mouse deve ficar, ou null se está livre.
  carry(dt) {
    if (!this.holding) return null;
    this.holdTime += dt;
    // Sacudir bastante o mouse faz ele soltar antes.
    if (this.last) this.shaken += Math.hypot(this.cursor.x - this.last.x, this.cursor.y - this.last.y);
    if (this.holdTime > this.holdSeconds || this.shaken > 6000) { this.letGo(); return null; }
    this.last = this.hand();
    return this.last;
  }

  step(dt) {
    this.t += dt;
    this.joy = Math.max(0, this.joy - dt / 900);
    if (this.blend && (this.blend.t += dt) >= this.blend.duration) this.blend = null;

    if (this.state === 'held') {
      const c = this.cursor;
      if (!this.moved) {
        if (Math.hypot(c.x - this.start.x, c.y - this.start.y) < 5) return;
        this.moved = true;
        this.surface = 'air';
        this.blend = null;
        this.climbing = false;
      }
      this.x = c.x + this.hold.dx;
      this.y = c.y + this.hold.dy;
      this.area = this.nearest(c.x, c.y);
      this.trail.push({ x: c.x, y: c.y, time: this.t });
      if (this.trail.length > 6) this.trail.shift();
      return;
    }

    if (this.ball) this.bounce(dt);
    this.tired = Math.max(0, this.tired - dt);
    this.hunting = Math.max(0, (this.hunting || 0) - dt);
    if (this.surface === 'air') {
      if (this.state === 'leap') {
        const b = this.body();
        if (Math.hypot(this.cursor.x - b.x, this.cursor.y - b.y) < this.size * 0.62) this.catchCursor();
      }
      return this.physics(dt);
    }
    if (this.holding) return;
    if (this.tool) return this.attend(dt);
    if (this.ball && !this.queue && this.state !== 'sleep') return this.play(dt);

    this.left -= dt;
    const hunt = (this.follow || this.hunting > 0) && !this.tired;
    this.chasing = hunt ? (this.chasing || 0) + dt : 0;
    if (hunt && !(this.state === 'idle' && this.t < 0.35)) this.chase();
    else if (this.state === 'chase') this.set('idle', 1);
    if (this.surface === 'air' || this.holding) return;
    const moving = ['walk', 'run', 'chase'].includes(this.state);
    if (moving && !(this.blend && this.blend.arc)) this.move(dt);
    if (this.left <= 0) this.choose();
  }

  // Vai pelo chão até um ponto, sem escalar. Devolve true quando chegou.
  goTo(x, dt, near) {
    if (this.surface !== 'floor') { this.fall(); return false; }
    if (this.blend && this.blend.arc) return false;
    const a = this.A, m = this.margin, side = x > this.x ? 1 : -1, away = x < a.x || x > a.x + a.width;
    const target = away && this.neighbor(side) !== null ? x : clamp(x, a.x + m, a.x + a.width - m);
    this.climbing = false;
    if (Math.abs(target - this.x) < near) return true;
    this.dir = side;
    if (this.state !== 'chase') this.set('chase', 1e9);
    this.move(dt);
    return false;
  }

  // Comida: corre até ela e espera embaixo. Esponja: fica paradinho para o banho.
  attend(dt) {
    const arrived = this.tool === 'esponja' ? (this.surface === 'floor' || (this.fall(), false)) : this.goTo(this.cursor.x, dt, this.size * 0.28);
    if (arrived && this.state !== 'idle') this.set('idle', 5);
    if (arrived && this.tool !== 'esponja' && Math.abs(this.cursor.x - this.x) > 8) this.dir = this.cursor.x > this.x ? 1 : -1;
    this.left = 5;
  }

  throwBall() {
    const a = this.A, r = this.size * 0.13;
    this.ball = { x: a.x + a.width * (0.25 + this.random() * 0.5), y: a.y + r + 10, vx: (this.random() - 0.5) * 700, vy: 0, r, spin: 0, t: 0, cool: 0, kicks: 0, a };
    this.queue = null;
    this.hunting = 0;
    if (this.state === 'sleep') this.set('idle', 1);
  }

  bounce(dt) {
    const b = this.ball, a = b.a, c = this.cursor;
    b.t += dt; b.cool -= dt;
    if (b.t > 60 || !this.areas.includes(a)) { this.ball = null; return; }
    b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += b.vx / b.r * dt;
    if (b.x < a.x + b.r) { b.x = a.x + b.r; b.vx = Math.abs(b.vx) * 0.8; }
    if (b.x > a.x + a.width - b.r) { b.x = a.x + a.width - b.r; b.vx = -Math.abs(b.vx) * 0.8; }
    if (b.y < a.y + b.r) { b.y = a.y + b.r; b.vy = Math.abs(b.vy) * 0.6; }
    if (b.y > a.y + a.height - b.r) { b.y = a.y + a.height - b.r; b.vy = b.vy > 90 ? -b.vy * 0.72 : 0; b.vx *= b.vy ? 0.96 : Math.exp(-0.9 * dt); }
    if (this.lastCursor && c && dt > 0) { // a pessoa rebate com o mouse
      const vx = (c.x - this.lastCursor.x) / dt, vy = (c.y - this.lastCursor.y) / dt;
      if (Math.hypot(c.x - b.x, c.y - b.y) < b.r + 16 && Math.hypot(vx, vy) > 90) { b.vx = clamp(vx * 0.75, -1500, 1500); b.vy = clamp(vy * 0.75, -1400, 900) - 160; b.touched = true; }
    }
    this.lastCursor = c && { x: c.x, y: c.y };
  }

  play(dt) {
    const b = this.ball;
    if (!this.goTo(b.x + b.vx * 0.12, dt, this.size * 0.3)) return;
    if (this.state === 'chase') this.set('idle', 2);
    this.left = 2;
    if (b.cool > 0 || b.y < this.y - this.size * 0.95 || Math.abs(b.x - this.x) > this.size * 0.45) return;
    const a = b.a, room = this.x - a.x > a.width / 2 ? -1 : 1;
    this.dir = this.random() < 0.75 ? room : -room;
    b.vx = this.dir * (330 + this.random() * 520); b.vy = -(700 + this.random() * 560); b.cool = 0.45; b.kicks++;
  }

  physics(dt) {
    this.vy += GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.state !== 'leap') this.vx *= 0.995; // no salto certeiro não perde velocidade
    const chest = this.y - this.size / 2;
    const other = this.areas.findIndex((a) => this.contains(a, this.x, chest));
    if (other >= 0) this.area = other;
    const a = this.A, m = this.margin;
    if (other < 0) { // bateu na borda de fora
      if (this.x < a.x + m || this.x > a.x + a.width - m) { this.x = clamp(this.x, a.x + m, a.x + a.width - m); this.vx *= -0.55; }
      if (chest < a.y) { this.y = a.y + this.size / 2; this.vy = Math.abs(this.vy) * 0.3; }
    } else if (this.neighbor(-1) === null && this.x < a.x + m) { this.x = a.x + m; this.vx = Math.abs(this.vx) * 0.55; }
    else if (this.neighbor(1) === null && this.x > a.x + a.width - m) { this.x = a.x + a.width - m; this.vx = -Math.abs(this.vx) * 0.55; }
    if (this.y >= a.y + a.height) {
      this.y = a.y + a.height;
      this.x = clamp(this.x, a.x + m, a.x + a.width - m);
      this.surface = 'floor';
      this.landed = this.vy;
      this.vx = this.vy = 0;
      if (this.holding) this.set('hold', 1e9);
      else this.set('idle', 1);
    }
  }

  // O que desenhar agora (já com a transição suave).
  view() {
    let x = this.x, y = this.y, angle = ANGLE[this.surface];
    const b = this.blend;
    if (b) {
      const k = Math.min(1, b.t / b.duration);
      const e = k * k * (3 - 2 * k);
      let diff = angle - b.from.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      x = b.from.x + (x - b.from.x) * e;
      y = b.from.y + (y - b.from.y) * e - Math.sin(k * Math.PI) * b.arc;
      angle = b.from.angle + diff * e;
    }
    return { x, y, angle, state: b && b.arc ? 'hop' : this.state === 'held' && !this.moved ? 'idle' : this.state === 'chase' ? 'run' : this.state,
      t: this.t, holding: this.holding, dir: this.dir, size: this.size, surface: this.surface };
  }
}

module.exports = { Brain };

// Barrinha que abre em volta dele com um clique.
const ICONS = {
  dance: ['Dançar', '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>'],
  shoot: ['Atirar', '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>'],
  chair: ['Sentar', '<path d="M7.5 3.5v17M7.5 12.5H17v8M7.5 5.5h1.5"/>'],
  sleep: ['Dormir', '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'],
  map: ['Entrar no 6º Andar', '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 10.500v4M6 12.500h4M15.500 11.500v.01M17.500 13.500v.01"/>'],
  panel: ['Painel', '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'],
};

export class QuickBar {
  constructor(bridge) {
    this.box = document.createElement('div');
    this.box.id = 'bar';
    this.box.hidden = true;
    for (const [key, [label, path]] of Object.entries(ICONS)) {
      const b = document.createElement('button');
      b.title = label; b.setAttribute('aria-label', label);
      b.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`;
      b.onclick = () => { this.hide(); bridge.send('quick', key); };
      this.box.append(b);
    }
    document.body.append(this.box);
  }

  get open() { return !this.box.hidden; }
  show() { this.box.hidden = false; clearTimeout(this.timer); this.timer = setTimeout(() => this.hide(), 6000); }
  hide() { this.box.hidden = true; }

  place(x, y) {
    const w = 301, h = 52;
    this.x = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2));
    this.y = Math.max(8, Math.min(innerHeight - h - 8, y - h));
    this.box.style.transform = `translate(${this.x}px, ${this.y}px)`;
  }

  contains(x, y) { return this.open && x > this.x - 6 && x < this.x + 307 && y > this.y - 6 && y < this.y + 62; }
}

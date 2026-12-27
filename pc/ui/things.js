// Desenhos das coisinhas de cuidar dele, feitos aqui mesmo. Cada um cabe em um quadrado de 100 por 100.
const INK = '#17111a';
function shape(g, fill, path, line = 5) { g.beginPath(); path(g); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = INK; g.lineWidth = line; g.lineJoin = g.lineCap = 'round'; g.stroke(); } }
const round = (x, y, w, h, r) => (g) => g.roundRect(x, y, w, h, r);
const oval = (x, y, rx, ry = rx) => (g) => g.ellipse(x, y, rx, ry, 0, 0, 7);
export const THINGS = {
  maca(g) {
    shape(g, null, (p) => { p.moveTo(52, 28); p.quadraticCurveTo(52, 14, 62, 8); }, 6);
    shape(g, '#7ed957', (p) => { p.moveTo(56, 22); p.quadraticCurveTo(66, 4, 86, 12); p.quadraticCurveTo(78, 30, 56, 22); }, 4);
    shape(g, '#f0353f', (p) => { p.moveTo(50, 32); p.bezierCurveTo(66, 18, 94, 26, 90, 56); p.bezierCurveTo(87, 82, 68, 96, 50, 88); p.bezierCurveTo(32, 96, 13, 82, 10, 56); p.bezierCurveTo(6, 26, 34, 18, 50, 32); });
    shape(g, '#ffffff99', (p) => p.ellipse(28, 48, 6, 12, 0.4, 0, 7), 0);
  },
  hamburguer(g) {
    shape(g, '#e79a3c', round(12, 70, 76, 20, 9)); shape(g, '#7a3f22', round(9, 57, 82, 16, 8));
    shape(g, '#ffd23f', (p) => { p.moveTo(10, 52); p.lineTo(90, 52); p.lineTo(74, 66); p.lineTo(60, 54); p.lineTo(44, 64); p.lineTo(30, 54); p.closePath(); }, 4);
    shape(g, '#7ed957', round(7, 43, 86, 11, 5)); shape(g, '#f0a94a', (p) => { p.moveTo(12, 44); p.bezierCurveTo(12, 8, 88, 8, 88, 44); p.closePath(); });
    for (const [x, y] of [[34, 28], [50, 21], [66, 28], [46, 34], [60, 37]]) shape(g, '#fff3d0', (p) => p.ellipse(x, y, 3.4, 2, 0.4, 0, 7), 0);
  },
  pizza(g) {
    shape(g, '#ffd45e', (p) => { p.moveTo(14, 30); p.quadraticCurveTo(50, 12, 86, 30); p.lineTo(50, 94); p.closePath(); });
    shape(g, '#d9863b', (p) => { p.moveTo(8, 32); p.quadraticCurveTo(50, 4, 92, 32); p.quadraticCurveTo(94, 20, 84, 15); p.quadraticCurveTo(50, -2, 16, 15); p.quadraticCurveTo(6, 20, 8, 32); });
    for (const [x, y] of [[38, 42], [62, 46], [49, 66]]) shape(g, '#e2382e', oval(x, y, 8), 3.5);
  },
  sorvete(g) {
    shape(g, '#e0a45c', (p) => { p.moveTo(26, 48); p.lineTo(74, 48); p.lineTo(50, 96); p.closePath(); }); shape(g, null, (p) => { p.moveTo(36, 52); p.lineTo(58, 78); p.moveTo(64, 52); p.lineTo(43, 78); }, 2.5);
    shape(g, '#ff8fb8', oval(50, 34, 28, 26)); shape(g, '#ffd6e5', (p) => { p.moveTo(22, 40); p.quadraticCurveTo(28, 58, 36, 48); p.quadraticCurveTo(44, 62, 52, 48); p.quadraticCurveTo(62, 60, 66, 48); p.quadraticCurveTo(76, 54, 78, 40); p.closePath(); }, 4); shape(g, '#f0353f', oval(54, 9, 8), 4);
  },
  bolo(g) {
    shape(g, '#ffe3a8', round(12, 50, 76, 40, 6)); shape(g, '#ff5c92', round(12, 64, 76, 8, 0), 3); shape(g, '#fff', (p) => { p.moveTo(10, 56); p.lineTo(10, 44); p.quadraticCurveTo(10, 36, 20, 36); p.lineTo(80, 36); p.quadraticCurveTo(90, 36, 90, 44); p.lineTo(90, 56); p.quadraticCurveTo(80, 68, 72, 56); p.quadraticCurveTo(62, 70, 52, 56); p.quadraticCurveTo(40, 68, 32, 56); p.quadraticCurveTo(20, 66, 10, 56); });
    shape(g, '#1f8fff', round(46, 14, 8, 22, 3), 4); shape(g, '#ffb82e', (p) => { p.moveTo(50, 0); p.quadraticCurveTo(60, 10, 50, 14); p.quadraticCurveTo(40, 10, 50, 0); }, 3);
  },
  suco(g) {
    shape(g, null, (p) => { p.moveTo(56, 30); p.lineTo(64, 6); p.lineTo(80, 6); }, 6); shape(g, '#ffffffd0', (p) => { p.moveTo(22, 26); p.lineTo(78, 26); p.lineTo(70, 94); p.lineTo(30, 94); p.closePath(); });
    shape(g, '#ff9f1c', (p) => { p.moveTo(25, 42); p.lineTo(75, 42); p.lineTo(69, 91); p.lineTo(31, 91); p.closePath(); }, 0); shape(g, '#ffd45e', oval(76, 28, 13), 4);
  },
  esponja(g) {
    shape(g, '#ffd23f', round(10, 26, 80, 50, 12)); shape(g, '#3fb950', round(10, 60, 80, 18, 8));
    for (const [x, y, r] of [[28, 40, 5], [46, 48, 4], [64, 38, 6], [78, 50, 3.5]]) shape(g, '#d99e12', oval(x, y, r), 0);
    for (const [x, y, r] of [[22, 20, 11], [42, 13, 14], [64, 18, 11]]) shape(g, '#ffffffe8', oval(x, y, r), 3);
  },
  bola(g) {
    shape(g, '#fff', oval(50, 50, 44)); for (const [i, c] of ['#ff3478', '#1fb6d6', '#ffd23f'].entries()) shape(g, c, (p) => { const a = i * 2.094; p.moveTo(50, 50); p.arc(50, 50, 44, a, a + 1.047); p.closePath(); }, 4);
    shape(g, '#fff', oval(50, 50, 10), 4);
  },
  coracao(g) { shape(g, '#ff3478', (p) => { p.moveTo(50, 90); p.bezierCurveTo(-14, 46, 14, -2, 50, 26); p.bezierCurveTo(86, -2, 114, 46, 50, 90); }); },
  sono(g) { g.fillStyle = INK; g.font = '800 58px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Zz', 50, 54); },
};
export function draw(g, name, x, y, size, turn = 0) { g.save(); g.translate(x, y); g.rotate(turn); g.scale(size / 100, size / 100); g.translate(-50, -50); THINGS[name]?.(g); g.restore(); }

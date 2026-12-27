// O que há na tela: onde ele não pode entrar e em que ele pode atirar. Só contas, sem Windows.
const DESKTOP = /^(Progman|WorkerW|Shell_TrayWnd|Shell_SecondaryTrayWnd|Windows\.UI\.Core|XamlExplorerHost|MultitaskingViewFrame|ForegroundStaging)/;
const NAMES = { robloxplayerbeta: 'Roblox', robloxstudiobeta: 'Roblox Studio', chrome: 'Google Chrome', msedge: 'Edge', firefox: 'Firefox', opera: 'Opera', brave: 'Brave', discord: 'Discord', spotify: 'Spotify',
  whatsapp: 'WhatsApp', steamwebhelper: 'Steam', steam: 'Steam', explorer: 'Explorador de Arquivos', notepad: 'Bloco de Notas', code: 'VS Code', obs64: 'OBS', javaw: 'Minecraft', 'minecraft.windows': 'Minecraft', valorant: 'VALORANT', cs2: 'CS2',
  fortniteclient_win64_shipping: 'Fortnite', gta5: 'GTA V', claude: 'Claude', applicationframehost: 'App do Windows', taskmgr: 'Gerenciador de Tarefas' };
function friendly(exe) {
  const base = exe.replace(/\.exe$/i, ''), key = base.toLowerCase().replace(/-/g, '_');
  return NAMES[key] || NAMES[base.toLowerCase()] || base.charAt(0).toUpperCase() + base.slice(1);
}
const isDesktop = (w) => DESKTOP.test(w.cls);
const holds = (r, x, y) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
function clip(r, b) {
  const x = Math.max(r.x, b.x), y = Math.max(r.y, b.y), width = Math.min(r.x + r.width, b.x + b.width) - x, height = Math.min(r.y + r.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}
// Pontos de uma janela que nenhuma outra cobre.
function openSpots(r, above, n = 7) {
  const spots = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = r.x + r.width * (i + 0.5) / n, y = r.y + r.height * (j + 0.5) / n;
    if (!above.some((a) => holds(a, x, y))) spots.push({ x, y });
  }
  return spots;
}
// Cada janela que aparece nesta tela, com a parte livre dela.
function onDisplay(list, bounds) {
  const above = [], seen = [];
  for (const w of list) {
    const part = clip(w.rect, bounds);
    if (!part) continue;
    if (isDesktop(w)) continue;
    const spots = openSpots(part, above), own = part.width * part.height / (w.rect.width * w.rect.height);
    if (own > 0.12 && spots.length > 6) seen.push({ w, part, spots });
    above.push(part);
  }
  return { seen, above };
}

// Telas em que ele não pode ficar: app proibido à vista ou jogo em tela cheia.
function busyDisplays(list, displays, { blocked = [], gameMode = true } = {}) {
  const no = new Set(blocked.map((b) => b.exe)), out = [];
  for (const d of displays) {
    const b = d.bounds, near = 3;
    const covers = (r) => r.x <= b.x + near && r.y <= b.y + near && r.x + r.width >= b.x + b.width - near && r.y + r.height >= b.y + b.height - near;
    if (onDisplay(list, b).seen.some(({ w }) => no.has(w.exe) || (gameMode && !w.framed && !w.tool && covers(w.rect)))) out.push(d.id);
  }
  return out;
}

// Alvos à vista nesta tela: ícones descobertos e janelas abertas.
function targets(list, icons, bounds, blocked = [], random = Math.random) {
  const { seen, above } = onDisplay(list, bounds), no = new Set(blocked.map((b) => b.exe));
  const small = icons.map((i) => ({ i, x: i.x + i.width / 2, y: i.y + Math.min(i.height / 2, 26) })).filter(({ x, y }) => holds(bounds, x, y) && !above.some((a) => holds(a, x, y)))
    .map(({ i, x, y }) => ({ id: 'i:' + i.name, name: i.name, x, y, hp: 2, icon: true }));
  const big = seen.filter(({ w, part }) => w.title && w.exe && !w.tool && !no.has(w.exe) && part.width > 160 && part.height > 90)
    .map(({ w, spots }) => ({ id: 'w:' + w.exe + ':' + w.title, name: friendly(w.exe), ...spots[Math.floor(random() * spots.length)], hp: 3, icon: false }));
  return [...small, ...big].slice(0, 60);
}

// Programas abertos agora, sem repetir, para a lista do painel.
function openApps(list) {
  const map = new Map();
  for (const w of list) if (w.exe && w.title && !w.tool && !isDesktop(w) && !map.has(w.exe)) map.set(w.exe, { exe: w.exe, file: w.file, name: friendly(w.exe) });
  return [...map.values()];
}

module.exports = { busyDisplays, targets, openApps, friendly };

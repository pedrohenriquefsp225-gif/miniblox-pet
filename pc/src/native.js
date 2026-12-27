// Funções do Windows: mover o cursor e ver quais janelas estão na tela. Fora do Windows não fazem nada.
const path = require('path');
const { screen } = require('electron');
let api = null;
try {
  if (process.platform === 'win32') {
    const koffi = require(path.join(process.resourcesPath, 'native', 'node_modules', 'koffi'));
    const user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll');
    const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    api = {
      setPos: user.func('bool __stdcall SetCursorPos(int x, int y)'),
      top: user.func('uintptr_t __stdcall GetTopWindow(uintptr_t parent)'),
      next: user.func('uintptr_t __stdcall GetWindow(uintptr_t win, uint32_t what)'),
      visible: user.func('bool __stdcall IsWindowVisible(uintptr_t win)'),
      minimized: user.func('bool __stdcall IsIconic(uintptr_t win)'),
      style: user.func('long __stdcall GetWindowLongW(uintptr_t win, int index)'),
      rect: user.func('__stdcall', 'GetWindowRect', 'bool', ['uintptr_t', koffi.out(koffi.pointer(RECT))]),
      className: user.func('__stdcall', 'GetClassNameW', 'int', ['uintptr_t', koffi.out('uint16_t *'), 'int']),
      title: user.func('__stdcall', 'GetWindowTextW', 'int', ['uintptr_t', koffi.out('uint16_t *'), 'int']),
      pid: user.func('__stdcall', 'GetWindowThreadProcessId', 'uint32_t', ['uintptr_t', koffi.out('uint32_t *')]),
      open: kernel.func('uintptr_t __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)'),
      close: kernel.func('bool __stdcall CloseHandle(uintptr_t handle)'),
      exe: kernel.func('__stdcall', 'QueryFullProcessImageNameW', 'bool', ['uintptr_t', 'uint32_t', koffi.out('uint16_t *'), koffi.inout('uint32_t *')]),
    };
    try { // janelas "fantasmas" de apps da loja contam como visíveis; isto separa
      api.attribute = koffi.load('dwmapi.dll').func('__stdcall', 'DwmGetWindowAttribute', 'long', ['uintptr_t', 'uint32_t', koffi.out('uint32_t *'), 'uint32_t']);
    } catch {}
  }
} catch (err) { module.exports.error = err.message; }

const text = (buffer, n) => String.fromCharCode(...buffer.slice(0, n));
const programs = new Map(); // pid → caminho do programa
function programOf(pid) {
  if (programs.has(pid)) return programs.get(pid);
  let file = '';
  const handle = api.open(0x1000, false, pid); // só o nome do programa
  if (handle) {
    const name = new Uint16Array(520), size = [520];
    if (api.exe(handle, 0, name, size)) file = text(name, size[0]);
    api.close(handle);
  }
  if (programs.size > 400) programs.clear();
  programs.set(pid, file);
  return file;
}

Object.assign(module.exports, {
  available: () => !!api,
  moveMouse(point) {
    if (!api) return;
    const p = screen.dipToScreenPoint({ x: Math.round(point.x), y: Math.round(point.y) });
    api.setPos(p.x, p.y);
  },
  // Janelas visíveis, da que está na frente para a de trás.
  windows() {
    if (!api) return [];
    const list = [];
    let win = api.top(0);
    for (let n = 0; win && n < 1500; n++, win = api.next(win, 2)) {
      if (!api.visible(win) || api.minimized(win)) continue;
      const extra = api.style(win, -20);
      if (extra & 0x20) continue; // deixa o clique passar: enfeite por cima da tela
      if (api.attribute) { const hidden = [0]; if (api.attribute(win, 14, hidden, 4) === 0 && hidden[0]) continue; }
      const pid = [0];
      api.pid(win, pid);
      if (pid[0] === process.pid) continue;
      const r = {};
      if (!api.rect(win, r) || r.right - r.left < 40 || r.bottom - r.top < 30) continue;
      const cls = new Uint16Array(128), title = new Uint16Array(200), file = programOf(pid[0]);
      list.push({ cls: text(cls, api.className(win, cls, 128)), title: text(title, api.title(win, title, 200)), file, exe: path.win32.basename(file).toLowerCase(),
        framed: (api.style(win, -16) & 0xC00000) === 0xC00000, tool: !!(extra & 0x08000080),
        rect: screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top }) });
    }
    return list;
  },
});

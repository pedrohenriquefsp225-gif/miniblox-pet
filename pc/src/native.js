// Funções do Windows: mover o cursor e saber se há um jogo em tela cheia. Fora do Windows não fazem nada.
const path = require('path');
const { screen } = require('electron');
let api = null;
try {
  if (process.platform === 'win32') {
    const koffi = require(path.join(process.resourcesPath, 'native', 'node_modules', 'koffi'));
    const user = koffi.load('user32.dll');
    const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
    api = {
      setPos: user.func('bool __stdcall SetCursorPos(int x, int y)'),
      foreground: user.func('uintptr_t __stdcall GetForegroundWindow()'),
      rect: user.func('__stdcall', 'GetWindowRect', 'bool', ['uintptr_t', koffi.out(koffi.pointer(RECT))]),
      className: user.func('__stdcall', 'GetClassNameW', 'int', ['uintptr_t', koffi.out('uint16_t *'), 'int']),
      pid: user.func('__stdcall', 'GetWindowThreadProcessId', 'uint32_t', ['uintptr_t', koffi.out('uint32_t *')]),
    };
  }
} catch (err) { module.exports.error = err.message; }

const DESKTOP = /^(Progman|WorkerW|Shell_TrayWnd|Shell_SecondaryTrayWnd|Windows\.UI\.Core|XamlExplorerHost|MultitaskingViewFrame|ForegroundStaging)/;

Object.assign(module.exports, {
  available: () => !!api,
  moveMouse(point) {
    if (!api) return;
    const p = screen.dipToScreenPoint({ x: Math.round(point.x), y: Math.round(point.y) });
    api.setPos(p.x, p.y);
  },
  // Id da tela coberta por um programa em tela cheia, ou null.
  fullscreenDisplay() {
    if (!api) return null;
    const win = api.foreground();
    if (!win) return null;
    const pid = [0];
    api.pid(win, pid);
    if (pid[0] === process.pid) return null;
    const name = new Uint16Array(128), n = api.className(win, name, 128);
    if (DESKTOP.test(String.fromCharCode(...name.slice(0, n)))) return null;
    const r = {};
    if (!api.rect(win, r)) return null;
    const box = screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
    const d = screen.getDisplayMatching(box), b = d.bounds, slack = 3;
    const covers = box.x <= b.x + slack && box.y <= b.y + slack && box.x + box.width >= b.x + b.width - slack && box.y + box.height >= b.y + b.height - slack;
    return covers ? d.id : null;
  },
});

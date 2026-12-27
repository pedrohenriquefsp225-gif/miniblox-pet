// Nomes e lugares dos ícones da área de trabalho, pela interface de acessibilidade do Windows.
// Roda em um processo separado: se o Windows recusar, o boneco nem percebe.
const koffi = require(process.argv[2]);
const user = koffi.load('user32.dll'), acc = koffi.load('oleacc.dll'), ole = koffi.load('ole32.dll'), aut = koffi.load('oleaut32.dll');
const find = user.func('uintptr_t __stdcall FindWindowExW(uintptr_t parent, uintptr_t after, str16 cls, str16 title)');
const VARIANT = koffi.struct('VARIANT', { vt: 'uint16', a: 'uint16', b: 'uint16', c: 'uint16', value: 'int64', more: 'int64' });
const fromWindow = acc.func('__stdcall', 'AccessibleObjectFromWindow', 'long', ['uintptr_t', 'uint32_t', 'const uint8_t *', koffi.out(koffi.pointer('void *'))]);
const free = aut.func('void __stdcall SysFreeString(void *text)');
const COUNT = koffi.proto('long __stdcall AccCount(void *self, _Out_ long *n)');
const NAME = koffi.proto('__stdcall', 'AccName', 'long', ['void *', VARIANT, koffi.out(koffi.pointer('void *'))]);
const PLACE = koffi.proto('__stdcall', 'AccPlace', 'long', ['void *', koffi.out('long *'), koffi.out('long *'), koffi.out('long *'), koffi.out('long *'), VARIANT]);

function listView() {
  if (process.argv[3]) return Number(process.argv[3]); // só nos testes
  let view = find(find(0, 0, 'Progman', null), 0, 'SHELLDLL_DefView', null);
  for (let w = find(0, 0, 'WorkerW', null); !view && w; w = find(0, w, 'WorkerW', null)) view = find(w, 0, 'SHELLDLL_DefView', null);
  return view && find(view, 0, 'SysListView32', null);
}

ole.func('long __stdcall CoInitialize(void *reserved)')(null);
const out = [], win = listView();
if (win) {
  const box = [null], IACCESSIBLE = Buffer.from([0xe0, 0x36, 0x87, 0x61, 0x3d, 0x3c, 0xcf, 0x11, 0x81, 0x0c, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71]);
  if (fromWindow(win, 0xfffffffc, IACCESSIBLE, box) === 0 && box[0]) {
    const self = box[0], table = koffi.decode(self, 'void *'), method = (n, proto) => koffi.decode(koffi.decode(table, n * 8, 'void *'), proto);
    const count = method(8, COUNT), nameOf = method(10, NAME), placeOf = method(22, PLACE), n = [0];
    if (count(self, n) === 0) for (let i = 1; i <= Math.min(n[0], 200); i++) {
      const id = { vt: 3, a: 0, b: 0, c: 0, value: i, more: 0 }, x = [0], y = [0], w = [0], h = [0], name = [null];
      if (placeOf(self, x, y, w, h, id) !== 0 || !w[0]) continue;
      let label = '';
      if (nameOf(self, id, name) === 0 && name[0]) { label = koffi.decode(name[0], 'char16_t', -1); free(name[0]); }
      out.push({ name: label, x: x[0], y: y[0], width: w[0], height: h[0] });
    }
  }
}
process.stdout.write(JSON.stringify(out));

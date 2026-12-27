// Botão Atualizar: baixa só o miolo do programa (uns 3 MB), confere e reabre.
const { app, net } = require('electron');
const fs = require('original-fs');
const path = require('path');
const crypto = require('crypto');

const HOSTS = /^https:\/\/(github\.com|raw\.githubusercontent\.com|[a-z0-9-]+\.github\.io)\//;
const LIMIT = 60e6;
const stateFile = () => path.join(app.getPath('userData'), 'atualizacao', 'atual.json');
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
const parts = (v) => String(v).split('.').map((n) => +n || 0);
function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

async function get(url) {
  if (!HOSTS.test(url)) throw new Error('Endereço de atualização não permitido.');
  const res = await net.fetch(url, { cache: 'no-store', credentials: 'omit' });
  if (!res.ok) throw new Error(`O servidor respondeu com o erro ${res.status}.`);
  return res;
}

// Devolve a versão nova, ou null se esta já é a última.
async function check(manifest, current) {
  const info = (await (await get(manifest)).json()).windows;
  if (!info || !/^\d+\.\d+\.\d+$/.test(info.version) || !/^[0-9a-f]{64}$/.test(info.sha256)) throw new Error('O aviso de atualização veio incompleto.');
  return newer(info.version, current) ? { version: info.version, url: String(info.url), sha256: info.sha256, notes: String(info.notes || '').slice(0, 300) } : null;
}

async function install(info) {
  const data = Buffer.from(await (await get(info.url)).arrayBuffer());
  if (data.length > LIMIT || hash(data) !== info.sha256) throw new Error('O arquivo baixado veio com defeito. Tente de novo.');
  const dir = path.dirname(stateFile()), file = `miniblox-${info.version}.asar`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), data);
  fs.writeFileSync(stateFile(), JSON.stringify({ version: info.version, file, sha256: info.sha256, tries: 0 }));
}

// Funcionou: confirma a versão e apaga as antigas.
function confirm() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8')), dir = path.dirname(stateFile());
    fs.writeFileSync(stateFile(), JSON.stringify({ ...s, tries: 0 }));
    for (const f of fs.readdirSync(dir)) if (/^(zanza|miniblox)-[\d.]+\.asar$/.test(f) && f !== s.file) try { fs.unlinkSync(path.join(dir, f)); } catch {}
  } catch {}
}

module.exports = { newer, hash, stateFile, check, install, confirm };

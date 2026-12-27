// Única saída para a internet do boneco. Só leitura, e só dos endereços que montam um avatar.
const { session } = require('electron');

const robloxSession = () => session.fromPartition('persist:roblox');
const READ = [
  /^https:\/\/avatar\.roblox\.com\/v\d\/avatar\/users\/\d+/,
  /^https:\/\/avatar\.roblox\.com\/v\d\/users\/\d+\/avatar/,
  /^https:\/\/users\.roblox\.com\/v1\/users\/authenticated$/,
  /^https:\/\/assetdelivery\.roblox\.com\/v[12]\/asset/,
  /^https:\/\/[a-z0-9-]+\.rbxcdn\.com\//,
];
const cache = new Map();
let active = 0;
const waiting = [];

async function slot() {
  if (active >= 12) await new Promise((r) => waiting.push(r));
  active++;
}
function free() { active--; waiting.shift()?.(); }

async function request(url, { method = 'GET', format } = {}) {
  if (method !== 'GET' || !READ.some((r) => r.test(url))) return { status: 403, type: 'text/plain', body: 'bloqueado pelo app' };
  const cdn = /\.rbxcdn\.com\//.test(url);
  const key = cdn && url.split('?')[0];
  if (key && cache.has(key)) return cache.get(key);
  await slot();
  try {
    let res;
    for (let n = 0; n < 4; n++) {
      res = await robloxSession().fetch(url, {
        credentials: cdn ? 'omit' : 'include',
        // Pede a versão completa da peça: sem isto a cabeça vem a básica.
        headers: /^avatar_meshpart_(head|accessory)$/.test(format) ? { 'Roblox-AssetFormat': format } : {},
      });
      if (res.status !== 429 && res.status < 500) break;
      await new Promise((r) => setTimeout(r, 800 * (n + 1)));
    }
    const out = { status: res.status, type: res.headers.get('content-type') || 'application/octet-stream', body: await res.arrayBuffer() };
    if (key && res.ok) { // a segunda tela reaproveita o que a primeira baixou
      cache.set(key, out);
      setTimeout(() => cache.delete(key), 120000);
    }
    return out;
  } catch (err) {
    return { status: 503, type: 'text/plain', body: String(err.message) };
  } finally { free(); }
}

async function findUser(username) {
  if (!/^\w{3,20}$/.test(username)) throw new Error('Nome de usuário inválido.');
  const res = await robloxSession().fetch('https://users.roblox.com/v1/usernames/users', {
    method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  if (!res.ok) throw new Error(`Não consegui procurar o usuário (erro ${res.status}).`);
  const user = (await res.json()).data?.[0];
  if (!user) throw new Error(`Usuário "${username}" não encontrado.`);
  return user;
}

// Conta logada neste app, ou null.
async function loggedUser() {
  const res = await robloxSession().fetch('https://users.roblox.com/v1/users/authenticated', { credentials: 'include' });
  return res.ok ? res.json() : null;
}

// Foto do avatar para o painel.
async function portrait(userId) {
  const res = await robloxSession().fetch(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${userId}&size=352x352&format=Png&isCircular=false`, { credentials: 'include' });
  const url = res.ok && (await res.json()).data?.[0]?.imageUrl;
  if (!url || !/^https:\/\/[a-z0-9]+\.rbxcdn\.com\//.test(url)) return null;
  const img = await robloxSession().fetch(url, { credentials: 'omit' });
  return img.ok ? 'data:image/png;base64,' + Buffer.from(await img.arrayBuffer()).toString('base64') : null;
}

module.exports = { request, findUser, loggedUser, portrait, robloxSession };

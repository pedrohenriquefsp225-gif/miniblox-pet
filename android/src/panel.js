// Painel do celular.
import { draw } from '../../pc/ui/things.js';
const $ = (id) => document.getElementById(id), A = window.Android;
const NEEDS = [['food', 'Comida', 'hamburguer'], ['clean', 'Limpeza', 'esponja'], ['fun', 'Diversão', 'bola'], ['rest', 'Energia', 'sono']];
let s = {}, c = {}, key = '', face = '', next = null, dances = [];
const save = () => A.save(JSON.stringify(c));
const parse = (t) => { try { return JSON.parse(t) || []; } catch { return []; } };

for (const [k, name, pic] of NEEDS) {
  const box = document.createElement('span'); box.className = 'need'; box.dataset.need = k; box.innerHTML = `<span class="ring"><canvas width="112" height="112"></canvas></span>${name}`;
  draw(box.querySelector('canvas').getContext('2d'), pic, 56, 56, 100); $('needs').append(box);
}
function go(name) { for (const p of document.querySelectorAll('.page')) p.hidden = p.id !== name; for (const b of document.querySelectorAll('nav [data-go]')) b.toggleAttribute('aria-current', false), b.dataset.go === name && b.setAttribute('aria-current', 'page'); scrollTo(0, 0); }
function show() {
  s = JSON.parse(A.state());
  c = { username: '', scale: 0.55, calm: false, care: true, ...s.config };
  $('go').textContent = s.running ? 'Tirar da tela' : 'Soltar na tela';
  $('msg').hidden = !s.message; $('msg').textContent = s.message || '';
  $('orders').hidden = !s.running; $('unlock').hidden = !s.blocked || s.overlay; $('care').hidden = !c.care;
  $('who').textContent = c.username ? '@' + c.username : 'Entre com a sua skin em Ajustes';
  if (document.activeElement !== $('name')) $('name').value = c.username;
  $('scale').value = c.scale; $('sizeOut').textContent = Math.round(c.scale / 0.55 * 100) + '%'; $('calm').checked = c.calm; $('caring').checked = c.care;
  $('notices').checked = !!s.notices; $('noticeText').checked = !!s.noticeText;
  $('noticeHelp').hidden = !s.notices || s.listening; $('noticeHelp').textContent = 'Falta ligar "MiniBlox Pet" em Acesso às notificações. Se o Android bloquear, libere igual à permissão da tela: informações do app, três pontos, Permitir configurações restritas.';
  $('about').textContent = `MiniBlox Pet ${s.version || ''}. Projeto de fã, sem ligação com a Roblox Corporation. Usa o RoAvatar-Renderer (GPLv3).`;
  const n = { food: 80, clean: 85, fun: 70, rest: 85, ...s.needs };
  for (const b of document.querySelectorAll('.need')) { const v = Math.round(n[b.dataset.need]); b.style.setProperty('--v', v + '%'); b.dataset.level = v < 20 ? 'bad' : v < 45 ? 'mid' : 'ok'; }
  if (s.emotes !== key) { key = s.emotes; list(); }
}
function list() {
  const mine = parse(s.emotes).map((e, i) => ({ name: e.name, c: 'emote' + i, tag: 'Sua conta' })), all = [...mine, ...dances.map((d) => ({ name: d.name, c: 'anim:' + d.id, tag: d.kind === 'pose' ? 'Pose' : '' }))];
  const q = $('find').value.trim().toLowerCase(), found = all.filter((d) => d.name.toLowerCase().includes(q));
  $('dances').hidden = !found.length; $('find').hidden = all.length < 9;
  $('none').hidden = !!found.length; $('none').textContent = all.length ? 'Nenhuma dança com esse nome.' : 'Seus emotes aparecem aqui depois que ele entrar no quarto ou na tela pela primeira vez.';
  $('dances').replaceChildren(...found.map((d) => { const b = document.createElement('button'); b.innerHTML = '<svg><use href="#play"/></svg><span></span><small></small>'; b.children[1].textContent = d.name; b.children[2].textContent = d.tag; b.dataset.dance = d.c; return b; }));
}
async function account() {
  const r = await fetch('/me').catch(() => null), me = r && r.ok ? await r.json() : null;
  $('login').hidden = !!me; $('logout').hidden = !me;
  if (me) $('acc').textContent = me.name === c.username || !c.username ? `Conta aberta: @${me.name}.` : `Conta aberta: @${me.name}. Os emotes só aparecem quando a skin é da mesma conta.`;
  if (me && !c.username) { c.username = me.name; save(); show(); }
  if (c.username && face !== c.username) {
    const u = await (await fetch('/user?name=' + encodeURIComponent(c.username))).json().catch(() => ({}));
    if (u.id) { face = c.username; $('photo').src = '/photo?id=' + u.id; $('photo').hidden = false; $('empty').style.display = 'none'; }
  }
}
window.refresh = () => { show(); account(); };
function named() { if (c.username) return true; go('ajustes'); $('name').focus(); return false; }
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.go) go(b.dataset.go);
  if (b.dataset.play !== undefined && named()) A.play('');
  if (b.dataset.c) A.command(b.dataset.c);
  if (b.dataset.dance && named()) { if (s.running) A.command(b.dataset.dance); else A.play(b.dataset.dance); }
  if (b.dataset.m) A.map(b.dataset.m);
});
$('go').onclick = () => { if (s.running) A.stop(); else if (named()) A.start(); setTimeout(show, 500); };
$('user').onsubmit = (e) => { e.preventDefault(); const v = $('name').value.trim().replace(/^@/, ''); if (!v) return; c.username = v; $('name').blur(); save(); show(); account(); };
$('login').onclick = () => A.login(); $('logout').onclick = () => A.logout(); $('info').onclick = $('info2').onclick = () => A.appInfo(); $('try').onclick = $('again').onclick = () => A.start();
$('community').onclick = () => A.community(); $('site').onclick = () => A.site(); $('discord').onclick = () => A.discord();
$('scale').oninput = (e) => { c.scale = +e.target.value; $('sizeOut').textContent = Math.round(c.scale / 0.55 * 100) + '%'; }; $('scale').onchange = save;
$('calm').onchange = (e) => { c.calm = e.target.checked; save(); }; $('caring').onchange = (e) => { c.care = e.target.checked; save(); show(); };
$('notices').onchange = $('noticeText').onchange = () => { A.notices($('notices').checked, $('noticeText').checked); setTimeout(show, 400); };
$('find').oninput = list;
$('add').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const more = parse(await f.text()); const ok = Array.isArray(more) ? more.filter((d) => d && /^\d+$/.test(d.id)).slice(0, 2000).map((d) => ({ id: String(d.id), name: String(d.name || 'Dança').slice(0, 80), kind: d.kind === 'pose' ? 'pose' : 'danca' })) : [];
  $('none').hidden = false;
  if (!ok.length) { $('none').textContent = 'Este arquivo não é uma lista de danças.'; return; }
  dances = [...new Map([...dances, ...ok].map((d) => [d.id, d])).values()]; A.saveDances(JSON.stringify(dances)); list(); $('none').hidden = false; $('none').textContent = `${ok.length} danças e poses na sua lista.`;
};
$('update').onclick = async () => {
  if (next) return A.download(next.url);
  $('upText').hidden = false; $('upText').textContent = 'Procurando...';
  const r = await fetch('/update').catch(() => null), i = r && r.ok ? (await r.json()).android : null;
  if (!i) { $('upText').textContent = 'Não consegui procurar agora.'; return; }
  const n = (v) => v.split('.').reduce((t, x) => t * 1000 + +x, 0);
  if (n(i.version) <= n(s.version)) { $('upText').textContent = 'Você já está na versão mais nova.'; return; }
  next = i; $('update').textContent = 'Baixar a versão ' + i.version; $('upText').textContent = 'Depois de baixar, abra o arquivo e toque em Atualizar.';
};
dances = parse(A.dances()); go('inicio'); window.refresh();
setInterval(() => { if (!document.hidden && document.activeElement !== $('scale')) show(); }, 1500);

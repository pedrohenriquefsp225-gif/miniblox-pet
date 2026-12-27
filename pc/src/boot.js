// Entrada do programa: usa a versão baixada pelo botão Atualizar ou, se ela falhar, a que veio na pasta.
const { app } = require('electron');
const fs = require('original-fs'); // o fs normal trata .asar como pasta
const path = require('path');
const { newer, hash, stateFile } = require('./update');

// O programa se chamava MeuBonecoRoblox: quem ja usava continua com a mesma skin, ajustes e login.
const oldData = path.join(app.getPath('appData'), 'MeuBonecoRoblox');
if (fs.existsSync(oldData)) app.setPath('userData', oldData);

let entry = './main.js';
try {
  const file = stateFile(), s = JSON.parse(fs.readFileSync(file, 'utf8'));
  const asar = path.join(path.dirname(file), path.basename(s.file));
  if (newer(s.version, require('../package.json').version) && s.tries < 2 && hash(fs.readFileSync(asar)) === s.sha256) {
    fs.writeFileSync(file, JSON.stringify({ ...s, tries: s.tries + 1 })); // zera depois de funcionar por 20 s
    entry = path.join(asar, 'src', 'main.js');
  }
} catch {}
try { require(entry); } catch (err) { if (entry === './main.js') throw err; require('./main.js'); }

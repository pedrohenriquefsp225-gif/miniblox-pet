// O quarto usa a mesma ponte do celular (window.Android); aqui quem responde é o programa do PC.
const { contextBridge, ipcRenderer } = require('electron');
const say = (name, value) => ipcRenderer.send('room', name, value), ask = (name, value) => ipcRenderer.sendSync('room-ask', name, value);
contextBridge.exposeInMainWorld('Android', {
  pc: true, start: () => ask('start'), who: () => ask('who'), savePhoto: (data) => ask('photo', data), floating: () => ask('float'),
  request: (url, options) => ipcRenderer.invoke('request', url, options),
  needs: (json) => say('needs', json), did: (what) => say('did', what), emotes: (json) => say('emotes', json), back: () => say('back'), grow: () => say('grow'), message: () => {}, openNotice: () => {},
});

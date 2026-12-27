const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('panel', {
  do: (action, value) => ipcRenderer.send('panel', action, value),
  on: (channel, fn) => ipcRenderer.on(channel, (_e, data) => fn(data)),
  request: (url, options) => ipcRenderer.invoke('request', url, options),
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  resimKopyala: (veri) => ipcRenderer.send('pano:resim', String(veri)),
  update: { check: () => ipcRenderer.send('update:check') },
  storage: {
    getItem: (key) => ipcRenderer.sendSync('storage:get-sync', String(key)),
    setItem: (key, value) => ipcRenderer.sendSync('storage:set-sync', String(key), String(value)),
    removeItem: (key) => ipcRenderer.sendSync('storage:remove-sync', String(key)),
    getPath: () => ipcRenderer.invoke('storage:path'),
    list: () => ipcRenderer.sendSync('storage:list-sync')
  }
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  resimKopyala: (veri) => ipcRenderer.send('pano:resim', String(veri)),
  update: { check: () => ipcRenderer.send('update:check') },
  wa: {
    show: (bounds) => ipcRenderer.send('wa:show', bounds),
    hide: () => ipcRenderer.send('wa:hide'),
    bounds: (bounds) => ipcRenderer.send('wa:bounds', bounds),
    open: (url) => ipcRenderer.send('wa:open', String(url || 'https://web.whatsapp.com/')),
    reload: (hard) => ipcRenderer.send('wa:reload', Boolean(hard)),
    external: (url) => ipcRenderer.send('wa:external', String(url || 'https://web.whatsapp.com/')),
    onOpenTab: (cb) => {
      if (typeof cb === 'function') ipcRenderer.on('wa:open-tab', (_e, url) => cb(String(url || '')));
    }
  },
  storage: {
    getItem: (key) => ipcRenderer.sendSync('storage:get-sync', String(key)),
    setItem: (key, value) => ipcRenderer.sendSync('storage:set-sync', String(key), String(value)),
    removeItem: (key) => ipcRenderer.sendSync('storage:remove-sync', String(key)),
    getBytesUsed: () => ipcRenderer.sendSync('storage:bytes-sync')
  },
  backup: {
    pickFolder: () => ipcRenderer.invoke('backup:pick-folder'),
    writeFiles: (baseDir, folder, files) => ipcRenderer.invoke('backup:write-files', { baseDir: String(baseDir || ''), folder: String(folder || ''), files: Array.isArray(files) ? files : [] })
  }
});

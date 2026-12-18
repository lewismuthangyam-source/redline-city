const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('redlineDesktop', {
  isDesktop: true,
  readSaveSync: (key) => ipcRenderer.sendSync('save:readSync', String(key)),
  writeSave: (key, value) => ipcRenderer.invoke('save:write', String(key), String(value)),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggleFullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:isFullscreen'),
  getUserDataPath: () => ipcRenderer.invoke('app:getUserDataPath'),
});

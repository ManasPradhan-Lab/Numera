// The only things the Numera page may ask of the desktop shell: use an office server instead, or go back to this computer.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('numeraDesk', {
  useServer: (url) => ipcRenderer.invoke('numera:use-server', String(url || '')),
  useLocal: () => ipcRenderer.invoke('numera:use-local'),
  openData: () => ipcRenderer.invoke('numera:open-data'),
});

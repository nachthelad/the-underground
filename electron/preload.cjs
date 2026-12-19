'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('undergroundDesktop', {
  platform: process.platform,
  quit() {
    ipcRenderer.send('desktop:quit');
  },
  toggleFullscreen() {
    return ipcRenderer.invoke('desktop:toggle-fullscreen');
  },
  isFullscreen() {
    return ipcRenderer.invoke('desktop:is-fullscreen');
  },
  getVersion() {
    return ipcRenderer.invoke('desktop:get-version');
  },
  checkUpdate() {
    return ipcRenderer.invoke('desktop:check-update');
  },
  openUpdate(targetUrl) {
    return ipcRenderer.invoke('desktop:open-update', targetUrl);
  },
  onFullscreenChanged(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    const handler = (_event, fullscreen) => {
      listener(Boolean(fullscreen));
    };
    ipcRenderer.on('desktop:fullscreen-changed', handler);
    return () => {
      ipcRenderer.removeListener('desktop:fullscreen-changed', handler);
    };
  },
});

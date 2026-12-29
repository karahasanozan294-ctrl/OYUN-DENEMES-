const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('karayipDesktop', {
  isDesktop: true,
  platform: process.platform,
  arch: process.arch,
  getConfig: () => ipcRenderer.invoke('desktop:get-config'),
  saveConfig: (config) => ipcRenderer.invoke('desktop:save-config', config),
  applyDisplayMode: (mode) => ipcRenderer.invoke('desktop:apply-display-mode', mode),
  relaunchWithGraphics: (config) => ipcRenderer.invoke('desktop:relaunch', config),
  getSystemGpuInfo: () => ipcRenderer.invoke('desktop:get-gpu-info'),
});

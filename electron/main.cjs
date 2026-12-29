const { app, BrowserWindow, ipcMain, protocol, net } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DEFAULT_DESKTOP_CONFIG = {
  graphicsApi: 'auto',
  vsync: true,
  fpsCap: 0,
  displayMode: 'fullscreen',
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pc-graphics-config.json');
}

function readDesktopConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      graphicsApi:
        parsed.graphicsApi === 'd3d11' ||
        parsed.graphicsApi === 'vulkan' ||
        parsed.graphicsApi === 'gl' ||
        parsed.graphicsApi === 'auto'
          ? parsed.graphicsApi
          : 'auto',
      vsync: typeof parsed.vsync === 'boolean' ? parsed.vsync : true,
      fpsCap: typeof parsed.fpsCap === 'number' ? parsed.fpsCap : 0,
      displayMode:
        parsed.displayMode === 'fullscreen' ||
        parsed.displayMode === 'borderless' ||
        parsed.displayMode === 'windowed'
          ? parsed.displayMode
          : 'fullscreen',
    };
  } catch {
    return { ...DEFAULT_DESKTOP_CONFIG };
  }
}

function writeDesktopConfig(cfg) {
  const merged = { ...readDesktopConfig(), ...cfg };
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

// Configure DirectX / Vulkan / AMD & NVIDIA discrete GPU flags before Chromium GPU process starts
const bootConfig = readDesktopConfig();

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

if (bootConfig.graphicsApi === 'vulkan') {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'vulkan');
  app.commandLine.appendSwitch('enable-features', 'Vulkan,VulkanFromANGLE,DefaultANGLEVulkan');
  app.commandLine.appendSwitch('enable-unsafe-webgpu');
} else if (bootConfig.graphicsApi === 'gl') {
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'gl');
} else {
  // Windows 11 Hardware DirectX 11/12 ANGLE path (optimal NVIDIA RTX/GTX, AMD Radeon RX/APU & Intel Arc stability)
  app.commandLine.appendSwitch('use-gl', 'angle');
  app.commandLine.appendSwitch('use-angle', 'd3d11');
}

if (!bootConfig.vsync || bootConfig.fpsCap === 0 || bootConfig.fpsCap > 60) {
  app.commandLine.appendSwitch('disable-frame-rate-limit');
  app.commandLine.appendSwitch('disable-gpu-vsync');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;
let gpuFallbackTriggered = false;

app.on('second-instance', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

// Automatic safety fallback: if Vulkan/OpenGL ANGLE driver fails on a user PC, cleanly recover with DirectX 11
app.on('child-process-gone', (_event, details) => {
  if (
    !gpuFallbackTriggered &&
    details &&
    details.type === 'GPU' &&
    details.reason !== 'clean-exit' &&
    (bootConfig.graphicsApi === 'vulkan' || bootConfig.graphicsApi === 'gl') &&
    !process.env.KARAYIP_GPU_FALLBACK_DONE
  ) {
    gpuFallbackTriggered = true;
    process.env.KARAYIP_GPU_FALLBACK_DONE = '1';
    writeDesktopConfig({ graphicsApi: 'd3d11' });
    app.relaunch();
    app.exit(0);
  }
});

function applyWindowDisplayMode(win, mode) {
  if (!win || win.isDestroyed()) return;
  if (mode === 'fullscreen') {
    win.setFullScreen(true);
    win.setMenuBarVisibility(false);
  } else if (mode === 'borderless') {
    win.setFullScreen(false);
    win.maximize();
    win.setMenuBarVisibility(false);
  } else {
    win.setFullScreen(false);
    if (win.isMaximized()) win.unmaximize();
    win.setSize(1440, 860, true);
    win.center();
    win.setMenuBarVisibility(false);
  }
}

function getCpuHardwareSummary() {
  const cpus = os.cpus() || [];
  return {
    model: (cpus[0]?.model || '').replace(/\s+/g, ' ').trim(),
    cores: cpus.length || 1,
    speedMhz: cpus[0]?.speed || 0,
    ramGb: Math.max(1, Math.round((os.totalmem() / 1024 ** 3) * 10) / 10),
    osRelease: os.release(),
  };
}

function createMainWindow() {
  const cfg = readDesktopConfig();
  const distRoot = path.join(__dirname, '..', 'dist');
  const iconPath = path.join(__dirname, 'icon.ico');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#06101a',
    title: 'Karayip Sancakları — Black Flag Resynced PC',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    fullscreen: cfg.displayMode === 'fullscreen',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      webgl: true,
    },
  });

  if (cfg.displayMode === 'borderless') {
    mainWindow.maximize();
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && mainWindow && !mainWindow.isDestroyed()) {
      event.preventDefault();
      const nextMode = mainWindow.isFullScreen() ? 'windowed' : 'fullscreen';
      writeDesktopConfig({ displayMode: nextMode });
      applyWindowDisplayMode(mainWindow, nextMode);
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL('app://karayip/index.html');
  }

  if (!devUrl && !fs.existsSync(path.join(distRoot, 'index.html'))) {
    mainWindow.loadURL(
      'data:text/html;charset=utf-8,<h1>Dist klasoru bulunamadi (npm run build calistirin)</h1>'
    );
  }
}

if (gotSingleInstanceLock) {
  app.whenReady().then(() => {
    const distRoot = path.resolve(__dirname, '..', 'dist');

    protocol.handle('app', (request) => {
      const urlObj = new URL(request.url);
      let relPath = decodeURIComponent(urlObj.pathname || '/');
      if (relPath === '/' || relPath === '') relPath = '/index.html';
      const safeRel = relPath.replace(/^\/+/, '');
      let filePath = path.resolve(distRoot, safeRel);
      let validFile = false;
      try {
        validFile =
          filePath.startsWith(distRoot) &&
          fs.existsSync(filePath) &&
          !fs.statSync(filePath).isDirectory();
      } catch {
        validFile = false;
      }
      if (!validFile) {
        filePath = path.join(distRoot, 'index.html');
      }
      return net.fetch(pathToFileURL(filePath).toString());
    });

    ipcMain.handle('desktop:get-config', () => readDesktopConfig());

    ipcMain.handle('desktop:save-config', (_evt, cfg) => {
      return writeDesktopConfig(cfg || {});
    });

    ipcMain.handle('desktop:apply-display-mode', (_evt, mode) => {
      writeDesktopConfig({ displayMode: mode });
      applyWindowDisplayMode(mainWindow, mode);
    });

    ipcMain.handle('desktop:relaunch', (_evt, cfg) => {
      if (cfg) writeDesktopConfig(cfg);
      app.relaunch();
      app.exit(0);
    });

    ipcMain.handle('desktop:get-gpu-info', async () => {
      const cpu = getCpuHardwareSummary();
      try {
        const info = await app.getGPUInfo('complete');
        const featureStatus = app.getGPUFeatureStatus();
        const rawGpus = Array.isArray(info?.gpuDevice) ? info.gpuDevice : [];
        return {
          gpus: rawGpus.map((d) => ({
            vendorId: d.vendorId,
            deviceId: d.deviceId,
            description: d.description || '',
            driverVendor: d.driverVendor || '',
            driverVersion: d.driverVersion || '',
            active: Boolean(d.active),
          })),
          cpu,
          featureStatus,
          activeApi: readDesktopConfig().graphicsApi,
          platform: process.platform,
          arch: process.arch,
        };
      } catch {
        return {
          gpus: [],
          cpu,
          activeApi: readDesktopConfig().graphicsApi,
          platform: process.platform,
          arch: process.arch,
        };
      }
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

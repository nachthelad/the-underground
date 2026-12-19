'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, ipcMain, Menu, net, protocol, shell } = require('electron');
const { resolveAppAssetPath } = require('./protocolPath.cjs');
const {
  REPO_API_LATEST_URL,
  REPO_RELEASES_URL,
  isAllowedReleaseUrl,
  parseGitHubRelease,
} = require('./updateCheck.cjs');

const APP_ORIGIN = 'app://the-underground';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.ico');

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

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const resolved = resolveAppAssetPath(DIST_DIR, request.url);
    if (!resolved) {
      return new Response('Forbidden', { status: 403 });
    }

    let targetPath = resolved;
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
      targetPath = path.join(targetPath, 'index.html');
    }

    if (!fs.existsSync(targetPath)) {
      return new Response('Not Found', { status: 404 });
    }

    return net.fetch(pathToFileURL(targetPath).toString());
  });
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 960,
    height: 540,
    minWidth: 480,
    minHeight: 270,
    useContentSize: true,
    backgroundColor: '#090b10',
    title: 'The Underground',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const toggleFullscreen = () => {
    const next = !win.isFullScreen();
    win.setFullScreen(next);
    return next;
  };

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (
      input.key === 'F11' ||
      (input.alt && input.key === 'Enter')
    ) {
      event.preventDefault();
      toggleFullscreen();
    }
  });

  win.on('enter-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', true);
  });

  win.on('leave-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', false);
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(`${devUrl.replace(/\/$/, '')}/play.html`);
  } else {
    void win.loadURL(`${APP_ORIGIN}/play.html`);
  }

  mainWindow = win;
}

ipcMain.on('desktop:quit', () => {
  app.quit();
});

ipcMain.handle('desktop:toggle-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('desktop:is-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isFullScreen();
});

ipcMain.handle('desktop:get-version', () => app.getVersion());

ipcMain.handle('desktop:check-update', async () => {
  const currentVersion = app.getVersion();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await net.fetch(REPO_API_LATEST_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `The-Underground-Desktop/${currentVersion}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        latestVersion: null,
        downloadUrl: null,
        releaseUrl: REPO_RELEASES_URL,
      };
    }
    const payload = await res.json();
    return parseGitHubRelease(payload, currentVersion);
  } catch {
    return {
      status: 'error',
      currentVersion,
      latestVersion: null,
      downloadUrl: null,
      releaseUrl: REPO_RELEASES_URL,
    };
  } finally {
    clearTimeout(timeout);
  }
});

ipcMain.handle('desktop:open-update', async (_event, targetUrl) => {
  const safeUrl = isAllowedReleaseUrl(targetUrl) ? targetUrl : REPO_RELEASES_URL;
  await shell.openExternal(safeUrl);
  return true;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerAppProtocol();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

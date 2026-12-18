const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

const SAFE_SAVE_KEY = /^[a-zA-Z0-9_-]{1,48}$/;

function getSavesDir() {
  const dir = path.join(app.getPath('userData'), 'saves');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getSaveFilePath(key) {
  if (typeof key !== 'string' || !SAFE_SAVE_KEY.test(key)) {
    return null;
  }
  return path.join(getSavesDir(), `${key}.json`);
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#090b10',
    title: 'Redline City',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  // F11 or Alt+Enter toggles fullscreen natively
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isAltEnter = input.alt && input.key.toLowerCase() === 'enter';
    if (input.key === 'F11' || isAltEnter) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  // Load offline built dist/index.html directly from disk
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (process.env.REDLINE_DEV_URL) {
    mainWindow.loadURL(process.env.REDLINE_DEV_URL);
  } else {
    mainWindow.loadFile(distIndex);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.on('save:readSync', (event, key) => {
  const filePath = getSaveFilePath(key);
  if (!filePath || !fs.existsSync(filePath)) {
    event.returnValue = null;
    return;
  }
  try {
    event.returnValue = fs.readFileSync(filePath, 'utf8');
  } catch {
    event.returnValue = null;
  }
});

ipcMain.handle('save:write', async (_event, key, value) => {
  const filePath = getSaveFilePath(key);
  if (!filePath || typeof value !== 'string') return false;
  try {
    const tmpPath = `${filePath}.tmp`;
    await fs.promises.writeFile(tmpPath, value, 'utf8');
    await fs.promises.rename(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('window:toggleFullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('window:isFullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
});

ipcMain.handle('app:getUserDataPath', () => {
  return getSavesDir();
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

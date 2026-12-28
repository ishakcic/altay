const { app, BrowserWindow, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');

const storageFilePath = () => path.join(app.getPath('userData'), 'altay-oem-storage.json');

let storageCache = null;
let storageNotice = null;

function readStorage(file) {
  const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Geçersiz depolama biçimi');
  return parsed;
}

function loadStorageFile() {
  if (storageCache !== null) return storageCache;
  const file = storageFilePath();
  const bak = file + '.bak';
  const exists = fs.existsSync(file);
  if (exists) {
    try {
      storageCache = readStorage(file);
      return storageCache;
    } catch (err) {
      console.error('Yerel depolama dosyası okunamadı:', err);
      // Bozuk dosyanın kopyasını sakla; bu başarısız olursa hata fırlar ve üzerine yazılmaz
      fs.copyFileSync(file, file + '.corrupt-' + Date.now());
    }
  }
  if (fs.existsSync(bak)) {
    storageCache = readStorage(bak);   // yedek de bozuksa hata fırlar
    storageNotice = 'Veri dosyası okunamadığı için son yedek yüklendi. En son yaptığınız değişiklik eksik olabilir.';
    return storageCache;
  }
  if (exists) throw new Error('Veri dosyası bozuk ve yedek yok: ' + file);
  storageCache = {};   // gerçek ilk kurulum
  return storageCache;
}

function saveStorageFile() {
  try {
    const file = storageFilePath();
    const tmp = file + '.tmp';
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(storageCache || {}), 'utf-8');
    // Mevcut dosya sağlamsa bir önceki sürüm olarak sakla
    if (fs.existsSync(file)) {
      try { readStorage(file); fs.copyFileSync(file, file + '.bak'); } catch (e) { console.error('Yedek alınamadı:', e); }
    }
    try {
      fs.renameSync(tmp, file);
    } catch (renameErr) {
      if (renameErr && (renameErr.code === 'EPERM' || renameErr.code === 'EBUSY')) {
        fs.copyFileSync(tmp, file);
        try { fs.unlinkSync(tmp); } catch (_e) {}
      } else {
        throw renameErr;
      }
    }
    return true;
  } catch (err) {
    console.error('Yerel depolama dosyası kaydedilemedi:', err);
    return false;
  }
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isSafeStorageKey = (key) => typeof key === 'string' && key.length > 0 && key.length <= 160 && !FORBIDDEN_KEYS.has(key);

function registerStorageIpc() {
  ipcMain.on('storage:get-sync', (event, key) => {
    if (!isSafeStorageKey(key)) { event.returnValue = null; return; }
    const data = loadStorageFile();
    event.returnValue = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
  });
  ipcMain.on('storage:set-sync', (event, key, value) => {
    if (!isSafeStorageKey(key)) { event.returnValue = false; return; }
    const data = loadStorageFile();
    data[key] = String(value ?? '');
    event.returnValue = saveStorageFile();
  });
  ipcMain.on('storage:remove-sync', (event, key) => {
    if (!isSafeStorageKey(key)) { event.returnValue = false; return; }
    const data = loadStorageFile();
    delete data[key];
    event.returnValue = saveStorageFile();
  });
  ipcMain.on('storage:list-sync', (event) => {
    const data = loadStorageFile();
    event.returnValue = Object.entries(data);
  });
  ipcMain.handle('storage:path', () => storageFilePath());
}


function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: `Altay Öğrenci Etkinlik Merkezi — Yönetim Paneli v${app.getVersion()}`,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#0b1116',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));
  win.maximize();

  // Open WhatsApp (wa.me), mailto, and external URLs in default system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const appIndexUrl = pathToFileURL(path.join(__dirname, 'index.html')).href.toLowerCase();
  win.webContents.on('will-navigate', (event, url) => {
    if (/^(https?:|mailto:)/i.test(url)) {
      event.preventDefault();
      shell.openExternal(url);
      return;
    }
    const norm = String(url || '').split('#')[0].split('?')[0].toLowerCase();
    if (norm !== appIndexUrl) {
      event.preventDefault();
    }
  });
}

// Pencere kapatılınca saat yanında çalışmaya devam et (uyarılar için)
const { Tray, Menu } = require('electron');
let tray = null, cikis = false;
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
  });

  app.whenReady().then(() => {
    try {
      loadStorageFile();
    } catch (err) {
      dialog.showErrorBox('Veri dosyası açılamadı', `${err.message}\n\nVeri kaybını önlemek için uygulama kapatılacak. Dosyayı silmeyin.`);
      app.exit(1);
      return;
    }
    registerStorageIpc();
    createWindow();
    if (storageNotice) dialog.showMessageBox({ type: 'warning', message: storageNotice });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => { cikis = true; });
  app.on('browser-window-created', (_e, w) => {
    if (tray) return;
    w.webContents.setBackgroundThrottling(false);
    tray = new Tray(path.join(__dirname, 'assets', 'icon.png'));
    const ac = () => { w.show(); w.focus(); };
    tray.setToolTip('Altay — uyarılar açık');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Aç', click: ac }, { label: 'Tamamen kapat', click: () => app.quit() }]));
    tray.on('click', ac);
    w.on('close', (ev) => { if (!cikis) { ev.preventDefault(); w.hide(); } });
    // Not: Taşınabilir (.exe) sürümlerde yol değişebileceği için otomatik başlatma zorlanmaz.
  });
}

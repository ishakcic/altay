const { app, BrowserWindow, WebContentsView, shell, ipcMain, dialog, session, clipboard, nativeImage, safeStorage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { createStorageStore } = require('./storage-core');

app.commandLine.appendSwitch('lang', 'tr');
const storageFilePath = () => path.join(app.getPath('userData'), 'altay-oem-storage.json');
const storageStore = createStorageStore({ fs, safeStorage, filePath: storageFilePath, logger: console });

let storageCache = null;
let storageNotice = null;

function loadStorageFile() {
  if (storageCache !== null) return storageCache;
  const loaded = storageStore.load();
  storageCache = loaded.data;
  storageNotice = loaded.notice;
  return storageCache;
}

function saveStorageFile() {
  return storageStore.save(storageCache || {});
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isSafeStorageKey = (key) => typeof key === 'string' && key.length > 0 && key.length <= 160 && !FORBIDDEN_KEYS.has(key);

function isTrustedStorageSender(event) {
  const frame = event?.senderFrame;
  if (!mainWin || mainWin.isDestroyed() || !event?.sender || event.sender !== mainWin.webContents) return false;
  const isMain = !frame || frame === event.sender.mainFrame || frame.parent === null || frame.isMainFrame === true;
  if (!isMain) return false;
  try {
    const senderUrl = frame?.url || event.sender.getURL();
    const expectedUrl = mainWin.webContents.getURL();
    return senderUrl === expectedUrl && new URL(senderUrl).protocol === 'file:';
  } catch { return false; }
}

function registerStorageIpc() {
  ipcMain.on('pano:resim', (event, veri) => {
    if (!isTrustedStorageSender(event)) return;
    if (typeof veri === 'string' && veri.startsWith('data:image/png;base64,')) clipboard.writeImage(nativeImage.createFromDataURL(veri));
  });
  ipcMain.on('storage:get-sync', (event, key) => {
    if (!isTrustedStorageSender(event)) { event.returnValue = null; return; }
    if (!isSafeStorageKey(key)) { event.returnValue = null; return; }
    const data = loadStorageFile();
    event.returnValue = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
  });
  ipcMain.on('storage:set-sync', (event, key, value) => {
    if (!isTrustedStorageSender(event)) { event.returnValue = false; return; }
    if (!isSafeStorageKey(key)) { event.returnValue = false; return; }
    const data = loadStorageFile();
    const existed = Object.prototype.hasOwnProperty.call(data, key);
    const previous = data[key];
    data[key] = String(value ?? '');
    const saved = saveStorageFile();
    if (!saved) {
      if (existed) data[key] = previous;
      else delete data[key];
    }
    event.returnValue = saved;
  });
  ipcMain.on('storage:remove-sync', (event, key) => {
    if (!isTrustedStorageSender(event)) { event.returnValue = false; return; }
    if (!isSafeStorageKey(key)) { event.returnValue = false; return; }
    const data = loadStorageFile();
    if (!Object.prototype.hasOwnProperty.call(data, key)) { event.returnValue = true; return; }
    const previous = data[key];
    delete data[key];
    const saved = saveStorageFile();
    if (!saved) data[key] = previous;
    event.returnValue = saved;
  });
  ipcMain.on('storage:bytes-sync', (event) => {
    if (!isTrustedStorageSender(event)) { event.returnValue = 0; return; }
    const data = loadStorageFile();
    event.returnValue = Object.entries(data).reduce((sum, [key, value]) => sum + key.length + String(value ?? '').length, 0) * 2;
  });
}


// WhatsApp Web uygulama içinde sol menüdeki sekmede WebContentsView olarak açılır
let mainWin = null;
let waView = null;
let waVisible = false;
let waLoaded = false;
let waUaReady = false;
let waLastUrl = 'https://web.whatsapp.com/';
function temizWaUa(ua) {
  return String(ua || '')
    .replace(/\s+(Electron|altay[^/ ]*)\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function waAdresi(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    if (u.hostname === 'web.whatsapp.com') return u.href;
    if (u.hostname === 'wa.me' || u.hostname === 'www.wa.me' || u.hostname === 'api.whatsapp.com') {
      const h = new URL('https://web.whatsapp.com/send');
      const tel = (u.searchParams.get('phone') || u.pathname).replace(/\D/g, '');
      if (tel) h.searchParams.set('phone', tel);
      const metin = u.searchParams.get('text');
      if (metin) h.searchParams.set('text', metin);
      return h.href.replace(/\+/g, '%20');
    }
    return null;
  } catch { return null; }
}
function ensureWaView() {
  if (!mainWin || mainWin.isDestroyed()) return null;
  const waSession = session.fromPartition('persist:whatsapp');
  const cleanUa = temizWaUa(waSession.getUserAgent());
  if (!waUaReady) {
    waUaReady = true;
    waSession.setUserAgent(cleanUa);
    const isWhatsAppOrigin = value => {
      try { const u = new URL(String(value || '')); return u.protocol === 'https:' && u.hostname === 'web.whatsapp.com'; }
      catch { return false; }
    };
    waSession.setPermissionRequestHandler((_w, izin, cb, details) => {
      const requesting = details?.requestingUrl || details?.securityOrigin || '';
      const permitted = ['clipboard-sanitized-write', 'clipboard-read', 'notifications', 'media'].includes(izin);
      cb(permitted && isWhatsAppOrigin(requesting));
    });
    waSession.setPermissionCheckHandler((_w, izin, origin) =>
      ['clipboard-sanitized-write', 'clipboard-read', 'notifications', 'media'].includes(izin) && isWhatsAppOrigin(origin));
  }
  if (!waView) {
    waView = new WebContentsView({
      webPreferences: { partition: 'persist:whatsapp', contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    const wc = waView.webContents;
    wc.setUserAgent(cleanUa);
    wc.on('before-input-event', (ev, input) => {
      if (input.type === 'keyDown' && (input.key === 'F5' || ((input.control || input.meta) && input.key.toLowerCase() === 'r'))) {
        ev.preventDefault();
        if (input.shift) wc.reloadIgnoringCache(); else wc.reload();
      }
    });
    wc.setWindowOpenHandler(({ url: target }) => {
      const waTarget = waAdresi(target);
      if (waTarget) { waLastUrl = waTarget; wc.loadURL(waTarget, { userAgent: cleanUa }).catch((e) => console.error('WhatsApp yönlendirme:', e.message)); }
      else if (/^https?:/i.test(target)) shell.openExternal(target);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (ev, hedef) => {
      if (hedef.startsWith('https://web.whatsapp.com/')) return;
      const waTarget = waAdresi(hedef);
      ev.preventDefault();
      if (waTarget) { waLastUrl = waTarget; wc.loadURL(waTarget, { userAgent: cleanUa }).catch((e) => console.error('WhatsApp navigasyon:', e.message)); }
      else if (/^https?:/i.test(hedef)) shell.openExternal(hedef);
    });
    wc.on('did-fail-load', (_ev, code, desc, failedUrl, isMainFrame) => {
      if (!isMainFrame || code === -3) return;
      console.error('WhatsApp Web yüklenemedi:', code, desc, failedUrl);
      dialog.showMessageBox(mainWin, {
        type: 'warning',
        buttons: ['Tarayıcıda aç', 'Yeniden dene', 'Kapat'],
        defaultId: 0,
        cancelId: 2,
        title: 'WhatsApp Web açılamadı',
        message: `WhatsApp Web uygulama içinde yüklenemedi (${desc || code}).`,
        detail: 'Varsayılan web tarayıcınızda açmak ister misiniz?'
      }).then(({ response }) => {
        if (response === 0) shell.openExternal(failedUrl || waLastUrl);
        else if (response === 1 && waView) wc.reloadIgnoringCache();
      }).catch(() => {});
    });
  }
  return { view: waView, cleanUa };
}
function safeBounds(b) {
  if (!b) return null;
  const x = Math.max(0, Math.round(Number(b.x) || 0));
  const y = Math.max(0, Math.round(Number(b.y) || 0));
  const width = Math.max(100, Math.round(Number(b.width) || 0));
  const height = Math.max(100, Math.round(Number(b.height) || 0));
  return { x, y, width, height };
}
function waShow(bounds) {
  const ctx = ensureWaView();
  if (!ctx || !mainWin || mainWin.isDestroyed()) return;
  const b = safeBounds(bounds);
  if (!b) return;
  if (!waVisible) {
    mainWin.contentView.addChildView(ctx.view);
    waVisible = true;
  }
  ctx.view.setBounds(b);
  if (!waLoaded) {
    waLoaded = true;
    ctx.view.webContents.loadURL(waLastUrl, { userAgent: ctx.cleanUa }).catch((e) => console.error('WhatsApp Web açılamadı:', e.message));
  }
}
function waHide() {
  if (waView && waVisible && mainWin && !mainWin.isDestroyed()) {
    try { mainWin.contentView.removeChildView(waView); } catch {}
    waVisible = false;
  }
}
function waAc(url) {
  const hedef = waAdresi(url) || 'https://web.whatsapp.com/';
  waLastUrl = hedef;
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('wa:open-tab', hedef);
  }
  const ctx = ensureWaView();
  if (!ctx) { shell.openExternal(hedef); return; }
  waLoaded = true;
  ctx.view.webContents.loadURL(hedef, { userAgent: ctx.cleanUa }).catch((e) => {
    console.error('WhatsApp Web açılamadı:', e.message);
    shell.openExternal(hedef);
  });
}
function registerBackupIpc() {
  ipcMain.handle('backup:pick-folder', async (event) => {
    if (!isTrustedStorageSender(event)) return { canceled: true };
    const targetWin = BrowserWindow.fromWebContents(event.sender) || (mainWin && !mainWin.isDestroyed() ? mainWin : undefined);
    const res = await dialog.showOpenDialog(targetWin, {
      title: 'Yedek klasörünü seçin',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) {
      return { canceled: true };
    }
    const chosen = res.filePaths[0];
    return { canceled: false, path: chosen, name: path.basename(chosen) || chosen };
  });

  ipcMain.handle('backup:write-files', async (event, payload) => {
    if (!isTrustedStorageSender(event)) return { ok: false, error: 'Yetkisiz istek' };
    try {
      const baseDir = payload && typeof payload.baseDir === 'string' ? payload.baseDir.trim() : '';
      const rawFolder = payload && typeof payload.folder === 'string' ? payload.folder.trim() : '';
      const files = Array.isArray(payload && payload.files) ? payload.files : [];
      if (!baseDir || !path.isAbsolute(baseDir)) {
        return { ok: false, error: 'Geçerli bir yedek klasörü seçilmedi' };
      }
      const rootDir = path.resolve(baseDir, 'Altay-Yedek');
      const safeFolder = path.basename(rawFolder).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '') || 'Genel';
      const targetDir = path.resolve(rootDir, safeFolder);
      if (!targetDir.startsWith(rootDir + path.sep)) {
        return { ok: false, error: 'Geçersiz yedek alt klasörü' };
      }
      fs.mkdirSync(targetDir, { recursive: true });
      let count = 0;
      for (const item of files) {
        if (!Array.isArray(item) || item.length < 2) continue;
        const safeName = path.basename(String(item[0] || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
        if (!safeName || safeName === '.' || safeName === '..') continue;
        const filePath = path.resolve(targetDir, safeName);
        if (!filePath.startsWith(targetDir + path.sep)) continue;
        fs.writeFileSync(filePath, String(item[1] ?? ''), 'utf8');
        count++;
      }
      return { ok: true, count, dir: targetDir };
    } catch (err) {
      return { ok: false, error: (err && err.message) ? err.message : String(err) };
    }
  });
}

function registerWaIpc() {
  ipcMain.on('wa:show', (event, bounds) => { if (!isTrustedStorageSender(event)) return; waShow(bounds); });
  ipcMain.on('wa:bounds', (event, bounds) => {
    if (!isTrustedStorageSender(event)) return;
    if (waView && waVisible) {
      const b = safeBounds(bounds);
      if (b) waView.setBounds(b);
    }
  });
  ipcMain.on('wa:hide', (event) => { if (!isTrustedStorageSender(event)) return; waHide(); });
  ipcMain.on('wa:open', (event, url) => {
    if (!isTrustedStorageSender(event)) return;
    const hedef = waAdresi(url) || 'https://web.whatsapp.com/';
    const ctx = ensureWaView();
    if (!ctx) return;
    waLastUrl = hedef;
    waLoaded = true;
    ctx.view.webContents.loadURL(hedef, { userAgent: ctx.cleanUa }).catch((e) => console.error('WhatsApp yükleme:', e.message));
  });
  ipcMain.on('wa:reload', (event, hard) => {
    if (!isTrustedStorageSender(event) || !waView) return;
    if (hard) waView.webContents.reloadIgnoringCache();
    else waView.webContents.reload();
  });
  ipcMain.on('wa:external', (event, url) => {
    if (!isTrustedStorageSender(event)) return;
    shell.openExternal(waAdresi(url) || waLastUrl || 'https://web.whatsapp.com/');
  });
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

  mainWin = win;
  win.loadFile(path.join(__dirname, 'index.html'));
  win.maximize();

  // Open WhatsApp (wa.me), mailto, and external URLs in default system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    const wa = waAdresi(url);
    if (wa) waAc(wa);
    else if (/^(https?:|mailto:|tel:)/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const appIndexUrl = pathToFileURL(path.join(__dirname, 'index.html')).href.toLowerCase();
  win.webContents.on('will-navigate', (event, url) => {
    if (/^(https?:|mailto:|tel:)/i.test(url)) {
      event.preventDefault();
      const wa = waAdresi(url);
      if (wa) waAc(wa);
      else shell.openExternal(url);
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
function setupAutoUpdate() {
  // Portable exe kendini değiştiremez; yalnızca kurulumlu (Setup) sürüm güncellenir
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_FILE) return;
  const { autoUpdater } = require('electron-updater');
  let asking = false;
  const check = () => autoUpdater.checkForUpdates().catch((e) => console.error('Güncelleme kontrolü:', e.message));
  autoUpdater.on('error', (e) => console.error('Güncelleme hatası:', e.message));
  autoUpdater.on('update-downloaded', async (info) => {
    if (asking) return;
    asking = true;
    const { response } = await dialog.showMessageBox({
      type: 'info', buttons: ['Şimdi yeniden başlat', 'Sonra'], defaultId: 0, cancelId: 1,
      message: `v${info.version} indirildi.`, detail: 'Verileriniz korunur. "Sonra" derseniz uygulama tamamen kapanınca kurulur.'
    });
    asking = false;
    // cikis=true olmazsa tepsiye gizleme kuralı kurulumu engeller
    if (response === 0) { cikis = true; autoUpdater.quitAndInstall(); }
  });
  ipcMain.on('update:check', (event) => { if (isTrustedStorageSender(event)) check(); });

  const auto = () => { if (loadStorageFile().th_update_autocheck !== '0') check(); };
  auto();
  setInterval(auto, 4 * 60 * 60 * 1000);
}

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
    registerWaIpc();
    registerBackupIpc();
    const isLocalAppOrigin = value => {
      try { const u = new URL(String(value || '')); return u.protocol === 'file:' && !u.hostname; }
      catch { return false; }
    };
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
      const requester = details?.requestingUrl || details?.securityOrigin || '';
      callback(permission === 'media' && isLocalAppOrigin(requester) && wc === mainWin?.webContents);
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission, requestingOrigin) =>
      permission === 'media' && wc === mainWin?.webContents && isLocalAppOrigin(requestingOrigin));
    createWindow();
    setupAutoUpdate();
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

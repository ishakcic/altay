const { app, BrowserWindow, WebContentsView, shell, ipcMain, dialog, session, clipboard, nativeImage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');

app.commandLine.appendSwitch('lang', 'tr');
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
  ipcMain.on('pano:resim', (_e, veri) => {
    if (typeof veri === 'string' && veri.startsWith('data:image/png;base64,')) clipboard.writeImage(nativeImage.createFromDataURL(veri));
  });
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
    waSession.setPermissionRequestHandler((_w, izin, cb, details) => {
      const orig = String(details?.requestingUrl || _w?.getURL?.() || '');
      const okOrigin = !orig || orig.startsWith('https://web.whatsapp.com');
      cb(okOrigin && ['clipboard-sanitized-write', 'clipboard-read', 'notifications', 'media'].includes(izin));
    });
    waSession.setPermissionCheckHandler((_w, izin, origin) => {
      const okOrigin = !origin || String(origin).startsWith('https://web.whatsapp.com');
      return okOrigin && ['clipboard-sanitized-write', 'clipboard-read', 'notifications', 'media'].includes(izin);
    });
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
function registerWaIpc() {
  ipcMain.on('wa:show', (_e, bounds) => waShow(bounds));
  ipcMain.on('wa:bounds', (_e, bounds) => {
    if (waView && waVisible) {
      const b = safeBounds(bounds);
      if (b) waView.setBounds(b);
    }
  });
  ipcMain.on('wa:hide', () => waHide());
  ipcMain.on('wa:open', (_e, url) => {
    const hedef = waAdresi(url) || 'https://web.whatsapp.com/';
    const ctx = ensureWaView();
    if (!ctx) return;
    waLastUrl = hedef;
    waLoaded = true;
    ctx.view.webContents.loadURL(hedef, { userAgent: ctx.cleanUa }).catch((e) => console.error('WhatsApp yükleme:', e.message));
  });
  ipcMain.on('wa:reload', (_e, hard) => {
    if (!waView) return;
    if (hard) waView.webContents.reloadIgnoringCache();
    else waView.webContents.reload();
  });
  ipcMain.on('wa:external', (_e, url) => {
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
  ipcMain.on('update:check', check);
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
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
      const url = wc?.getURL?.() || '';
      callback(permission === 'media' && url.startsWith('file://'));
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission, requestingOrigin) => {
      const url = wc?.getURL?.() || requestingOrigin || '';
      return permission === 'media' && String(url).startsWith('file://');
    });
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

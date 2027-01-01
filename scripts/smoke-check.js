'use strict';

const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync('index.html', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const { ASSETS, matchesIntegrity } = require('./download-vendors');
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attrs]) => {
  if (/\bsrc\s*=/i.test(attrs)) return false;
  const type = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();
  return !type || ['text/javascript', 'application/javascript', 'module'].includes(type);
});
if (!inlineScripts.length) throw new Error('index.html içinde inline script bulunamadı');
inlineScripts.forEach((match, i) => new vm.Script(match[2], { filename: `index.html:inline-${i + 1}` }));
for (const file of ['main.js', 'preload.js', 'storage-core.js', 'scripts/surum.js', 'scripts/capacitor.js', 'scripts/sync-version.js', 'scripts/download-vendors.js']) {
  if (fs.existsSync(file)) new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });
}

if (/pin:\s*['"](?:1234|2222|3333)['"]/.test(html)) throw new Error('Bilinen varsayılan PIN kaynakta bulundu');
if (!html.includes('PIN_ITERATIONS = 210000')) throw new Error('PBKDF2 PIN doğrulaması yok');
const scriptTags = [...html.matchAll(/<script\b([^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*)>/gi)];
if (!scriptTags.length || scriptTags.some(([, attrs, src]) => !src.startsWith('./vendor/') || !/\bintegrity\s*=\s*["']sha384-/i.test(attrs))) {
  throw new Error('JavaScript bağımlılıkları yerel vendor olmalı ve SHA-384 ile pinlenmeli');
}
if (!html.includes('href="./vendor/fontawesome/css/all.min.css"')) throw new Error('Font Awesome yerel paketten yüklenmiyor');
if (!html.includes("s.integrity = integrity") || !html.includes("s.crossOrigin = 'anonymous'")) throw new Error('Dinamik Firebase script yükleyicisi SRI doğrulaması yapmıyor');
for (const asset of ASSETS) {
  const file = path.join('vendor', asset.file);
  if (!fs.existsSync(file)) throw new Error(`Vendor dosyası eksik: ${file}`);
  if (!matchesIntegrity(fs.readFileSync(file), asset.integrity)) throw new Error(`Vendor SHA-384 SRI doğrulaması başarısız: ${file}`);
}

if (!html.includes("k.tip === 'yeniOgrenci' && currentUser?.role === 'ogretmen'")) throw new Error('AI öğretmen rolü öğrenci ekleme guard eksik');
if (!html.includes("currentUser?.role === 'ogretmen') { showToast('Öğrenci kaydı öğretmen rolüyle yapılamaz.'")) throw new Error('Öğrenci formunda öğretmen rolü guard eksik');
if (!html.includes('dosyasının tamamı Google Gemini')) throw new Error('Gemini dosya yükleme ön bildirimi eksik');
if (!html.includes('yeniden başlatmada silinir')) throw new Error('AI anahtarının oturum belleğinde tutulduğu açıklanmıyor');
if (!html.includes("saveKeys(['ogrenciler', 'ogrBilgi']")) throw new Error('Yeni öğrenci ve grup kayıtları tek işlem olarak persist edilmiyor');

const main = fs.readFileSync('main.js', 'utf8');
const storageCore = fs.readFileSync('storage-core.js', 'utf8');
if (!main.includes('safeStorage, filePath: storageFilePath')) throw new Error('Electron safeStorage storage core’a bağlanmıyor');
if (!storageCore.includes('ALTAY-OS-SAFE-V1:') || !storageCore.includes('safeStorage.encryptString')) throw new Error('Electron yerel depolama OS şifrelemesini kullanmıyor');
if (!storageCore.includes('safeStorage.isEncryptionAvailable()')) throw new Error('OS güvenli şifreleme kullanılamadığında yazma engeli yok');
if (!main.includes('if (!saved) data[key] = previous')) throw new Error('Başarısız IPC silmesinde depolama cache geri alınmıyor');

const staticMarkup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const duplicateIds = [...staticMarkup.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(m => m[1]).filter((id, i, all) => all.indexOf(id) !== i);
if (duplicateIds.length) throw new Error(`HTML yinelenen id içeriyor: ${[...new Set(duplicateIds)].join(', ')}`);
const wwwHtml = fs.readFileSync('www/index.html', 'utf8');
if (wwwHtml !== html) throw new Error('www/index.html kaynak index.html ile eşleşmiyor');
const sw = fs.readFileSync('www/sw.js', 'utf8');
for (const asset of ['./vendor/chart.umd.min.js', './vendor/xlsx.full.min.js', './vendor/jspdf.umd.min.js', './vendor/firebase-app-compat.js', './vendor/firebase-firestore-compat.js', './vendor/firebase-auth-compat.js', './vendor/fontawesome/css/all.min.css']) {
  if (!sw.includes(asset)) throw new Error(`PWA çevrimdışı shell cache eksik: ${asset}`);
}

const { versionCodeFor } = require('./sync-version');
const expectedVersionCode = versionCodeFor(pkg.version);
const gradle = fs.readFileSync('android/app/build.gradle', 'utf8');
if (!gradle.includes(`versionCode = ${expectedVersionCode}`) || !gradle.includes(`versionName = "${pkg.version}"`)) throw new Error('Android sürümü package.json ile eşleşmiyor');
if (!html.includes(`Yönetim Paneli v${pkg.version}`) || !sw.includes(`altay-oem-v${pkg.version}`)) throw new Error('Uygulama sürümü, HTML veya service worker cache sürümü eşleşmiyor');
for (const invalid of ['1.1000.0', '1.0.1000', 'v1.0.1', '1.2']) {
  let rejected = false;
  try { versionCodeFor(invalid); } catch { rejected = true; }
  if (!rejected) throw new Error(`Geçersiz Android sürümü kabul edildi: ${invalid}`);
}

console.log(`Sözdizimi/smoke kontrolü başarılı: ${inlineScripts.length} inline script, ${ASSETS.length} SRI vendor varlığı`);

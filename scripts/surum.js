// Sürümü bir artırır. Kullanım: node scripts/surum.js [sonYayın]
const fs = require('fs');
const { syncVersion } = require('./sync-version');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const num = v => String(v || '0.0.0').replace(/^v/, '').split('.').map(Number);
const [a, b] = [num(pkg.version), num(process.argv[2])];
const top = (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0 ? a : b;
const v = `${top[0]}.${top[1]}.${top[2] + 1}`;
pkg.version = v;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
const lockPath = 'package-lock.json';
if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  lock.version = v;
  if (lock.packages?.['']) lock.packages[''].version = v;
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
}
for (const f of ['index.html', 'www/index.html']) {
  if (fs.existsSync(f)) {
    let txt = fs.readFileSync(f, 'utf8');
    txt = txt.replace(/APP_VERSION = '[^']+'/, `APP_VERSION = '${v}'`);
    txt = txt.replace(/(<title>Altay Öğrenci Etkinlik Merkezi — Yönetim Paneli v)[^<]+(<\/title>)/, `$1${v}$2`);
    txt = txt.replace(/(<strong>Altay ÖEM · v)[^<]+(<\/strong>)/, `$1${v}$2`);
    txt = txt.replace(/(id="appVersionBadge">v)[^<]+(<\/span>)/, `$1${v}$2`);
    txt = txt.replace('Güvenlik & Rol Girişi (SHA-256)', 'Güvenlik & Rol Girişi (PBKDF2-SHA-256)');
    txt = txt.replace('Tüm PIN kodları tarayıcıda <strong>SHA-256</strong> özeti olarak saklanır (düz metin tutulmaz).', 'PIN kodları rastgele salt ile PBKDF2-SHA-256 kullanılarak türetilir; düz metin saklanmaz.');
    txt = txt.replace('title="SHA-256 özetli"', 'title="PBKDF2-SHA-256 ile türetilmiş"');
    txt = txt.replace('Kullanıcı SHA-256 şifre ile oluşturuldu.', 'Kullanıcı PIN’i PBKDF2-SHA-256 ile güvenli biçimde kaydedildi.');
    fs.writeFileSync(f, txt);
  }
}
const readmePath = 'README.md';
if (fs.existsSync(readmePath)) {
  const readme = fs.readFileSync(readmePath, 'utf8').replace(/v\d+\.\d+\.\d+/g, `v${v}`);
  fs.writeFileSync(readmePath, readme);
}
syncVersion(v);
const swPath = 'www/sw.js';
if (fs.existsSync(swPath)) {
  const sw = fs.readFileSync(swPath, 'utf8').replace(/altay-oem-v[^'"]+/, `altay-oem-v${v}`);
  fs.writeFileSync(swPath, sw);
}
console.log(v);

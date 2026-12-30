// Sürümü bir artırır. Kullanım: node scripts/surum.js [sonYayın]
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const num = v => String(v || '0.0.0').replace(/^v/, '').split('.').map(Number);
const [a, b] = [num(pkg.version), num(process.argv[2])];
const top = (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0 ? a : b;
const v = `${top[0]}.${top[1]}.${top[2] + 1}`;
pkg.version = v;
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
for (const f of ['index.html', 'www/index.html']) {
  if (fs.existsSync(f)) {
    let txt = fs.readFileSync(f, 'utf8');
    txt = txt.replace(/APP_VERSION = '[^']+'/, `APP_VERSION = '${v}'`);
    txt = txt.replace(/(<title>Altay Öğrenci Etkinlik Merkezi — Yönetim Paneli v)[^<]+(<\/title>)/, `$1${v}$2`);
    txt = txt.replace(/(<strong>Altay ÖEM · v)[^<]+(<\/strong>)/, `$1${v}$2`);
    txt = txt.replace(/(id="appVersionBadge">v)[^<]+(<\/span>)/, `$1${v}$2`);
    fs.writeFileSync(f, txt);
  }
}
const gradlePath = 'android/app/build.gradle';
if (fs.existsSync(gradlePath)) {
  const g = fs.readFileSync(gradlePath, 'utf8').replace(/versionName\s+["'][^"']+["']/, `versionName "${v}"`);
  fs.writeFileSync(gradlePath, g);
}
const swPath = 'www/sw.js';
if (fs.existsSync(swPath)) {
  const sw = fs.readFileSync(swPath, 'utf8').replace(/altay-oem-v[^'"]+/, `altay-oem-v${v}`);
  fs.writeFileSync(swPath, sw);
}
console.log(v);

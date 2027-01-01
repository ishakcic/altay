const fs = require('node:fs');
const path = require('node:path');

function versionCodeFor(version) {
  const match = String(version).match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) throw new Error(`Geçersiz Android sürüm biçimi: ${version}; x.y.z bekleniyor.`);
  const [major, minor, patch] = match.slice(1).map(Number);
  if (minor >= 1000 || patch >= 1000) {
    throw new Error('Android sürümünde minor ve patch bileşenleri 1000’den küçük olmalıdır.');
  }
  const code = major * 1_000_000 + minor * 1_000 + patch;
  if (!Number.isSafeInteger(code) || code < 1 || code > 2_100_000_000) {
    throw new Error(`Android versionCode sınır dışında: ${code}`);
  }
  return code;
}

function syncVersion(version) {
  const gradlePath = path.resolve(__dirname, '../android/app/build.gradle');
  const gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!/versionCode\s*=\s*\d+/.test(gradle) || !/versionName\s*=\s*["'][^"']+["']/.test(gradle)) {
    throw new Error('build.gradle içinde versionCode veya versionName satırı bulunamadı.');
  }
  const code = versionCodeFor(version);
  const updated = gradle
    .replace(/versionCode\s*=\s*\d+/, `versionCode = ${code}`)
    .replace(/versionName\s*=\s*["'][^"']+["']/, `versionName = "${version}"`);
  fs.writeFileSync(gradlePath, updated);
  return code;
}

if (require.main === module) {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
  console.log(`Android sürümü eşitlendi: ${pkg.version} (versionCode ${syncVersion(pkg.version)})`);
}

module.exports = { versionCodeFor, syncVersion };

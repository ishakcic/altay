const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { syncVersion } = require('./sync-version');

const root = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: isWindows
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

function runNpx(args) {
  run(isWindows ? 'npx.cmd' : 'npx', args);
}

function sync() {
  const www = path.join(root, 'www');
  const android = path.join(root, 'android');
  run(process.execPath, [path.join(root, 'scripts/download-vendors.js')]);
  fs.mkdirSync(www, { recursive: true });
  fs.copyFileSync(path.join(root, 'index.html'), path.join(www, 'index.html'));
  fs.cpSync(path.join(root, 'vendor'), path.join(www, 'vendor'), { recursive: true });
  if (!fs.existsSync(android)) runNpx(['cap', 'add', 'android']);
  runNpx(['cap', 'sync', 'android']);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  syncVersion(pkg.version);
}

const action = process.argv[2] || 'sync';
if (action === 'sync') {
  sync();
} else if (action === 'build') {
  sync();
  run(isWindows ? 'gradlew.bat' : './gradlew', ['assembleDebug'], path.join(root, 'android'));
} else if (action === 'open') {
  runNpx(['cap', 'open', 'android']);
} else {
  console.error(`Bilinmeyen Capacitor işlemi: ${action}`);
  process.exit(2);
}

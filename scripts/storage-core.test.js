'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ENCRYPTED_PREFIX, createStorageStore } = require('../storage-core');

function fakeSafeStorage(available = true) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: text => Buffer.from(`test-only:${text}`, 'utf8'),
    decryptString: buffer => {
      const text = buffer.toString('utf8');
      if (!text.startsWith('test-only:')) throw new Error('bad test ciphertext');
      return text.slice('test-only:'.length);
    }
  };
}

function withStore(run, safeStorage = fakeSafeStorage()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'altay-storage-'));
  const file = path.join(dir, 'store.json');
  const store = createStorageStore({
    fs,
    safeStorage,
    filePath: () => file,
    logger: { error() {} }
  });
  try { run({ dir, file, store }); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

withStore(({ file, store }) => {
  assert.equal(store.save({ ogrenciler: '[{"ad":"öğrenci"}]' }), true);
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(raw.startsWith(ENCRYPTED_PREFIX));
  assert.ok(!raw.includes('öğrenci'));
  assert.deepEqual(store.load().data, { ogrenciler: '[{"ad":"öğrenci"}]' });
});

withStore(({ file, store }) => {
  const legacy = { ogrenciler: '[{"ad":"eski"}]' };
  fs.writeFileSync(file, JSON.stringify(legacy), 'utf8');
  const loaded = store.load();
  assert.deepEqual(loaded.data, legacy);
  assert.match(loaded.notice, /şifrelenerek taşındı/);
  assert.ok(fs.readFileSync(file, 'utf8').startsWith(ENCRYPTED_PREFIX));
  assert.ok(fs.readFileSync(`${file}.bak`, 'utf8').startsWith(ENCRYPTED_PREFIX));
  assert.ok(!fs.readFileSync(`${file}.bak`, 'utf8').includes('eski'));
});

withStore(({ file, store }) => {
  const available = fakeSafeStorage(true);
  const safeStore = createStorageStore({ fs, safeStorage: available, filePath: () => file, logger: { error() {} } });
  assert.equal(safeStore.save({ version: 1 }), true);
  assert.equal(safeStore.save({ version: 2 }), true);
  fs.writeFileSync(file, '{broken', 'utf8');
  assert.deepEqual(safeStore.load().data, { version: 1 });
  assert.ok(fs.readFileSync(file, 'utf8').startsWith(ENCRYPTED_PREFIX));
  assert.ok(fs.readFileSync(`${file}.bak`, 'utf8').startsWith(ENCRYPTED_PREFIX));
});

withStore(({ file, store }) => {
  const legacy = { retained: 'not-encrypted-on-disk' };
  fs.writeFileSync(file, JSON.stringify(legacy), 'utf8');
  const unavailableStore = createStorageStore({ fs, safeStorage: fakeSafeStorage(false), filePath: () => file, logger: { error() {} } });
  const loaded = unavailableStore.load();
  assert.deepEqual(loaded.data, legacy);
  assert.match(loaded.notice, /güvenli şifreleme kullanılamadığı/);
  assert.equal(unavailableStore.save({ replaced: true }), false);
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(legacy));
});

console.log('storage-core regresyon testleri başarılı (4 senaryo).');

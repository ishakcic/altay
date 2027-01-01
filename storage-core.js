'use strict';

const ENCRYPTED_PREFIX = 'ALTAY-OS-SAFE-V1:';

function validateObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Geçersiz depolama biçimi');
  }
  return value;
}

function createStorageStore({ fs, safeStorage, filePath, logger = console }) {
  if (!fs || !safeStorage || typeof filePath !== 'function') {
    throw new TypeError('fs, safeStorage ve filePath gereklidir');
  }

  function encryptText(text) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('İşletim sistemi güvenli şifrelemesi kullanılamıyor; düz metin depolamaya izin verilmedi.');
    }
    return ENCRYPTED_PREFIX + safeStorage.encryptString(text).toString('base64');
  }

  function decodeText(raw) {
    const encrypted = raw.startsWith(ENCRYPTED_PREFIX);
    let json = raw;
    if (encrypted) {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('Şifreli veriyi açmak için işletim sistemi güvenli deposu kullanılamıyor.');
      }
      const encoded = raw.slice(ENCRYPTED_PREFIX.length);
      if (!encoded || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
        throw new Error('Şifreli depolama zarfı bozuk');
      }
      json = safeStorage.decryptString(Buffer.from(encoded, 'base64'));
    }
    return { data: validateObject(JSON.parse(json)), encrypted };
  }

  function read(file) {
    return decodeText(fs.readFileSync(file, 'utf8'));
  }

  function writeAtomic(file, text) {
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    try {
      fs.writeFileSync(tmp, text, { encoding: 'utf8', mode: 0o600, flag: 'w' });
      fs.renameSync(tmp, file);
    } catch (error) {
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
      throw error;
    }
  }

  function save(data) {
    try {
      const valid = validateObject(data);
      // Encrypt before touching the existing file: unavailable OS crypto never degrades to plaintext.
      const nextText = encryptText(JSON.stringify(valid));
      const file = filePath();
      const backup = `${file}.bak`;
      fs.mkdirSync(require('path').dirname(file), { recursive: true });

      if (fs.existsSync(file)) {
        try {
          const previous = read(file).data;
          writeAtomic(backup, encryptText(JSON.stringify(previous)));
        } catch (error) {
          // Keep an existing valid backup if the primary file is corrupt or unreadable.
          logger.error('Önceki depolama sürümü yedeklenemedi; mevcut dosya korunuyor:', error);
          if (!fs.existsSync(backup)) throw error;
        }
      }

      writeAtomic(file, nextText);
      return true;
    } catch (error) {
      logger.error('Yerel depolama dosyası kaydedilemedi:', error);
      return false;
    }
  }

  function preserveCorrupt(file) {
    const raw = fs.readFileSync(file, 'utf8');
    const preserved = raw.startsWith(ENCRYPTED_PREFIX) ? raw : encryptText(raw);
    writeAtomic(`${file}.corrupt-${Date.now()}.enc`, preserved);
  }

  function load() {
    const file = filePath();
    const backup = `${file}.bak`;
    const exists = fs.existsSync(file);
    let primaryError = null;

    if (exists) {
      try {
        const loaded = read(file);
        let notice = null;
        if (!loaded.encrypted) {
          if (save(loaded.data)) {
            notice = 'Eski yerel veri biçimi işletim sistemi güvenli deposuyla şifrelenerek taşındı.';
          } else {
            notice = 'Eski veri okunabildi ancak güvenli şifreleme kullanılamadığı için yeni kayıtlar diske yazılamıyor. Verileriniz korunuyor; desteklenen Windows ortamında açıp JSON yedeği alın.';
          }
        }
        return { data: loaded.data, notice };
      } catch (error) {
        primaryError = error;
        logger.error('Yerel depolama dosyası okunamadı:', error);
        try { preserveCorrupt(file); } catch (preserveError) {
          logger.error('Bozuk depolama dosyasının şifreli kopyası alınamadı:', preserveError);
        }
      }
    }

    if (fs.existsSync(backup)) {
      const recovered = read(backup);
      const saved = save(recovered.data);
      return {
        data: recovered.data,
        notice: saved
          ? 'Ana veri dosyası okunamadığı için şifreli yedek yüklendi ve geri kuruldu. En son değişiklik eksik olabilir.'
          : 'Ana veri dosyası okunamadığı için şifreli yedek açıldı. Güvenli yazma kullanılamadığından değişiklikler kaydedilemez.'
      };
    }

    if (exists) throw new Error(`Veri dosyası bozuk ve yedek yok: ${file}; ${primaryError?.message || ''}`);
    return { data: {}, notice: null };
  }

  return { load, save };
}

module.exports = { ENCRYPTED_PREFIX, createStorageStore };

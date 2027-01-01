'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const VENDOR = path.join(ROOT, 'vendor');
const ASSETS = [
  { file: 'chart.umd.min.js', url: 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js', integrity: 'sha384-9nhczxUqK87bcKHh20fSQcTGD4qq5GhayNYSYWqwBkINBhOfQLg/P5HG5lF1urn4' },
  { file: 'xlsx.full.min.js', url: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js', integrity: 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT' },
  { file: 'jspdf.umd.min.js', url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', integrity: 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk' },
  { file: 'firebase-app-compat.js', url: 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js', integrity: 'sha384-mLD+wdwynYnAhgHAkdPP5hroWJXJTNy5C2OhPKM55zuiV2vjzFD1LtBohaHq2Ex8' },
  { file: 'firebase-firestore-compat.js', url: 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js', integrity: 'sha384-/SBCyt0JELVRyyrOp+QG5CdnpVoAry+uw9hdherLgyZxxePtHjOvQmJU5CHymUhT' },
  { file: 'firebase-auth-compat.js', url: 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js', integrity: 'sha384-NiuRnBs5Z0OgJ12kYJLSeWxANeJN369zH3+Zn0TGVPaCH/TKmbPFqfOmmLtrj+wg' },
  { file: 'fontawesome/css/all.min.css', url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css', integrity: 'sha384-t1nt8BQoYMLFN5p42tRAtuAAFQaCQODekUVeKKZrEnEyp4H2R0RHFz0KWpmj7i8g' },
  { file: 'fontawesome/webfonts/fa-solid-900.woff2', url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-solid-900.woff2', integrity: 'sha384-YxWlWCDksuL6Ljn1HkJNPH8l+jSRIWPpMpPw3pFa0QnmLXjwV/uPwpDm/b9vn/o1' },
  { file: 'fontawesome/webfonts/fa-regular-400.woff2', url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-regular-400.woff2', integrity: 'sha384-2hgsGQjjgVclDGAvWslIa+GwYh3Bn/ztuvakT4ICpV95tadfxcw0WMPHsEKjsPVT' },
  { file: 'fontawesome/webfonts/fa-brands-400.woff2', url: 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/fa-brands-400.woff2', integrity: 'sha384-bkcB7e1rvHdmNnhkhQO4nuNk9I0RiTPMW8QUEuAB43yV0a+pj+4wcq0TqdEjkAG0' }
];

function matchesIntegrity(bytes, integrity) {
  const [algorithm, expected] = integrity.split('-', 2);
  return createHash(algorithm).update(bytes).digest('base64') === expected;
}

async function obtain(asset) {
  const target = path.join(VENDOR, asset.file);
  if (fs.existsSync(target) && matchesIntegrity(fs.readFileSync(target), asset.integrity)) return;

  const response = await fetch(asset.url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`${asset.file}: HTTP ${response.status} (${asset.url})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || !matchesIntegrity(bytes, asset.integrity)) {
    throw new Error(`${asset.file}: SHA-384 SRI özeti beklenen değerle eşleşmedi; dosya yazılmadı.`);
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(temp, bytes, { mode: 0o644, flag: 'w' });
    fs.renameSync(temp, target);
  } catch (error) {
    try { fs.rmSync(temp, { force: true }); } catch {}
    throw error;
  }
}

async function main() {
  await Promise.all(ASSETS.map(obtain));
  console.log(`Yerel vendor varlıkları SRI ile doğrulandı: ${ASSETS.length}`);
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exit(1); });
module.exports = { ASSETS, matchesIntegrity };

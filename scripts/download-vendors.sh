#!/usr/bin/env bash
set -euo pipefail

mkdir -p vendor
curl -fsSL https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js -o vendor/chart.umd.min.js
curl -fsSL https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js -o vendor/xlsx.full.min.js
curl -fsSL https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js -o vendor/jspdf.umd.min.js
curl -fsSL https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js -o vendor/firebase-app-compat.js
curl -fsSL https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js -o vendor/firebase-firestore-compat.js
curl -fsSL https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js -o vendor/firebase-auth-compat.js

echo "Tüm CDN kütüphaneleri vendor/ klasörüne indirildi."

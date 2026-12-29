# Altay Öğrenci Etkinlik Merkezi — Yönetim Paneli v1.0.6 (EXE + APK + Firebase Sync)

Bu paket, GitHub Actions üzerinde hem **Windows `.exe`** (Setup + Portable) hem de **Android `.apk`** dosyalarını otomatik olarak derlemeniz için hazırlanmıştır.

## Paket İçeriği
- `index.html` ve `www/index.html` — v1.0.6 Yönetim Paneli (Gün Batımı Cam varsayılan tema, Öğretmen Bildirimi, Kurucu Paylaşımı, MEB Denetim, açılış şifre ekranı, güncelleme sistemi ve Firebase Firestore canlı senkronizasyon)
- `main.js` ve `preload.js` — Electron masaüstü pencere ayarları ve güvenli yerel dosya depolama köprüsü (`userData/altay-oem-storage.json`)
- `package.json` — Electron ve Capacitor 6 yapılandırması (`--publish never` eklidir, `GH_TOKEN` hatası vermez)
- `capacitor.config.json` — Android APK yapılandırması (`tr.altay.oem.panel`)
- `.github/workflows/build-exe-and-apk.yml` — Windows EXE ve Android APK otomatik derleme akışı (release etiketleriyle yayınlar)
- `FIREBASE_KURULUM_REHBERI.md` — Ücretsiz Firebase Firestore + Authentication ve güvenlik kuralları kılavuzu
- `scripts/download-vendors.sh` — İsteğe bağlı %100 çevrimdışı çalışma için CDN kütüphanelerini `vendor/` klasörüne indiren yardımcı betik

## GitHub'da EXE ve APK Derleme Adımları
1. GitHub'da yeni bir **Repository** oluşturun (ör. `altay-oem`).
2. Bu ZIP içindeki **tüm dosya ve klasörleri** (gizli `.github` klasörü dahil) deponun ana dizinine yükleyin.
3. GitHub sayfasında **Actions** sekmesine girin.
4. `Altay OEM EXE ve APK Derleme` akışı otomatik başlar (başlamazsa **Run workflow** butonuna basın).
5. Otomatik **GitHub Release** yalnızca `v1.0.6` gibi bir etiket (`git tag v1.0.6 && git push origin v1.0.6`) veya manuel `workflow_dispatch` ile oluşturulur.

## Veri Güvenliği & Güncelleme
- `deleteAppDataOnUninstall: false` ayarı sayesinde uygulama kaldırılsa veya güncellense bile yerel veriler silinmez.
- Güncelleme ve buluttan veri çekme işlemleri öncesinde otomatik yerel yedek (`snapshot`) alınır.
- Firebase bağlantı bilgileri ve kurum kodu artık kaynak koda gömülü değildir; ilk kurulumda **Ayarlar → Yedek & Bulut** sekmesinden girilir.

## v1.0.6 Güvenlik & Stabilite Düzeltmeleri
- Kaynak koda gömülü Firebase `apiKey` / `projectId` / kurum kodu kaldırıldı.
- Şifresiz kullanıcı geçişi kapatıldı; kullanıcı ekleme, silme ve başkasının şifresini değiştirme işlemlerine yönetici yetki kontrolü eklendi.
- Electron için `preload.js` yerel dosya depolama köprüsü (`window.electronAPI.storage`) eklendi.
- Firestore senkronizasyonunda `stableStringify` tabanlı `merge3`, 900 KiB belge boyutu uyarısı, hata/kota bildirimi, yeniden deneme kuyruğu (`fbPendingPushKeys`) ve çevrimdışı önbellek okuması eklendi.
- Excel tarih aktarımındaki UTC saat dilimi kayması düzeltildi.
- `parseFirebaseConfigInput` önce doğrudan `JSON.parse` deneyecek şekilde sağlamlaştırıldı.
- Öğrenci silme uyarısı ve geri alma (`Geri Al`) akışı ilişkili kayıtları (`taksitler`, `ozelDersler`, `yoklama`) koruyacak şekilde güncellendi.
- GitHub Actions: imzalı `assembleRelease` desteği, güvenli Gradle sürüm güncellemesi ve etiket bazlı release yayını.

## APK Release İmza Anahtarı (Bir Kez Yapılır)
1. `keytool -genkeypair -keystore release.keystore -alias altaykey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Altay"`
2. GitHub → Settings → Secrets and variables → Actions altında şu secret değerlerini tanımlayın:
   - `ANDROID_KEYSTORE_BASE64`: `base64 -w0 release.keystore` çıktısı
   - `ANDROID_KEYSTORE_PASS`: keystore şifresi
   - `ANDROID_KEY_ALIAS`: `altaykey`
   - `ANDROID_KEY_PASS`: anahtar şifresi
3. `release.keystore` dosyasını güvenli bir yerde saklayın, depoya yüklemeyin.

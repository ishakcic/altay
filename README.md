# Altay Öğrenci Etkinlik Merkezi — Yönetim Paneli v1.0.58 (EXE + APK)

Bu kaynak paketi GitHub Actions üzerinde Windows EXE ve Android APK derlemek için hazırlanmıştır. ZIP’te gizli `.github/workflows` klasörü bulunur.

## GitHub Actions ile derleme

1. ZIP’i açıp içindeki tüm dosyaları (gizli `.github` klasörü dahil) GitHub deposunun köküne yükleyin.
2. `main`/`master` dalına push veya Actions → **Run workflow** Windows EXE ve Android APK artifact’larını oluşturur.
3. Android signing secrets’ı yoksa debug APK artifact’ı üretilir; bu APK imzalı yayın APK’sı değildir.
4. İmzalı release için secrets’ları ayarlayıp `v1.0.58` biçiminde, `package.json` sürümüyle tam eşleşen tag gönderin. Uyuşmayan tag reddedilir.
5. GitHub → Actions → çalıştırma → **Artifacts** bölümünden çıktıları indirin. İmzalı tag derlemesi ayrıca GitHub Release oluşturur.

### Android imzalama secrets’ı

Yerelde `keytool -genkeypair -keystore release.keystore -alias altaykey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Altay"` çalıştırın. GitHub → Settings → Secrets and variables → Actions altında `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS` (`altaykey`) ve `ANDROID_KEY_PASS` değerlerini tanımlayın. Keystore’u depoya koymayın; güvenli yedekleyin. İmza anahtarının kaybolması aynı uygulama kimliğiyle güncelleme yayımlamayı engelleyebilir.

## Veri ve Firebase güvenliği

- Android uygulamasını güncellemek normalde uygulama verisini korur; uygulamayı kaldırıp yeniden kurmak veya cihazı sıfırlamak yerel veriyi silebilir. Kaldırma/cihaz değiştirme öncesinde JSON veya bulut yedeği alın.
- Kaynakta Firebase proje/kurum varsayılanı yoktur. Firebase Web yapılandırma değerleri gizli anahtar değildir ve istemci paketinde görülebilir; Firestore erişimini kurallarla kısıtlayın. Eski dağıtımlardaki Firebase anahtarını gözden geçirin.
- Uygulama rolleri yerel arayüz kontrolleridir. Firebase Authentication burada tek UID üzerinden çalışır; öğretmen/sekreter rolleri Firestore’da ayrı kimlikler olarak sınırlandırılmaz. Gerçek rol bazlı veri koruması için ayrı kullanıcı kimlikleri ve sunucu tarafı doğrulama/kurallar gerekir.
- Yeni kurum/proje geçişinde otomatik bulut dinleme ve push durdurulur; önce hedef kurumdan veri çekin. Hedef boşsa ilk gönderim ayrıca onay ister.
- Electron yerel depolama IPC çağrıları yalnızca ana uygulama penceresinin ana `file:` frame’inden kabul edilir. Yine de uygulamaya güvenilmeyen içerik yüklenmemelidir.

Actions Android job’ı `package.json` sürümünü `versionName` ve türetilen `versionCode` alanlarına yazar; tag `v<package.json version>` biçiminde değilse release build başarısız olur. Bu çalışma yerel sandbox’ta Android APK/Windows EXE üretmedi; platform derlemesini GitHub Actions runner’ında doğrulayın.

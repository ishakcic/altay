# Altay GitHub Actions kaynak paketi: inceleme ve düzeltme raporu

Altay kaynak paketi 1.0.47 sürümüne güncellendi; uygulama kodu, sürümleme, PWA cache politikası ve Electron/Capacitor yapılandırmasındaki doğrulanmış sorunlar düzeltildi. Temiz `npm ci`, smoke testleri ve Capacitor Android senkronizasyonu başarılı oldu. Tam audit’te yüksek/kritik bulgu kalmadı; üretim bağımlılıkları audit’i temiz, geliştirme/derleme zincirinde altı orta uyarı sürüyor.

## Uygulanan düzeltmeler

Harici JavaScript kaynakları sürüme sabitlendi ve SHA-384 SRI ile doğrulanıyor. Dinamik Firebase yükleyicisine de SRI eklendi. PWA servis çalışanı yalnızca bu sabit URL’lerdeki script’leri cache’liyor; API ve diğer dış istekleri cache kapsamına almıyor.

Electron preload arayüzünden tüm depolamayı listeleme ve dosya yolunu döndürme yöntemleri kaldırıldı. Depolama IPC çağrıları yalnızca uygulamanın ana `file:` frame’inden kabul ediliyor ve ana süreçte anahtar doğrulamasından geçiyor. Gereken okuma, yazma ve silme işlemleri korunurken boyut ölçümü için dar kapsamlı bir API eklendi.

Eski PIN kayıtlarının PBKDF2’ye yükseltilmesi, `saveKey` senkronizasyon yolunu kullanıyor. Yeni PIN’ler rastgele salt ve PBKDF2-SHA-256 ile 210.000 iterasyonda türetiliyor. Kullanıcı arayüzündeki önceki SHA-256 açıklamaları düzeltildi.

Önceki rapordaki yedek verisi üzerinden saklı XSS bulgusu doğrulanmış bir açık değildir. Yedek/bulut durumu normalize edilirken `cleanIds()` kayıt kimliklerini izin verilen karakter kümesine indiriyor; inline olay işleyicilerine ulaşan ID’ler bu kontrolden geçiyor. Bu nedenle XSS bulgusu kapatıldı ve düzeltilmiş kaynakta doğrulanmış açık olarak listelenmiyor.

Android sürüm numarası tek bir script ile üretiliyor. `package.json`, lockfile, README, uygulama arayüzü, PWA cache adı ve Gradle sürümü 1.0.47 ile eşitlendi; Android `versionCode` 1000047 oldu. `android/gradlew` ZIP’e çalıştırılabilir izinle ekleniyor. `cap:sync`, `cap:build` ve `cap:open` POSIX shell komutları yerine Node yardımcı scriptini kullanıyor.

Electron, electron-builder ve Capacitor bağımlılıkları güncellendi. GitHub Actions Node 22 ve Java 21 kullanacak şekilde düzenlendi. Capacitor 8’in resmi Android gereksinimleriyle uyum için `minSdk` 24, `compileSdk`/`targetSdk` 36, AGP 8.13.0 ve Gradle 8.14.3 ayarlandı; Capacitor 8 geçiş kılavuzu bu taban sürümlerini belirtiyor. [1]

## Audit ve kalan bulgular

İlk kaynak arşivinde `npm audit` 21 uyarı gösteriyordu: 1 kritik, 14 yüksek ve 6 orta. Temiz kurulumdan sonraki tam audit’te 6 orta uyarı kaldı; yüksek ve kritik uyarı yok. `npm audit --omit=dev` üretim bağımlılıklarında uyarı bulmadı.

Kalan uyarılar Electron paketleme/derleme bağımlılık ağacında yoğunlaşıyor. `minimatch` advisory’leri belirli 7.x–11.0.7 aralıklarını etkiliyor. Npm’in önerdiği otomatik çözüm electron-builder’ı 26.18.0’dan 24.13.3’e majör olarak düşürüyor; bu nedenle downgrade uygulanmadı. [2] [3]

Capacitor 8 geçişi Android için gereken minimum sürümü 22’den 24’e çıkardı. Android 7.0’dan eski cihazlar artık desteklenmeyecek. Bu uyumluluk değişikliği kaynak paketine bilerek uygulanmıştır. [1]

## Doğrulama sonuçları

- `npm ci --no-audit --no-fund` temiz kurulumla tamamlandı.
- `npm test` başarılı oldu; 16 inline JavaScript bloğu sözdizimi kontrolünden geçti ve smoke kontrolleri tamamlandı.
- `npm run cap:sync` ve `npx cap doctor` başarılı oldu; Capacitor 8 Android yapılandırması “looking great” olarak raporlandı.
- `index.html`, `www/index.html` ve Android’in paketlenen HTML kopyası aynı SHA-256 değerine sahip. Kaynak sürümü ve Android Gradle `versionName` değeri 1.0.47; `versionCode` 1000047.
- `android/gradlew` çalışma izni 100755 olarak ayarlandı.
- Yerel Android `assembleDebug` denemesi tamamlanmadı: bu sandbox’taki Java 21 kurulumu Java compiler içermiyor ve Android SDK değişkenleri tanımlı değil. GitHub Actions iş akışında Temurin Java 21 kurulumu mevcut; Android APK üretildiği iddia edilmiyor.
- Windows EXE paketleme denemesi Linux sandbox’ta Wine bulunmadığı için NSIS aşamasında tamamlanmadı. İş akışındaki Windows runner build’i kaynak arşivinden doğrulanmadı; EXE dosyası teslim edilmiyor.

## Kaynak paketini çalıştırma

Node.js 22.12 veya üzeri gerekir. Temiz kurulum ve temel doğrulama için:

```bash
npm ci
npm test
npm run cap:sync
```

Windows EXE için Windows ortamında `npm run build:win`; Android APK için Android SDK ve Java 21 kurulu ortamda `npm run cap:build` kullanılabilir. Android’in yeni `minSdk` tabanı 24’tür.

## Kaynaklar

[1]: https://capacitorjs.com/docs/updating/8-0 "Capacitor 8 uygulama geçiş kılavuzu"
[2]: https://github.com/advisories/GHSA-g3hv-75wg-m249 "minimatch globparts amplification advisory"
[3]: https://github.com/advisories/GHSA-c859-jr93-m5j4 "minimatch escape output advisory"

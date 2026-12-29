# Altay Öğrenci Etkinlik Merkezi — Analiz ve Düzeltme Raporu

## Sonuç

Uygulama kaynak kodu kapsamlı statik analizden geçirildi; Electron masaüstü depolama, Firebase senkronizasyonu, Android/Capacitor akışı, form doğrulamaları ve dağıtım yapılandırmasındaki sorunlar giderildi.

## Tespit edilen ve düzeltilen sorunlar

### Kritik / yüksek öncelik

1. **Electron ve browser localStorage aynı anda yazılıyordu.**
   - Masaüstünde her kayıtta iki farklı depoya yazım yapılıyordu.
   - Bu durum eski/stale verinin geri gelmesine, kapasite ölçümünün yanıltıcı olmasına ve veri tutarsızlığına yol açabilirdi.
   - Electron ortamında artık native JSON dosyası tek kaynak olarak kullanılıyor; browser localStorage yalnızca web/Android fallback’i olarak çalışıyor.

2. **Electron depolama kullanım hesabı gerçek veriyi ölçmüyordu.**
   - Ayarlar ekranı Electron’daki `userData/altay-oem-storage.json` yerine boş/ikincil localStorage’ı ölçüyordu.
   - Native depolama anahtarlarını listeleyen güvenli IPC köprüsü eklendi.

3. **Firebase anonim oturum kodu vardı ancak Auth SDK yüklenmiyordu.**
   - Firestore güvenlik kuralları kimlik doğrulama bekliyorsa tüm senkronizasyon yazmaları reddedilebilirdi.
   - `firebase-auth-compat.js` hem ilk yükleme hem de çevrim içi dinamik yükleme akışına eklendi.

4. **Firebase bağlantı ayarları kaldırılmış ancak kullanıcıya tekrar girme alanı bırakılmamıştı.**
   - Bu nedenle yeni APK doğrudan “Bağlı Değil” durumunda kalıyor ve kullanıcı yapılandırma yapamıyordu.
   - Mevcut Altay Firebase yapılandırması varsayılan olarak geri getirildi; ayrıca Ayarlar → Yedek & Bulut bölümüne kurum kodu, Config JSON, “Kaydet ve Bağlan” ve “Yerel Moda Geç” alanları eklendi. Kullanıcı kendi Firebase projesini de girebilir.

5. **Toplu Firebase gönderiminde belge boyutu kontrolü yoktu.**
   - Tek modül Firestore belge sınırını aşarsa batch işlemi tümden başarısız olabiliyordu.
   - Gönderim öncesi modül boyutu kontrolü ve anlaşılır hata bildirimi eklendi.

### Orta öncelik

6. **Yeni kullanıcı ve şifre değişikliği fonksiyonlarında yalnızca HTML doğrulamasına güveniliyordu.**
   - Fonksiyonlar doğrudan çağrıldığında boş veya 4 karakterden kısa şifre üretilebiliyordu.
   - JavaScript seviyesinde kullanıcı adı ve minimum 4 karakter doğrulaması eklendi.

7. **Capacitor senkronizasyon komutu yeni projede Android platformunu kendiliğinden eklemiyordu.**
   - `npm run cap:sync` daha önce `android platform has not been added yet` hatası veriyordu.
   - Komut artık Android klasörü yoksa `npx cap add android` çalıştırıyor, sonra sync yapıyor.
   - `cap:build` ve `cap:open` komutları eklendi.

8. **Capacitor `bundledWebRuntime` deprecated uyarısı veriyordu.**
   - Artık kullanılmayan ayar kaldırıldı.

9. **Kaynak ve mobil web kopyasının ayrışma riski vardı.**
   - Düzeltilmiş `index.html`, `www/index.html` ile eşitlendi; Capacitor sync bunu Android assets klasörüne de kopyalıyor.

## Doğrulama

- Inline JavaScript sözdizimi: **başarılı** (`node --check`)
- `main.js` sözdizimi: **başarılı**
- `preload.js` sözdizimi: **başarılı**
- HTML ve `www/index.html` eşitliği: **başarılı**
- Tekrarlanan HTML id taraması: **306 id / 306 benzersiz**
- `npm install`: **başarılı**
- `npm run cap:sync`: **başarılı**
- Android platformunun otomatik eklenmesi: **başarılı**
- Electron Builder CLI/config erişimi: **başarılı**
- Android APK build: **kod senkronizasyonu başarılı; APK aşaması ortamda Android SDK bulunmadığı için çalışmadı**

APK derlemek için Android Studio/SDK kurulu bir makinede:

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
npm run cap:build
```

Windows EXE için:

```bash
npm install
npm run build:win
```

## Bilinen ürün notları

- Uygulama hâlâ CDN tabanlı Chart.js, SheetJS, jsPDF, Font Awesome ve Firebase kullanıyor. Tam çevrimdışı kullanım için `scripts/download-vendors.sh` çalıştırılıp HTML script referanslarının vendor dosyalarına çevrilmesi gerekir.
- Electron masaüstü depolaması senkron IPC kullandığı için büyük veri kümelerinde ana işlemciyi kısa süreli bloklayabilir. Mevcut veri boyutu için güvenli ve uyumludur; sonraki büyük ölçek adımında async IPC’ye taşınabilir.
- Firebase ayarları varsayılan Altay projesiyle gelir; farklı Firebase projesi kullanılacaksa Ayarlar → Yedek & Bulut bölümündeki alanlardan değiştirilebilir.

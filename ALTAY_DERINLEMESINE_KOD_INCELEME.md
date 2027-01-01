# Altay uygulaması — derinlemesine kod incelemesi

## Genel değerlendirme

Altay; öğrenci, personel, yoklama, ödeme, sağlık/ilaç, yedek ve Firebase eşitleme işlevleri olan; Electron masaüstü ve Capacitor Android kabuklarında çalışan yerel-öncelikli bir yönetim panelidir. İncelemede, uygulama içi rol sınırını AI asistanı üzerinden aşan doğrulanmış bir yetki hatası, cihazda açık biçimde saklanan hassas kayıtlar, hata durumunda yanlış başarı/ eşitleme davranışı ve ağ bağlantısına bağımlı paketleme bulundu.

**Karar: Değişiklik gerekli.** Özellikle öğretmen rolüyle öğrenci oluşturulması ve yerel hassas verilerin korunması ele alınmadan, rol sınırları veya PIN kilidi gerçek erişim güvenliği gibi değerlendirilmemelidir.

Önem dereceleri: **P1** yüksek risk/öncelikli düzeltme; **P2** önemli işlev, gizlilik veya doğrulama açığı; **P3** düşük risk/iyileştirme. Bulgular, yüklenen ZIP’teki dosya ve satırlara göre verilmiştir.

## P1 — AI asistanı öğretmen rolüne kapalı olması gereken öğrenci kaydını açabiliyor

**Kanıt:** `index.html:6144-6147` öğretmenlerin `ogrenciler` sekmesine girmesine izin veriyor. Normal öğrenci kayıt fonksiyonu `index.html:7629` içinde yalnızca `admin` ve `sekreter` rollerine açılmış. Buna karşılık AI yetki eşlemesi `index.html:10274-10280` içinde `yeniOgrenci` işlemini yalnızca `ogrenciler` sekmesine bağlayıp sekmeye erişim kontrolü yapıyor. İşlemin kendisi `index.html:9734-9742` aralığında doğrudan `state.ogrenciler` ve `state.ogrBilgi` üzerine yazıyor; korunan `saveOgrenci` fonksiyonunu kullanmıyor.

**Etki:** Öğretmen, normal arayüzden engellenen öğrenci kaydını AI asistanına komut verip onaylayarak oluşturabilir. Bu, tanımlı rol kuralıyla çelişir ve asistan üzerinden yapılan yazma işlemlerinin tamamında benzer tutarsızlık ihtimali doğurur.

**Düzeltme:** AI eylemlerini sekme görünürlüğünden ayrı, eylem bazlı rol politikasıyla denetleyin. `yeniOgrenci` için `admin/sekreter` şartını işlem kartı hazırlanırken ve kayıt uygulanırken doğrulayın. Mümkünse tüm AI değişikliklerini normal, yetki denetimli servis fonksiyonlarından geçirin.

**Doğrulama:** Öğretmen hesabında AI üzerinden yeni öğrenci komutu verilip onaylandığında kayıt oluşmamalı; yönetici ve sekreter hesaplarında oluşmalı. Aynı test tüm AI yazma eylemleriyle tekrarlanmalı.

## P1 — PIN kilidi hassas yerel veriyi şifrelemiyor

**Kanıt:** Electron ana süreci tüm uygulama verisini `JSON.stringify(storageCache)` ile `altay-oem-storage.json` dosyasına yazıyor (`main.js:43-63`). Renderer, Electron dışındaki platformlarda veriyi `localStorage` üzerinden okuyor ve yazıyor (`index.html:3253-3278`). PIN’ler PBKDF2 ile hash’leniyor (`index.html:3465-3502`), fakat öğrenci adresleri/telefonları, ilaç kayıtları, ödemeler ve personel verileri için uygulama düzeyinde şifreleme görünmüyor. Açılış kilidi arayüz katmanında (`index.html:7661-7663`); depolama dosyasını veya WebView verisini şifrelemiyor.

**Etki:** Cihaza ya da işletim sistemi kullanıcı hesabına dosya erişimi olan biri, uygulama PIN’ini bilmeden kayıtları okuyabilir veya değiştirebilir. Uygulama PIN’i, bu veriler için at-rest güvenlik sağlamaz.

**Düzeltme:** Yerel kayıtları işletim sisteminin güvenli anahtar saklama mekanizmalarına bağlı bir anahtarla şifreleyin (Windows DPAPI; Android Keystore tabanlı çözüm). Dışa aktarılan JSON/yedeklerin şifresiz olduğuna dair kullanıcıya açık uyarı ve isteğe bağlı şifreli yedek sağlayın. Sadece PIN hash’ini güçlendirmek bu sorunu çözmez.

**Doğrulama:** Test verisiyle oluşturulan Electron saklama dosyası ve Android yerel veritabanı/tercihleri ham metin olarak incelendiğinde öğrenci ve finans kayıtları okunamamalı; uygulama yeniden açılıp doğru PIN ile veriler geri çözülebilmeli.

## P1 — Firebase erişiminde uygulama rolleri sunucu tarafında ayrılmıyor

**Kanıt:** Kullanıcı rolleri uygulama içindeki `state.kullanicilar` dizisinde saklanıyor ve arayüzde uygulanıyor (`index.html:3203-3207`, `index.html:6144-6147`). Firebase girişinde tek Firebase Auth oturumu kullanılıyor (`index.html:7228-7241`); modüller kurum kodu altında doğrudan Firestore’a yazılıyor/okunuyor (`index.html:7299-7304`, `index.html:7362-7374`). Proje rehberi de aynı Firebase UID’sinin tüm yerel rollerde kullanıldığını ve rol bazlı sunucu denetimi olmadığını açıkça belirtiyor (`FIREBASE_KURULUM_REHBERI.md:56-60`).

**Etki:** Öğretmen/sekreter rolleri Firestore güvenlik kuralı değildir. Bir kullanıcı veya cihaz, aynı Firebase UID’siyle tüm modül belgelerine erişebilir; yerel sekme gizleme ve PIN, buluttaki veriyi rol bazında korumaz. Bu özellikle birden fazla personelin aynı bulut projesini kullanmasında önemlidir.

**Düzeltme:** Her gerçek kullanıcı için ayrı Firebase Auth kimliği ve sunucu tarafında doğrulanabilir rol/kurum üyeliği kullanın. Firestore Rules içinde kurum ve rol erişimini kontrol edin. Uygulama içi rolü tek başına bulut yetkilendirmesi olarak sunmayın.

**Doğrulama:** Öğretmen UID’siyle yöneticiye ait modüller okunup yazılamamalı; kurallar Emulator Suite veya staging projesinde her rol için negatif ve pozitif testlerle doğrulanmalı.

## P2 — Yerel kayıt başarısız olsa da bulut eşitlemesi başlatılabiliyor

**Kanıt:** `saveKey()` depolama yazısının sonucunu kontrol edip hata toast’ı gösteriyor; ancak başarısızlıkta da `scheduleFirestorePushKey(key)` çağrısını sürdürüyor (`index.html:3709-3723`). Electron ana süreci yazma hatasında `false` döndürüyor (`main.js:43-63`). Renderer’ın `safeRemove()` metodu ise Electron `removeItem()` dönüş değerini yok sayıyor (`index.html:3274-3278`); ana süreç silme işlemi için de başarı/başarısızlık döndürüyor (`main.js:92-98`).

**Etki:** Disk dolu veya dosya yazılamıyor durumunda değişiklik sadece bellekte kalabilir; buna rağmen buluta gönderilmeye çalışılır. Silme işlemi diske yazılamazsa arayüzde silinmiş görünen değer uygulama yeniden başladığında geri gelebilir. Modül işlemleri, `saveKey()` başarısızlığını çoğunlukla işlem seviyesinde ele almıyor.

**Düzeltme:** Yerel yazma başarısızsa eşitleme kuyruğuna eklemeyin; işlemi başarısız sayıp bellekteki değişikliği geri alın veya belirgin bir “kaydedilmedi” durumu gösterin. `safeRemove()` sonucunu da kontrol edip çağıranlara bildirin. Başarı toast’larını kayıt sonucu doğrulanana kadar göstermeyin.

**Doğrulama:** Dosya yazma/silme hatası enjekte edilen testte ne yanlışlıkla başarı gösterilmeli ne de uzak eşitleme tetiklenmeli; uygulama yeniden başlatıldığında bellek ve disk/Firestore durumu birbiriyle tutarlı kalmalı.

## P2 — EXE ve Android paketi harici CDN’lere bağımlı; yerel vendor indirme yolu kullanılmıyor

**Kanıt:** Grafik, XLSX, PDF ve Firebase JavaScript dosyaları doğrudan CDN URL’lerinden yükleniyor (`index.html:27-33`). `scripts/download-vendors.sh` bu dosyaları `vendor/` içine indiriyor (`scripts/download-vendors.sh:4-10`), ancak HTML’de bu yerel kopyalara başvuru yok. CI akışında da bu script çalıştırılmıyor (`.github/workflows/build-exe-and-apk.yml:26-28`, `53-55`). Electron paket listesinde `vendor/**/*` bulunması (`package.json:40-46`) dosyaları kendi başına oluşturmaz. Yüklenen ZIP’te `vendor/` klasörü yok.

**Etki:** İnternet veya ilgili CDN erişimi yokken Chart.js, SheetJS, jsPDF ve Firebase SDK yüklenemez. Özellikle grafik, Excel/PDF dışa aktarma ve bulut işlevleri çalışmayabilir. Android’de servis çalışanı daha önce önbelleğe alınmış CDN dosyalarını sunabilir; bu ilk çevrimdışı açılışta veya Electron `file://` çalıştırmasında güvenilir yerel paketleme garantisi değildir.

**Düzeltme:** Bağımlılıkları sürümü sabit yerel dosyalara paketleyip SRI/doğrulama korumasını koruyun veya gerçekten ağ zorunluysa uygulamada çevrimdışı özellik durumlarını açıklayın. `download-vendors.sh` kullanılıyorsa CI’da çağırın ve HTML’in yerel dosyaları gerçekten yüklediğini doğrulayın.

**Doğrulama:** Temiz kurulumda ağ erişimini kapatıp EXE ve APK’da grafik, rapor, Excel/PDF dışa aktarma, temel öğrenci kayıt ve Firebase yokken yerel çalışma senaryolarını test edin.

## P2 — AI anahtarı “kaydedildi” deniyor, fakat yeniden başlatmada kayboluyor

**Kanıt:** AI anahtarı açıkça yalnız bellekte tutuluyor (`index.html:9207-9209`). Anahtar doğrulandıktan sonra `apiKey` değişkenine atanıp kullanıcıya “kaydedildi” mesajı gösteriliyor (`index.html:10165-10177`); kalıcı depolamaya yazılmıyor.

**Etki:** Uygulama veya pencere yeniden başladığında Gemini özellikleri anahtarı tekrar isteyebilir. “Kaydedildi” mesajı kalıcılık beklentisi yaratır ve ayar davranışını yanıltıcı kılar. Bellekte tutma, kalıcı API anahtarı bırakmamak için bilinçli tercih olabilir; hata, bunun arayüzde açıklanmamasıdır.

**Düzeltme:** Kalıcılık istenmiyorsa mesajı “bu oturum için etkinleştirildi; uygulama kapanınca yeniden girin” olarak değiştirin. Kalıcılık gerekiyorsa anahtarı düz `localStorage` yerine OS güvenli kasasında saklayın.

**Doğrulama:** Anahtar ekleme, uygulamayı kapatıp açma ve beklenen davranış; Windows ve Android’de ayrı ayrı test edilmeli.

## P2 — AI istekleri ve yüklenen menü dosyası Google’a gönderiliyor; aktarım öncesi açık bildirim gerekli

**Kanıt:** AI komut metni, sistem talimatı ve varsa ses girdisi Google Generative Language API’sine gönderiliyor (`index.html:10013-10024`). Menü PDF/resmi, kullanıcı dosya seçtikten sonra API isteğinin `inlineData` alanına eklenip aynı servise iletiliyor (`index.html:10658-10679`). Bu dosya yükleme yolunda aktarım öncesi ayrıca bir onay adımı yok.

**Etki:** Personel öğrenci adı, sağlık bilgisi veya başka kişisel veri içeren bir dosya/komutla çalışıyorsa bu içerik üçüncü taraf AI servisine gider. Uygulama bir kullanıcı API anahtarı kullansa da bu, verinin Google’a gönderildiği gerçeğini değiştirmez.

**Düzeltme:** AI ayarlarında ve ilk PDF/ses kullanımında hangi verilerin hangi servise gönderildiğini, saklama/işleme sorumluluğunu ve yerel alternatifleri net biçimde açıklayın. PDF yüklemeden hemen önce dosyanın Google’a gönderileceğini gösteren onay ekleyin; mümkünse kişisel verileri ayıklama veya AI kullanmadan işleme yolu sunun.

**Doğrulama:** Ağ isteği kayıtlarında API’ye giden alanlar gözden geçirilmeli; kullanıcıya gösterilen açıklama gerçek gönderim kapsamıyla eşleşmeli ve onay verilmeden dosya isteği yapılmamalı.

## P2 — Testler davranışı değil, ağırlıklı olarak sözdizimini denetliyor

**Kanıt:** `npm test`, `scripts/smoke-check.js` dosyasını çalıştırıyor (`package.json:10-19`). Smoke script’i 16 inline JavaScript bloğunu parse ediyor, birkaç metin/versiyon koşulunu kontrol ediyor ve başarı mesajı veriyor (`scripts/smoke-check.js:1-33`). ZIP’teki Android unit/instrumentation testleri yalnız Capacitor örnek testleri (`android/app/src/test/.../ExampleUnitTest.java`, `android/app/src/androidTest/.../ExampleInstrumentedTest.java`).

**Etki:** Yetki kaçışı, PIN yükseltme, Firebase çatışma birleştirme, bozuk depolama, yedek geri yükleme, AI onay/iptal akışı ve Android eklenti yaşam döngüsü gibi davranışlar otomatik olarak sınanmıyor. Sözdizimi testinin geçmesi bu senaryolarda uygulamanın doğru çalıştığını kanıtlamaz.

**Düzeltme:** Önce P1 bulgular için regresyon testleri ekleyin. Ardından `merge3`, `saveKey`, PIN doğrulaması ve yedekleme için birim testleri; temel giriş/rol akışları için browser/Electron entegrasyon testleri ekleyin. Native eklentileri Android test runner’da en azından derleyip açılış smoke testinden geçirin.

**Doğrulama:** `npm test` rol kaçışını ve depolama başarısızlığı durumlarını yakalamalı; Android CI gerçek Gradle derlemesi ve instrumentation testlerini çalıştırmalı.

## P3 — Google Drive OAuth eklentisi uygulamaya bağlanmamış görünüyor

**Kanıt:** `GDriveAuthPlugin.java` içinde `GDriveAuth` Capacitor eklentisi bulunuyor (`android/app/src/main/java/tr/altay/oem/panel/GDriveAuthPlugin.java:23-24`). `MainActivity.java` yalnız `KlasorPlugin` ve `WaWebPlugin` eklentilerini kaydediyor (`android/app/src/main/java/tr/altay/oem/panel/MainActivity.java:6-11`). `capacitor.plugins.json` listesinde GDrive yok; `index.html` içinde de GDrive eklentisine başvuru bulunmuyor. OAuth yönlendirmesini karşılayan manifest intent-filter/çağrı zinciri görünmüyor.

**Etki:** Google Drive entegrasyonu amaçlandıysa bu sınıf tek başına uygulamada kullanılamaz; derlenmiş Capacitor köprüsüne kaydedilmemiş ve redirect yolu bağlanmamış. Güncel arayüzde bu eklentiye referans olmadığı için şu an kullanılmayan kod olarak sınıflandırılmıştır.

**Düzeltme:** Drive yedekleme özelliği planlanmıyorsa ölü kodu kaldırın. Planlanıyorsa eklentiyi doğru biçimde kaydedin, OAuth redirect’i manifestte ve Activity yaşam döngüsünde tamamlayın, uygulama arayüzüyle bağlayıp gerçek OAuth akışı testi ekleyin.

## İlk inceleme anındaki kontroller ve kapsam sınırı

Bu bulgular ilk yüklenen ZIP'teki kaynak ve o sıradaki dosya satırlarına göre yazılmıştır. Sonraki düzeltmeler dosya satırlarını değiştirmiş olabilir; güncel durum aşağıdaki 1.0.48 notlarında belirtilmiştir. Statik kod ve smoke kontrolü gerçek cihazdaki ekran akışlarını, Firebase Rules davranışını, dış ağ kesintisini veya paketlenmiş Electron davranışını tek başına kanıtlamaz.

## 1.0.48 düzeltmeleri ve son doğrulama

- Öğretmen rolü için öğrenci oluşturma engeli hem AI işleminde hem öğrenci formunda kontrol ediliyor. Yerel kayıt başarısızsa Firestore eşitlemesi yapılmaması ve başarısız işlemde belleğin geri alınması eklendi.
- Electron yerel depolama `safeStorage` ile şifreli zarfa taşındı; eski düz metin veriyi açıp taşıma, atomic yazma, kurtarma ve şifreleme kullanılamıyorsa güvenli biçimde yazmayı reddetme davranışları eklendi. Storage-core için 4 regresyon senaryosu geçti.
- JavaScript/Font Awesome çalışma zamanı varlıkları sürümü sabit yerel `vendor/` dosyalarına alındı; SHA-384 SRI doğrulaması, çevrimdışı cache ve CI/vendor senkronizasyon adımları eklendi. Artık kullanılmayan `GDriveAuthPlugin.java` kaldırıldı.
- Gemini'ye dosya gönderimi ve API anahtarının yalnız oturum belleğinde tutulması önceden açıklanıyor. Sürüm `1.0.48` olarak package, Android metadata, HTML ve service worker cache adı arasında eşitlendi.
- Son `npm test` başarılı: 16 inline script sözdizimi, SRI pinli 10 vendor varlığı ve 4 storage-core testi. Kaynak HTML, `www/index.html` ve Android paket web varlıkları eşitlendi.
- Firebase sunucu tarafı rol ayrımı hâlâ çözülmüş değildir: tek Auth UID ve tüm modüllerin tek `jsonData` alanında tutulması rol bazlı Firestore Rules'a engeldir. Rehber gerekli ayrı kimlik/claims, veri modeli geçişi ve sunucu kurallarını açıklar; bu dış Firebase değişiklikleri burada uygulanmış gibi gösterilmemelidir.
- Android WebView yerel verisi uygulamanın özel alanında ve manifest yedeklemesi kapalıdır; ancak Android'de uygulama düzeyinde at-rest şifreleme eklenmemiştir. Electron `safeStorage` koruması Android'e aktarılmaz.
- Bu ortamda Android SDK (`ANDROID_HOME`/`ANDROID_SDK_ROOT`) ve `adb` yoktur; APK Gradle derlemesi doğrulanmadı. Windows EXE derlemesi bu Linux sandbox'ında çalıştırılmadı. `npm test` geçmesi native paketlerin üretim derlemesini kanıtlamaz.

## İyi uygulanan noktalar

- Electron penceresinde `contextIsolation`, `sandbox` açık ve `nodeIntegration` kapalı (`main.js:279-284`). Depolama IPC’leri ana `file:` frame ile sınırlandırılmış (`main.js:69-74`).
- PIN’lerde yeni kayıtlar rastgele salt ve PBKDF2-SHA-256 kullanıyor (`index.html:3465-3479`); başlangıç yönetici PIN’i kriptografik rastgelelikten üretiliyor (`index.html:3446-3451`).
- Harici JavaScript dosyalarında SRI ve `crossorigin="anonymous"` kullanılmış (`index.html:27-33`).
- Electron yerel depolamada geçici dosya ve rename yaklaşımı var; bozuk veri kopyalanıp yedekten kurtarma deneniyor (`main.js:18-63`).
- AI yanıtından gelen yazma işlemleri doğrudan uygulanmak yerine kullanıcı onay kartına sunuluyor (`index.html:9775-9811`). 1.0.48'de öğretmen rolü için öğrenci oluşturma eylemine ayrıca guard eklendi; diğer AI yazma eylemleri de kendi rol politikalarına göre ayrı değerlendirilmelidir.

## İlk incelemedeki öncelikli düzeltme sırası (1.0.48 öncesi)

Aşağıdaki liste ilk yüklenen ZIP için hazırlanmıştır. Hangi maddelerin düzeltildiği ve hangi güvenlik işlerinin kaldığı bir üstteki **1.0.48 düzeltmeleri ve son doğrulama** bölümünde güncel durumlarıyla verilmiştir.

1. AI asistanındaki `yeniOgrenci` rol kaçağını kapatıp regresyon testi ekleyin.
2. Yerel veriler ve bulut eşitlemesi için gerçek erişim/şifreleme sınırlarını belirleyin; uygulama PIN’inin güvenlik sınırı olmadığını ürün metinlerinde açıkça belirtin.
3. Depolama başarısızlığında eşitlemeyi durdurup işlem sonucunu doğru raporlayın.
4. CDN kütüphanelerini gerçekten pakete dahil ederek ağsız açılış testleri ekleyin.
5. AI/PDF/ses veri aktarımını kullanıcıya aktarım öncesi açıklayın ve test kapsamını genişletin.

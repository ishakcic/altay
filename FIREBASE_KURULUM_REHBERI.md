# Firebase Firestore Kurulum Rehberi (Ücretsiz Spark Plan)

Windows `.exe` ve Android `.apk` uygulamalarının internet üzerinden **anlık olarak senkronize** çalışması için ücretsiz Firebase Firestore bağlantısı kullanılır. Kredi kartı gerekmez.

> **Önemli Güvenlik Notu:** Kaynak koda gömülü eski bir Firebase yapılandırması kullandıysanız, Firebase Console / Google Cloud Console üzerinden ilgili API anahtarını **yenileyin veya HTTP referrer / uygulama kısıtlaması ekleyin**.

## 1. Ücretsiz Proje Oluşturma
1. [Firebase Console](https://console.firebase.google.com/) adresine Google hesabınızla giriş yapın.
2. **Proje oluştur (Create a project)** butonuna tıklayın.
3. Örnek ad: `altay-oem-panel` (Google Analytics kapalı kalabilir).
4. **Proje oluştur** deyip tamamlanmasını bekleyin.

## 2. Firestore Veritabanını Açma ve Güvenlik Kuralları
1. Sol menüden **Build → Firestore Database** bölümüne girin.
2. **Create database** butonuna basın.
3. Konum olarak size en yakın bölgeyi seçin (ör. `eur3 (europe-west)`).
4. **Authentication → Sign-in method:** yalnızca **Email/Password** açık olsun (Anonymous kapalı).
5. **Authentication → Users → Add user** ile hesabı oluşturun ve **User UID** değerini kopyalayın.
6. **Authentication → Settings → User actions:** "Enable create (sign-up)" işaretini kaldırın.
7. **Firestore Database → Rules** (`KURUM_KODUNUZ` ve `KULLANICI_UID` değerlerini değiştirin):

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /institutions/KURUM_KODUNUZ/modules/{moduleId} {
      allow read, write: if request.auth != null
        && request.auth.uid == 'KULLANICI_UID';
    }
  }
}
```

8. Uygulamada **Ayarlar → Yedek & Bulut** kartından her cihazda bir kez e-posta ve şifreyle giriş yapın.

## 3. Web Uygulaması Ekleyip Yapılandırmayı Alma
1. Sol üstteki dişli simgesinden **Project settings** sayfasına gidin.
2. **Your apps** bölümünde `</>` (Web) simgesine tıklayın.
3. Uygulama adı olarak `altay-web` yazıp **Register app** deyin.
4. Ekranda çıkan `firebaseConfig` nesnesini kopyalayın.

## 4. Uygulamaya Bağlama (Önce PC, Sonra Telefon)
1. **Bilgisayarda (`.exe`):** **Ayarlar → Yedek & Bulut → Canlı Bulut Senkronizasyonu (Firebase Firestore)** kartına gelin.
   - **Kurum Kodu** belirleyin (ör. `altay-merkez`). İki cihazda da **birebir aynı** kodu yazın.
   - Kopyaladığınız `firebaseConfig` kodunu yapıştırıp **Kaydet & Bağlan** butonuna basın.
   - Mevcut verilerinizi buluta yüklemek için **Bu Cihazdan Buluta Gönder** butonuna tıklayın.
2. **Telefonda (`.apk`):** Aynı **Kurum Kodu** ve aynı `firebaseConfig` bilgisini yapıştırıp **Kaydet & Bağlan** butonuna basın.
   - Ardından **Buluttan Bu Cihaza Çek** butonuna tıklayın (çekmeden önce cihazda otomatik yedek alınır).

Artık bir cihazda yapılan her kayıt birkaç saniye içinde diğer cihaza otomatik yansır. Üst bardaki bağlantı göstergesinden canlı durumu takip edebilirsiniz.

---
*Ücretsiz Spark Plan sınırları: 1 GiB depolama, günlük 50.000 okuma, 20.000 yazma, 20.000 silme. Firestore tek belge sınırı 1 MiB olduğu için uygulama 900 KiB üzerine çıktığında uyarı verir.*


## Yetkilendirme ve kurum değiştirme uyarısı

Firestore Rules, yalnızca burada verdiğiniz `KURUM_KODUNUZ` ve `KULLANICI_UID` değerini sunucuda doğrular. Uygulamadaki admin/sekreter/öğretmen rolleri yerel kullanıcı kayıtlarından gelir; aynı Firebase Auth UID'sini kullanan bu yerel hesapları Firestore birbirinden ayıramaz. Arayüzdeki yetki kontrolü güvenlik sınırı değildir; değiştirilmiş istemci veya aynı Firebase hesabını kullanan kişi sunucu kuralları izin veriyorsa veriye erişebilir.

**Mevcut veri modeliyle öğretmen/sekreter için gerçek alan bazlı Firestore yetkisi güvenli biçimde yapılamaz.** Modüller, birden çok öğrenci/ödeme/kişisel kaydı tek `jsonData` metin alanında taşıyor. Firestore Rules bu metnin içindeki satırları/öğrenci alanlarını ayıramaz; modül belgesi okuma izni, içindeki tüm veriyi verir. Ayrıca uygulama modüllerin tamamını topluca okur ve JSON belgelerini bütünüyle yazar. Bu nedenle istemci koduna rol kontrolü eklemek veya yerel kullanıcı rolüne bakmak sunucu tarafı erişim denetimi yerine geçmez.

Gerçek rol/kurum izolasyonu isteniyorsa dağıtımdan önce şu sunucu tarafı değişiklikleri gerekir: her gerçek kişi için ayrı Firebase Auth UID'si; yalnızca güvenilir yönetim kodunun (Firebase Admin SDK) atadığı `institutionId` ve `role` custom claims; kurum üyeliğini ve role göre izin verilen işlemi doğrulayan Firestore Rules; son olarak mevcut JSON modüllerini rol/erişim sınırlarına göre ayrı belgelere/alt koleksiyonlara taşıyan veri modeli ve uygulama eşitleme değişikliği. Bu migrasyon ve kullanıcı başına Firebase kimlikleri bu kaynak ZIP'te yoktur; o yüzden burada örnek kuralı sessizce değiştirmek mevcut senkronizasyonu bozabilir veya sahte bir güvenlik hissi yaratabilir. Sunucu kuralı dağıtılana kadar Firebase Console'daki UID allowlist'ini dar tutun, kimlik bilgilerini paylaşmayın ve hiçbir zaman `allow read, write: if true` kullanmayın.

`firebaseConfig` istemci uygulamasında görülebilen web yapılandırmasıdır; gizli anahtar sayılmaz. Ancak bu, Firestore verisinin herkese açık bırakılabileceği anlamına gelmez.

Yeni kurum kodu/projesi girildiğinde uygulama eski kuruma ait yerel modülleri otomatik olarak hedefe göndermez ve canlı dinlemeyi bekletir. Önce **Buluttan Bu Cihaza Çek** ile hedefi kontrol edin. Hedef boşsa **Bu Cihazdan Buluta Gönder** ilk-yükleme onayı verir; hedefte kayıt varsa önce çekin. Kurum kodu ve Firestore Rules yolunun birebir aynı olduğundan emin olun. Kurum değiştirmeden önce ayrıca JSON yedeği indirin.

Windows masaüstü uygulamasında yerel veri dosyası Electron `safeStorage` ile işletim sisteminin güvenli deposu kullanılarak şifrelenir; eski düz metin dosyası açıldığında şifreli biçime taşınır. Android'de WebView verisi uygulamanın özel depolama alanında kalır ve manifest yedeklemeyi kapatır (`allowBackup=false`); bu sürümde Android WebView depolaması ayrıca uygulama PIN'inden türetilmiş bir anahtarla şifrelenmez. Uygulama PIN'i, cihazın işletim sistemi kilidi yerine geçmez. Cihaz kilidi/şifrelemesini etkin tutun; uygulamayı kaldırmak veya cihazı sıfırlamak yerel veriyi silebilir. Kaldırma/cihaz değişimi öncesi dışa JSON yedeği alın.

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

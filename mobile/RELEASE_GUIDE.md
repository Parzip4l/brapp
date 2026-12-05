# Panduan Rilis Brendy App (Android Play Store & iOS App Store)

- **Package / Bundle ID:** `com.gmtekno.brapp`
- **URL Aplikasi Production:** `https://brapp.gm-tekno.com/`
- **Target SDK Android:** 35 (minSdk 24)
- **Minimal iOS:** 13.0

## 1. Uji Coba APK Android Langsung (Sideload / Grup WA)
APK release sudah tersedia di:
`mobile/build/app/outputs/flutter-apk/app-release.apk`

Untuk rebuild ulang kapan saja:
```bash
cd mobile
flutter build apk --release
```

## 2. Rilis Resmi Google Play Store (Format `.aab` + Upload Keystore)
Google Play Store mewajibkan format **App Bundle (`.aab`)** yang ditandatangani dengan keystore produksi (bukan debug key):

1. Buat keystore sekali saja (simpan file & password dengan aman, jangan masuk Git):
   ```bash
   keytool -genkey -v -keystore ~/brendy-upload-keystore.jks \
     -keyalg RSA -keysize 2048 -validity 10000 -alias brendy
   ```
2. Buat `mobile/android/key.properties`:
   ```properties
   storePassword=PASSWORD_KEYSTORE
   keyPassword=PASSWORD_KEY
   keyAlias=brendy
   storeFile=/Users/muhamadsobirin/brendy-upload-keystore.jks
   ```
3. Hubungkan `key.properties` di `mobile/android/app/build.gradle.kts` (`signingConfigs.create("release")`), lalu jalankan:
   ```bash
   cd mobile
   flutter build appbundle --release
   ```
4. Upload `mobile/build/app/outputs/bundle/release/app-release.aab` ke **Google Play Console**.
5. Di bagian **App Content → Location permissions**, jelaskan bahwa `ACCESS_BACKGROUND_LOCATION` & `FOREGROUND_SERVICE_LOCATION` dipakai untuk **merekam rute touring motor & memantau keselamatan rombongan/SOS saat layar HP dikunci** (sertakan video demo singkat 15 detik bila diminta Play Console).

## 3. Rilis Resmi Apple App Store (Xcode Archive)
1. Buka proyek iOS di Xcode:
   ```bash
   open mobile/ios/Runner.xcworkspace
   ```
2. Pilih target **Runner → Signing & Capabilities**:
   - Pilih **Team** akun Apple Developer kamu.
   - Pastikan **Bundle Identifier** = `com.gmtekno.brapp`.
   - Pastikan capability **Background Modes** sudah mencentang: `Location updates`, `Audio, AirPlay, and Picture in Picture`, `Background fetch`.
3. Pilih device target **Any iOS Device (arm64)** di top bar Xcode.
4. Klik menu **Product → Archive**, lalu klik **Distribute App → App Store Connect** untuk upload ke TestFlight / App Store.

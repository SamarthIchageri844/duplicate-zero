# DuplicateZero Mobile Companions (Android + iOS)

Both mobile companions connect directly over local Wi-Fi (or optional LAN HTTPS) to the shared FastAPI backend (`backend/main.py` + `backend/device_api.py`).

## 1. Android Companion (`companion/android/`)
- Files:
  - `MainActivity.kt` — Jetpack Compose Material 3 UI, `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE` permissions, multi-select MediaStore photo picker, upload progress bar, pairing code verification.
  - `MediaStoreRepo.kt` — MediaStore query, streaming SHA-256 checksum calculation, Android 11+ `MediaStore.createDeleteRequest` system delete confirmation.
  - `SyncService.kt` — WorkManager background sync worker (`NetworkType.UNMETERED` Wi-Fi constraint + foreground notification).
  - `ApiClient.kt` — OkHttp authenticated client calling `/api/devices/pair/verify`, `/api/phone/pair/{token}/check-duplicates`, `/api/phone/pair/{token}/upload`, and deletion queue endpoints.

### Build Requirements (Android APK)
Requires **JDK 17+**, **Android Studio / Android SDK (API 35)**, and **Gradle** installed:
```zsh
cd companion/android
gradle assembleDebug
# Or open companion/android in Android Studio -> Build > Build APK(s)
```

---

## 2. iOS Companion (`companion/ios/`)
- Files (`companion/ios/DuplicateZeroIOS/`):
  - `DuplicateZeroApp.swift` — SwiftUI app entry & `BGTaskScheduler` registration.
  - `ContentView.swift` — SwiftUI interface with native `PhotosPicker` multi-selection, pairing code connect, progress indicator, and deletion confirmation trigger.
  - `PhotoLibraryManager.swift` — Apple `PhotoKit` (`PHPhotoLibrary.requestAuthorization(for: .readWrite)`), `CryptoKit` SHA-256 duplicate avoidance, and `PHAssetChangeRequest.deleteAssets`.
  - `ApiClient.swift` — Async `URLSession` multipart client using `Authorization: Bearer` & `X-Pairing-Token` headers.
  - `BackgroundSyncManager.swift` — Uses Apple's `BGAppRefreshTask` within iOS background execution policies (iOS only runs opportunistic refreshes on Wi-Fi/charging; unrestricted full-gallery background scanning is prohibited by iOS).

### Build Requirements (iOS / Xcode)
Requires macOS **Xcode** (not just Command Line Tools), an **iOS SDK**, and an **Apple Developer signing team** (free Personal Team works for 7-day developer sideloading onto your own iPhone; paid Apple Developer Program \$99/year is needed for TestFlight/App Store/long-lived provisioning):
```zsh
cd companion/ios
# Generate .xcodeproj using XcodeGen (brew install xcodegen), or drag DuplicateZeroIOS/ into a new Xcode iOS App project
xcodegen generate
open DuplicateZeroIOS.xcodeproj
```
In Xcode: select your Signing Team under **Signing & Capabilities**, connect your iPhone, trust the developer certificate in **Settings > General > VPN & Device Management**, and click **Run**.

---

## 3. Optional LAN HTTPS Startup (PC Backend)
```zsh
cd backend
./venv/bin/python generate_local_cert.py
./venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 \
  --ssl-keyfile certs/localhost.key --ssl-certfile certs/localhost.crt
```

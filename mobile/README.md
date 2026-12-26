# D-Zone Mobile App (Android)

Standalone native Android app for **D-Zone Marketplace**, built completely inside this `mobile/` folder so that **deleting `mobile/` has zero effect on the web app, backend API, ML engine, or Docker/Render deployment**.

## Ready-to-Install APK

- **File:** `mobile/apk/D-Zone-Marketplace.apk`
- **Package ID:** `com.dzone.marketplace`
- **Min Android Version:** Android 7.0 (API 24)
- **Target Android Version:** Android 15 (API 35)

### Install on Android
1. Download `mobile/apk/D-Zone-Marketplace.apk` onto your Android phone.
2. Tap the file and allow **Install unknown apps** for your browser/file manager if prompted.
3. Open **D-Zone** from your launcher.

## Real-Time Cross-Device Sync (Like Flipkart & Amazon)

The mobile app connects directly online to the live D-Zone cloud (`https://dzone-marketplace.onrender.com`), which serves both the storefront and the Spring Boot + PostgreSQL backend API:

- Signing in on Android and on the web app uses the **exact same account and database**.
- Products, cart items, orders, wallet points, addresses, KYC, seller studio updates, service bookings, and delivery tracking stay **in sync across all devices**.
- Whenever you push web app updates and Render deploys them, installed APKs automatically receive the updated experience without reinstalling.
- If you ever self-host D-Zone on a different domain or local dev server, tap **Server URL** on the offline screen to point the app to that URL (or reset back to default anytime).

## Native Android Features Included

- **Auto-detect GPS & Location Permissions** — native runtime `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` wired to browser geolocation for Quick vs Normal delivery and service radar.
- **Camera, Gallery & File Uploads** — native `onShowFileChooser` with Camera capture (`FileProvider`) and multi-file picker for seller product photos, Kirana item lists, medicine prescriptions, and KYC proof uploads.
- **UPI & External App Support** — handles `upi://`, `tez://` (GPay), `phonepe://`, `paytmmp://`, `bhim://`, `whatsapp://`, `tel:`, `mailto:`, `geo:`, and `intent://` links for Razorpay/UPI checkout and calls.
- **Google Sign-In & Payment Popups** — strips WebView `; wv` UA token, enables third-party cookies, and manages popup windows cleanly inside the app.
- **Pull-to-Refresh & Smart Back Navigation** — Flipkart/Amazon-style pull-to-refresh (only when scrolled to the top), WebView history back navigation, and double-back-to-exit at root.
- **Offline Recovery & Auto-Reconnect** — branded offline screen with live `ConnectivityManager.NetworkCallback` that automatically reloads as soon as internet returns.
- **Branded Splash Screen, Adaptive Icons & Deep Links** — supports `https://dzone-marketplace.onrender.com/*` and `dzone://` links.
- **Android 15 Edge-to-Edge Insets** — respects system status and navigation bars.

## Complete Isolation Guarantee

Nothing in `frontend/`, `backend/`, `python_ml/`, `Dockerfile`, or `render.yaml` imports or references `mobile/`. You can safely delete the entire `mobile/` folder at any time and the web app will continue building and deploying normally.

## Rebuild the APK

Prerequisites: Java 17+, Gradle 8.8+, and Android SDK (`platforms;android-35` and `build-tools;35.0.0`).

```bash
./mobile/build-apk.sh
```

The script:
1. Generates a local release signing keystore in `mobile/keystore/` (gitignored so private keys are never committed) if one is not already present.
2. Runs `gradle assembleRelease` inside `mobile/android/`.
3. Copies the signed APK to `mobile/apk/D-Zone-Marketplace.apk` and verifies its signature with `apksigner`.

To build with your own Play Store signing keystore, place `dzone-release.jks` and `signing.properties` inside `mobile/keystore/` before running `./mobile/build-apk.sh`.

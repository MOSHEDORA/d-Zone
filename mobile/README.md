# D-Zone Native Mobile App (Android & iPhone / iOS)

A **true native cross-platform Flutter app** (Dart compiled to native ARM code — **NOT** a WebView or packed React bundle) for **Android and iPhone/iOS**, kept strictly inside this `mobile/` folder so deleting `mobile/` has **zero effect on the web app, backend API, ML engine, or Docker/Render deployment**.

## Folder Structure

```
mobile/
├── apk/
│   └── D-Zone-Marketplace.apk     # Compiled native Android release APK (ready to install)
├── build-apk.sh                   # One-command native Android APK build & signing script
├── dzone-app-icon-512.png         # Master app icon
├── keystore/                      # Gitignored local release signing keystore
└── dzone_app/                     # Open directly in Android Studio, VS Code, or Xcode!
    ├── pubspec.yaml
    ├── lib/                       # Pure native Dart/Flutter UI, models, REST API & state
    │   ├── main.dart
    │   ├── theme/dzone_theme.dart
    │   ├── models/dzone_models.dart
    │   ├── services/dzone_api.dart
    │   ├── services/app_store.dart
    │   └── screens/
    │       ├── marketplace_screen.dart
    │       ├── services_screen.dart
    │       ├── bag_screen.dart
    │       ├── orders_screen.dart
    │       └── account_screen.dart
    ├── android/                   # Full Android Studio Gradle/Kotlin project
    ├── ios/                       # Full Xcode project for iPhone & iPad
    └── test/
```

## Real-Time Cross-Device Sync (Like Flipkart & Amazon)

This app connects directly to the live Spring Boot + PostgreSQL cloud backend at `https://dzone-marketplace.onrender.com/api/*`:

- Sign in with the **exact same email/password account** on Android, iPhone, and the web app.
- Products, coupons, shopping bag, wishlist, orders, service providers, service packages, service bookings, wallet points, and user profiles stay **100% in sync across all devices**.
- Pull down to refresh anytime, plus automatic background sync every 25 seconds.
- Tap **Change Server** in the **Account** tab to point to a custom or local backend URL anytime.

## Native Features (v2.1.0 — Full Web Parity)

- **Authentication & Security**: Native **Continue with Google** (`google_sign_in` → `/api/auth/google-config` & `/api/auth/gmail`), email/password Sign In & Sign Up (Buyer / Seller), 2-step **Forgot Password** OTP reset, and role-aware sessions (`buyer`, `seller`, `employee`, `admin`).
- **Real-time Cross-Device Marketplace & Services**: Colorful D-Zone folder tabs (`Quick` / `Normal`), GPS auto-detect, **Dora AI Assistant** floating chat (`/api/pymodel/assistant`), **Wishlist & Monthly Shopping List** (`Add All to Bag`), coupon chips + live server-side coupon validation + wallet points redemption, **Live Order Tracking** with GPS drop-pin update, Cancel with Reason, Returns & Replacements, Star Reviews, and Service Estimate approval.
- **Native Seller Studio**: Store & multi-category setup, Government Proof (**KYC**) Camera/Gallery upload, Bank/UPI payout profile & payout requests, Inventory CRUD with photo upload & **AI Product URL Extractor**, Order status workflow & Rider Dispatch, Geo-Broadcast Alerts, Returns approval/rejection, Seller Score, and Review replies.
- **Native Service Pro Studio**: Online/Offline live switch, provider profile & supplier KYC, service packages CRUD, incoming Job Alerts accept/decline, booking status workflow with OTP completion, and Estimate quoting.
- **Support, Employee & Admin Portals**: Customer Support Desk (tickets, photo attachments, chat thread, assisted orders), Employee Operations Portal (support queue, delivery dispatches & live GPS push, radar broadcasts), and Admin Dashboard (GMV/KPIs, users mode toggle, employees roster, KYC approval/rejection queue, catalog moderation, payout settlement).

> **Note for Native Google Sign-In (`google_sign_in`)**: Register your Android signing keystore SHA-1 fingerprint (`com.dzone.marketplace`) and iOS OAuth client ID in the same Google Cloud Console project as `GOOGLE_CLIENT_ID` so Google returns a verified `idToken` on device.

## Install or Build

### Install Android APK
1. Download `mobile/apk/D-Zone-Marketplace.apk` onto your Android phone.
2. Allow **Install unknown apps** if prompted and install.

### Rebuild Android APK
```bash
chmod +x mobile/build-apk.sh
./mobile/build-apk.sh
```

### Open in Android Studio
Open `mobile/dzone_app/` (or `mobile/dzone_app/android/` for Gradle-only view) in Android Studio.

### Build for iPhone / iOS (on macOS with Xcode)
```bash
cd mobile/dzone_app
flutter pub get
open ios/Runner.xcworkspace   # Configure Signing & Capabilities in Xcode, then Run / Archive
# or:
flutter build ipa --release
```

## Complete Isolation Guarantee
Nothing in `frontend/`, `backend/`, `python_ml/`, `Dockerfile`, or `render.yaml` imports or references `mobile/`. Deleting the entire `mobile/` folder leaves the web app completely untouched.

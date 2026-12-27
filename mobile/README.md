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

## Native Features

- **Real native Material 3 scrolling & navigation**: `CustomScrollView`, `SliverGrid`, `SliverList`, `RefreshIndicator`, `IndexedStack` (preserves scroll/tab state), haptic feedback, and native 5-tab bottom `NavigationBar`.
- **Colorful D-Zone Marketplace UI**: Dark folder-tab bar (`Quick` / `Normal` with Food & Groceries locked to Quick only), seamless gradient header canvas, location picker + native GPS auto-detect, floating wallet & profile bubbles, pill search bar, coupon bento strip, and compact 2-column (tablet 3–5 col) product cards.
- **Native Services Hub**: Royal Sapphire folder tabs (`Instant · 15-30m` / `Scheduled Slot`), online specialist carousel, service package cards, and native booking bottom sheet.
- **Native Bag, Checkout, Orders & Account**: Quantity `- / +` steppers, coupon code field, Cash/UPI/Card checkout, order cancellation, service bookings list, profile & address editor (Buyer/Seller), and GPS pin auto-detect.
- **True cross-platform GPS & external links**: `geolocator` on Android & iOS, `shared_preferences` persistent JWT/session storage, and `url_launcher` for external links/web studio.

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

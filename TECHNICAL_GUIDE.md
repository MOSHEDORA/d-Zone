# D-Zone — Technical Guide (Architecture, API, Database & Deployment)

This document is for **developers, QA engineers, DevOps engineers, and technical reviewers**.  
For a plain-English walkthrough for customers, sellers, and volunteers, see [USER_GUIDE.md](USER_GUIDE.md).

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Apps"]
        Web["React 19 + Vite + TypeScript Web App\n(frontend/)"]
        Mobile["Native Flutter App v2.12.0\nAndroid & iOS (mobile/dzone_app/)"]
    end

    subgraph Backend["Spring Boot 3.4.3 Backend (Java 17)"]
        Sec["Spring Security + Stateless HS256 JWT / Google OAuth"]
        CoreAPI["Core E-Commerce & Multi-Vertical API"]
        SvcAPI["Home Services & Geo-Dispatch API"]
        LogAPI["Logistics, Courier Hub & Payments API"]
        ClsAPI["Isolated D-Zone ReUse API\n(/api/classifieds/**)"]
        VolAPI["Isolated Volunteer & Care Hub API\n(/api/volunteer/**)"]
        SSE["RealtimeEventService (SSE /api/events/stream)"]
    end

    subgraph ML["Python 3 ML & Agent Engine (python_ml/)"]
        PyML["dzone_ml_engine.py\n(Naive Bayes, URL Extractor, Vision, DORA Agent)"]
    end

    subgraph Data["SQL, Search & Event Bus"]
        DB[("H2 (Local Dev) / PostgreSQL 16 (Prod)\n59 JPA Repositories")]
        Kafka["Apache Kafka 3.9 (Optional)"]
        Solr["Apache Solr 9.7 (Optional)"]
    end

    subgraph Ext["External Services"]
        Rzp["Razorpay + Webhooks"]
        Maps["Geoapify & Google Maps"]
        Courier["Delhivery / BlueDart / Shiprocket"]
        GAuth["Google OAuth / Gmail"]
    end

    Web -->|"REST + JWT + SSE"| Sec
    Mobile -->|"REST + JWT"| Sec
    Sec --> CoreAPI & SvcAPI & LogAPI & ClsAPI & VolAPI
    CoreAPI & SvcAPI & LogAPI & ClsAPI & VolAPI --> DB
    CoreAPI --> PyML & Solr
    CoreAPI & SvcAPI & ClsAPI & VolAPI --> SSE
    SSE <--> Kafka
    LogAPI --> Rzp & Courier
    SvcAPI --> Maps
    Sec --> GAuth
```

---

## 2. Technology Stack Summary

### Web Frontend (`frontend/`)
- **React 19.0.1**, **TypeScript 7.0.2** (dev), **Vite 6.3.5** (dev server `:5173`, proxies `/api` → `:8081`)
- **Tailwind CSS v4.3.3** (`@tailwindcss/vite`), **Motion 12.23.24**, **Lucide React 0.546.0**, **Recharts 3.11.3**
- **Maps**: `@vis.gl/react-google-maps 1.10.2` + Geoapify REST API
- **Fonts**: `Cormorant Garamond`, `Plus Jakarta Sans`, `JetBrains Mono`
- **Browser APIs**: `EventSource` (SSE), `Notification` API, Canvas image compression

### Native Mobile App (`mobile/dzone_app/`)
- **Flutter / Dart SDK `^3.5.0`** (App version `2.12.0+15`, compiled native ARM APK — not a WebView)
- Packages: `http ^1.2.2`, `shared_preferences ^2.3.3`, `geolocator ^13.0.2`, `flutter_map ^7.0.2`, `latlong2 ^0.9.1`, `google_sign_in ^6.2.2`, `image_picker ^1.1.2`, `url_launcher ^6.3.1`, `cupertino_icons ^1.0.8`
- Key new screens:
  - `lib/screens/home_hub_screen.dart` — All-Tiles launch hub (`Groceries`, `Services`, `Volunteer`, `Old Products`, `Marketplace`, `Food`, `Pharmacy`, `My Orders`)
  - `lib/widgets/quick_tile_switcher.dart` — One-tap modal tile switcher accessible from every screen
  - `lib/screens/reuse_market_screen.dart` — **D-Zone ReUse** (pre-owned buy/sell, camera/gallery upload, chat, offers, reserve/sold, favorites)
  - `lib/screens/volunteer_hub_screen.dart` — **Volunteer & Care Hub** (blood group donor registry, food donation/helpers, smart alerts, join/fulfill, directory)
  - `lib/models/community_models.dart` & `lib/services/community_api.dart` — Isolated Dart models and REST client

### Backend API (`backend/`)
- **Java 17** (compatible with 17/21), **Spring Boot 3.4.3**, **Maven 3.9.x**
- Starters: `spring-boot-starter-web`, `data-jpa`, `security`, `validation`, `spring-kafka`, `test`
- Libraries: **JJWT 0.12.6** (HS256 stateless JWT, 7-day expiry), **Apache SolrJ 9.7.0**, **Apache Commons CSV 1.12.0**
- Drivers: **H2** (embedded file DB, PostgreSQL compatibility mode) & **PostgreSQL 16**

### Database & Persistence
- Hibernate `ddl-auto: update` auto-creates/evolves all tables in both H2 (`./data/dzone_db`) and PostgreSQL (`--spring.profiles.active=postgres`).
- `JsonConverters.java` serializes structured lists/maps into SQL `TEXT` columns.
- Compressed images are stored in SQL `TEXT` tables (`product_images`, `classified_images`, `support_attachments`, `vendor_kyc_documents`) and referenced by URI schemes (`firestore-img://`, `classified-img://`). Both web and Flutter (`DZoneImage`) resolve these automatically.

### Python ML & Agent Engine (`python_ml/`)
- Pure Python 3 standard library (+ `py3-pillow` in Docker), invoked over stdin/stdout JSON by `PythonMlBridge.java`.
- `nb_classifier.py` (online Multinomial Naive Bayes), `url_extractor.py` (SSRF-safe HTML/OG/JSON-LD image extractor), `vision_classifier.py`, `intake_agent.py` (**DORA** agent), `dzone_ml_engine.py` (CLI entrypoint).

### Infrastructure & CI/CD
- **SSE (`RealtimeEventService`)** with optional **Apache Kafka 3.9** distributed bus (falls back seamlessly to in-process SSE when `DZONE_KAFKA_ENABLED=false`).
- **Apache Solr 9.7** full-text search core (`dzone_products`) synced on product upsert/delete when `DZONE_SOLR_ENABLED=true`.
- **3-Stage `Dockerfile`**: Node 20 frontend build → Maven backend fat JAR with bundled static assets → Temurin 17 JRE + Python 3 runtime.
- **`docker-compose.yml`**: Full stack (`postgres:16-alpine`, `apache/kafka:3.9.0`, `solr:9.7-slim`, `app`).
- **`render.yaml`**: Cloud blueprint + `.github/workflows/render-keepalive.yml` (`*/13 * * * *` cron ping).

---

## 3. Complete Database Table Catalog (59 JPA Repositories)

| Domain | Tables |
| :--- | :--- |
| **Auth, RBAC & User Prefs** | `users`, `password_reset_tokens`, `admin_records`, `employees`, `saved_addresses`, `saved_cards` |
| **Catalog & Verticals** | `seller_stores`, `products`, `product_images`, `catalog_items`, `marketplace_other_items`, `kirana_items`, `medicine_items`, `food_items`, `product_views`, `wishlist_items`, `shopping_list_items` |
| **Carts, Orders & Payments** | `cart_items`, `orders`, `marketplace_cart_items`, `marketplace_orders`, `kirana_cart_items`, `kirana_orders`, `medicine_cart_items`, `medicine_orders`, `food_cart_items`, `food_orders`, `assisted_orders`, `payment_ledger`, `order_cancellations`, `return_requests`, `customer_reviews`, `seller_payout_accounts`, `payouts`, `finance_entries` |
| **Home Services & Geo-Dispatch** | `service_providers`, `service_offerings`, `service_bookings`, `service_alerts`, `vendor_locations`, `geo_broadcasts`, `delivery_dispatches`, `area_delivery_pricing`, `service_region_config` |
| **KYC, Support & ML** | `vendor_kyc`, `vendor_kyc_documents`, `support_tickets`, `support_attachments`, `ml_events`, `ml_rules` |
| **D-Zone ReUse (Isolated)** | `classified_listings`, `classified_images`, `classified_favorites`, `classified_messages`, `classified_reports` |
| **Volunteer & Care Hub (Isolated)** | `volunteer_profiles`, `volunteer_requests`, `volunteer_commitments`, `volunteer_notifications` |

---

## 4. REST API Controllers & Auth Boundaries

| Base Path | Controller | Public Endpoints | Authenticated / Role-Gated |
| :--- | :--- | :--- | :--- |
| `/api/auth/**` | `AuthController` | Register, login, quick-signin, Google OAuth, password reset | — |
| `/api/access/**` | `AccessController` | — | Caller RBAC check, Admin staff management |
| `/api/store/**` | `StoreController`, `CustomerPreferencesController` | `GET` products, images, sellers, coupons | Bag, wishlist, orders, saved addresses/cards, seller CRUD |
| `/api/marketplace/**`, `/api/kirana/**`, `/api/pharmacy/**`, `/api/food/**` | Vertical Controllers | `GET` health, products, sellers | Per-vertical cart & checkout |
| `/api/verticals/**` | `VerticalTablesController` | `GET` vertical table views | — |
| `/api/services/**` | `ServiceMarketplaceController` | `GET` providers, offerings | Profile, bookings, estimate approval, OTP, alerts |
| `/api/geo-dispatch/**` | `GeoDispatchController` | Config, reverse-geocode, locate, online vendors, nearby preview | Vendor pings, broadcasts |
| `/api/delivery-pricing/**` | `DeliveryPricingController` | Quote, areas | Admin pricing edits |
| `/api/service-regions/**` | `ServiceRegionController` | Public, check | Admin region & intercity flag |
| `/api/logistics/**` | `LogisticsPartnerController` | Partners, webhook | Handover hub, AWB scans |
| `/api/payments/**` | `PaymentController` | Config, webhook | Razorpay order & verify |
| `/api/kyc/**` | `KycController` | — | Vendor submission, Admin review |
| `/api/support/**` | `SupportController` | — | Tickets, assisted orders, attachments |
| `/api/reviews`, `/api/sellers/scores` | `CommerceOpsController` | `GET` reviews, seller scores | Cancel, return, review submit, admin ops |
| `/api/catalog/**`, `/api/pymodel/**`, `/api/agent/intake` | `CatalogMlController` | Smart search, assistant, signals, agent intake | Catalog admin actions |
| `/api/events/stream`, `/api/health`, `/api/infra/status` | `RealtimeController`, `InfraController` | All public | — |
| **`/api/classifieds/**`** | **`ClassifiedsController`** | `GET` stats, listings, detail, images | Create/edit/bump/delete, favorite, threads/messages/offers, status/sold, report |
| **`/api/volunteer/**`** | **`VolunteerController`** | `GET` stats, requests, commitments, directory | Profile/me, availability, create/status request, join/withdraw, notifications |

---

## 5. Module Isolation & Smart Matching Details

### D-Zone ReUse (`com.dzone.app.classifieds`)
- Zero foreign keys or imports referencing `ProductEntity`, `CartItemEntity`, `OrderEntity`, or `SellerStoreEntity`.
- Uses dedicated SSE topic `classifieds`.
- Offer negotiation supports `pending → accepted (auto-reserves listing) | declined | countered`.
- Seller privacy enforced server-side (`hidePhone` strips `sellerPhone` for non-owners).

### Volunteer & Care Hub (`com.dzone.app.volunteer`)
- Zero dependencies on e-commerce tables; uses dedicated SSE topic `volunteer`.
- **Blood Compatibility Matrix** (`VolunteerController.canDonateBlood`):
  - `O-` → universal donor (all 8 groups)
  - `O+` → `O+`, `A+`, `B+`, `AB+`
  - `A-` → `A-`, `A+`, `AB-`, `AB+` | `A+` → `A+`, `AB+`
  - `B-` → `B-`, `B+`, `AB-`, `AB+` | `B+` → `B+`, `AB+`
  - `AB-` → `AB-`, `AB+` | `AB+` → `AB+`
- Enforces **90-day donation eligibility** when `lastBloodDonationDate` is provided.
- Automatic fan-out on `POST /api/volunteer/requests` **and** backfill when a volunteer registers or switches status to `available`/`weekends`.
- Marking a request `fulfilled` automatically increments `completedHelpsCount`, `bloodDonationsCount`, or `mealsDistributedCount` for joined volunteers.

---

## 6. Build, Run & Deployment Commands

### Backend (Local H2)
```bash
cd backend
mvn spring-boot:run          # Port 8081, creates ./data/dzone_db
```
H2 Console: `http://localhost:8081/h2-console` (`jdbc:h2:file:./data/dzone_db;MODE=PostgreSQL`, user `sa`, empty password).

### Web Frontend
```bash
cd frontend
npm install
npm run dev                  # Port 5173, proxies /api -> http://localhost:8081
npm run build                # Production bundle -> frontend/dist
```

### Full Docker Stack (PostgreSQL + Kafka + Solr + App)
```bash
docker compose up --build    # App on :10000, PG :5432, Kafka :9092, Solr :8983
```

### Native Android APK (Flutter)
```bash
cd mobile
./build-apk.sh               # Outputs signed mobile/apk/D-Zone-Marketplace.apk
```
> Ensure `JAVA_HOME` points to JDK 17/21 and `ANDROID_HOME` points to the Android SDK (`/opt/android-sdk`).

---

## 7. Security & Key Environment Variables

- **Auth**: HS256 JWT (`JWT_SECRET`), BCrypt password hashes, stateless Spring Security filter chain.
- **RBAC**: `AuthHelper.requireAdmin()` / `requireEmployee()` checks `PRIMARY_ADMIN_EMAIL`, `ADDITIONAL_ADMIN_EMAILS`, `admin_records`, and active `employees`.
- **Phone Masking**: Public volunteer directory & unauthenticated request reads mask phone numbers (`98••••••56`).
- **SSRF Protection**: `python_ml/url_extractor.py` blocks private/loopback IP ranges.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `8081` (Docker `10000`) | HTTP port |
| `SPRING_PROFILES_ACTIVE` | default (H2) | Set `postgres` for PostgreSQL |
| `DATABASE_URL` | H2 file URL | PostgreSQL JDBC URL |
| `JWT_SECRET` | Dev secret | HS256 signing key (override in prod) |
| `PRIMARY_ADMIN_EMAIL` | Configured email | Primary admin identity |
| `GOOGLE_CLIENT_ID` | Configured ID | Google OAuth client ID |
| `GEOAPIFY_API_KEY` / `GOOGLE_MAPS_API_KEY` | Configured / empty | Maps & geocoding |
| `RAZORPAY_KEY_ID` / `SECRET` / `WEBHOOK_SECRET` | Empty | Razorpay payments |
| `DELHIVERY_API_TOKEN` / `BLUEDART_API_KEY` / `SHIPROCKET_API_TOKEN` | Empty | Courier APIs |
| `DZONE_KAFKA_ENABLED` / `KAFKA_BOOTSTRAP_SERVERS` | `false` | Optional Kafka event bus |
| `DZONE_SOLR_ENABLED` / `DZONE_SOLR_URL` | `false` | Optional Solr search engine |
| `DZONE_PYTHON_ENABLED` | `true` | Enables `python_ml` subprocess |
| `PLATFORM_FEE_RATE` | `0.08` | Seller commission rate (8%) |

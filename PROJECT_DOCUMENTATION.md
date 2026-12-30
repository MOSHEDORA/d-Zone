# D-Zone — Complete Technical & Functional Documentation

> **Who is this guide for?**  
> Whether you are a new developer joining the codebase, a tester, an operator, or a stakeholder, reading this single document will give you a complete understanding of **what D-Zone is**, **every technology it uses**, **how data and APIs are structured**, **who benefits from each feature**, and **how every workflow runs end-to-end**.

---

## Table of Contents

1. [About D-Zone (Platform Overview)](#1-about-d-zone-platform-overview)
2. [High-Level System Architecture](#2-high-level-system-architecture)
3. [Complete Technology Stack (Categorized)](#3-complete-technology-stack-categorized)
4. [Complete Database Schema Catalog (SQL Tables)](#4-complete-database-schema-catalog-sql-tables)
5. [REST API Route Map (All Controllers)](#5-rest-api-route-map-all-controllers)
6. [User Roles & Stakeholder Benefits](#6-user-roles--stakeholder-benefits)
7. [End-to-End Workflows (With Diagrams)](#7-end-to-end-workflows-with-diagrams)
8. [Repository Folder Structure](#8-repository-folder-structure)
9. [Security, Privacy & Isolation Design](#9-security-privacy--isolation-design)
10. [Local Setup, Docker & Production Deployment](#10-local-setup-docker--production-deployment)
11. [Key Environment Variables](#11-key-environment-variables)

---

## 1. About D-Zone (Platform Overview)

**D-Zone** is an all-in-one, multi-category **commerce, hyperlocal essentials, home services, community classifieds, and volunteer platform** built for the Indian market. It runs as a unified ecosystem across **Web (React)** and **Native Mobile (Flutter for Android & iOS)** powered by a **single Spring Boot + SQL cloud backend** and an embedded **Python ML / DORA agent engine**.

Instead of forcing users to install separate apps for shopping, groceries, medicines, food, local technicians, buying/selling used goods, and emergency volunteering, D-Zone organizes them into **distinct, isolated vertical tiles**:

| Module / Tile | Purpose | Isolation Guarantee |
| :--- | :--- | :--- |
| **Marketplace** | General retail (Mobiles, Electronics, Apparel, Home, Appliances, Books, Sports, etc.) | Dedicated `marketplace_*` cart/order tables + shared catalog |
| **Groceries & Kirana** | Daily staples, dairy, snacks & uploaded shopping lists (quick local delivery) | Dedicated `kirana_*` cart/order tables |
| **Health & Pharmacy** | Medicines, wellness products & prescription upload orders | Dedicated `medicine_*` cart/order tables |
| **Food & Dining** | Local restaurants, meals, biryani, pizza, tiffins & quick delivery | Dedicated `food_*` cart/order tables |
| **Home Services** | On-demand local pros (electrician, plumber, AC, mechanic, laptop/mobile tech, etc.) | Dedicated `service_*` tables with GPS matching |
| **Logistics & Delivery** | Quick local rider delivery (within 20 km) + Intercity Courier Hub handover & AWB tracking | Dedicated `delivery_dispatches` & courier webhooks |
| **Pre-Owned Buy & Sell (D-Zone ReUse)** | Peer-to-peer used goods marketplace: free ads, real-time chat, offers, reserve & deal close | **100% isolated** (`classified_*` tables, `/api/classifieds/**`, hidden shopping bag) |
| **Volunteer & Care Hub** | Blood donor registry (with blood-group compatibility), surplus food donation, meal distribution helpers, relief drives & smart notifications | **100% isolated** (`volunteer_*` tables, `/api/volunteer/**`, hidden shopping bag) |

> **Important Architectural Rule:** The **Pre-Owned (D-Zone ReUse)** and **Volunteer & Care Hub** tabs never read from or write to `products`, `cart_items`, `orders`, or `seller_stores`. Users can use them freely without affecting any e-commerce checkout or inventory state.

---

## 2. High-Level System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        Web["React 19 + Vite + TypeScript Web App"]
        Mobile["Native Flutter App (Android & iOS)"]
    end

    subgraph Backend["Spring Boot 3.4.3 Backend (Java 17)"]
        Sec["Spring Security + Stateless JWT / Google OAuth"]
        CoreAPI["Core E-Commerce & Verticals API"]
        SvcAPI["Home Services & Geo-Dispatch API"]
        LogAPI["Courier / Delivery & Payments API"]
        ClsAPI["Isolated Classifieds (D-Zone ReUse) API"]
        VolAPI["Isolated Volunteer & Care Hub API"]
        SSE["Real-Time Event Hub (SSE)"]
    end

    subgraph Intelligence["AI / ML & Automation"]
        PyML["Python 3 ML Engine (Naive Bayes, NLP, URL/Vision Extractor, DORA Agent)"]
    end

    subgraph DataInfra["Data, Search & Streaming"]
        DB[("SQL Database\nH2 (Local Dev) / PostgreSQL 16 (Prod)")]
        Kafka["Apache Kafka 3.9\n(Optional Event Bus)"]
        Solr["Apache Solr 9.7\n(Optional Full-Text Search)"]
    end

    subgraph External["External Integrations"]
        Rzp["Razorpay Payments & Webhooks"]
        Maps["Geoapify & Google Maps"]
        Couriers["Delhivery / BlueDart / Shiprocket"]
        GAuth["Google Sign-In / Gmail OAuth"]
    end

    Web -->|"REST + JWT + SSE"| Sec
    Mobile -->|"REST + JWT"| Sec
    Sec --> CoreAPI & SvcAPI & LogAPI & ClsAPI & VolAPI

    CoreAPI --> DB
    SvcAPI --> DB
    LogAPI --> DB
    ClsAPI --> DB
    VolAPI --> DB

    CoreAPI --> PyML
    CoreAPI --> Solr
    CoreAPI & SvcAPI & ClsAPI & VolAPI --> SSE
    SSE <--> Kafka

    LogAPI --> Rzp
    LogAPI --> Couriers
    SvcAPI --> Maps
    Sec --> GAuth
```

---

## 3. Complete Technology Stack (Categorized)

### 3.1 Web Application (`frontend/`)
| Technology | Version | Purpose |
| :--- | :--- | :--- |
| **React** | `^19.0.1` | Component-based UI rendering & state management |
| **TypeScript** | `^7.0.2` (dev) | Strict type safety across API clients, models, and components |
| **Vite** | `^6.3.5` | Ultra-fast dev server, HMR, `/api` proxy to Spring Boot (`:8081`), production bundling |
| **Tailwind CSS** | `^4.3.3` (`@tailwindcss/vite`) | Utility-first styling, responsive layouts, custom theme tokens |
| **Motion** | `^12.23.24` | Smooth view transitions, overlays, splash screen, micro-interactions |
| **Lucide React** | `^0.546.0` | Crisp icon system across navigation, cards, tabs, and dashboards |
| **Recharts** | `^3.11.3` | Charts and analytics visualizations in Seller & Admin dashboards |
| **Google Maps (`@vis.gl/react-google-maps`)** | `^1.10.2` | Interactive map rendering, live tracking & provider radar |
| **Geoapify** | API Key / REST | Geocoding, reverse-geocoding, area lookup & fallback map tiles |
| **Google Fonts** | Webfont | `Cormorant Garamond` (editorial headings), `Plus Jakarta Sans` (body), `JetBrains Mono` (prices/IDs/codes) |
| **Browser APIs** | Native | `EventSource` (SSE real-time sync), `Notification` API (alerts), HTML5 Canvas (client-side image compression) |

### 3.2 Native Mobile App (`mobile/dzone_app/`)
> **True Native App** compiled to ARM machine code via Flutter/Dart — **not** a WebView wrapper.

| Technology | Version | Purpose |
| :--- | :--- | :--- |
| **Flutter / Dart SDK** | `^3.5.0` (App `v2.11.0+14`) | Cross-platform native Android & iOS codebase |
| **`http`** | `^1.2.2` | REST API communication with Spring Boot backend |
| **`shared_preferences`** | `^2.3.3` | Local persistence for JWT tokens, saved accounts, and server URL |
| **`geolocator`** | `^13.0.2` | Device GPS coordinates for 20 km quick delivery & service matching |
| **`flutter_map` + `latlong2`** | `^7.0.2` / `^0.9.1` | Interactive Swiggy-style live delivery tracking map & route rendering |
| **`google_sign_in`** | `^6.2.2` | Native Google Sign-In authentication |
| **`image_picker`** | `^1.1.2` | Camera/gallery upload for product listings, prescriptions, and KYC docs |
| **`url_launcher`** | `^6.3.1` | External links, phone dialer, map handoffs |
| **`cupertino_icons`** | `^1.0.8` | Native iOS iconography |

### 3.3 Backend API (`backend/`)
| Technology | Version | Purpose |
| :--- | :--- | :--- |
| **Java** | `17` (runs on 17/21) | Primary backend runtime language |
| **Spring Boot** | `3.4.3` | Application framework, DI, auto-configuration, embedded Tomcat |
| **Spring Web** | Managed | REST controllers, SSE (`SseEmitter`), SPA routing fallback (`SpaController`) |
| **Spring Data JPA / Hibernate** | Managed | ORM, repositories, automatic schema evolution (`ddl-auto: update`), JSON column converters |
| **Spring Security** | Managed | Stateless filter chain, CORS policy, BCrypt password hashing, RBAC |
| **Spring Validation** | Managed | Request validation & constraints |
| **JJWT (`jjwt-api/impl/jackson`)** | `0.12.6` | Signed HS256 JWT generation and verification (7-day expiration) |
| **Apache Commons CSV** | `1.12.0` | Bulk parsing of retail, mobile, grocery & medicine CSV datasets |
| **Apache Maven** | `3.9.x` | Dependency management and executable fat-JAR packaging |

### 3.4 Database & Persistence Layer
| Database / Tool | Environment | Details |
| :--- | :--- | :--- |
| **H2 Database** | Local Development (Default) | Embedded file-based SQL (`jdbc:h2:file:./data/dzone_db;MODE=PostgreSQL`), zero setup, web console at `/h2-console` |
| **PostgreSQL 16** | Production & Docker | Activated via `--spring.profiles.active=postgres` (`application-postgres.yml`, `schema-postgres.sql`) |
| **In-DB Image Storage** | Dev & Prod | Compressed base64/data-URL photos stored in `product_images`, `classified_images`, `support_attachments`, and `vendor_kyc_documents` so deployments don't depend on external S3 buckets |
| **CSV Dataset Cache** | Seed / Catalog | `data/github_datasets_cache/` (`indian_retail_sample.csv`, `indian_mobiles.csv`, `indian_groceries_sample.csv`, `indian_medicine_sample.csv`) |
| **`JsonConverters`** | JPA Attribute Converter | Safely serializes lists/maps (sizes, stock maps, image arrays) to SQL `TEXT` columns |

### 3.5 AI, ML & Agentic Engine (`python_ml/`)
Pure **Python 3 standard library** (plus `py3-pillow` in Docker for image handling — zero heavy pip dependencies). Invoked from Spring Boot over stdin/stdout JSON via `PythonMlBridge.java`.

| File / Component | Capability |
| :--- | :--- |
| **`dzone_ml_engine.py`** | Main JSON-over-stdin/stdout CLI bridge called by Spring Boot |
| **`nb_classifier.py`** | Online **Multinomial Naive Bayes** classifier, rule trainer, sentiment analyzer, and persistent weights (`data/model_state.json`) |
| **`url_extractor.py`** | SSRF-safe HTML / OpenGraph / Twitter Card / JSON-LD / `<img>` extractor that imports up to 6 verified product images from a URL |
| **`vision_classifier.py`** | Image-based category & attribute auto-fill for seller uploads |
| **`intake_agent.py`** | **DORA Agentic Helper** — conversational intake for products, services, employees, finance, smart NLP search & 1-step service partner application |

### 3.6 Search, Messaging, Real-Time & Infrastructure
| Tool / Service | Version / Mode | Purpose |
| :--- | :--- | :--- |
| **Server-Sent Events (SSE)** | Always On (`/api/events/stream`) | Live UI refresh push across browser tabs (`products`, `orders`, `services`, `classifieds`, `volunteer`, etc.) |
| **Apache Kafka (`spring-kafka`)** | `3.9.0` (Optional, `DZONE_KAFKA_ENABLED`) | Distributed event bus; seamlessly falls back to direct in-process SSE delivery when disabled |
| **Apache Solr (`solr-solrj`)** | `9.7.0` (Optional, `DZONE_SOLR_ENABLED`) | Full-text search & faceting core (`dzone_products`); auto-synced on product upsert/delete |
| **Docker & Multi-Stage `Dockerfile`** | 3-stage build | Stage 1: Node 20 builds React dist → Stage 2: Maven bundles dist inside Spring Boot JAR → Stage 3: Temurin 17 JRE + Python 3 runtime |
| **Docker Compose (`docker-compose.yml`)** | Local Full-Infra Stack | Orchestrates PostgreSQL 16, Kafka 3.9, Solr 9.7, and D-Zone app with healthchecks |
| **Render (`render.yaml`)** | Cloud Hosting | Managed PostgreSQL free DB + Docker web service with `/api/health` check |
| **GitHub Actions** | `.github/workflows/render-keepalive.yml` | Scheduled `*/13 * * * *` cron ping to prevent Render free-tier idle sleep |

### 3.7 External Integrations
| Integration | Purpose |
| :--- | :--- |
| **Razorpay** | Online payments (`CARD` / `UPI`), order creation, signature & webhook verification |
| **Google OAuth / Sign-In** | One-tap Gmail authentication on web and native mobile |
| **Geoapify & Google Maps** | Distance calculations, 20 km Quick Delivery zoning, reverse geocoding, route maps |
| **Delhivery / BlueDart / Shiprocket** | Intercity courier partner selection, AWB tracking IDs & transit webhooks |

---

## 4. Complete Database Schema Catalog (SQL Tables)

Hibernate JPA (`ddl-auto: update`) automatically creates and evolves all tables in both H2 and PostgreSQL.

### 4.1 Identity, Access & Preferences
| Table | Purpose |
| :--- | :--- |
| `users` | Accounts, display name, email, BCrypt password hash, phone, address, account mode, loyalty points |
| `password_reset_tokens` | Expiring verification codes for forgot/reset password flow |
| `admin_records` | Authorized platform administrator emails |
| `employees` | Authorized internal staff records, role title, department, status |
| `saved_addresses` | Customer delivery addresses with labels & GPS/pincode |
| `saved_cards` | Saved payment card metadata for faster checkout |

### 4.2 Core E-Commerce & Multi-Vertical Catalog
| Table | Purpose |
| :--- | :--- |
| `seller_stores` | Seller storefront metadata, category focus, GST verification, address/city |
| `products` | Unified product catalog across categories, pricing, MRP, stock, size stock JSON, status |
| `product_images` | Seller-uploaded compressed images (`firestore-img://` / SQL-backed references) |
| `catalog_items` | Imported CSV reference catalog items for smart search & suggestions |
| `marketplace_other_items` | Vertical table for general Marketplace items |
| `kirana_items` | Vertical table for Groceries & Kirana items |
| `medicine_items` | Vertical table for Health & Pharmacy items |
| `food_items` | Vertical table for Food & Dining restaurant menu items |
| `product_views` | Product view analytics / recommendation signals |
| `wishlist_items` | Synced user wishlist items |
| `shopping_list_items` | Customer assisted shopping lists (Kirana / Prescription) |

### 4.3 Carts, Orders, Payments & Returns
| Table | Purpose |
| :--- | :--- |
| `cart_items` | Legacy/shared shopping bag items |
| `orders` | Core orders ledger (buyer, seller, price, platform fee 8%, seller net, status, tracking) |
| `marketplace_cart_items` / `marketplace_orders` | Isolated cart & orders for **Marketplace** |
| `kirana_cart_items` / `kirana_orders` | Isolated cart & orders for **Groceries & Kirana** |
| `medicine_cart_items` / `medicine_orders` | Isolated cart & orders for **Health & Pharmacy** |
| `food_cart_items` / `food_orders` | Isolated cart & orders for **Food & Dining** |
| `assisted_orders` | Orders placed via uploaded Kirana list or medicine prescription |
| `payment_ledger` | Razorpay/UPI/COD payment transaction audit ledger |
| `order_cancellations` | Cancellation reasons, actor, timestamps & refund state |
| `return_requests` | Return/replace requests, inspections, reverse pickup state |
| `customer_reviews` | Verified buyer product reviews & seller quality scores |
| `seller_payout_accounts` | Seller bank / UPI payout details |
| `payouts` | Seller payout requests, processing status & settlement records |
| `finance_entries` | Platform accounting / finance ledger entries |

### 4.4 Home Services, Geo-Dispatch & Logistics
| Table | Purpose |
| :--- | :--- |
| `service_providers` | Technician / delivery partner profile, skills, online status, ratings |
| `service_offerings` | Service packages, categories, pricing & descriptions |
| `service_bookings` | Customer bookings, scheduled slot, estimate approval, OTP, completion status |
| `service_alerts` | Rapido-style nearby broadcast alerts sent to matching online providers |
| `vendor_locations` | Live GPS latitude/longitude & last ping of online vendors/riders |
| `geo_broadcasts` | Expanding radius ring broadcasts (`5 → 15 → 40 → 100 → 5000 km`) |
| `delivery_dispatches` | Rider pickup, hub handover, AWB tracking ID, intercity transit scans & delivery stages |
| `area_delivery_pricing` | Area/pincode-level delivery fee slabs |
| `service_region_config` | Admin-controlled city coverage & Intercity Orders feature flag |

### 4.5 KYC, Support & ML
| Table | Purpose |
| :--- | :--- |
| `vendor_kyc` | Seller & Service Supplier verification workflow state (`pending`, `approved`, `rejected`) |
| `vendor_kyc_documents` | Uploaded Government ID & business proof files |
| `support_tickets` | Customer & partner support tickets with SLA tracking |
| `support_attachments` | Attachments linked to support tickets or assisted orders |
| `ml_events` | User & catalog training signals (searches, views, wishlist, add-to-bag) |
| `ml_rules` | Custom classification/routing rules managed by admins |

### 4.6 Pre-Owned Buy & Sell — D-Zone ReUse Module (100% Isolated)
| Table | Purpose |
| :--- | :--- |
| `classified_listings` | Used/giveaway ads: title, category, condition, age, bill/box/warranty, price, negotiable/free flags, location, views, favorites, featured, status (`active`, `reserved`, `sold`, `paused`, `removed`), buyer deal info |
| `classified_images` | Seller-uploaded compressed photos (`classified-img://<id>`) |
| `classified_favorites` | User saved/hearted ads (unique per `(userId, listingId)`) |
| `classified_messages` | Threaded buyer ↔ seller chat messages, price offers, counter-offers, accept/decline & deal-closed notices |
| `classified_reports` | User reports for fraud, spam, already-sold, or prohibited ads |

### 4.7 Volunteer & Care Hub Module (100% Isolated)
| Table | Purpose |
| :--- | :--- |
| `volunteer_profiles` | Registered donors & helpers: blood group (`O-`..`AB+`), last donation date (90-day eligibility check), age/weight, roles (blood, food donor, food distributor, clothes, medical, transport, shelter), vehicle type, availability (`available`/`weekends`/`busy`), notification preferences, impact counts |
| `volunteer_requests` | Blood SOS calls, surplus food pickups, meal distribution drives, clothes/medical/shelter requests with urgency (`critical`/`urgent`/`normal`), location, blood group/units or meal counts, helpers needed/joined, notified count & status |
| `volunteer_commitments` | Volunteers who joined a request/drive (`joined`/`on_the_way`/`completed`/`withdrawn`) + role note |
| `volunteer_notifications` | Targeted alerts generated by smart blood-group compatibility & city/role matching (`unread`/`read`/`joined`/`declined`) |

---

## 5. REST API Route Map (All Controllers)

| Base Route | Controller | Access Level | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| `/api/auth/**` | `AuthController` | Public | Register, login, quick sign-in, Google OAuth, forgot/reset password |
| `/api/access/**` | `AccessController` | Auth / Admin | Check caller Admin/Employee RBAC permissions & manage staff |
| `/api/store/**` | `StoreController` & `CustomerPreferencesController` | Mixed | Products, product images, sellers, coupons, bag, wishlist, saved addresses/cards |
| `/api/marketplace/**` | `MarketplaceController` | Mixed | Isolated Marketplace vertical cart & orders |
| `/api/kirana/**` | `KiranaController` | Mixed | Isolated Kirana vertical cart & orders |
| `/api/pharmacy/**` | `PharmacyController` | Mixed | Isolated Pharmacy vertical cart & orders |
| `/api/food/**` | `FoodController` | Mixed | Isolated Food vertical cart & orders |
| `/api/verticals/**` | `VerticalTablesController` | Public GET | Inspect per-vertical item tables |
| `/api/services/**` | `ServiceMarketplaceController` | Mixed | Providers, offerings, bookings, estimates, OTP & alerts |
| `/api/geo-dispatch/**` | `GeoDispatchController` | Mixed | GPS location, reverse geocode, online vendors, expanding ring broadcasts |
| `/api/delivery-pricing/**` | `DeliveryPricingController` | Public GET | Delivery quotes & area pricing |
| `/api/service-regions/**` | `ServiceRegionController` | Mixed | City serviceability & Intercity toggle |
| `/api/logistics/**` | `LogisticsPartnerController` | Mixed | Courier partners, AWB handover, tracking webhooks |
| `/api/payments/**` | `PaymentController` | Mixed | Razorpay config, order creation, verify & webhook |
| `/api/kyc/**` | `KycController` | Auth / Admin | Vendor/partner Gov ID submission & admin review |
| `/api/support/**` | `SupportController` | Auth / Staff | Support tickets, assisted orders & attachments |
| `/api/reviews`, `/api/sellers/scores` | `CommerceOpsController` | Mixed | Cancellations, returns, reviews, seller scores, admin ops |
| `/api/catalog/**`, `/api/pymodel/**`, `/api/agent/intake` | `CatalogMlController` | Public / Auth | Smart NLP search, URL/vision extraction, DORA intake agent, ML signals |
| `/api/events/stream`, `/api/health`, `/api/infra/status` | `RealtimeController`, `InfraController` | Public | SSE stream, Render health check, Kafka/Solr status |
| **`/api/classifieds/**`** | **`ClassifiedsController`** | **Mixed** | **D-Zone ReUse browse/stats/images (public); post/edit/bump/delete, favorites, chat, offers, reserve/sold, report (auth)** |
| **`/api/volunteer/**`** | **`VolunteerController`** | **Mixed** | **Stats/requests/directory/commitments (public); donor profile, availability, create request, smart alerts, join/withdraw/fulfill (auth)** |

---

## 6. User Roles & Stakeholder Benefits

### 6.1 Product Buyers (`buyer` role)
- Shop across **4 dedicated storefronts** (Marketplace, Groceries & Kirana, Health & Pharmacy, Food & Dining) in one unified login.
- **Smart DORA Search** with natural-language queries and similar-product recommendations.
- Upload handwritten **Kirana grocery lists** or **medicine prescriptions** for assisted ordering.
- Save **multiple delivery addresses & cards** for quick checkout (`UPI`, `Card`, `COD`).
- **Live Swiggy-style tracking map** for quick local deliveries (within 20 km) and **AWB courier tracking** for intercity orders.
- Easy **Cancel, Return/Replace, Reorder, Wishlist & Verified Reviews**.
- Seamless **cross-device sync** between web browser and native Android/iOS app.

### 6.2 Service Buyers (`service_buyer` role)
- Book **22+ local & home services** (electricians, plumbers, mechanics, mobile/laptop techs, etc.).
- **Step-by-step DORA matching** based on area/GPS.
- View online verified technicians on a **live nearby map**.
- Receive & approve **work estimates** transparently before job execution.
- **OTP-verified start/completion** ensures safety and accountability.

### 6.3 Product Sellers (`seller` role)
- Open a storefront with **Government ID KYC verification** (earns buyer trust badge).
- Fast listing with **DORA AI Auto-Fill** (from product URLs or uploaded photos via Python Vision/URL extractors).
- Receive **real-time nearby order alerts** with sound chimes & SSE refresh.
- Manage multi-size/weight stock, coupons, returns, reviews, and seller performance scores.
- Track earnings (8% platform fee rate configured transparently), **payout accounts, and settlement history**.

### 6.4 Service Suppliers & Delivery Boys (`service_supplier` role)
- **1-step quick application** via DORA Agentic Helper.
- Toggle **Online / Offline** anytime to control incoming job alerts.
- Receive **Rapido-style nearby broadcast alerts** with distance, payout, and audio chime (including automatic backfill for newly approved partners).
- Built-in **Delivery Boy Dispatch Desk**: pick up orders, deliver locally, OR execute **intercity Courier Hub handovers with AWB Tracking IDs and hub transit scans**.

### 6.5 Employees & Operations Staff (`employee` role)
- Dedicated **Employee Portal** (strictly RBAC-gated).
- Handle **Customer Support tickets** & SLA tracking.
- Process **Assisted Orders** from uploaded Kirana lists / prescriptions.
- Oversee **Delivery Dispatch Boards**, ring escalations & operational reviews.

### 6.6 Platform Administrators (`admin` role)
- Full **Admin Console** (strictly RBAC-gated via primary/additional admin emails & `admin_records`).
- Approve/reject **Vendor & Partner KYC** submissions (unlocking live selling/alerts).
- Manage **Staff/Employee access**, **Service Regions**, **Intercity Orders toggle**, and **Area Delivery Pricing**.
- Oversee **all users, sellers, products, orders, payouts, finance ledger, and ML rules**.

### 6.7 Pre-Owned Buyers & Sellers (D-Zone ReUse Tab — Separate Community Tile)
- **Zero-commission peer-to-peer trading** (phones, bikes, cars, laptops, furniture, books, rentals, giveaways).
- **Sellers** post free ads in a 4-step wizard with up to 6 photos, condition grade, age, bill/box/warranty checkboxes, negotiable or **Free Giveaway** mode, hide-phone privacy toggle, **Bump to Top**, Pause/Resume, Edit & Mark Sold.
- **Buyers** filter by category, city, condition, price range, negotiable & free-only; save favorites; view safety tips; **report suspicious ads**; chat live with quick replies; send/counter price offers.
- **End-to-end deal tracking**: Offer accepted → Ad auto-reserved → Seller records final agreed price → Deal logged in Buyer's *Completed Purchases* and Seller's *My Ads*.

### 6.8 Volunteers, Donors & People in Need (Volunteer & Care Hub — Separate Tile)
- **Blood Donors**: Register blood group (`O-`, `O+`, `A-`, `A+`, `B-`, `B+`, `AB-`, `AB+`), last donation date (auto-checks **90-day eligibility**), age/weight, and receive **instant emergency SOS alerts only when blood group is medically compatible** (e.g., `O-` universal donors match all groups!) and city matches.
- **Food Donors**: Post surplus cooked meals, dry rations, or packaged food with Veg/Non-Veg tags, meal count, pickup deadline & address to reduce food waste.
- **Food Distribution Helpers**: Register willingness to pack/pick up/distribute meals + vehicle type (`Two-Wheeler`, `Car`, `Van/Auto`) to get instant alerts whenever nearby food needs distribution.
- **Community Relief**: Join clothes, blankets, medical aid, and shelter drives.
- **Control & Impact**: One-tap **Available Now / Weekends / Busy** switch pauses or resumes notifications; **Alerts Inbox** lets helpers tap **Join / Help** or **Not Available**; **Donor & Helper Directory** shows community readiness with masked phone numbers for guests; personal impact counters track blood donations, meals distributed, and completed helps.

---

## 7. End-to-End Workflows (With Diagrams)

### 7.1 Main E-Commerce Order & Delivery Workflow
```mermaid
sequenceDiagram
    participant B as Buyer (Web/Mobile)
    participant API as Spring Boot API
    participant P as Razorpay / COD
    participant S as Seller
    participant D as Delivery Boy / Hub

    B->>API: Add item to vertical bag (Marketplace/Kirana/Food/Pharmacy)
    B->>API: Checkout (Saved Address + Payment Method)
    API->>P: Create/verify payment (UPI/Card) or mark COD
    API-->>S: Create Order + SSE Alert
    S->>API: Confirm & Pack Order
    API->>D: Create Delivery Dispatch (Quick <=20km or Intercity)
    alt Quick Local Delivery
        D->>API: Picked -> Out for Delivery (Live GPS Map)
        D->>B: Deliver at doorstep
    else Intercity Order
        D->>API: Hand over to Courier Hub (AWB Tracking ID)
        API-->>B: Transit Scans & Courier Webhook Updates
        D->>B: Hub Out for Delivery -> Delivered
    end
    B->>API: Review product or request Return/Replace
```

### 7.2 Home Services Booking & Geo-Broadcast Workflow
```mermaid
flowchart LR
    A["Service Buyer picks service & GPS/Area"] --> B["Backend creates Booking + Geo-Broadcast"]
    B --> C["Expanding Rings: 5km -> 15km -> 40km -> 100km"]
    C --> D["Online KYC-Approved Providers get Alert + Sound Chime"]
    D --> E["Provider accepts & travels (Live Map)"]
    E --> F["Provider submits Estimate -> Buyer approves"]
    F --> G["OTP verification -> Service Completed"]
```

### 7.3 Pre-Owned Buy & Sell (D-Zone ReUse) Workflow
```mermaid
flowchart LR
    A["Seller completes 4-step Post Free Ad Wizard\n(Category, Details/Bill/Box, Up to 6 Photos, Price & City)"] --> B["Ad goes live on Browse\n(Separate from E-Commerce Catalog)"]
    B --> C["Buyer searches, filters, saves Favorite & views specs"]
    C --> D["Buyer opens Chat or sends ₹ Offer"]
    D --> E{"Seller Decision"}
    E -->|"Accept & Reserve"| F["Ad status -> RESERVED\nChat notified"]
    E -->|"Counter Offer"| D
    E -->|"Decline"| D
    F --> G["In-person inspection & payment"]
    G --> H["Seller clicks Mark as Sold\n(Final Price + Buyer Name)"]
    H --> I["Recorded in Seller 'My Ads'\n& Buyer 'My Completed Purchases'"]
```

### 7.4 Volunteer & Care Hub Workflow (Smart Alerts)
```mermaid
flowchart TD
    A["User registers Blood Group, Roles\n(Blood / Food Donor / Distributor / Vehicle)\n& sets Availability = Available Now"] --> B["Profile saved in volunteer_profiles"]
    C["Someone posts Urgent Blood SOS,\nSurplus Food Pickup, or Distribution Drive"] --> D["Backend Smart Matcher runs"]
    D --> E{"Check Active Volunteers"}
    E -->|"Blood Request"| F["Exact OR Compatible Blood Group\n+ 90-day Eligible + Same City"]
    E -->|"Food / Relief Request"| G["Matching Helper Role + City\n+ Notify Preferences ON"]
    F --> H["Create volunteer_notifications\n+ Push live SSE + Sound Chime"]
    G --> H
    H --> I{"Volunteer Response"}
    I -->|"Tap Join / Help"| J["Added to volunteer_commitments\nCreator notified\nProgress bar updates"]
    I -->|"Tap Not Available"| K["Alert dismissed cleanly"]
    J --> L["Creator marks Fulfilled\n-> Impact credits awarded\n(Blood / Meals / Helps)"]
```

### 7.5 Seller & Service Partner KYC Approval Gate
1. User registers and applies as **Product Seller** or **Service Supplier / Delivery Boy**.
2. Uploads Government ID / proof documents (`vendor_kyc`, `vendor_kyc_documents`).
3. **Admin** reviews documents in **Admin Console → KYC Review Panel**.
4. Once **Approved**, backend unlocks live selling/dispatch and **backfills pending orders/alerts** to newly approved partners.

---

## 8. Repository Folder Structure

```text
d-Zone/
├── backend/                        # Spring Boot 3.4.3 + Java 17 + SQL API
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/dzone/app/
│       │   ├── classifieds/        # Isolated D-Zone ReUse module (5 entities, 5 repos, controller)
│       │   ├── volunteer/          # Isolated Volunteer Hub (4 entities, 4 repos, controller)
│       │   ├── verticals/          # Isolated food, kirana, pharmacy, marketplace controllers/tables
│       │   ├── config/             # AppProperties, DataSeeder, CommunityDataSeeder, exception handler
│       │   ├── controller/         # Core REST controllers (Auth, Store, Services, Geo, KYC, etc.)
│       │   ├── infra/              # Kafka producer/consumer & Solr search wiring
│       │   ├── model/              # Core JPA entities & JsonConverters
│       │   ├── repository/         # Spring Data JPA repositories
│       │   ├── security/           # JWT service, filter, AuthHelper, SecurityConfig
│       │   └── service/            # Business logic, SSE hub, PythonMlBridge, CourierPartnerService
│       └── resources/
│           ├── application.yml           # Local H2 default config (:8081)
│           ├── application-postgres.yml  # Production PostgreSQL profile
│           └── db/schema-postgres.sql    # Reference PostgreSQL DDL
│
├── frontend/                       # React 19 + Vite + TypeScript + Tailwind v4
│   ├── package.json
│   ├── public/assets/
│   │   ├── classifieds/            # Local showcase photos for pre-owned listings
│   │   └── volunteer/              # Local showcase photos for blood/food/relief tiles
│   └── src/
│       ├── App.tsx                 # Root shell, role routing, sidebar, SSE listeners
│       ├── types.ts                # Shared TypeScript interfaces & AppView union
│       ├── apps/                   # Per-vertical API wrappers (food, kirana, pharmacy, marketplace)
│       ├── components/             # UI screens & modals (incl. ClassifiedsView, VolunteerView, etc.)
│       └── lib/                    # API clients (firebase.ts auth shim, classifiedsClient, volunteerClient, etc.)
│
├── mobile/                         # Native Flutter Android & iOS app
│   ├── build-apk.sh                # One-command signed Android APK builder
│   ├── apk/D-Zone-Marketplace.apk  # Pre-built release APK
│   └── dzone_app/lib/              # Dart screens, models, API service, theme, widgets
│
├── python_ml/                      # Pure Python 3 ML & DORA Agentic Engine
│   ├── dzone_ml_engine.py          # JSON stdin/stdout bridge entrypoint
│   ├── nb_classifier.py            # Online Multinomial Naive Bayes classifier
│   ├── url_extractor.py            # SSRF-safe product page & image extractor
│   ├── vision_classifier.py        # Photo-to-category attribute extractor
│   └── intake_agent.py             # Conversational multi-domain DORA agent
│
├── data/github_datasets_cache/     # Seed CSV datasets (retail, mobiles, groceries, medicine)
├── .github/workflows/              # 13-min Render keep-alive cron workflow
├── Dockerfile                      # 3-stage production container (React + Spring Boot + Python)
├── docker-compose.yml              # Full stack: Postgres 16 + Kafka 3.9 + Solr 9.7 + App
└── render.yaml                     # Render cloud blueprint
```

---

## 9. Security, Privacy & Isolation Design

- **Stateless JWT Authentication**: Every authenticated call sends `Authorization: Bearer <token>` signed with HS256 (7-day expiry). Passwords hashed with **BCrypt**.
- **Strict RBAC**: Admin Console and Employee Portal are verified server-side via `AuthHelper.requireAdmin()` / `requireEmployee()` — unauthorized accounts receive `403 Forbidden`.
- **Public vs. Private Separation**:
  - Public `GET`: catalog browsing, service listings, classifieds browse/images/stats, volunteer stats/requests/directory.
  - Strictly Authenticated: carts, orders, KYC, seller studio, support, posting/editing/deleting ads, favorites, chats, offers, volunteer profile, notifications, join/fulfill.
- **Privacy Protection**:
  - Sellers on D-Zone ReUse can enable **Hide Phone** (chat-only).
  - Volunteer phone numbers are **masked** for signed-out guests in the public directory & request cards.
- **SSRF-Safe URL Extraction**: `python_ml/url_extractor.py` blocks private/internal IPs before fetching remote product pages.
- **Module Isolation**: Both `classifieds` and `volunteer` live in separate Java packages, separate SQL tables, separate `/api/*` namespaces, separate SSE topics, and separate UI tiles with the e-commerce Shopping Bag hidden whenever active.

---

## 10. Local Setup, Docker & Production Deployment

### Option A — Quick Local Dev (Zero External Infra, Embedded H2)
```bash
# 1. Start Spring Boot backend (port 8081, creates ./data/dzone_db automatically)
cd backend
mvn spring-boot:run

# 2. Start React frontend (port 5173, proxies /api -> http://localhost:8081)
cd frontend
npm install
npm run dev
```
- Web App: `http://localhost:5173`
- Backend API: `http://localhost:8081/api/health`
- H2 SQL Console: `http://localhost:8081/h2-console` (JDBC URL: `jdbc:h2:file:./data/dzone_db;MODE=PostgreSQL`, user: `sa`, empty password)

### Option B — Full-Stack Docker Compose (PostgreSQL + Kafka + Solr + App)
```bash
docker compose up --build
```
- App + Bundled Frontend: `http://localhost:10000`
- PostgreSQL 16: `localhost:5432`
- Apache Kafka 3.9: `localhost:9092`
- Apache Solr 9.7: `http://localhost:8983/solr`

### Option C — Cloud Deployment (Render)
1. Push repository to GitHub.
2. Create a Blueprint on **Render** pointing to `render.yaml` (provisions free PostgreSQL + Docker web service).
3. Configure optional secrets (`GOOGLE_CLIENT_ID`, `RAZORPAY_*`, `GOOGLE_MAPS_API_KEY`, `DZONE_KEEPALIVE_URL`).
4. GitHub Actions (`render-keepalive.yml`) pings `/api/health` every 13 minutes to keep the instance warm.

### Option D — Native Mobile APK (Flutter)
```bash
cd mobile
./build-apk.sh
```
The compiled app connects to `https://dzone-marketplace.onrender.com/api/*` by default (users can tap **Change Server** in the Account tab to point to a local backend).

---

## 11. Key Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8081` (Docker `10000`) | HTTP server port |
| `SPRING_PROFILES_ACTIVE` | `default` (H2) | Set to `postgres` for PostgreSQL production mode |
| `DATABASE_URL` | H2 file URL | PostgreSQL JDBC URL when `postgres` profile is active |
| `JWT_SECRET` | Dev default | Secret signing key for JWT (must be overridden in prod) |
| `PRIMARY_ADMIN_EMAIL` | Configured email | Always granted primary admin access |
| `ADDITIONAL_ADMIN_EMAILS` | Empty | Comma-separated extra admin emails |
| `GOOGLE_CLIENT_ID` | Configured ID | Google OAuth client ID for Gmail Sign-In |
| `GEOAPIFY_API_KEY` | Configured key | Geocoding, reverse-geocoding & map services |
| `GOOGLE_MAPS_API_KEY` | Empty | Optional Google Maps Platform key |
| `RAZORPAY_KEY_ID` / `SECRET` / `WEBHOOK_SECRET` | Empty | Online payment gateway credentials |
| `DELHIVERY_API_TOKEN` / `BLUEDART_API_KEY` / `SHIPROCKET_API_TOKEN` | Empty | Optional intercity courier partner integrations |
| `DZONE_KAFKA_ENABLED` | `false` | Enables Apache Kafka event streaming (`true` in Docker Compose) |
| `DZONE_SOLR_ENABLED` | `false` | Enables Apache Solr search indexing (`true` in Docker Compose) |
| `DZONE_PYTHON_ENABLED` | `true` | Enables `python_ml` ML & DORA agent subprocess |
| `CORS_ALLOWED_ORIGINS` | `localhost:5173,...` | Comma-separated allowed web origins |
| `PLATFORM_FEE_RATE` | `0.08` (8%) | Marketplace commission deducted from seller payouts |

---

*Document maintained alongside the D-Zone codebase (`frontend/`, `backend/`, `mobile/`, `python_ml/`).*

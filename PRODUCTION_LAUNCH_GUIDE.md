# D-Zone — Kakinada Production Launch & Operations Guide

## 1. Phase 1 Launch Scope (Kakinada, Andhra Pradesh)

Availability is controlled dynamically by the `vertical_feature_config` SQL table and `/api/features` (Admin Console → **Verticals** tab). Inactive modules remain visible with a **Coming Soon** badge and modal, while **all order, booking, and partner-activation mutations are blocked server-side**.

| Vertical Key | Display Name | Launch Status | Notes |
| --- | --- | --- | --- |
| `marketplace` | Marketplace | **ACTIVE** | Retail catalog, seller KYC, cart, checkout, orders, payouts |
| `kirana` | Kirana / Groceries | **ACTIVE** | Local grocery shops, shop inventory, express/normal local delivery |
| `reuse` | D-Zone ReUse | **ACTIVE** | Peer-to-peer second-hand buy/sell, chat, offers, report ad (isolated from main cart) |
| `food` | Food & Dining | **COMING_SOON** | Data, tables & UI preserved; orders/listings blocked until activated |
| `pharmacy` | Health & Pharmacy | **COMING_SOON** | Data, tables & UI preserved; orders/listings blocked until activated |
| `home_services` | Home Services | **COMING_SOON** | Data, tables & UI preserved; bookings & provider activation blocked until activated |
| `logistics` | Logistics & Delivery | **COMING_SOON** | Standalone parcel/courier module paused; internal local rider dispatch for Marketplace/Kirana remains active |
| `volunteer` | Volunteer & Care Hub | **COMING_SOON** | Data, tables & UI preserved; donor/request writes blocked until activated |

> **Local Delivery Partners Note:** Kakinada Marketplace & Kirana delivery riders still authenticate through `service_supplier` KYC so local manual dispatch continues working during Phase 1.

---

## 2. Database & Flyway Migration Strategy

- **Local Development / Tests:** Embedded H2 (`MODE=PostgreSQL`), `spring.flyway.enabled=false`.
- **Production:** PostgreSQL 16 (`SPRING_PROFILES_ACTIVE=postgres`), `spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=0`.
- **First Migration:** `backend/src/main/resources/db/migration/V1__launch_features_payments_audit.sql`
  - Uses only `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `ON CONFLICT DO NOTHING`.
  - **Zero tables dropped, zero rows truncated or deleted.**
- **Recommended Switch After First Clean Staging Boot:** Set `HIBERNATE_DDL_AUTO=validate` in Render once Flyway manages every future column change.

### PostgreSQL Backup & Restore Procedure

**Before every major release, take a logical backup (never run destructive SQL on prod directly):**

```bash
# Backup (custom compressed format)
pg_dump "$DATABASE_URL" -Fc --no-owner --no-acl -f "dzone_backup_$(date +%Y%m%d_%H%M%S).dump"

# Verify archive integrity without modifying any DB
pg_restore --list dzone_backup_YYYYMMDD_HHMMSS.dump | head -n 30

# Test restore into a separate local/staging database (NEVER prod!)
createdb dzone_restore_test
pg_restore --no-owner --no-acl -d dzone_restore_test dzone_backup_YYYYMMDD_HHMMSS.dump
```

---

## 3. Image & KYC Document Storage Migration Plan (Base64 → Object Storage)

Currently, `product_images`, `classified_images`, `vendor_kyc_documents`, and `support_attachments` store Base64 data URLs inside PostgreSQL. This works for an early local pilot but inflates database size and backup time as catalog volume grows.

**Zero-Downtime Migration Path (Recommended: Cloudflare R2 or AWS S3 private + public buckets):**
1. **Buckets:**
   - Public read-only CDN bucket: `dzone-product-images` (for `product_images`, `classified_images`)
   - Private encrypted bucket (NO public access!): `dzone-kyc-private` (for `vendor_kyc_documents`, `support_attachments`) — serve only via short-lived pre-signed URLs after Admin/Owner auth check.
2. **Dual-Read Columns (Additive Migration `V2`):** Add `storage_url VARCHAR(500)` and `storage_key VARCHAR(255)` nullable columns; keep existing `data_url` untouched.
3. **Dual-Write:** New uploads validate MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, and `application/pdf` for KYC) + max 5 MB, upload to object storage, and populate `storage_url`/`storage_key`.
4. **Backfill Job:** Iterate rows with `storage_url IS NULL`, decode Base64, upload to object storage, verify HTTP 200 / byte count, update `storage_url`.
5. **Rollback:** Because `data_url` is preserved until Phase 2 sign-off, rolling back only requires reading `data_url` again.
6. **Cleanup:** Only after 30+ days of verified production stability and backup verification, archive and null out `data_url`.

---

## 4. Payments, Commissions & Settlement Compliance

- **Webhook Endpoint:** `POST /api/payments/webhook`
  - Configure in Razorpay Dashboard for events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
  - Secret header verified with HMAC-SHA256 (constant-time) using `RAZORPAY_WEBHOOK_SECRET`.
  - Duplicate event deliveries are ignored idempotently via `payment_webhook_events`.
- **Verification & IDOR Protection:**
  - `POST /api/payments/verify` enforces buyer ownership, constant-time HMAC verification, and idempotent replay safety.
  - `POST /api/payments/attach-orders` enforces buyer ownership.
- **Refunds:** `POST /api/payments/{gatewayOrderId}/refund` (Admin-only) calls Razorpay Refund API when live keys are set; otherwise records `pending_manual` in the financial audit log without fabricating success.
- **Commissions:** Admin Console → **Ledger & Payouts** → **Configurable Commission Rules** (`seller` override > `category` rule > `default` rule > `PLATFORM_FEE_RATE`).
- **CRITICAL COMPLIANCE REQUIREMENT:** Do **NOT** collect customer payments into a personal bank account and manually redistribute money to third-party sellers. Complete **Razorpay Route** (or another RBI-authorized Payment Aggregator marketplace split/escrow product) onboarding and KYC before enabling real multi-seller live payouts.

---

## 5. Minimum Paid Render Infrastructure & Estimated Monthly Cost (INR)

Render's **free tier** is **not suitable for production**: free web services spin down after 15 minutes of inactivity, and free PostgreSQL instances expire / lack production reliability and backups.

| Component | Recommended Minimum Plan | Approx. Monthly (USD) | Approx. Monthly (INR)* |
| --- | --- | --- | --- |
| Web Service (`dzone-marketplace` Docker) | Render **Starter** (512 MB RAM, always-on) | \$7/mo | ~₹600/mo |
| PostgreSQL 16 (`dzone-db`) | Render **Basic-256mb** or **Basic-1gb** (persistent, automated backups) | \$7–\$20/mo | ~₹600–₹1,700/mo |
| Recommended Web upgrade once traffic grows | Render **Standard** (2 GB RAM for Java + Python ML comfortably) | \$25/mo | ~₹2,150/mo |
| Domain & HTTPS | Custom domain (Render SSL is free) | ~\$1/mo amortized | ~₹85/mo |
| Transactional Email (Resend) | Free tier (3,000 emails/mo) → Pro | \$0/mo initially | ₹0/mo initially |
| Object Storage (Cloudflare R2) | Free tier (10 GB storage, 0 egress) | \$0/mo initially | ₹0/mo initially |
| **Total Minimum Launch Estimate** | Starter Web + Basic Postgres | **~\$15/mo** | **~₹1,285–₹2,400/mo** |

*\*Approximate conversion at ₹85–86/USD; actual billing depends on Render pricing and card FX rates.*

---

## 6. Required Render Environment Variables Checklist

| Variable | Value / Source | Required for Prod? |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `postgres` | **YES** |
| `DATABASE_URL` | Render PostgreSQL internal connection string | **YES** |
| `JWT_SECRET` | Random 48+ char secret (app fails fast if default/short!) | **YES** |
| `FLYWAY_ENABLED` | `true` | **YES** |
| `H2_CONSOLE_ENABLED` | `false` | **YES** |
| `ALLOW_QUICK_SIGNIN` | `false` (must stay `false` in prod!) | **YES** |
| `ALLOW_DEV_RESET_CODE` | `false` (must stay `false` in prod!) | **YES** |
| `PRIMARY_ADMIN_EMAIL` | Owner Gmail address | **YES** |
| `CORS_ALLOWED_ORIGINS` | Exact production domain(s), comma-separated | **YES** |
| `RAZORPAY_KEY_ID` | Live Razorpay Key ID (`rzp_live_...`) | For online payments |
| `RAZORPAY_KEY_SECRET` | Live Razorpay Key Secret | For online payments |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Webhook Secret | **YES** when Razorpay enabled |
| `RESEND_API_KEY` | Resend API key for password reset emails | **YES** for forgot-password |
| `MAIL_FROM` | Verified sender e.g. `D-Zone <no-reply@yourdomain.in>` | With Resend |
| `GEOAPIFY_API_KEY` | Geoapify API key (removed from source!) | Recommended for geocoding |
| `GOOGLE_CLIENT_ID` | Google OAuth Web Client ID | For Gmail sign-in |
| `GOOGLE_MAPS_API_KEY` | Optional Google Maps API key | Optional |
| `LOGISTICS_WEBHOOK_SECRET` | Strong random secret (webhook fails closed if unset) | Only if using courier webhooks |
| `DZONE_KAFKA_ENABLED` | `false` (keep off unless needed) | Optional |
| `DZONE_SOLR_ENABLED` | `false` (keep off unless needed) | Optional |

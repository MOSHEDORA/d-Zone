# Deploying D-Zone (Spring Boot + SQL + React) on Render

This project is pre-configured for single-service Render deployment via `Dockerfile` and `render.yaml`:
- Builds the React 19 + Vite frontend (`frontend/dist`) and serves it directly from Spring Boot (`classpath:/static/`) on the same origin (zero CORS issues).
- Configures `SpaController` + `SecurityConfig` so React page refreshes and static assets load cleanly while `/api/**` stays JWT-protected.
- Includes `RenderDatabaseUrlPostProcessor`, which automatically converts Render's `DATABASE_URL` (`postgres://...`) into JDBC `jdbc:postgresql://...?sslmode=require` with credentials extracted.

## Option 1: One-Click Blueprint Deploy (`render.yaml`) — Recommended

1. Push the `antigravity-springboot-react/` folder as the root of your GitHub/GitLab repository.
2. Open [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Blueprint**.
3. Connect your repository (`render.yaml` will be detected automatically).
4. Review/add any optional keys when prompted:
   - `GOOGLE_CLIENT_ID` (for Sign in with Gmail OAuth)
   - `GOOGLE_MAPS_API_KEY` (for Google Maps geocoding fallback)
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (if using live Razorpay payments)
5. Click **Apply**. Render provisions both:
   - `dzone-db` (Managed PostgreSQL database)
   - `dzone-marketplace` (Docker Web Service with health check `/api/health`)

## Option 2: Manual Web Service (Without Postgres / Free Trial with Embedded H2)

1. Push `antigravity-springboot-react/` to GitHub.
2. In Render Dashboard -> **New +** -> **Web Service** -> select your repo.
3. Choose **Runtime: Docker** (`Dockerfile Path: ./Dockerfile`).
4. Set environment variables:
   - `JWT_SECRET` = strong random 32+ character string
   - `PRIMARY_ADMIN_EMAIL` = your admin Gmail
   - *(Leave `SPRING_PROFILES_ACTIVE` unset to use embedded H2 file DB, or attach a Render PostgreSQL `DATABASE_URL` and set `SPRING_PROFILES_ACTIVE=postgres`)*
5. Click **Create Web Service**.

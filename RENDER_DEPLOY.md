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

## Anti-Sleep 13-Minute Keep-Alive Trigger (Free Render Plan)

Render Free Web Services spin down after **15 minutes** of no inbound external HTTP traffic. Two layers of **13-minute triggers** are configured out of the box:

1. **Built-in Spring Boot 13-Minute Self-Ping (`RenderKeepAliveService`)**
   - Automatically runs every **13 minutes** (`DZONE_KEEPALIVE_INTERVAL_MS=780000`) and performs an HTTP `GET` to `${RENDER_EXTERNAL_URL}/api/health` (or `DZONE_KEEPALIVE_URL` if overridden).
   - Because Render automatically provides `RENDER_EXTERNAL_URL` on deployed web services, this works with zero manual setup while the container is running, and reports live ping telemetry at `GET /api/keepalive` (and inside `GET /api/health`).
2. **External GitHub Actions 13-Minute Cron (`.github/workflows/render-keepalive.yml`)**
   - Scheduled at `*/13 * * * *` (`0, 13, 26, 39, 52` every hour, max 13-minute gap).
   - To enable external GitHub pinging even after deploys/restarts, add a Repository Variable or Secret named `RENDER_APP_URL` (e.g., `https://dzone-marketplace.onrender.com`) under GitHub **Settings -> Secrets and variables -> Actions**.
   - *(Optional alternative)* Point a free monitor such as cron-job.org or UptimeRobot to `https://<your-render-app>.onrender.com/api/health` every 10–13 minutes.

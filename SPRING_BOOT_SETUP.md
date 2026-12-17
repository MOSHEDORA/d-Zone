# D-Zone — Spring Boot + SQL + React + Java Architecture

This repository has been converted to a full-stack **Java 17 + Spring Boot 3.4 + SQL (JPA/Hibernate) + React 19 + Vite** monorepo:

- `backend/` — Java 17 Spring Boot REST API + Spring Security (JWT) + Spring Data JPA + H2 / PostgreSQL SQL + SSE real-time sync + Native Java CSV/Catalog & Smart Intake services.
- `frontend/` — React 19 + TypeScript + Vite + Tailwind CSS UI migrated from Firebase Auth/Firestore to Spring Boot REST APIs (`/api/**`) and Server-Sent Events (`/api/events/stream`).

## Prerequisites
- **Java 17+** (`JDK 17`)
- **Apache Maven 3.9+**
- **Node.js 20+** and **npm**
- *(Optional for production)* **PostgreSQL 15+** (H2 file-based SQL runs out of the box with zero configuration)

## Quick Start (Local Development)

### 1. Run the Spring Boot + SQL Backend (Port 8081)
```powershell
cd backend
mvn spring-boot:run
```
- Uses embedded H2 SQL database (`./data/dzone_db`) by default.
- H2 Console available at `http://localhost:8081/h2-console` (JDBC URL: `jdbc:h2:file:./data/dzone_db`).
- To run against **PostgreSQL**, set `DATABASE_URL`, `DB_USER`, `DB_PASSWORD` and start with `--spring.profiles.active=postgres`:
  ```powershell
  mvn spring-boot:run -Dspring-boot.run.profiles=postgres
  ```

### 2. Run the React Frontend (Port 5173)
```powershell
cd frontend
npm install
npm run dev
```
- Vite automatically proxies all `/api/**` calls to `http://localhost:8081`.
- Open `http://localhost:5173` in your browser.

## Seeded Demo Accounts (SQL `users` Table)
You can register a new account in the Sign In modal or click any of the **Quick Demo Sign-In** buttons:
- **Buyer**: `buyer@dzone.in`
- **Seller**: `seller@dzone.in`
- **Service Partner**: `partner@dzone.in`
- **Staff / Employee**: `staff@dzone.in`
- **Platform Admin**: `jpavisualsmedia@gmail.com`

# Garbage Detection and System

Smart waste reporting, AI garbage classification, nearest-worker dispatch, live map heat overlay, and admin analytics — powered by a **Java (Spring Boot 3.3.5)** backend and **React + Vite** frontend.

## Structure

- [`backend-java/`](backend-java/) — Primary Java Spring Boot application (REST API, JWT + BCrypt auth, AI vision integration, MongoDB + automatic local JSON fallback, bundled frontend SPA)
- [`frontend/`](frontend/) — React + Vite + Leaflet UI source
- [`backend/`](backend/) — Original Node.js/Express reference backend
- [`Dockerfile.vercel`](Dockerfile.vercel) — Multi-stage production container build (Node + Maven + Eclipse Temurin 21 JRE)

## Local Run (Java)

```powershell
cd backend-java
powershell -ExecutionPolicy Bypass -File .\build-and-run.ps1
```

Opens at `http://localhost:5000`.

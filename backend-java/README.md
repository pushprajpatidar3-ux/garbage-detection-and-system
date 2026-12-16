# Garbage Detection and System (Java Edition)

This folder contains the Java (Spring Boot 3.3.5, Java 21 bytecode) backend for Garbage Detection and System, along with the bundled frontend UI served on a single local server.

## Run Locally

```powershell
cd backend-java
powershell -ExecutionPolicy Bypass -File .\build-and-run.ps1
```

Or double-click / run `run.bat`.

If Maven (`mvn`) is installed on your PATH, `build-and-run.ps1` runs `mvn spring-boot:run`. Otherwise, it compiles with `javac` using the cached dependencies in `%USERPROFILE%\.m2\repository` and starts `com.safai.SafaiApplication`.

## Local Address & Accounts

- **App URL:** `http://localhost:5000`
- **Health Check:** `http://localhost:5000/health`
- **Registration (`/login`):** Register directly as **Citizen**, **Safai Karamchari**, or **Admin** — no pre-seeded demo data or demo accounts are included.

## Configuration & Storage

- Reads environment overrides from `.env` (or `../backend/.env` if present).
- Connects to `MONGO_URI` when reachable; automatically falls back to `./data/safai-db.json` if MongoDB is offline/unreachable.
- Uploads images to Cloudinary when valid credentials are configured; otherwise saves locally under `./uploads/` and serves them at `/uploads/**`.
- Uses Google Gemini (`GEMINI_KEY`) / OpenRouter (`OPENROUTER_API_KEY`) when valid API keys are configured; otherwise uses deterministic local simulation.

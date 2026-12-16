# SafAI — Added Features

This version adds five presentation-ready features without removing the existing SafAI workflow:

1. **AI Garbage Category** — Gemini classifies the dominant visible waste as plastic, paper, organic, e-waste, metal, mixed or other.
2. **Smart Priority** — a score converts AI confidence + severity + e-waste risk into Normal / High / Urgent priority.
3. **Nearest Worker Assignment** — worker browser GPS is stored and new reports prefer the closest available worker.
4. **Admin Dashboard** — open `/admin` with an admin account to see reports, urgent cases, completed cases, workers and category analytics.
5. **Garbage Heat Overlay** — unresolved report intensity is visualized around map markers using severity/priority.

## New backend endpoints

- `PATCH /api/workers/location` — worker GPS update.
- `GET /api/admin/dashboard` — admin analytics.

## Demo admin

Run from `backend` after `.env` is configured:

```bash
node seedAdmin.js
```

Demo credentials created by the helper:
- Phone: `9000000000`
- Password: `admin123`

Change this password for any real deployment.

## Demo workers

`node seed.js` now seeds four demo workers with sample GPS coordinates, so nearest-worker assignment can be demonstrated immediately.

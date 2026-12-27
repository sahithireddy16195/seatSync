# SeatSync Deployment & Production Readiness Guide

## 1. Architecture Overview
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (built with Vite into `dist/`).
- **Backend**: Node.js + Express (`server.ts`) running on port `3000`, serving `/api/*` endpoints and static `dist/` assets in production (`NODE_ENV=production`).
- **Persistence**: Atomic mutex-protected JSON datastore (`data/seatsync-db.json`). For multi-instance cloud deployments, connect a managed database (e.g., Cloud Firestore or PostgreSQL) before horizontal scaling.

## 2. Environment Variable Checklist
Configure these variables in your hosting environment (see `.env.example`):
- `NODE_ENV=production`
- `APP_URL`: Public HTTPS origin of the deployed app.
- `ADMIN_PASSCODE`: Server-side administrator passcode (min 8 chars). If omitted on first launch, use the inline First-Run Admin Claim form at `/admin` once.
- `SESSION_SECRET`: 32+ byte random secret for HMAC-SHA256 bearer session signing.
- `VITE_GOOGLE_MAPS_API_KEY` *(optional)*: Public browser Maps key restricted by HTTP referrers; when omitted, SeatSync runs its built-in coordinate route map prototype.

## 3. Build & Run Commands
```bash
npm install
npm run lint
npm run build
npm run start
```

## 4. Production Readiness Checklist
- [ ] Set a strong `SESSION_SECRET` and `ADMIN_PASSCODE` in server secrets.
- [ ] Run `npx tsx --test src/lib/seatSyncLogic.test.ts` and confirm all unit tests pass.
- [ ] Verify HTTPS termination and reverse proxy headers (`trust proxy` is enabled in `server.ts`).
- [ ] Configure an external SMTP/SMS provider before enabling live email/OTP notifications.
- [ ] Confirm users are informed that SeatSync is for lawful non-commercial expense sharing only.

# SeatSync Testing Checklist & Verification Suite

## 1. Automated Unit Tests (`node:test`)
Run:
```bash
npx tsx --test src/lib/seatSyncLogic.test.ts
```
Covers:
- Haversine geographic coordinate distance calculation
- Dynamic segment seat allocation (`A→B`, `B→C`, `C→D` seat reuse, overlap rejection, cancellation seat release)
- Smart route matching (partial corridor matching, reverse-direction rejection, detour bounds, time compatibility)
- Cost-sharing calculator formula & estimate disclosure
- Ride validation (past date/time rejection, identical origin/destination rejection, over-capacity seat rejection)

## 2. End-to-End Functional Verification Scenarios
- **Authentication**: Register Ride Seeker / Ride Provider, duplicate email rejection (`409`), invalid password rejection (`401`), password reset flow, logout token revocation.
- **Ride Posting**: Create ride with intermediate stops, reject past dates, reject seats > vehicle capacity, view segment occupancy bars.
- **Smart Search & Booking**: Partial segment search (`Kukatpally → Miyapur`), duplicate active booking prevention (`409`), concurrency-safe provider accept/reject (`PATCH /api/bookings/:id/decision`), passenger cancellation releasing seats.
- **RBAC & Security**: Unauthenticated/non-admin requests to `/api/admin/overview` return `401`/`403`; passengers cannot cancel another user's booking or modify driver rides.

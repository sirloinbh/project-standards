# Web Vitals adoption notes from the first pilot

The workout-memo pilot (#1490, sync #622, app #624) found two gaps in `docs/web-vitals.md`: `frontend/src/main.tsx` is a managed file, so the app calls `reportWebVitals()` from `frontend/src/app.tsx`; and each app needs a `POST /api/vitals` row in `docs/api.md` and in the OpenAPI operation table or its contract tests fail. The adoption steps now say both. Reported by the workout-memo owner lane.

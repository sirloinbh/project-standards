# #1344 Turn on real-use Web Vitals in workout-memo (pilot)

- `registry/projects.json`: `features.vitals: true` for workout-memo. The next sync PR delivers `backend/src/standard/vitals.ts` and `frontend/src/lib/vitals.ts` there; the app then adds the `web_vitals` table to a migration, mounts `registerVitalsRoutes` and calls `reportWebVitals()` in `main.tsx` (docs/web-vitals.md).
- The other apps stay off until the pilot shows the p75 numbers in the daily server report.

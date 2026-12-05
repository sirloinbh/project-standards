# Real-use Web Vitals (#1344)

Lighthouse runs on a lab machine only. This feature measures how an app feels in the owner's own browser, with no third party and no package.

## What is collected

One beacon per page view, sent when the page is first hidden, with three numbers:

| Metric | Meaning | Unit |
|---|---|---|
| LCP | Largest Contentful Paint: when the main content appeared | ms |
| INP | Interaction to Next Paint: the slowest tap or click | ms |
| CLS | Cumulative Layout Shift: the largest burst of layout jumps | score |

Stored per sample: the metric name, the value, the page path and `phone` or `desktop`. Nothing else: no user, session, IP address or user agent. The path loses its query and fragment (they can hold personal text) and numbers become `:id`, so `/workouts/12?q=x` is stored as `/workouts/:id`. The endpoint refuses a body over 1 KiB, keeps at most 120 beacons a minute, and deletes samples after 30 days.

## What the sync delivers

For an app with `features.vitals` in the registry (templates/vitals):

| File | What it does |
|---|---|
| `backend/src/standard/vitals.ts` | `VITALS_SQL` (the `web_vitals` table), `parseVitals`, `saveVitals`, `pruneVitals` and `registerVitalsRoutes` (`POST /api/vitals`, 204 on success) |
| `frontend/src/lib/vitals.ts` | `reportWebVitals()`: PerformanceObserver for LCP, INP and CLS, then `navigator.sendBeacon` |

The daily server report (`deploy/report.sh`, ADR-0021) adds the 75th percentile per metric over the last 7 days when the table has samples, for example:

```
web vitals (7 days):
CLS p75 0.040 (212 samples)
INP p75 180 ms (212 samples)
LCP p75 2100 ms (212 samples)
```

`bash deploy/report.sh vitals` prints the same by hand. The report reads the database on the server, so no production access from GitHub is needed.

## Adopting it in an app

1. Put `VITALS_SQL` into the app's next migration.
2. In the backend, under the guarded `/api` router: `registerVitalsRoutes(app, { db: pool })`.
3. `frontend/src/main.tsx` is a managed file, so call the reporter from the app's own code: `import { reportWebVitals } from './lib/vitals'` in `frontend/src/app.tsx` and call it once in a `useEffect(() => { reportWebVitals(); }, [])` of the top component (workout-memo does this).
4. Add the route to the app's contract documents: a `POST /api/vitals` row in `docs/api.md` and in the OpenAPI operation table, or the contract tests fail.
5. Set `"vitals": true` in the app's `features` in `registry/projects.json`.

Good values (75th percentile, Google's thresholds): LCP 2500 ms or less, INP 200 ms or less, CLS 0.1 or less. The tests are `scripts/test/vitals.test.mjs` and `scripts/test/deploy-report.test.mjs`.

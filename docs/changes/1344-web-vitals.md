# #1344 Collect Web Vitals from real use without third parties

## Why

Lighthouse measures a lab machine. Nothing showed how the apps feel on the owner's phone.

## Changes

| File | Change |
|---|---|
| `templates/vitals/frontend/src/lib/vitals.ts` | PerformanceObserver collector for LCP, INP and CLS, one `sendBeacon` per page view |
| `templates/vitals/backend/src/standard/vitals.ts` | The `web_vitals` table SQL, beacon validation, the `POST /api/vitals` route with a 1 KiB body limit and a per-minute cap, 30-day retention |
| `templates/deploy/deploy/report.sh.tmpl` | The sent report adds p75 per metric over 7 days; `report.sh vitals` prints it |
| `sync.config.json`, `registry/projects.schema.json` | `featureTemplates.vitals` and the optional `features.vitals` (coordinator approved, off when missing) |
| `scripts/test/vitals.test.mjs`, `scripts/test/deploy-report*.mjs` | Tests for the collector, the route and the report |
| `docs/web-vitals.md` | What is collected, how an app adopts it |

## Privacy

Only the metric name, the value, the page path without query or fragment (numbers as `:id`) and `phone` or `desktop` are stored: no user, session, IP or user agent. The endpoint refuses a body over 1 KiB and drops beacons past 120 a minute. No third party and no package.

## Not done

- No app has `features.vitals` on yet; an app adopts it with its own migration and two lines of wiring (docs/web-vitals.md). The first pilot follows as an app PR.
- The p75 values appear in the daily server report (a notify line on the server), not in the GitHub compliance report: the report must read the app database, which only the server can.

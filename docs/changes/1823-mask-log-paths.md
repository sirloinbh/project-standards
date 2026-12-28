# #1823 Log a placeholder for secret path segments

## What changed

| File | Content |
|---|---|
| `templates/app/backend/src/standard/http.ts` | `createRequestLog({ mask })` and `loggedPath`: a matching segment is logged as `[name]`. `requestLog` is unchanged |
| `registry/projects.json`, `projects.schema.json` | `service.secretPaths`; set for dev-career-portfolio |
| `scripts/lib/secret-paths.mjs`, `vars.mjs`, `proxy.mjs`, `templates/app/frontend/nginx.conf.tmpl` | The app's nginx and the host proxy mask the same segments in the request and the Referer |
| `templates/deploy/deploy/report.sh.tmpl` | The report, which leaves the server, sends a segment that looks like a token or an id as `[redacted]`, in every app |

## Limits

- The API log is masked once the app passes the patterns to `createRequestLog` (a dev-career-portfolio card).
- nginx's error log quotes the request line when an upstream fails or a limit refuses; it stays in the container log.

## User step

Regenerate and copy the proxy files for the host proxy part.

## Checks

- `node --test scripts/test/secret-paths.test.mjs scripts/test/backend-http.test.mjs scripts/test/deploy-report-errors.test.mjs`; the tests that run a real nginx (the masked log, and `nginx -t` on the whole generated proxy config with throwaway certificates) run on CI
- `npm run check`

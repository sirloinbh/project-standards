# OWASP ASVS level 1 self-audit

Written on 2026-12-03 for #1347 (parent #1334), next to the [threat model](threat-model.md). It follows the chapters of ASVS 4.0.3 and checks the level 1 topics of each chapter against what this repository, the ADRs and the managed templates show. It is a self-audit from documents and managed files, not a test of running systems.

How to read the status:

| Status | Meaning |
|---|---|
| ✓ | A control exists and its source is named |
| ✗ | A gap, with an issue |
| ? | Not verified here: the code that would prove it is in another repo or was not read. An issue says who verifies it |
| n/a | The topic does not apply to this platform |

Issues: #1310 (open the apps to every network with rate limits and security headers), #1325 (off-server backups and restore drill). #1408 (sign-in, cookie, CSRF) and #1409 (lint for raw HTML and built SQL) are done; their rows were updated on 2026-12-04.

| Chapter | Topic (level 1) | Status | Evidence or gap | Issue |
|---|---|---|---|---|
| V1 Architecture | Documented trust boundaries and data flow | ✓ | [threat-model.md](threat-model.md) sections 2 and 3 | |
| V1 | Secure defaults, one place for each shared control (sign-in, error handler, rate limit) | ✓ | Managed `standard/` files and the shared sign-in middleware ([directory-rules.md](../directory-rules.md)) | |
| V2 Authentication | No passwords stored by the apps; sign-in through one service | ✓ | GitHub and Google sign-in, owner allow list ([ADR-0015](../adr/0015-shared-sign-in.md)) | |
| V2 | Throttling of sign-in attempts | ✓ | `shared-auth` limits `/sign-in/*`, `/link-social`, `/callback/*` and `/passkey/*` to 10 per minute per client IP (100 per minute for the rest), counted in memory and keyed on the `X-Real-IP` nginx sets (`RATE_LIMIT` in `shared-auth/backend/src/auth.ts`). A restart clears the counts; only the allow-listed owner can finish a sign-in | #1408 |
| V2 | Recovery and account lifecycle | n/a | One owner, no self-service accounts, no password reset | |
| V3 Session management | Cookie flags (`Secure`, `HttpOnly`, `SameSite`), expiry, logout | ✓ | Better Auth 1.7.15 builds the session cookie with `HttpOnly`, `SameSite=Lax`, path `/`, `Secure` in production (`useSecureCookies`) and the root `Domain`; the session lasts 30 days with a daily refresh, `/sign-out` ends it, `/account/sessions/revoke` ends other sessions, and removing an email from the allow list deletes its sessions at the next start. `HttpOnly` and `SameSite` are the library defaults and are pinned in the repo with a test (shared-auth#89) | #1408 |
| V3 | One session valid on every subdomain | ✓ (accepted) | Deliberate ([ADR-0015](../adr/0015-shared-sign-in.md)); no wildcard DNS; recorded as threat H2 | |
| V4 Access control | Every `/api` route needs a session except the health check | ✓ | Managed middleware; `standards-check` warns when auth is registered after routes | |
| V4 | The caller sees only their own data | ✓ | One owner; AI tool scopes `<app>:read` and `<app>:write` checked in the app ([ADR-0017](../adr/0017-ai-service-mcp-and-shell.md)) | |
| V4 | Cross-site request forgery protection | ✓ | The sign-in service checks `Origin` on every cookie request (Better Auth, never disabled) and on its own revoke route. The managed auth middleware refuses a write whose `Sec-Fetch-Site` is not `same-origin` or `none` (so a sibling subdomain gets 403), on top of `SameSite=Lax`, JSON-only bodies and no CORS headers ([#1455](https://github.com/sirloinbh/project-standards/issues/1455)) | |
| V5 Validation | Server-side validation of every body, query and path parameter | ✓ | Zod on the server, `parseId` for path ids, 400 with a short message ([directory-rules.md](../directory-rules.md)) | |
| V5 | Parameterized SQL | ✓ (partly) | A written rule, and lint fails when a `.query()` template literal uses `req` or `request` ([engineering-handbook.md](../engineering-handbook.md), #1409). A value copied out of the request first is not caught | |
| V5 | Output encoding, no raw HTML in the browser | ✓ | React escapes text; lint fails on `dangerouslySetInnerHTML` (#1409); no app uses it | |
| V5 | Array and size limits on input | ✓ | `standards-check` warns on a Zod array without `.max` (zod advisory); body limit 256 kb, 413 | |
| V6 Stored cryptography | Secrets not in the repository | ✓ | SSM, `.env` ignored, secret scanning and push protection, `secret-scan` in CI ([ADR-0014](../adr/0014-app-secrets-ssm-paths.md)) | |
| V6 | Encryption at rest for databases and backups | ? | Not documented | #1325 |
| V7 Errors and logging | No internal detail in error answers | ✓ | `errorHandler` sends `{ error }` only; internals are logged ([directory-rules.md](../directory-rules.md)) | |
| V7 | Logs have no secrets or request bodies | ✓ | One JSON line per request with the path only and a request id ([logging.md](../logging.md)) | |
| V7 | Security-relevant events are logged | ✓ | Audit log for changes and AI tool calls ([audit-log.md](../audit-log.md), [ADR-0024](../adr/0024-audit-ai-tool-calls-only.md)); error alerts from logs ([ADR-0021](../adr/0021-error-alerts-from-logs.md)) | |
| V8 Data protection | Personal data is not in URLs or logs | ✓ | The log keeps no query string | |
| V8 | Backups and a restore check | ✓ (partly) | Per-app backup and restore-check timers; off-server copy and a drill are open | #1325 |
| V9 Communication | HTTPS for all traffic, HSTS | ✓ | Proxy HSTS with a one-year max-age, certbot renewal ([server-proxy.md](../server-proxy.md)) | |
| V9 | Internal service calls | ✓ | Apps and shared services talk over Docker networks, not the internet | |
| V10 Malicious code | Dependencies pinned and scanned; no install scripts | ✓ | Exact versions, `.npmrc`, `ioc-scan`, Dependabot security updates ([dependency-policy.md](../dependency-policy.md)) | |
| V10 | CI Actions pinned | ✓ | Pinned to commit SHAs in `versions.json` | |
| V11 Business logic | Rate limit on the API and on expensive calls | ✓ (partly) | 600 per minute per IP on `/api`; nginx 10 per second; no per-route limits | #1310 |
| V12 Files | Upload and download handling | ✓ (partly) | The managed helper `backend/src/standard/files.ts` checks size and the real type from the bytes, cleans file names and escapes CSV formula cells (shared-security#35). It is delivered to every app; each app that takes or gives files adopts it in its own PR (listed in [35-upload-csv-helper.md](../changes/35-upload-csv-helper.md)) | shared-security#35 |
| V13 API | A documented API with schemas | ✓ | OpenAPI document per app, responses described and checked since #1336 | |
| V13 | JSON content type and a shared error shape | ✓ | Body parser and `errorHandler` ([directory-rules.md](../directory-rules.md)) | |
| V14 Configuration | Security headers | ✗ | HSTS, `X-Content-Type-Options` and `Referrer-Policy` exist; the app nginx template now sends a CSP and `frame-ancestors 'none'` (#1633); it reaches each app through the sync and is not yet strict on `connect-src` and `img-src` | #1310, #1633 |
| V14 | Dependency and build integrity | ✓ | Lockfiles, images built in CI from reviewed commits and pulled by the server ([ADR-0023](../adr/0023-build-images-in-ci-pull-from-ghcr.md)) | |
| V14 | No debug mode or sample credentials in production | ✓ | The API refuses to start without the sign-in unless local mode is explicit (`AUTH_DISABLED`, `NODE_ENV`) | |

## Summary

- 32 rows: 28 pass (one is an accepted deviation, the shared cookie; three pass partly: parameterized SQL, rate limits and backups), 1 gap (security headers, inside #1310), 1 not verified (encryption at rest, #1325), 2 not applicable.
- The checklist is a first pass at the chapter level. The sign-in, session and CSRF rows were read from `shared-auth` and Better Auth 1.7.15 on 2026-12-04 (#1408). The same-site sibling subdomain gap was closed by #1455 (fetch metadata check on writes).
- Update the date and the rows after a change to any of the boundaries in the threat model.

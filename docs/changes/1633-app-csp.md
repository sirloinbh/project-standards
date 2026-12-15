# #1633 Send CSP and frame protection from the app web pages

- Issue: sirloinbh/project-standards#1633 (found by the host check, #1609)
- Branch: `feat/1633-app-csp`

## Changes — 2026-12-15

- `templates/app/frontend/nginx.conf.tmpl`: every location now also sends `Content-Security-Policy` and `X-Frame-Options: DENY`. The policy is one `map` value at the top of the file: `default-src 'self'`, `script-src 'self'`, inline styles allowed, images and fetches may reach `https:`, `worker-src` and `manifest-src` `'self'`, `base-uri 'none'`, `object-src 'none'`, `frame-ancestors 'none'`.
- `connect-src` and `img-src` allow any `https:` address on purpose: profile pictures and an app's own third-party calls keep working without a per-app list. Tightening them per app is a later step.
- `frontend/public/offline.html.tmpl`: "Try again" is a form submit instead of an inline `onclick`, which the CSP would block.
- `scripts/host-check-known.json` is not changed here: remove each host's `csp` and `frame` entries once the sync PR has deployed it and the daily check shows them as fixed.
- Snapshot of delivered files updated.
- `docs/security/asvs-level-1.md` and `threat-model.md` mention the new headers.

## Verification

- `npm run check`.

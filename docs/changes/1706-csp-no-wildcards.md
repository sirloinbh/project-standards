# #1706 App CSP: no wildcard sources, form-action by host

- Issues: sirloinbh/project-standards#1706 (no fallback), #1707 (wildcard), #1708 (style-src); the same three alerts on life-journal #409-#411, dev-career-portfolio #497-#499, plan-routine #504-#506, cert-manager #369-#371, study-log #739-#741, money-ledger #549-#551 and workout-memo and health-log (ZAP run 50678750950, plugin 10055)
- Branch: `fix/1706-csp-no-wildcards`

All 27 cards come from the one `map $host $csp` in `templates/app/frontend/nginx.conf.tmpl`, so they are fixed once at the source and reach the apps through the sync.

## Changes — 2026-12-22

- `form-action` was `'self' https:` (ZAP: "no fallback") and `img-src` and `connect-src` allowed `https:` (ZAP: "wildcard"). Now `connect-src` is `'self'` plus `https://auth.<root>` and `https://ai.<root>`, `form-action` is `'self'` plus `https://auth.<root>`, and `img-src` is `'self' data: blob:` plus `https://auth.<root>` (uploaded profile pictures, #1649), `https://lh3.googleusercontent.com` and `https://avatars.githubusercontent.com` (the Google and GitHub sign-in avatars).
- The root domain comes from the Host name through nginx `map` blocks (`$csp_root`, `$csp_services`, `$csp_auth`), so the template needs no per-app value. On a host with no dot (local runs) only `'self'` is allowed.
- I grepped the eight app frontends: no app calls a third-party API from the browser; `<img>` sources are the avatar, `blob:` upload previews and same-origin files. dev-career-portfolio's Google Fonts `<link>` was already blocked by `style-src` and is not changed by this.
- `style-src 'unsafe-inline'` stays (user decision 2026-12-22, accepted risk, #1708): sonner, vaul and radix add `<style>` tags at run time. `scripts/zap-allowed.json` lists only the alert "CSP: style-src unsafe-inline" of plugin 10055; `isAllowed` in `scripts/lib/zap.mjs` now accepts an optional `names` list so the other 10055 alerts stay reported.
- An app that needs one more host adds it by name in its own policy, never as `https:`.

## Verification

- `scripts/test/pwa.test.mjs` checks no bare `https:` or `*` in the policy; `scripts/test/zap.test.mjs` checks `names`.
- After the sync deploys: `curl -I` each host, then check the browser console on two apps (avatar, AI panel, sign-in).

## Follow-up — 2026-12-22

- The root-domain map now needs a letter after the first dot, so an IP address (127.0.0.1 would have given `https://auth.0.0.1`) falls back to `'self'` only.

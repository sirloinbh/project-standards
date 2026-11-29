# #1270 Register mock-trading and add it as a sync target

Sub-issue of #1229 (epic #1226). The `sirloinbh/mock-trading` repository joins the central standards as the 9th app.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | New app entry, slot 13 (slot 9 is file-control), ports 8113, 3113, 3213, 5213, 5313, 15413, DB `trading` / `trading_test`, `features.e2e`, `vitest`, `ui` on, host `mock-trading.daysofme.com` (ADR-0012 requires the subdomain to equal the name) |
| `sync.config.json` | New `app` target `sirloinbh/mock-trading`, wave 2 |
| `docs/projects.md` | Regenerated |
| `docs/github-app.md` | The App repo list names mock-trading |
| `scripts/test/fixtures/sync-snapshot.json` | The files mock-trading receives (`UPDATE_SNAPSHOT=1 npm test`) |
| `scripts/test/*.test.mjs` | App and target counts 8 to 9 and 14 to 15, proxy server blocks 10 to 11, mock-trading in the lists of GHCR pull and Lighthouse apps |

## Notes

- `docs/server-proxy.md` "Adding an app to the proxy": the app must have auth before `/api`. The scaffold's shared sign-in is wired in the app code (mock-trading cards); do not deploy the proxy block before that.
- `service.publicOrigin` (the Kakao skill webhook, port 8443) stays on money-ledger until the webhook moves (#1273).
- `service.domain` stays `null`; the requested name `trading.daysofme.com` needs a separate decision (ADR-0012).

## Checks

`npm run docs`, `UPDATE_SNAPSHOT=1 npm test`, `npm run check`: passed.

# #1352 Register news-digest and add it as a sync target

Sub-issue of #1351. The `sirloinbh/news-digest` repository joins the central standards as the 10th app.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | New app entry, slot 14, ports 8114, 3114, 3214, 5214, 5314, 15414, DB `news` / `news_test`, icon `Newspaper`, host `news-digest.daysofme.com` (ADR-0012: subdomain equals the name), features `e2e`, `openapi`, `ui`, `vitest`, `lighthouse`, `query`, `knipStrict`, `jobs`, `aiShell` on |
| `sync.config.json` | New `app` target `sirloinbh/news-digest`, wave 2 |
| `docs/projects.md` | Regenerated (`npm run docs`) |
| `docs/github-app.md` | The App repo list names news-digest |
| `scripts/test/fixtures/sync-snapshot.json` | The files news-digest receives (`UPDATE_SNAPSHOT=1 npm test`) |
| `scripts/test/*.test.mjs` | App and target counts 9 to 10 and 15 to 16, proxy server blocks 11 to 12, news-digest in the GHCR pull and Lighthouse lists |

## Notes

- The app switcher and the generated app lists (`apps.json` for shared-aws-infrastructure, `apps.generated.ts` for shared-ai) come from the registry; they reach those repos through their sync PRs.
- `docs/server-proxy.md` "Adding an app to the proxy": do not deploy the proxy block before the app has shared sign-in wired (#1355).
- The first `sync` run shows whether the sync App reaches the new repo; if not, the App installation needs the repo added (user step).

## Checks

`npm run docs`, `UPDATE_SNAPSHOT=1 npm test`, `npm run check`.

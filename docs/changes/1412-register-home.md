# #1412 Register home and add it as a sync target

Part of #1312. The `sirloinbh/home` repository (the home screen, user decision B of 2026-12-03) joins the central standards as the 11th app, as news-digest did in #1352.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | New app entry, slot 15, ports 8115, 3115, 3215, 5215, 5315, 15415, DB `home` / `home_test`, icon `House`, host `home.daysofme.com`, same features as news-digest except `jobs` off |
| `sync.config.json` | New `app` target `sirloinbh/home`, wave 2 |
| `docs/projects.md` | Regenerated (`npm run docs`) |
| `registry/repo-metadata.json` | Description and topics for home |
| `docs/github-app.md` | The App repo list names home |
| `scripts/test/fixtures/sync-snapshot.json` | The files home receives (`UPDATE_SNAPSHOT=1 npm test`) |
| `scripts/test/*.test.mjs` | App and target counts 10 to 11 and 16 to 17, proxy blocks 12 to 13, home in the GHCR pull and Lighthouse lists |

## Notes

- The home screen is meant for the bare domain `daysofme.com`. The registry models `<subdomain>.<root>` only, and the wildcard certificate does not cover the apex, so the entry uses `home.daysofme.com`. Serving the apex too (proxy `server_name`, certificate name, DNS) is a deploy-time step and needs a registry field later.
- User steps: create the empty `sirloinbh/home` repository and push the commit made by `node scripts/scaffold.mjs home`. Do not deploy the proxy block before sign-in is wired (docs/server-proxy.md).
- The generated app lists (`apps.json`, `apps.generated.ts`) and the switcher reach other repos through their sync PRs.

## Checks

`npm run docs`, `UPDATE_SNAPSHOT=1 npm test`, `npm run check`.

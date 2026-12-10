# #1578 Register job-hunt, add it as a sync target, and allow Korean screen text

Sub-issue of #1577. The `sirloinbh/job-hunt` repository joins the central standards as the 12th app. It is a personal job-search site: resume writing, a company list, and a view of each hiring process.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | New app entry: slot 16; ports 8116, 3116, 3216, 5216, 5316 and 15416; DB `jobhunt` / `jobhunt_test`; icon `Briefcase`; host `job-hunt.daysofme.com`. Features as in `home`, with `jobs`, `aiShell` and `webPush` off and `koreanUi` on |
| `registry/projects.schema.json` | New optional feature `koreanUi`, off when unset |
| `scripts/lib/sync-plan.mjs` | When the feature is on, the manifest's `registry` block carries `koreanUi: true` |
| `scripts/standards-check.mjs` | Skips the `screen text` group when `manifest.registry.koreanUi` is set. Every other group still runs |
| `sync.config.json` | New `app` target `sirloinbh/job-hunt`, wave 2 |
| `registry/repo-metadata.json` | Description and topics for job-hunt |
| `docs/korean-text-check.md` | New section on the opt-in |
| `docs/github-app.md` | The App repo list names job-hunt |
| `docs/projects.md` | Regenerated (`npm run docs`) |
| `scripts/test/fixtures/sync-snapshot.json` | The files job-hunt receives (`UPDATE_SNAPSHOT=1 npm test`) |
| `scripts/test/*.test.mjs` | App counts go from 11 to 12 and target counts from 17 to 18. job-hunt is added to the GHCR pull and Lighthouse lists. A new test covers the opt-in |

## Decisions

- **The app name stays English.** The shared app switcher (`frontend/src/lib/apps.ts`, synced to every app) lists every app's `displayName`. A Korean `displayName` would fail the screen-text check in all the other apps. So `displayName` is `Job Hunt` and the tagline is English, while job-hunt's own screens may use Korean.
- **The opt-in is per app** and only skips the screen-text group. The compliance report's Korean-text column still counts job-hunt, as information only.
- On the same day, the user put dev-career-portfolio and news-digest on hold (#1577). Their registry entries, sync targets and deploys are unchanged.

## Checks

- `npm run docs`
- `UPDATE_SNAPSHOT=1 npm test`
- `npm run check`

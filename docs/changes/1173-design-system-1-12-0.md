# 1173. Pin design-system 1.12.0 and design-tokens 1.2.0

- `versions.json`: design-system 1.9.1 to 1.12.0 (`686c2ed`) and `@sirloinbh/design-tokens` 1.1.1 to 1.2.0. They belong together: with the old tokens the text on destructive buttons and badges has the wrong color. This replaces the pin PRs for 1.10.0 (#1753) and 1.11.0 (#1757).
- `scripts/test/frontend-web-push.test.mjs`: the kit's `lib/api.ts` now counts running requests with a React hook. The test gives it an empty stand-in, because this repository has no packages.
- The kit adds about 5 KiB of JavaScript to every app. Three apps go over their budget, so it is raised in `registry/projects.json` to the numbers the owner approved on 2026-12-30:

| App | Entry before | Entry now | Entry budget | Total before | Total now | Total budget |
|---|---:|---:|---:|---:|---:|---:|
| cert-manager | 180.5 | 185.6 | 184 to 192 | 237.5 | 242.7 | 240 to 248 |
| plan-routine | 178.7 | 183.8 | 186 | 253.2 | 258.3 | 254 to 264 |
| mock-trading | 172.5 | 177.9 | 192 | 315.0 | 320.4 | 315 to 326 |

KiB gzip. "Before" is each app's last CI run on `main`, "now" a local production build with the files of this change. The other apps stay under their budgets.

## Changes the apps needed first

Five apps had tests or screens that did not fit the new kit. They were changed so that they work with both kits, before this pin: sirloinbh/study-log#838, sirloinbh/life-journal#491, sirloinbh/dev-career-portfolio#588, sirloinbh/plan-routine#610 and sirloinbh/cert-manager#455 (it had its own offline banner at the same file path).

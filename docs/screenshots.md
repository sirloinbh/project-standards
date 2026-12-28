# README screenshots from the e2e run

An app with `features.screenshots` in the registry gets current screenshots of its main screens in `docs/screenshots/`, made by CI from fake seed data, so the README never shows a stale or real screen (#1304).

## What the sync delivers

| File | Role |
|---|---|
| `e2e/readme-screenshots.spec.ts` | Managed spec. Runs only with `README_SCREENSHOTS=1`, only against a database whose name ends in `_test`. Seeds, then shoots each screen: desktop 1280x800 and phone 390x844, light and dark, into `docs/screenshots/<name>-<device>-<scheme>.png` |
| `.github/workflows/screenshots.yml` | Managed. Every Sunday 03:00 KST and on demand, calls the central `reusable-app-screenshots.yml` |

The reusable workflow runs the spec in the pinned Playwright container (same fonts as the visual tests) with a read-only token and hands `docs/screenshots/` over as an artifact. A second job, which installs nothing, commits its PNG files (other file types are left out) to the branch `chore/readme-screenshots` (replaced on each run), and a third opens or updates one PR.

## What the app writes

`e2e/readme-screenshots.config.ts`, default-exporting `{ screens, seed?, open?, schemes? }` (types in the spec). Either `seed(request)` creates fake data through the app's API (the e2e database is empty, so the screens show nothing else), or `open(page, path)` opens each screen through the app's existing e2e fixtures (mocked API routes and a fixed clock), as workout-memo does. An app that renders dark only sets `schemes: ['dark']`. Then the README links the images.

## Turn it on for an app

1. Add the config file, run `README_SCREENSHOTS=1` locally against a test DB to check it.
2. Set `"screenshots": true` in the app's `features` in `registry/projects.json`; the next sync PR adds the two managed files.
3. One user step per repo: Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests".
4. Run the `screenshots` workflow once; it opens the PR. A PR made with `GITHUB_TOKEN` does not start CI, so push a commit to the branch to run the checks, then merge.

## Not done

A short GIF is not produced: Playwright records WebM video only, and the Playwright image has no encoder. Add it if an encoder is accepted into the pinned image.

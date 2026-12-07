# #1555 plan-routine, dev-career-portfolio, cert-manager and money-ledger on the strictest preset (frontend)

Turns `features.strictestTsconfig` from `"backend"` to `true` for plan-routine (#407), dev-career-portfolio (#361), cert-manager (#284) and money-ledger (#451), so the sync PRs make `frontend/tsconfig.json` extend `strictest.json` as well.

Design-system 1.7.0 is synced everywhere. Checked per app by compiling `frontend` with the preset on the synced main: plan-routine and dev-career-portfolio had no error; cert-manager and money-ledger had a few app-owned lines, fixed in cert-manager#346 and money-ledger#523 (merged first).

- `templates/share-target/frontend/src/lib/share-target.ts`: the fields read from the stored share record use bracket access (six `noPropertyAccessFromIndexSignature` errors in money-ledger, the only app with the share target on). Behavior is the same.
- `registry/projects.json`: `strictestTsconfig: true` for the four apps.

Not done: dev-career-portfolio was checked after `npm install --ignore-scripts` of its stale local dependencies, so its CI on the sync PR is the final proof.

# 1241 knip skips the delivered kit's .mjs files

- `scripts/lib/sync-plan.mjs`: `kitKnipIgnores` also matches delivered kit `.mjs` and `.js` files (it matched only `.ts` and `.tsx`), so the apps' knip skips `frontend/src/lib/icon-rules.mjs`, which design-system 1.1.0 delivers (#70).
- `scripts/test/knip.test.mjs`: the kit test has an `icon-rules.mjs` entry.
- Found by rendering the unmerged design-system v1.1.0 release into a health-log clone and running the release-check steps: format (fixed in design-system#102), then knip (this card). Before the fix the pin PR would have failed `design-system-release-check` at knip in every strict app.

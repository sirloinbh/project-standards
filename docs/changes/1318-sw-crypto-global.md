# Do not redeclare `crypto` in the share-target receiver

The receiver block appended to `sw.js` (#1318) had `/* global indexedDB, crypto */`. The apps' ESLint config already defines `crypto`, so `eslint . --max-warnings 0` failed with `no-redeclare` on the money-ledger sync PR (money-ledger#493). The comment now declares only `indexedDB`, and the id comes from `self.crypto.randomUUID()`.

Checked by linting the rendered `sw.js` (flag on) with the design-system clone's app ESLint config: clean after the change, and the old comment reproduces the `no-redeclare` error. `share-target.test.mjs` pins the declared globals.

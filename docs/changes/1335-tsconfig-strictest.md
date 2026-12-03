# #1335 @sirloinbh/tsconfig 1.1.0: the opt-in `strictest` preset

Part 1 of 2. This PR changes only `packages/tsconfig` and its docs. After the user pushes the tag `tsconfig/v1.1.0`, a second PR raises `versions.json` (`@sirloinbh/tsconfig`) and the files that follow it.

## Change

| File | Change |
|---|---|
| `packages/tsconfig/strictest.json` | `base.json` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature` |
| `packages/tsconfig/package.json` | Version 1.1.0; the new export and file |
| `packages/tsconfig/CHANGELOG.md`, `README.md` | 1.1.0 entry; the preset and each flag documented |
| `scripts/test/packages.test.mjs` | The preset has exactly the five flags, is exported, and the other presets are unchanged |

## Why

`base.json` sets only `strict`. The reviews list many `!` lookups and unchecked index reads (workout-memo `analysis.ts`, `cardio-goals.ts`). The preset is opt-in, so no app changes until it extends it in its own epic (#1331).

## Left for others

- Release: the user pushes the tag `tsconfig/v1.1.0` (provenance, ADR-0004).
- The compliance column showing which apps extend the preset belongs to `scripts/compliance*` (lane-4).

## Tests

`npm test` (758 pass, 0 fail) and each check script (registry, docs, self, packages, workflows, secrets, links) pass; run one by one because of memory pressure.

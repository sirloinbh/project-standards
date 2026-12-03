# #1346 Enforce module boundaries with lint in @sirloinbh/eslint-config

Part 1 of 2. This PR releases code for `@sirloinbh/eslint-config` 1.3.0 and wires the managed template; apps stay on 1.2.0 (which ignores the new option) until the user pushes the tag `eslint-config/v1.3.0` and a second PR raises `versions.json`.

## Why

The 2026-11-18 review found a non-HTTP caller importing a route module (workout-memo W2); nothing stopped it from happening again.

## Changes

| File | Change |
|---|---|
| `packages/eslint-config/index.mjs` | Options `boundaries` (off by default), `sharedFolders` and `iconImports`; `boundaryConfigs()`: routes do not import routes, only `app.ts`/`server.ts` import routes, features share only their `index` |
| `packages/eslint-config/{package.json,CHANGELOG.md,README.md}` | 1.3.0 and the rules documented |
| `registry/projects.schema.json` | Optional `features.boundaries` (default off) |
| `scripts/lib/vars.mjs`, `templates/app/eslint.config.mjs.tmpl` | The template passes `boundaries: {{lint.boundaries}}` |
| `docs/engineering-handbook.md` | "Enforced boundaries" |
| `scripts/test/packages.test.mjs`, `scripts/test/templates.test.mjs` | The rule entries and the merged icon rule; the flag in the rendered config |

## Why one merged rule

ESLint keeps only the last value of `no-restricted-imports` for a file. The design-system `iconImportConfig()` entry and the boundary rules would cancel each other if stacked, so `iconImports` takes the entry and every boundary entry repeats its restricted paths. The follow-up card (turn on `iconImportConfig()` in the managed config) passes it through this option.

## Verified with real ESLint

The rules were run through ESLint (the version in another app checkout) on fixture imports: a route importing a sibling route fails, `./shared` passes; a job importing `./routes/goals.js` fails and `app.ts` passes; a feature importing `../journal/row` fails while `../journal`, `../journal/index.js`, `../components/ui/button` and `../lib/api` pass; a `lucide-react` `Pen` import still fails next to the boundary rules; with `boundaries` off nothing fails. This repository has no dependencies, so the fixture lint is not in CI; a CI fixture test belongs in the scaffold once 1.3.0 is published (follow-up).

## Left for others

- The user pushes the tag `eslint-config/v1.3.0`; then `versions.json` `@sirloinbh/eslint-config` is raised (second PR) and a scaffold fixture test is added.
- Each app turns `features.boundaries` on after its split (the apps' own epics).

## Tests

`npm test`: 777 pass, 0 fail; the registry, docs, self, packages, workflows, secrets and links checks pass.

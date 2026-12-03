# @sirloinbh/tsconfig

The shared TypeScript config for sirloinbh apps.

| File | Used by |
|---|---|
| `base.json` | Common: ES2022, strict, skipLibCheck |
| `react-app.json` | `frontend/tsconfig.json` (Vite + React, no build output) |
| `node-api.json` | `backend/tsconfig.json` (Node ESM, built to `dist/`) |
| `strictest.json` | Opt-in (1.1.0): `base.json` plus five stricter flags, see below |

```json
// frontend/tsconfig.json (centrally managed file)
{ "extends": "@sirloinbh/tsconfig/react-app.json", "include": ["src", "vite.config.ts"] }
```

- `include` is not inherited, so put it in the app's entry file.
- `outDir` in `node-api.json` is `${configDir}/dist`. It is relative to the folder of the tsconfig that inherits it, so it builds to `backend/dist` (TypeScript 5.5 or later).

## The strictest preset (opt-in)

An app turns it on by extending it after its entry file: `{ "extends": ["@sirloinbh/tsconfig/react-app.json", "@sirloinbh/tsconfig/strictest.json"] }`. TypeScript 5.0 or later merges the `extends` array, and the last file wins. No app is changed by publishing it; each app adopts it in its own epic and fixes what the flags report.

| Flag | What it catches |
|---|---|
| `noUncheckedIndexedAccess` | `array[i]` and `record[key]` are `T | undefined`, so an unchecked read or a `!` lookup needs a real check |
| `exactOptionalPropertyTypes` | An optional property cannot be set to `undefined` on purpose; write `prop?: T | undefined` when that is meant |
| `noImplicitOverride` | A method that overrides a base class method needs the `override` keyword |
| `noFallthroughCasesInSwitch` | A non-empty `case` must end with `break`, `return` or `throw` |
| `noPropertyAccessFromIndexSignature` | A key of an index signature is read as `obj['key']`, not `obj.key`, so a typo on a known property is an error |

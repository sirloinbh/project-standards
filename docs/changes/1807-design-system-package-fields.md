# 1807. The sync sets the shared package versions of design-system

## What changed

- `templates/index.json` has managed fields for the `package.json` of the `design-system` profile: `@sirloinbh/eslint-config`, `@sirloinbh/prettier-config` and `@sirloinbh/tsconfig` at the versions in `versions.json`. Before, the manifest named these versions but nothing set them, and design-system stayed at older ones.
- `registry-check` reports a package that a profile lists in `sync.config.json` without a managed field for its version.

## Order

The sync writes `package.json`, not the lockfile, so its pull request in design-system would fail on `npm ci`, and a red wave 1 holds wave 2. sirloinbh/design-system#456 therefore takes the two versions with the lockfile first. After that the sync changes nothing in its `package.json`. The same card adds `node .standards/check.mjs` to its CI.

# 1173. Pin design-system 1.13.0, design-tokens 1.3.0 and eslint-config 1.3.1

One round, so that every app is synced and deployed once (sirloinbh/design-system#468, #1806, #1918).

- `versions.json`: design-system 1.12.0 to 1.13.0 (`6628553`), `@sirloinbh/design-tokens` 1.2.0 to 1.3.0 and `@sirloinbh/eslint-config` 1.3.0 to 1.3.1. The kit needs the tokens: with 1.2.0 a destructive button in dark mode has white text on a lighter red (2.89:1).
- eslint-config 1.3.1 changes only the feature-boundary option (#1806). No app has it on, so no app gets a new lint error from it.
- The Level page uses the kit's row actions and level choice: [1918-level-kit-row-actions.md](1918-level-kit-row-actions.md).
- No budget is raised.

# #1317 Research recording without a connection

- Issue: [#1317](https://github.com/sirloinbh/project-standards/issues/1317)
- Branch: `docs/1317-offline-input-research`
- Date: 2026-12-03 (Asia/Seoul)

## Change

Added `docs/research/offline-input.md`: compares doing nothing, Background Sync and an in-app IndexedDB outbox, checks idempotency keys on the create routes (only 2 routes in 2 apps read one), and recommends the outbox with a shared server-side `Idempotency-Key` middleware first. The owner decides whether offline recording is wanted at all.

## Verification

- `npm run check:docs`

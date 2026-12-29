# 1775. A disconnect keeps the Idempotency-Key claimed

- When the client disconnected while the handler was still running, the key was given back at once. The handler still saved its record, so a retry with the same key saved a second one.
- Now only the handler's own answer settles the key, also after the connection is gone. Until then a retry gets 409 with `Retry-After`; afterwards it gets the stored answer.
- A failed write of the stored answer is logged instead of hidden.
- Files: `templates/idempotency/backend/src/standard/idempotency.ts` (reaches money-ledger, plan-routine and cert-manager by sync), its tests, `docs/idempotency.md`.

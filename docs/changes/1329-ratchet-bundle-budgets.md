# #1329 Ratchet three entry-chunk budgets after route-level splitting

The entry chunk of three apps shrank once their pages became lazy chunks, so the entry budgets are lowered to measured gzip size plus 10%, rounded up (the rule of #1448). The total budgets stay: measured plus 10% would be higher than the current ones.

| App | entryKb | measured entry | totalKb | measured total |
|---|---|---|---|---|
| cert-manager | 214 → 184 | 166.9 | 217 (unchanged) | 212.8 |
| plan-routine | 228 → 186 | 168.3 | 230 (unchanged) | 226.6 |
| money-ledger | 291 → 223 | 202.6 | 428 (unchanged) | 401.9 |

dev-career-portfolio already matches (entry 169 KiB, total 246 KiB, budgets 186 and 271). Measured with `node .standards/bundle-budget.mjs` on each app's `main` build (2026-12-05).

# #1347 Threat model and ASVS level 1 self-audit

## Changes

| File | Change |
|---|---|
| `docs/security/threat-model.md` | Assets, data flow and 7 trust boundaries, STRIDE threats per boundary with existing controls, residual risk and follow-ups |
| `docs/security/asvs-level-1.md` | 32-row ASVS 4.0.3 level 1 checklist: 23 pass, 2 gaps, 5 not verified, 2 not applicable, each with evidence or an issue |
| `README.md` | Index links |

## Issues filed (under #1334)

- #1408 verify session cookie flags, CSRF and sign-in throttling (shared-auth)
- #1409 lint for raw HTML and SQL built from template literals
- Existing: #1310 (rate limits and security headers), #1325 (off-server backups)

## Limits

A document and managed-file review only: nothing was run against production, and the code of `shared-auth` and the apps was not read for this pass.

## Tests

`npm run check:docs` (see the PR).

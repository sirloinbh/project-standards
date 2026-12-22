# #35 Shared upload and CSV helper (card: sirloinbh/shared-security#35)

## Changes

- `templates/app/backend/src/standard/files.ts` (managed, delivered to every app): `checkUpload` (size, type from the bytes, declared type must agree; answers 400/413/415), `sniffFileKind` (png, jpeg, webp, gif, heic, pdf, xls, xlsx, zip, csv, json, text), `cleanFileName`, `csvCell` and `toCsv` (a cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading apostrophe; numbers stay numbers).
- `scripts/test/backend-files.test.mjs`: 8 tests.
- ASVS V12 row, `docs/directory-rules.md`, sync snapshot.

## Apps that take or give files (found by listing each repo's tree, 2026-12-22)

| App | Where | Helper use |
|---|---|---|
| dev-career-portfolio | `backend/src/routes/attachments.ts`, `job-posting-import*.ts` | upload check and file name |
| health-log | `backend/src/export.ts` | CSV escape |
| workout-memo | `backend/src/backup-csv.ts`, cardio import (frontend parse) | CSV escape, upload check |
| money-ledger | `ledger/card-import*.ts`, `entry-csv.ts`, `photos.ts` | upload check (xls, csv, photos), CSV escape |
| study-log | `export.ts`, `export-all.ts`, `coding-goals/upload.ts`, `coding-goal-import.ts` | CSV escape, upload check |
| plan-routine | `export-csv.ts`, `data/export-import.ts` | CSV escape, upload check |
| life-journal | `item-photos.ts`, `photo-storage.ts`, `export.ts` | upload check (photos), CSV escape |
| cert-manager | `data-transfer-import.ts` | upload check |
| job-hunt | `resume-import.ts` | upload check |

Each app adopts the helper in its own PR; the per-app issues are linked on sirloinbh/shared-security#35.

## Verification

- `node --test scripts/test/backend-files.test.mjs`: 8 passed. The typecheck of the file under each app's strict tsconfig runs in CI (scaffold tests).

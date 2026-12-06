# #1506 Make the managed job runner strictest-clean

money-ledger's sync PR (project-standards@91dd281) failed `tsc` in `backend/src/standard/jobs.ts` once its backend used the
strictest preset (#1516): three index-signature reads (`line.level`, `env.JOBS_MODE`) and one unchecked array read.

- `templates/jobs/backend/src/standard/jobs.ts` reads `line['level']` and `env['JOBS_MODE']` (once, into `mode`), and
  `after = rows[rows.length - 1]?.id`. Behavior is unchanged.

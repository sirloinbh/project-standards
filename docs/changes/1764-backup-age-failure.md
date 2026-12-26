# Stop the S3 backup copy when age fails (#1764)

`upload` in `backup.sh` runs inside `if !`, where `set -e` is off, and nothing checked the exit status of `age`. When `age` failed after writing part of its output (a full disk), the script uploaded the partial file and printed "uploaded", so the timer showed a good backup that nobody could decrypt. This was found by reading the script; it is not known to have happened.

## What changed

- `templates/deploy/deploy/backup.sh.tmpl`: a failing `age` now prints an error that names age, removes the partial file and fails the S3 copy (exit 3: the timer shows failed, a deploy goes on, the local dump is kept). Nothing is uploaded for that file.
- `scripts/test/deploy-backup.test.mjs`, `deploy-backup-helpers.mjs`: a fake `age` that writes part of its output and exits 1.
- `docs/runbooks/backup-restore.md`: says what a failing `age` does.

## Applies to

Every app and shared service with a database gets it by sync. No server step.

## Verification

- The new test fails against the old script and passes with the change.
- Every part of `npm run check` passes.

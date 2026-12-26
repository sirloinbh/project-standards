# Generate a classic age key for the backups (sirloinbh/shared-security#36)

The runbook told the owner to run `age-keygen -o backup-age-key.txt`. age 1.4.0 on the PC then makes a post-quantum key (`age1pq1...`), which the server's older age cannot use.

## What changed

- `docs/runbooks/backup-restore.md` and `docs/user-steps.md`: the PC step says `age-keygen -pq=false`, with the reason. The runbook also states the server's age version and names a post-quantum key as an unusable recipient. The user steps say which parts are done.
- `scripts/test/deploy-backup-helpers.mjs`: the "age not installed" case now hides a real `age` on the machine. It failed on a PC with age installed, because the script found that one.

## Server state (2026-12-26)

- age 1.1.1 is installed (Ubuntu 24.04 package `1.1.1-1ubuntu0.24.04.3`). It encrypted a throwaway file to the owner's classic key. With a throwaway post-quantum public key made by age 1.4.0 it failed: `couldn't start plugin: "age-plugin-pq"`, and wrote no file.
- `BACKUP_AGE_RECIPIENT` is set in `/opt/project-standards/.env`. A manual dump of cert-manager uploaded `.sql.gz.age` and `.counts.age` with no UNENCRYPTED warning.
- The deployed `backup.sh` of mock-trading has no age support yet, so its S3 copies stay unencrypted until its sync PR (sirloinbh/mock-trading#122) is merged and deployed. The other 10 deployed apps and services have it.

## Left for the owner

Confirm the offline copy of the private key, and restore one encrypted copy in the quarterly drill.

## Verification

- `npm run check`

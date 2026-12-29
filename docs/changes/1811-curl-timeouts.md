# 1811. Every curl call of the deploy scripts has a time limit

| Script | Call | Limit |
|---|---|---|
| `ssm-get.sh` | SSM parameter | 5 s to connect, 15 s in total, 2 retries |
| `remote-deploy.sh` | Health check | 5 s per try |
| `backup.sh` | S3 upload | 10 s to connect; given up when slower than 1 KB/s for 60 s; 2 retries |

- These calls ran while the script held the lock that all apps on the server share, so one stalled connection could block every deploy or nightly dump for up to 45 minutes.
- `backup.sh` now releases the backup lock before the upload. The lock is there so that dumps do not compete for memory, and the upload needs little.
- A stalled upload ends like a refused one: the local dump is kept and the script exits 3.
- `scripts/test/deploy-curl-limits.test.mjs` fails when a curl call in `templates/deploy/deploy` has no limit.

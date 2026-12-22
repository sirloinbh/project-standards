# #1754 Backups reach S3 again: Content-MD5 on upload, and a refused upload now fails

Issue: https://github.com/sirloinbh/project-standards/issues/1754 (found while verifying sirloinbh/shared-security#32)

## What was wrong

The backup bucket got Object Lock. S3 then refuses a PUT without `Content-MD5` or an `x-amz-checksum-*` header (`400 InvalidRequest: Content-MD5 OR x-amz-checksum- HTTP header is required for Put Object requests with Object Lock parameters`). `backup.sh` sent neither, so every S3 copy got a 400. The script still printed `uploaded ...` and exited 0, because `upload` runs inside `if !` (where `set -e` is off) and the result of the `printf | curl` pipeline was never checked. The `curl: (22) ... 400` line on stderr was the only sign (first seen on workout-memo on 2026-12-23 about 01:26 KST; the runs at 00:21 were fine).

## Change

`templates/deploy/deploy/backup.sh.tmpl`: `upload` computes the MD5 of the file it sends (`openssl dgst -md5 -binary | base64`) and passes it as `Content-MD5`. A bucket without Object Lock accepts it too. The pipeline result is checked: a refused upload prints `S3 upload failed: <name> was refused by s3://<bucket>`, removes the encrypted temp file and returns 1, so the copy fails with exit 3 (the local dump stays, the timer shows it as failed, a deploy goes on) instead of claiming success.

Tests (`scripts/test/deploy-backup.test.mjs`, helper `failCurl`): every upload carries a `Content-MD5` header; a refused upload exits 3 and never prints `uploaded`.

## Rollout

The file is a managed deploy file, so the sync PRs deliver it to every app and service repo and autodeploy installs it. Until a repo has it, its nightly dump stays on the server (14 days) and is not in S3. One S3 test object (`shared-auth/lane8-test-1754.txt`, 12 bytes) was refused with the 400 while diagnosing.

## Not the cause

The `HEALTHCHECK_URL_*` pings on workout-memo answer 200; the 400 was never from healthchecks.io.

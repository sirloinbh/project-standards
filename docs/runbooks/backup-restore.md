# Backup and restore ({{project.title}})

## Backup types

| Type | Time (Seoul) | Location | Retention |
|---|---|---|---|
| Lightsail automatic snapshot | Daily 03:00 | AWS (whole server) | Latest 7 |
| DB dump | Daily 03:30 (`{{project.db.name}}-backup.timer`) | Server `/var/backups/{{project.db.name}}/{{project.db.name}}-<date>.sql.gz` and a row-count file `.counts` | 14 days |
| Pre-deploy DB dump | Every deploy | Same folder, name ends in `-predeploy` | 14 days |
| Off-server copy | Every dump | S3 `s3://<bucket>/{{project.name}}/` (when the server `.env` has a bucket), encrypted with `age` as `<file>.sql.gz.age` and `<file>.counts.age` once `BACKUP_AGE_RECIPIENT` is set (see "Encrypt the S3 copy") | 30 days (bucket lifecycle and object lock) |
| `audit_log` rows ([audit-log.md](../audit-log.md)) | Deleted by the daily DB dump, after the dump | App DB | 365 days in the DB, then 14 more in the dumps |
| Restore check | Every Sunday 04:30 (`{{project.db.name}}-restore-check.timer`) | Restores the latest dump into a temporary DB and compares row counts | Log only |
| Local DB backup | When needed | PC `backups/` (excluded from git) | Managed by the user |

- Take manual dumps as the app user (`bash deploy/backup.sh dump manual`), never with `sudo`: the script refuses to run as root (#1679).
- One-time setup: `sudo bash /opt/{{project.name}}/deploy/install-backup.sh` (installs 2 timers. If an old cron dump exists, it is replaced by the timer)
- Run history: `journalctl -u {{project.db.name}}-backup`, `journalctl -u {{project.db.name}}-restore-check`
- Manual dump: on the server, `bash /opt/{{project.name}}/deploy/backup.sh dump`
- Manual restore check: `bash /opt/{{project.name}}/deploy/backup.sh verify`
- Before installation, dumps are created in the app folder's `backups/` (excluded from git).
- Local DB backup: `./scripts/backup.ps1` (local DB `127.0.0.1:{{project.ports.db}}`)

## S3 copy [User]

The S3 bucket and the upload-only key are created by shared-aws-infrastructure. The key can only **upload** files to the bucket, so even if it leaks it cannot read or delete backups. Even if a file is overwritten under the same name, the bucket's versioning keeps the old file.

If you put the keys below in the server's shared file `/opt/project-standards/.env`, every app's backups are uploaded from the next dump on (ADR-0010). A value in an app `.env` is used only when it is missing from the shared file. Enter values only on the server and never leave them in chat or documents.

| Key | Value |
|---|---|
| `BACKUP_S3_BUCKET` | Bucket name (output value of shared-aws-infrastructure) |
| `BACKUP_S3_REGION` | `ap-northeast-2` if left empty |
| `BACKUP_AWS_ACCESS_KEY_ID`, `BACKUP_AWS_SECRET_ACCESS_KEY` | Upload-only key (secret values) |

The upload uses `curl --aws-sigv4` on the server, and the key is passed through standard input, not the command line. If the key is missing or the upload fails, the local dump is kept and only the timer is marked as failed. Deployment is not stopped.

Download from S3 (PC, personal AWS profile):

```powershell
aws s3 ls s3://<bucket>/{{project.name}}/ --profile {{project.db.name}}-personal
aws s3 cp s3://<bucket>/{{project.name}}/<file> ./backups/ --profile {{project.db.name}}-personal
```

## Encrypt the S3 copy with age [User]

Threat C4: a dump holds people's health, money and journal data, and bucket encryption does not help against someone who can read the bucket. With a public key set, `backup.sh` encrypts the dump and its row-count file on the server before upload, so a leaked bucket or read key exposes nothing. The private key never goes on the server. Until the public key is set, backups keep working **unencrypted** and every dump prints a warning (`journalctl -u {{project.db.name}}-backup`).

1. **Install age** on the PC and on the server: `sudo apt-get install -y age` (server); `winget install FiloSottile.age` or the release from https://github.com/FiloSottile/age (PC). The server has age 1.1.1 (Ubuntu 24.04 package `1.1.1-1ubuntu0.24.04.3`, installed 2026-12-26).
2. **Generate the key pair on the PC**, not on the server: `age-keygen -pq=false -o backup-age-key.txt`. Keep `-pq=false`: age 1.4.0 makes a post-quantum key (`age1pq1...`) by default, and the server's age 1.1.1 cannot encrypt to one (tested: it stops with `couldn't start plugin: "age-plugin-pq"`). It prints the public key (`age1...`) and writes the private key (`AGE-SECRET-KEY-...`) into the file. Keep **two copies of the private key**: in the password manager and offline (a USB stick in a safe place). Without it no encrypted backup can be restored, so test a restore (the quarterly drill below) before you rely on it.
3. **Put the public key on the server**: `BACKUP_AGE_RECIPIENT=age1...` in the shared file `/opt/project-standards/.env` (like the S3 pair; an app `.env` value is used only when it is missing there). The public key is not secret. From the next dump on, every app's S3 copy is `<file>.sql.gz.age` and `<file>.counts.age`.
4. **Check**: run `bash /opt/{{project.name}}/deploy/backup.sh dump manual` as the app user. There is no "UNENCRYPTED" warning and the log says `uploaded {{project.name}}/<file>.sql.gz.age`.

- A set but unusable `BACKUP_AGE_RECIPIENT` (not an `age1...` key, a post-quantum `age1pq1...` key, or `age` not installed), or an `age` that fails while it encrypts, never falls back to a plain upload: the S3 copy fails (exit 3, the timer shows failed, a deploy goes on) and the local dump is kept.
- The local dump in `/var/backups/{{project.db.name}}` stays a plain `.sql.gz`: it is on the server already and the weekly restore check reads it.
- Objects uploaded before the key was set stay unencrypted until the bucket's 30 days run out.
- **Lost private key**: encrypted copies cannot be recovered. Generate a new pair, set the new public key, and keep the old private key for objects still within their 30 days. Rotating the key is the same steps: new pair, new public key on the server.

## Quarterly drill [User]

The weekly restore check proves that the newest **local** dump restores. It does not prove that the off-server S3 copy can be downloaded and restored. On the first day of January, April, July and October the central `restore-drill` workflow opens one issue, "Quarterly restore drill <year>-Q<n>", with one checkbox for every app and shared service that has a database. Do the steps below for each item (personal AWS profile, Docker on the PC), write the result on the item, and fix this runbook where a step was wrong.

Before you start: Docker Desktop is running, `age --version` and `aws --version` work, and the private key is in a file on this PC. Paste the whole block into PowerShell after setting its first lines. Start with one app; to do several, list them: `@('cert-manager', 'shared-auth')`.

```powershell
# Set these three lines. $key is the path of the private key file on this PC; it is only read here and never copied or uploaded.
$apps = @('cert-manager')
$key = 'C:\path\to\backup-age-key.txt'
$awsProfile = 'workout-personal'

foreach ($app in $apps) { & {
  $ErrorActionPreference = 'Stop'
  function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$app FAILED: $step (exit $LASTEXITCODE)" } }
  $dir = Join-Path $env:TEMP "restore-drill-$app"
  $box = "drill-$app"
  if (Test-Path $dir) { throw "$dir is left from an earlier drill: look at it and delete it first" }
  if (-not (Test-Path $key)) { throw "no key file at $key" }
  New-Item -ItemType Directory $dir | Out-Null
  try {
    # 1. The newest encrypted dump and its row counts, from S3
    $bucket = "$(& "$env:LOCALAPPDATA\sirloinbh-tools\server-ssh.ps1" 'sed -n s/^BACKUP_S3_BUCKET=//p /opt/project-standards/.env')".Trim()
    $line = aws s3 ls "s3://$bucket/$app/" --profile $awsProfile | Where-Object { $_ -match '\.sql\.gz\.age$' } | Sort-Object | Select-Object -Last 1
    if (-not $line) { throw "$app FAILED: no .sql.gz.age file in S3" }
    $name = ($line -split '\s+')[-1] -replace '\.sql\.gz\.age$', ''
    foreach ($ext in 'sql.gz', 'counts') {
      aws s3 cp "s3://$bucket/$app/$name.$ext.age" "$dir\$name.$ext.age" --profile $awsProfile --only-show-errors; Assert-Ok "download $ext"
      # 2. Decrypt with the private key
      age -d -i $key -o "$dir\$name.$ext" "$dir\$name.$ext.age"; Assert-Ok "decrypt $ext"
    }
    # 3. A scratch database with the same image as production (versions.json) and no network
    docker run -d --rm --network none --name $box -e POSTGRES_PASSWORD=drill -e POSTGRES_DB=restore_check postgres:17-alpine | Out-Null; Assert-Ok 'start postgres'
    foreach ($i in 1..60) { docker exec $box pg_isready -q -h 127.0.0.1 -U postgres -d restore_check; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
    Assert-Ok 'postgres did not become ready'
    # 4. Restore inside the container. Do not pipe the dump through Windows PowerShell: it treats piped data as text.
    docker cp "$dir\$name.sql.gz" "${box}:/tmp/dump.sql.gz"; Assert-Ok 'copy the dump'
    $time = Measure-Command { docker exec $box sh -c 'set -o pipefail; gunzip -c /tmp/dump.sql.gz | psql -q -v ON_ERROR_STOP=1 -U postgres -d restore_check > /dev/null' | Out-Host }; Assert-Ok 'restore'
    # 5. Compare the row counts with the ones saved with the dump (the same query as backup.sh)
    [IO.File]::WriteAllText("$dir\counts.sql", @'
select table_schema || '.' || table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
from information_schema.tables where table_schema not in ('pg_catalog', 'information_schema') and table_type = 'BASE TABLE' order by 1
'@)
    docker cp "$dir\counts.sql" "${box}:/tmp/counts.sql"; Assert-Ok 'copy the count query'
    $got = @(docker exec $box psql -At -v ON_ERROR_STOP=1 -U postgres -d restore_check -f /tmp/counts.sql); Assert-Ok 'count rows'
    $want = @(Get-Content "$dir\$name.counts")
    if (-not $got -or -not $want) { throw "$app FAILED: no tables to compare" }
    $diff = Compare-Object $want $got
    if ($diff) { $diff | Format-Table | Out-Host; throw "$app FAILED: row counts differ (<= saved with the dump, => restored)" }
    "$app OK: $name, $($got.Count) tables match, restored in $([math]::Round($time.TotalSeconds, 1)) s"
  } finally {
    # 6. Remove the container and the decrypted files: they hold personal data. The key file is not touched.
    docker ps -aq --filter "name=^$box$" | ForEach-Object { docker rm -f $_ | Out-Null }
    Remove-Item -Recurse -Force $dir
  }
} }
```

- **Success** is one line per app: `<app> OK: <file>, <n> tables match, restored in <n> s`. Write that line on the item. Anything else ends with `FAILED` and the step; the block then stops, and it has already removed the container and the decrypted files.
- `no identity matched any of the recipients` means the key file is not the one that belongs to the server's `BACKUP_AGE_RECIPIENT`. `age-keygen -y <key file>` prints the public key of a file, to compare.
- The warning `the encrypted file could be decrypted by a future quantum computer` is expected: the key is a classic one on purpose (see above).
- If you took the key out of the password manager only for the drill, delete that file afterwards. Never paste the key, a dump or a count file anywhere.
- `row counts differ` is a real difference: the dump and its counts come from one database snapshot, so writes during the dump do not matter (#1784). Only a dump made before the server had that version of `backup.sh` can differ by a row or two in a busy table.
- A dump with no `.counts.age` file in S3, or a new `.sql.gz` without `.age`, is a finding: open an issue.

`node scripts/restore-drill.mjs --dry-run` in the central repo prints the issue body that the next quarter will open.

## Copying to a PC

```powershell
scp -i ~/.ssh/{{project.name}}-lightsail "ubuntu@$(server-ip):/var/backups/{{project.db.name}}/<file>" ./backups/
```

## Restore check (into a separate DB)

`{{project.db.name}}-restore-check.timer` does this automatically every week (it restores the latest dump into a temporary postgres container and compares it with the per-table row counts saved at dump time). Before a large migration, check it yourself as follows.

```bash
cd /opt/{{project.name}}
docker compose exec -T db createdb -U {{project.db.name}} {{project.db.name}}_restore
gunzip -c /var/backups/{{project.db.name}}/<file> | docker compose exec -T db psql -q -U {{project.db.name}} -d {{project.db.name}}_restore -v ON_ERROR_STOP=1
docker compose exec -T db psql -U {{project.db.name}} -d {{project.db.name}}_restore -c 'select count(*) from schema_migrations'
docker compose exec -T db dropdb -U {{project.db.name}} {{project.db.name}}_restore
```

## Replace the production DB with a dump [User]

This cannot be undone. First make a dump of the current state.

1. `bash /opt/{{project.name}}/deploy/backup.sh dump`
2. `docker compose stop api web`
3. Drop and recreate the `{{project.db.name}}` DB, then restore into it by using `-d {{project.db.name}}` in the restore command above.
4. `docker compose start api web`, then `curl -fsS http://127.0.0.1:{{project.ports.web}}/api/health`

## Full server recovery [User]

In the Lightsail console, create a new instance from a snapshot and move the static IP. This differs from the Terraform state, so after recovery check the difference with `terraform plan` and decide whether to run `terraform import`.

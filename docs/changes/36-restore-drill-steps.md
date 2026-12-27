# Restore drill steps that run in Windows PowerShell (sirloinbh/shared-security#36)

The drill commands in the runbook could not work on the owner's PC: `gunzip` in Git for Windows is a shell script that PowerShell cannot run, and Windows PowerShell treats data in a pipe as text, which is not safe for a dump. The next quarterly drill issue opens on 2027-01-01 with the same commands.

## What changed

- `docs/runbooks/backup-restore.md`, "Quarterly drill": one PowerShell block to paste. It downloads the newest encrypted dump, decrypts it with the key file on the PC, restores it inside a scratch container without network, compares the row counts, and always removes the container and the decrypted files. It only reads the key file.
- `scripts/restore-drill.mjs`: the quarterly issue points to that block instead of repeating commands.
- `scripts/test/restore-drill.test.mjs`: the count query of the block stays the same as the one in `backup.sh`, and the dump is not piped through PowerShell.

## Verification

- The block ran in Windows PowerShell 5.1 with a throwaway key and a made-up database (Korean text, a second schema, an empty table): it restored and matched. A wrong key, different counts, a cut-off dump and a missing file each stopped with a clear message, and nothing was left behind.
- With the real bucket and a throwaway key it downloaded the newest cert-manager files and stopped at decryption, as expected. Decrypting a real backup needs the owner's key and has not been done.

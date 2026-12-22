# Per-app SSM reader key in the deploy scripts (sirloinbh/shared-security#39)

Follow-up of sirloinbh/shared-security#25 (per-app reader users in shared-aws-infrastructure#164).

## What changed

- `templates/deploy/deploy/ssm-get.sh.tmpl`: the key pair `SECRETS_AWS_*` is read from the app's own `/opt/<app>/.env` first. Only when that file has no complete pair does it use the shared `/opt/project-standards/.env`. Before, the shared file won, and each half could come from a different file. Now both halves come from one file. Exit 3 and its message are unchanged in meaning (the message names both files).
- `templates/deploy/deploy/remote-deploy.sh.tmpl`: when only the shared file has a pair, the deploy prints one warning that names the command to create the app's own key. With no pair at all, behaviour is unchanged (non-required keys keep their `.env` value; `@required` keys stop the deploy).
- `docs/adr/0014-app-secrets-ssm-paths.md`: amended ("Server permission" row, the "one leaked server key" consequence).
- `scripts/test/deploy-ssm.test.mjs`: own key wins, fallback to the shared pair, no mixing of halves, the warning.

## Delivery

Every app and shared service that receives the deploy files (`features.deploy`) gets the change by sync. Nothing breaks before the keys exist: the fallback keeps the shared key working. The owner's steps, after the apply of shared-security#25: `bash scripts/server-key.sh create secrets-<name> /opt/<app>/.env --profile workout-personal` for each app, then redeploy the app and confirm no "shared key" warning appears.

## Still open (shared-security#39)

- shared-aws-infrastructure: fill `app_secret_shared_names` from each app's `@ssm=/sirloinbh/shared/*` tags (include `github-ops-token`, which `autodeploy.sh` reads, and `anthropic-api-key` for apps with `features.claude`).
- After every app deploys with its own key (owner confirms): remove the shared reader (`secrets.tf`, its line in `server-key-ip.tf`), the shared `SECRETS_AWS_*` in `/opt/project-standards/.env`, and the fallback in these two templates.

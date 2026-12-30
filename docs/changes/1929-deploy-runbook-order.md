# 1929. The deploy runbook says what the scripts do

Sections 3 and 4-2 of `docs/runbooks/deploy.md` now match `remote-deploy.sh`, `standards:check` and `rate-limit.ts`: the lock and the missing `.env`, pulling images before building, the 180-second wait with up to 10 health checks, which command warns about the healthcheck interval, and the API's own limit of 600 requests a minute.

The card's line about `cloud-init status --wait` no longer applied: the text was already gone.

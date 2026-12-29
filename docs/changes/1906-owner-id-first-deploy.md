# 1906. The owner's id on the first deploy

## What changed

- `deploy/bootstrap-env.sh` (app template) writes `OWNER_USER_ID` to the first `.env`. It takes the id from the environment of the first deploy.
- An app with per-user data (`features.userData`) stops before `.env` exists when the id is missing or is not an id. The message names the key, where to find it and the command to run. The next try starts fresh, with a new database password.
- `docs/runbooks/deploy.md` has a "First deploy" paragraph.

## Decision

The script does not look for the id by itself. Reading the `.env` of another app would mix the secrets of two apps, and a new SSM parameter would be one more step for the owner. A first deploy happens rarely and with a person at the server.

Apps that need it: every app with `features.userData` (10 of them). home starts without the id but its jobs then do nothing, so the script asks for it there too. Running servers are not affected: the script runs only without a `.env`.

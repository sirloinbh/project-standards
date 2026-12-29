# 1830. Memory limits in the compose standard

## What changed

- `docs/costs.md` has a current measurement: 36 containers, 508 MiB available, 623 MiB of swap in use. The line for the 4 GB server (about 300 MiB available) is not reached.
- The scaffold's `compose.yaml` limits `api` (512m), `db` (256m) and `web` (64m), each with `memswap_limit` at twice the size. [containers.md](../conventions/containers.md) has the sizes and the reasons.
- `standards-check` warns when `api`, `db` or `web` of an app or a shared service has no limit. It does not fail.

## How the sizes were found

The highest use since each container started was 104 MiB for an API and for a database, and 6 MiB for a web container. Some containers were only minutes old, so these are not peaks of a long run.

A restore needs far more. Reading and parsing a JSON body under a memory limit (Node 24.11, Linux) took about 280 MiB for 50 MB and 525 MiB for 100 MB; at 256m the 100 MB case was killed. The validation and the SQL of a real restore come on top. So 512m is the standard, and 1g is for apps that restore 50 MB or more in one request.

## Not changed

No running container changes: each repo owns its `compose.yaml`. That rollout needs the owner's agreement and is #1931.

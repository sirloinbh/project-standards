# #1610 Weekly OWASP ZAP baseline scan of every host

- Issue: https://github.com/sirloinbh/project-standards/issues/1610
- Branch: `feat/1610-zap-baseline`

## Changes

- `.github/workflows/zap-baseline.yml`: Sunday 18:00 UTC (Monday 03:00 KST) and on demand. Skipped without the sync App.
- `scripts/zap-baseline.mjs`: `scan` runs `zap-baseline.py` (passive: one minute of spidering, no attack traffic) from the pinned image against every registry host that the host check does not list as unreachable. `report` reads the JSON reports, drops what `scripts/zap-allowed.json` explains, and opens one issue per new medium or high finding in the repo that owns the host (title `ZAP: <alert> on <host>`, labels `type/security` and a priority; none if an open issue with that title exists). Findings for workout-memo and health-log are filed here, because those repos take no issues from this project.
- `scripts/lib/zap.mjs`: report parsing, the allowed list (every entry needs a reason; an entry may name hosts), the issue text, and the host to repo mapping.
- `versions.json`, `versions.schema.json`: `images.zap`, pinned by digest (`ghcr.io/zaproxy/zaproxy:stable@sha256:...`). Update it by hand when you want a newer ZAP.
- `scripts/zap-allowed.json`: the allowed findings; empty until the first run is triaged.
- `scripts/test/zap.test.mjs`: parsing, the allowed list and its reason rule, issue text, host and repo mapping, and `report` with a fake GitHub client.

## Not done

- The first run (needs the workflow on main): run the `zap-baseline` workflow once with "Run workflow", triage the issues it opens, and put the accepted ones in `scripts/zap-allowed.json` with reasons. That is the "done when" of #1610 and is recorded on the issue after the run.
- The scan runs from a GitHub runner against the public hosts, so a host behind an IP allow list (admin) shows as unreachable or 404; ZAP finds nothing there.

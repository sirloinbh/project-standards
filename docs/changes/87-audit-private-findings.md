# File audit security findings privately (sirloinbh/shared-security#87)

## What changed

| File | Content |
|---|---|
| `scripts/agent-audit.mjs` | Security findings, and findings of an unknown or missing type, are filed in the private shared-security repo with the audited repo's name in the title. The log and summary show only their number. A dry run prints only the number too. An answer that does not parse is reported without quoting it. The prompt asks for the security type when in doubt |
| `scripts/test/agent-audit.test.mjs` | Public writes and printed lines hold nothing of a security finding, also when the private filing fails and in a dry run |
| `docs/adr/0036-two-claude-credits-split-and-paced.md` | Decision 6 records the rule |

## Decisions

- An issue in shared-security, not a draft security advisory: an advisory needs a new App permission.
- A failed private filing fails the run. The findings stay readable in the Claude Console session, whose id is in the log.

## Checks

- `node --test scripts/test/agent-audit.test.mjs`
- `npm run check`
- Not run: a real audit session. The `agent-audit` workflow stays disabled until this is merged.

## User step

The sync App is not installed on shared-security (the sync run of 2026-12-27 says so). Until it is added to the App's repositories (docs/github-app.md step 3), the private filing fails, so security findings are filed nowhere and the run fails.

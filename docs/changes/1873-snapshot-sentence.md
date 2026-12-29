# 1873. Automatic snapshots go with the instance

## What changed

- `docs/runbooks/deploy.md` section 7 said that automatic snapshots remain after the instance is deleted. AWS deletes them with the instance. The section now says so and links to the steps that keep a manual copy (`shared-aws-infrastructure`, `docs/operations.md` section 13-1).

No template or other document in this repo had the sentence. mock-trading has an old copy of the runbook; its follow-up issue is in the record of #1881.

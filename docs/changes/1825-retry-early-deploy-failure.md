# 1825. A deploy that failed before it changed a container is tried again

## What changed

- `deploy/remote-deploy.sh deploy` exits with 75 when it fails before it changes a container: git fetch, image build, a required SSM value, or the dump. Every later failure keeps its own code.
- `deploy/autodeploy.sh` tries a commit that ended with 75 again on its next runs, three times in all (`AUTODEPLOY_TRIES`). `.autodeploy-tries` holds the commit and the number of failed tries. Only the third failure writes `.autodeploy-failed` and sends the fail signal. Any other code marks the commit at once, as before.
- `docs/runbooks/deploy.md` describes this. The step "wait until server initialization finishes" is removed from its list, because no deploy script does that any more.

## Decision

The retry is in the timer, not inside `remote-deploy.sh`: a GitHub or SSM problem often lasts longer than a few seconds, and the next run comes anyway. A commit whose image does not build also ends with 75, so it is built three times before it is marked. That costs two more builds, and telling the two cases apart would need a guess from the error text.

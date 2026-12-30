# 1814. The downstream comment names the repos whose CI changes

## What changed

The comment on a central pull request compares two sync previews with the same fixed commit id, so a change inside a shared workflow (`reusable-*.yml`) showed no difference, and an earlier comment was even deleted. `scripts/downstream-diff.mjs` now also compares those workflow files between the two checkouts and adds a line: "CI pin moves in: ... Their CI calls `reusable-service-ci.yml`, which this PR changes."

## Decision

The line names the repos that call the changed workflow. All shared workflows are pinned to one commit, so the pin moves in the other callers too, but their CI does the same as before.

Checked on a real preview: an edit to `reusable-service-ci.yml` names the four services; an edit to `reusable-app-ci.yml` names the eleven apps that call it, and workout-memo's copy shows up as a changed file as before.

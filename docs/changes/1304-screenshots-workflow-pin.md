# #1304 A fix to the screenshots workflow never reached the callers' pin

After the npm-auth fix (#1498) the apps' `screenshots.yml` still called the reusable workflow at the old commit and failed again with `401` in mock-trading. The callers pin to `central.workflowSha`, the last commit that changed a reusable workflow, and `scripts/sync.mjs` looked only at the CI workflows, not `reusable-app-screenshots.yml`.

## Change

| File                                    | Content                                                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `scripts/sync.mjs`                      | `lastWorkflowCommit` also looks at `.github/workflows/reusable-app-screenshots.yml`                            |
| `scripts/test/workflow-pin.test.mjs`    | The pin is never older than the last change to the screenshots workflow (skipped on a shallow checkout)        |

## Notes

- The pin moves for the CI callers too whenever the screenshots workflow changes; that is one `ci.yml` line per repo, and the screenshots workflow rarely changes.
- After the sync, run the `screenshots` workflow in mock-trading and workout-memo again.

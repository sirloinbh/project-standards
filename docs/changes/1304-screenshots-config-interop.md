# #1304 README screenshots read a config that Playwright wraps twice

The first run of the screenshots workflow in workout-memo failed with `config.screens is not iterable`: Playwright loaded the app's TypeScript config as CommonJS, so the default export arrived as `default.default`.

## Change

| File                                                | Content                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| `templates/screenshots/e2e/readme-screenshots.spec.ts` | Takes `default.default` when the loaded default export is wrapped |

## Notes

- Apps get the fixed spec through the next sync; then run the `screenshots` workflow once in workout-memo.

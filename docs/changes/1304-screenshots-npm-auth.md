# #1304 The screenshots workflow could not install the shared packages

The first `screenshots` run in mock-trading failed at `npm ci` with `401 Unauthorized` for `@sirloinbh/tsconfig`: the reusable workflow sent no token to the GitHub package registry, as the CI workflow does.

## Change

| File                                                                  | Content                                                                          |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `.github/workflows/reusable-app-screenshots.yml`                      | The `shoot` job gets `packages: read` and `NODE_AUTH_TOKEN: ${{ github.token }}` |
| `templates/screenshots/.github/workflows/screenshots.yml.tmpl`        | The caller grants `packages: read`, so the called job's permission is allowed    |

## Notes

- Apps get the new caller and the new pin through the next sync. Then run the `screenshots` workflow once in mock-trading and workout-memo.

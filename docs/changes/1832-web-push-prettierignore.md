# Keep the web-push frontend module out of the app's Prettier run (#1832)

| File | Change |
|---|---|
| `templates/app/.prettierignore.tmpl` | Lists `frontend/src/lib/web-push.ts`, a managed file: without it `format:check` fails in the apps that use Web Push |
| `scripts/test/templates.test.mjs` | The Prettier check renders the `web-push` folder too |

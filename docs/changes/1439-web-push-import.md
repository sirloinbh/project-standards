# #1439 Fix the web-push import in the Web Push docs and template

`import webpush from 'web-push'` fails in an ESM backend: the package has no default export there (plan-routine#424 e2e: "does not provide an export named 'default'"). The docs and the template header now show the named import `{ sendNotification, setVapidDetails }`, passed as the `WebPushLib`.

| File | Content |
|---|---|
| `docs/web-push.md` | Step 4 shows the named import |
| `templates/web-push/backend/src/standard/web-push.ts` | Header comment only |

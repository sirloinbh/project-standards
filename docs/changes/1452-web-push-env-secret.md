# #1452 Web Push env snippet passes the standards check

Part of #1315. The `.env.example` snippet in `docs/web-push.md` tagged `VAPID_PUBLIC_KEY` without `@secret`; `standards-check` fails an app that copies it ("a key read from SSM must also have @secret", news-digest#65).

## Change

| File | Content |
|---|---|
| `docs/web-push.md` | `@secret` on the public key line, and one sentence on why both keys carry it |

## Notes

- The named `web-push` import (#1440) is already in step 4 of the doc and in the header of `templates/web-push/backend/src/standard/web-push.ts`; a search of docs, templates and scripts found no remaining default import (`import webpush from 'web-push'`).

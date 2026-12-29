# 1909. Service worker test and push helper in the apps

## What changed

- `templates/ui/frontend/src/service-worker.test.tsx` expected the service worker to handle `/assets/`. #1802 removed that, so it now expects the worker to leave those files alone.
- `templates/web-push/frontend/src/lib/web-push.ts` passed an option `background` that the kit's `requestJson` (design-system 1.9.1) does not have. It had no effect at run time, but an app's typecheck fails on it. It is gone.

Both came from checks that only run inside an app. They were run this time in copies of home and news-digest with the new central files: typecheck, ESLint and Prettier pass, and so do the service worker, notification and push tests.

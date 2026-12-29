# 1904. Import order of the Level result form

## What changed

- The imports of `templates/query/frontend/src/level/result-form.tsx` are in the order that the apps' ESLint asks for. The wrong order came with #1793 and made the first sync PR red (sirloinbh/workout-memo#798).

ESLint with an app's configuration now passes on all Level files and on `web-push.ts`.

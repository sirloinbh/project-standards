# #35 follow-up: the upload helper no longer fails lint in apps without `noUncheckedIndexedAccess`

Card: sirloinbh/shared-security#35 (the helper came with project-standards#1747)

`templates/app/backend/src/standard/files.ts` used `rule.declared.split(';')[0]!`. In an app whose `tsconfig` does not turn on `noUncheckedIndexedAccess` (home, job-hunt) the `!` is flagged by `@typescript-eslint/no-unnecessary-type-assertion`, so `ci / verify` of their sync PRs went red (`backend/src/standard/files.ts 114:22`), and the sync held every later wave (including the #1754 backup fix). It is now `split(';', 1).join('')`, which needs no assertion with either setting. No behavior change; the 8 helper tests pass.

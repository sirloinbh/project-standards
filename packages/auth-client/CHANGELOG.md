# Changelog

## 1.2.0

- The user from the session check has `role` (`owner` or `user`), `plan` and `consentVersion` (#1594, ADR-0033). A value shared-auth does not send becomes `user`, `free` and `null`, so an older auth service never grants more than a plain user.
- New `requireRole(...roles)` middleware: 401 without `req.user`, 403 `{"error":"forbidden"}` for another role.
- New option `app`: sent as `X-Sirloinbh-App`, so shared-auth can refuse a non-owner for an owner-only app (#1592); the middleware answers `403 {"error":"owner_only"}`.
- Consent gate (#1593): the 403 from the auth service keeps its reason (`owner_only`, `consent_required`, `sensitive_consent_required`); `fetchUser` and `useUser` report `consent-required` and `owner-only`; new `consentUrl(authOrigin, returnTo)`.
- Profile (#1599): `req.user` and `User` also carry `timeZone` (`Asia/Seoul` by default) and `locale` (`ko` by default), which the user edits in the account center.
- New options `userLimit` ({ max, windowMs }) and `onLimit` (#1326): one user may make `max` requests per window, more get `429 {"error":"rate_limited"}` with `Retry-After`, and `onLimit({ userId, count, windowMs })` is called once per window for an alert. Off unless `userLimit` is set.
- `User` type gets the three fields and `Role` is exported. Apps that build a `User` by hand (tests) must add them.

## 1.1.1

- Types only (#1506): every optional property of the request, the options and `fetchUser` also accepts `undefined`, so an Express `Request` (`headers.cookie: string | undefined`) is assignable to the handlers and callers may pass `undefined` explicitly under `exactOptionalPropertyTypes` (the strictest tsconfig preset). No change at run time.

## 1.1.0

- `createAuthMiddleware` sends the request's ID (`res.locals.requestId`, set by `requestLog`) to the auth service as `X-Request-Id` when it is a valid ID (`^[\w.-]{1,128}$`), so a failed session check (503) can be matched to the auth service's log (#1082). No header without an ID. No change to the options or the answers.

## 1.0.0

- First version (#566): `createAuthMiddleware` checks the shared session with the auth service and sets `req.user` (401 without a session, 503 when the auth service fails, successful checks cached), `meHandler` for `GET /api/me`, `fetchUser`, `createUseUser` (React hook from the app's own React), and `signInUrl` / `signOutUrl`. No dependencies and no peer dependencies.

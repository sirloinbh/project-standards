# #1591 ADR-0033: accounts, account center, security and admin service, billing service

## Why

After #1319 (all apps, open sign-up, paid or donations), the user asked on 2026-12-15 for sign-in once across apps, the user's information in every app, a security project responsible for the web apps, a billing decision, and an admin side with extra security for the one owner. The user chose the recommended option on four questions: security and admin in one new service, a separate billing service, passkey plus IP allow list plus step-up for admin, and a central account center with a menu in every app.

## Changes

| File | Change |
|---|---|
| `docs/adr/0033-multi-user-accounts-security-admin-billing.md` | New ADR; amends ADR-0015's one-owner rows |

On GitHub (no file change): epics #1587, #1588, #1589, #1590 and 38 cards (#1591–#1629) under #1302; #1585 became the billing epic; #1320 and #1323 moved under #1587, #1325 and #1326 under #1589; #1124 and #1131 got a note about the per-app mode.

## Tests

- `npm run check:docs`: see the PR.

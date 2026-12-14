# 0033. Multi-user platform: one sign-in, a central account center, a security and admin service, and a billing service

- Status: Accepted (user decisions, 2026-12-15)
- Date: 2026-12-15
- Builds on: [ADR-0015](0015-shared-sign-in.md) (shared sign-in; this ADR amends its "one owner" rows), [ADR-0017](0017-ai-service-mcp-and-shell.md) (shared-ai), [ADR-0014](0014-app-secrets-ssm-paths.md) (secrets in SSM), [ADR-0012](0012-shared-domain-subdomains.md) (subdomains), [opening-to-users.md](../research/opening-to-users.md) (#1319: all apps, open sign-up, paid or donations)

## Context

- #1319 decided to open every app to anyone, with paid plans or donations. The platform was built for one owner: shared-auth admits only `ALLOWED_EMAILS`, apps show only a name and a sign-out link, there is no admin role, no security event record, and no payments.
- Sign-in across apps already works: shared-auth sets one session cookie on `daysofme.com`, so signing in once signs the visitor in to every app (ADR-0015).
- The owner is the only administrator and asked for the admin side to get the most security attention.

## Decisions

### 1. Sign in once, every app (amends ADR-0015)

| Item | Decision |
|---|---|
| Sign-up | shared-auth gets an open mode: anyone with a Google or GitHub account (or a passkey added later) can sign up (#1320) |
| Per-app mode | Each app has `auth.mode` in the registry: `open` or `owner-only`. workout-memo and health-log stay `owner-only` until their maintainer agrees to open them |
| Consent gate | The first sign-in shows the terms and the privacy policy, plus a separate consent for sensitive data. A session without a consent record for the current policy version is sent to the consent page before any app answers (#1323) |
| What apps receive | `@sirloinbh/auth-client` returns `id`, `name`, `email`, `image`, `role` (`owner` or `user`), `plan`, and `consentVersion`. Apps keep checking the session over the private `shared-auth` network |
| Suspension | A suspended user's sessions are deleted and new sessions are refused; apps see 401 within the 30-second cache |

### 2. One account center, an account menu in every app

| Item | Decision |
|---|---|
| Account center | `https://auth.daysofme.com/account` is the one place for a user's own information: profile, sign-in methods and passkeys, devices and sessions, consents, "my apps" (data counts, export and deletion per app), AI usage, and plan and payments |
| Account menu | A design-system `AccountMenu` (avatar button) replaces the name and sign-out link in every app's top bar: name, email, plan, "My account", "Sign out" |
| Per-app summary | Every app exposes `GET /api/me/summary` (counts and last activity of the signed-in user's data, no content). The account center reads it over the private network |
| Profile | Display name, image, time zone and locale live in shared-auth and reach apps through the session (#1327 builds on it) |

### 3. A security service that also hosts the admin console

| Item | Decision |
|---|---|
| Repo | New `sirloinbh/shared-security`, a shared service like shared-auth (own compose, Postgres, backups, deploy timer), sync profile `service` |
| Scope | Operational security: a security event store, alert rules, scheduled external checks of every host (headers, TLS, cookie flags, an OWASP ZAP baseline scan), a daily security report that collects code and dependency alerts, the threat model, and the incident runbook (including the 72-hour breach notice). Code-level rules (headers in templates, dependency policy, secret scan) stay in project-standards and reach repos by sync |
| Events | shared-auth, shared-ai, the proxy and the apps send security events (sign-in success and failure, new device, passkey and provider changes, session revocation, rate-limit hits, suspensions, admin actions) to shared-security over a private Docker network. The store is append-only; a copy leaves the server daily |

### 4. A billing service

| Item | Decision |
|---|---|
| Repo | New `sirloinbh/shared-billing`, a shared service with its own database, created now and built after the launch blockers |
| Why separate | Payment provider keys and webhooks stay out of the sign-in service, so a breach of one does not reach the other, and the payment ledger is backed up and kept on its own terms |
| Card data | Never touches our servers: checkout and card entry happen on the payment provider's hosted page |
| Entitlements | shared-billing owns plans and payments; shared-auth puts the current `plan` into the session, so apps read only the plan |
| Before building | The user picks paid plans or donations, and does the e-commerce and business registration and the provider contract (#1585) |

### 5. Admin console: one owner, the strictest access

| Item | Decision |
|---|---|
| Address | `https://admin.daysofme.com`, served by shared-security |
| Network | nginx allows only the owner's IP addresses (list kept in SSM, not in the repo); everyone else gets 404 |
| Sign-in | Passkey only. Google, GitHub and passwords are not accepted for admin |
| Session | A host-only cookie on `admin.daysofme.com`, never the shared `daysofme.com` cookie, so an XSS in any app cannot reach admin. Idle timeout 15 minutes, absolute 8 hours |
| Step-up | Dangerous actions (suspend, delete, refund, revoke all sessions, change alert rules) need a passkey check within the last 5 minutes |
| Who is admin | Only the user id in the SSM parameter `/sirloinbh/shared-security/admin-user-id`. No screen or API can grant the admin role |
| Audit | Every admin request is recorded (time, action, target, result, IP, device) in the append-only event store before it runs, and shipped off the server with the other events |
| Alerts | Any admin sign-in from a new device or IP, and any failed admin passkey check, alerts the owner at once |
| Break-glass | If the passkeys or the IP are lost: add the new IP over SSH, sign in with a recovery passkey kept offline. Written in the runbook and tested once |
| Functions | Users (search, view account data but not app content, suspend, sign out everywhere, delete), security events, rate-limit offenders, AI usage per user, app health and deploys, and billing (plans, refunds) once shared-billing exists |

## Consequences

- Two more services on the one server (shared-security, shared-billing). Memory is measured when each is deployed; the 4 GB move in opening-to-users.md is likely needed.
- ADR-0015's "one owner user; no organizations or roles" row is replaced by roles `owner` and `user` and the per-app mode.
- Epic #1124 and #1131 ("allow only the owner's Google account") keep their sign-in requirement; the owner-only allow list becomes the `owner-only` mode for the apps that still need it.
- Creating the two repos, the SSM parameters (admin user id, admin IP list), the DNS records and the payment provider contract are user steps.

## Follow-up work

All under epic #1302 (#1591 records this ADR):

| Epic | Cards |
|---|---|
| #1587 Accounts: sign in once, any user | #1320 open sign-up with roles, #1592 per-app mode, #1593 consent gate, #1594 role and plan in the session, #1595 suspension, #1323 legal pages and data rights |
| #1588 Account center and account menu | #1596 AccountMenu component, #1597 menu in every app, #1598 account center layout, #1599 profile, #1600 `/api/me/summary`, #1601 my apps, #1602 AI usage |
| #1589 shared-security | #1603 repo, #1604 event store, #1605 shared-auth events, #1606 app, AI and proxy events, #1607 alerts, #1608 off-server copy, #1609 host checks, #1610 ZAP scan, #1611 security report, #1612 threat model and runbook, #1613 baseline in the compliance report, #1325 monitoring and backups, #1326 request and sign-up limits |
| #1590 Admin console | #1614 IP allow list, #1615 passkey-only admin session, #1616 admin id from SSM, #1617 step-up, #1618 audit, #1619 users, #1620 security events, #1621 operations, #1622 break-glass |
| #1585 shared-billing | #1623 repo, #1624 provider choice, #1625 plans in the session, #1626 checkout and webhooks, #1627 refunds, #1628 billing in the account center, #1629 registrations and contract (user) |

# Threat model for the daysofme platform

Written on 2026-12-03 for #1347 (parent #1334). It covers the whole system once, from what the repositories, ADRs and templates say. It is a map for choosing security work, not a penetration test: a control is listed as present only when a document or a managed file shows it, and "not verified" means nobody has read the code that would prove it. The checklist of the same date is [asvs-level-1.md](asvs-level-1.md).

## 1. What is protected

| Asset | Where | Why it matters |
|---|---|---|
| The owner's personal data (workouts, money, health, journal, certificates, study notes, plans) | One Postgres per app on the server, plus backups | Private and sensitive; one owner today |
| Sign-in sessions and the owner allow list | `shared-auth` (own Postgres), SSM `allowed-emails` | A stolen session opens every app ([ADR-0015](../adr/0015-shared-sign-in.md)) |
| Secrets: AI keys, third-party keys, AWS keys, GitHub App key | SSM Parameter Store, GitHub secrets, the server `.env` | A leaked key is spend, data access or code execution |
| The code and its delivery path | GitHub repos, Actions, GHCR images, the sync App | A change that reaches `main` is deployed to production ([ADR-0023](../adr/0023-build-images-in-ci-pull-from-ghcr.md), [ADR-0016](../adr/0016-agent-reviews-and-merges-own-prs.md)) |
| The server | One Lightsail instance with Docker, nginx and timers | Hosts every app; one compromise reaches all of them |
| The AI tool surface | `shared-ai` (MCP and AI shell) | Can read and change data in every app ([ADR-0017](../adr/0017-ai-service-mcp-and-shell.md)) |

## 2. Data flow and trust boundaries

```
 Owner browser / Android app ──(B1)── Internet ──(B2)── nginx :443 on the Lightsail server
                                                              │
        ┌─────────────────────────────────────────────────────┼───────────────────────────┐
        │ B3: one host, Docker networks                       │                           │
        │   <app>.daysofme.com → app web (nginx) → app api (Express + Zod) → app Postgres  │
        │   auth.daysofme.com  → shared-auth (Better Auth) → its Postgres                  │
        │   ai.daysofme.com    → shared-ai (MCP + AI shell) ──(tool calls)→ app APIs       │
        └──────────────────────────────────────────────────────────────────────────────────┘
 Remote MCP client (claude.ai) ──(B2, OAuth token)──→ shared-ai
 Server ──(B4: read-only key)──→ AWS SSM          Server ──(B5: read:packages)──→ GHCR
 Agent / developer PC ──(B6)──→ GitHub repos ──→ Actions CI ──(images)──→ GHCR
 GitHub App `project-standards-sync` ──(B7)──→ PRs in the downstream repos
```

| Boundary | Crosses | Trust change |
|---|---|---|
| B1 | Browser or Android app to the internet | Untrusted network; the owner's device is trusted only after sign-in |
| B2 | Internet to nginx | Anyone can reach 443 since 2026-11-28 ([server-proxy.md](../server-proxy.md)); the sign-in is the only gate |
| B3 | Inside the host | One Linux host and one Docker engine shared by every app; the shared sign-in cookie is valid on every subdomain |
| B4 | Server to AWS | One reader identity for every app's SSM keys ([ADR-0014](../adr/0014-app-secrets-ssm-paths.md)) |
| B5 | Server to GHCR | One `read:packages` token on the server |
| B6 | PC and agents to GitHub | The agent writes code and merges its own PRs; merging an app to `main` deploys it |
| B7 | Sync App to downstream repos | Write access to contents, pull requests and workflows of the installed repos ([ADR-0002](../adr/0002-github-app-for-sync.md)) |

## 3. Threats by boundary (STRIDE)

Residual risk is High, Medium or Low after the existing controls. "Follow-up" names an issue or says the risk is accepted.

### B1, B2: the public edge

| # | Threat | STRIDE | Existing controls | Residual | Follow-up |
|---|---|---|---|---|---|
| E1 | Anyone on the internet calls an app host or `/api` without a session | S, E | Shared sign-in middleware on every `/api` route except the health check; the managed API standard warns when auth is not registered before routes (`standards-check`); 401 without a session | Medium: the gate is code in 10 repos, kept equal by sync | #1131 checked every host; keep the no-session check in the public probe |
| E2 | Password-guessing or flooding of the sign-in | S, D | The owner-only allow list rejects other emails at creation; GitHub and Google sign-in (no local passwords); per-IP API limit (600 per minute, nginx 10 per second) | Medium: no nginx limit on the sign-in host | #1310 (nginx rate limits for sign-in and `/api`) |
| E3 | Clickjacking or script injection because the response carries no CSP or `frame-ancestors` | T, E | HSTS from the proxy; `X-Content-Type-Options`, `Referrer-Policy`, a CSP and `X-Frame-Options: DENY` from each app's nginx (#1633); React escapes text | Low once the sync has deployed | #1310 (security headers) |
| E4 | Interception of traffic | I | HTTPS only, certificates renewed by certbot, HSTS with one year max-age | Low | none |
| E5 | The public probe or health endpoint leaks internals | I | The health check returns `{ status: 'ok' }` or the shared error shape; internal messages are logged, not sent ([directory-rules.md](../directory-rules.md), "Error responses") | Low | none |
| E6 | A request that is too large or slow exhausts the API | D | Body limit (`256kb` default, 413), proxy timeouts, per-IP limit | Low to Medium on a 2 GB host | accepted: one owner |

### B3: inside the host

| # | Threat | STRIDE | Existing controls | Residual | Follow-up |
|---|---|---|---|---|---|
| H1 | A compromised app container reads another app's data or secrets | I, E | Separate Postgres per app and separate compose projects ([ADR-0009](../adr/0009-multi-app-single-lightsail.md)); secrets are injected per app at deploy | Medium: one Docker engine and one host user | accepted; revisit with real users (#1302). Open sign-up is that point: containers drop all capabilities, forbid privilege escalation and use a read-only root filesystem (Postgres: capabilities only), see [containers.md](../conventions/containers.md); rolled out app by app (shared-security#32) |
| H2 | The shared session cookie is read by code served from any subdomain | S | Every subdomain is one of our own apps (no wildcard DNS); the cookie is the only cross-app cookie ([ADR-0015](../adr/0015-shared-sign-in.md)) | Medium: one XSS in one app can use the session for all apps | #1310 (CSP) and the lint follow-up in section 5 |
| H3 | SQL injection or unvalidated input in a route | T | Zod validation on the server for every body; parameterized queries are the rule ([engineering-handbook.md](../engineering-handbook.md)); PostgreSQL input errors map to 400 | Medium: parameter use is a rule, not a check | follow-up in section 5 |
| H4 | Cross-site request forgery against cookie-authenticated routes | T | Not verified in this repository: it depends on cookie `SameSite` and any origin check in `shared-auth` and the middleware | Unknown | follow-up in section 5 |
| H5 | Over-privileged AI tool calls | E, R | Scopes `<app>:read` and `<app>:write`, the app checks scopes and writes the audit row in the same transaction, no token passthrough ([ADR-0017](../adr/0017-ai-service-mcp-and-shell.md), [ADR-0024](../adr/0024-audit-ai-tool-calls-only.md)) | Medium: the AI service can call every app | accepted; the audit log is the detective control |
| H6 | A logged secret or personal value | I | Request logs omit the query string and bodies; secrets rules in AGENTS; `secret-scan` in CI | Low | none |

### B4, B5: server credentials

| # | Threat | STRIDE | Existing controls | Residual | Follow-up |
|---|---|---|---|---|---|
| C1 | The server's SSM reader key leaks and exposes every app key | I | The key is read-only, scoped to `parameter/sirloinbh/*`, kept in one shared server file ([ADR-0010](../adr/0010-claude-api-key-ssm.md)); agents and CI have no SSM access | Medium: one key for all apps ([ADR-0014](../adr/0014-app-secrets-ssm-paths.md)) | accepted; rotate all together |
| C2 | The GHCR `read:packages` token leaks | I | Read-only for packages; images are built from reviewed commits | Low | none |
| C3 | SSH access to the server | S, E | SSH is limited to allowed addresses and key based (the key stays on the PC) | Low to Medium | keep SSH restricted (#1310 keeps it so) |
| C4 | Backups copy the data out | I | Per-app backups and a restore check timer ([backup-restore.md](../runbooks/backup-restore.md)); encryption and location are not verified here | Unknown | follow-up in section 5 |

### B6, B7: code and delivery

| # | Threat | STRIDE | Existing controls | Residual | Follow-up |
|---|---|---|---|---|---|
| D1 | A malicious or compromised npm package runs code (supply chain) | T, E | Exact versions, `.npmrc` blocks install scripts, `npm ci` only from the lockfile, agents cannot add packages (hook and deny list), Dependabot security updates only, `ioc-scan` in CI, own packages with provenance ([ADR-0004](../adr/0004-own-packages-provenance-instead-of-14-days.md)) | Medium | none |
| D2 | A compromised or prompt-injected agent merges a harmful change that deploys | T, E | Required CI checks, std-code-review rounds, the "Check before merging" stop, no `terraform apply` or AWS change without the user, no force-push or direct push to `main`, package-install guard ([ADR-0016](../adr/0016-agent-reviews-and-merges-own-prs.md)) | **High**: the agent is both author and reviewer, and a merge to an app's `main` is a deploy | accepted by the owner's decision of 2026-11-15; the safeguards are CI and the post-merge health check |
| D3 | A bad central change reaches many repos at once through sync | T | Central PR review, the sync wave gate, each repo's own CI; four repos merge their sync PRs themselves ([ADR-0030](../adr/0030-sync-prs-merge-themselves.md)) | Medium | accepted; wave order puts the infra repos late |
| D4 | The sync App key leaks and changes workflows or contents in installed repos | T, E | The key is only a central secret, installation tokens last one hour, `main` of each repo changes by PR with CI | Medium | rotation procedure in [github-app.md](../github-app.md) |
| D5 | A third-party GitHub Action is replaced (tag moved) | T | Workflows written in this repo pin actions to a full commit SHA listed in `versions.json` (`npm run check` fails otherwise). In a repo's own workflows, `standards-check` only warns about a tag or missing top-level permissions (#1782) | Low (a repo's own workflow can still use a tag) | Turn the warning into an error when the apps are clean (#1782) |
| D6 | A secret is committed | I | Secret scanning and push protection on public repos, `secret-scan` in CI, `.env` ignored | Low | none |
| D7 | An unreviewed change slips in because branch protection is not available | T | Public repos get branch protection; the compliance report flags a repo without it ([repo-settings.md](../repo-settings.md)) | Low while the repos are public; Medium if a repo goes private on the Free plan | none |

## 4. What matters most

1. **E2 and E3** (nothing limits sign-in attempts at the edge, and no CSP or frame protection) because port 443 is open to everyone. Both are in #1310.
2. **D2** (the agent merges what deploys). It is a deliberate, recorded decision; the safeguard is that CI and the guard hooks are not controlled by the agent's judgment alone.
3. **H2** (one session cookie for every subdomain) makes any single XSS valuable; the answer is CSP plus preventing dangerous HTML in code.
4. **H3, H4, C4** are unknowns, listed in the checklist as "not verified" with follow-up issues.

## 5. Follow-up issues

The failed and unverified checklist items that have no card yet are registered in `sirloinbh/project-standards` (see the "Issue" column of [asvs-level-1.md](asvs-level-1.md)).

## 6. When to update this

On a new subdomain, a new shared service, a new secret store, a change of who can reach port 443 or SSH, or after any security incident. The date at the top is the review date.

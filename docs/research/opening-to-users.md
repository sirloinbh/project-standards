# Opening the apps to other users (#1319)

- Status: **decided by the user on 2026-12-14**: open **all apps**, **anyone can sign up**, **paid or donations**. The follow-up cards of epic #1302 are adjusted below.
- Date: 2026-12-14
- Builds on: [ADR-0009](../adr/0009-multi-app-single-lightsail.md) (one Lightsail server), [ADR-0015](../adr/0015-shared-sign-in.md) (owner-only sign-in), [ADR-0017](../adr/0017-ai-service-mcp-and-shell.md) (shared-ai), [costs.md](../costs.md)
- This is a planning document, not legal advice. Before launch, have the legal points in section 3 checked against the current law text or by an expert.

## 1. The decision

| Question | Options asked | Choice |
|---|---|---|
| Which apps | less sensitive apps first (recommended), owner only, read-only demo, all apps | **All apps** |
| Who | invited people only (recommended), anyone | **Anyone can sign up** |
| Pricing | free (recommended), paid or donations | **Paid or donations** |

This is the widest option on every axis, so every card in epic #1302 becomes a launch requirement, and some become launch blockers (section 5).

## 2. Apps and how sensitive their data is

| App | Data | Sensitivity |
|---|---|---|
| health-log | meals, sleep, health state | **Sensitive** (health information) |
| workout-memo | workouts, body weight | **Sensitive** (health related) |
| money-ledger | income, spending, assets | **High** (financial) |
| mock-trading | practice trades, picks | Medium (money related, not real accounts) |
| life-journal | diary, reviews, experiences | **High** (private life) |
| job-hunt | resume, applications | **High** (career and contact details) |
| study-log, cert-manager, plan-routine | study, certificates, plans | Medium |
| dev-career-portfolio | career, projects | Medium (much of it is meant to be public) |
| news-digest | news reading | Low (on hold) |

workout-memo and health-log are worked on by someone else. Opening them needs that person's agreement (user step).

## 3. Legal duties (Korea)

Under the Personal Information Protection Act (개인정보 보호법):

- **Privacy policy** published and easy to find, naming what is collected, why, how long it is kept, who processes it, and transfers abroad.
- **Consent** at sign-up for collection and use, and **separate consent for sensitive information** (health data in health-log and workout-memo).
- **Privacy officer** (개인정보 보호책임자) named in the policy: the owner.
- **Retention and destruction**: delete data when the purpose ends or the user leaves; keep a deletion record.
- **Security measures**: access control, encryption of sensitive fields and backups, access logs.
- **Breach notice**: notify affected users without delay (within 72 hours), and report to the regulator (PIPC or KISA) when the law's thresholds are met; sensitive data lowers that threshold.
- **Transfers abroad**: shared-ai sends prompts and tool results to the Claude API (outside Korea), and GitHub and AWS services may process data abroad. The policy must disclose this, and consent may be needed.
- **Data rights**: users can read, correct, export and delete their data, and withdraw consent (#1323).

Because the plan is paid or donations:

- **E-commerce registration** (통신판매업 신고) under the E-Commerce Act, unless a small-seller exemption applies; a **business registration** (사업자 등록) for sales income. Both are user steps.
- **Payment and refund terms**: the terms of service must state prices, cancellation and refunds; a payment provider (PG) contract is a user step.
- Donations only (no service in return) may avoid some of these, but asking the public for donations has its own rules. Pick one model before building payments.

Not expected at this size: ISMS-P certification (its thresholds are far above a personal service).

## 4. Load and cost estimate

Today: one Lightsail 2 GB server (2 CPUs) runs the deployed apps, shared-auth, shared-ai and the proxy; with the first 8 apps it kept about 800 MiB available ([costs.md](../costs.md)). Server prices from the same list: 2 GB $12, 4 GB $24, 8 GB $44 a month (8 GB to be confirmed on the price list).

| Item | 100 users | 1,000 users |
|---|---|---|
| App server | 4 GB, $24 | 8 GB ($44) or the databases on a separate instance |
| Staging (#1324) | small instance, $7–12 | same |
| Off-server backups (#1325) | S3, under $1 | about $1–3 |
| Sign-up email (#1326) | under $1 (SES) | about $1 |
| **AI (Claude API, #1322)** | **budget × users**, for example $1 per user = $100 | $1,000 |
| Payment fees | about 3% of revenue | same |
| **Monthly total without AI** | **about $35** | **about $55–80** |

AI use is by far the largest cost and grows with every user, so the per-user monthly token budget (#1322) must be in place before launch, and paid plans should cover it. One server means no high availability: an outage stops every app, which is acceptable at 100 users and worth revisiting near 1,000.

## 5. Follow-up cards (epic #1302)

Launch order. Cards marked "launch blocker" must be done before the first outside user signs up.

| Order | Card | Change |
|---|---|---|
| 1 | #1320 sign-ups with roles | P3 → **P2**, launch blocker; no longer blocked by #1319 |
| 2 | #1321 per-user data in every app | P3 → **P2**, launch blocker (a second user would otherwise see the owner's data) |
| 3 | #1323 terms, privacy policy, consent, export and deletion | P3 → **P2**, launch blocker; add separate consent for sensitive data and the abroad-transfer disclosure |
| 4 | #1326 request, sign-up and storage limits | P3 → **P2**, launch blocker for open sign-up |
| 4a | sirloinbh/shared-security#90 per-user Web Push subscriptions | Launch blocker: before `AUTH_MODE=open`, every app with push has the per-user module and table ([web-push.md](../web-push.md)) |
| 5 | #1322 per-user AI budget | P3 → **P2**, launch blocker (cost) |
| 6 | #1325 monitoring and off-server backups | P3 → **P2** (users' data, breach and loss duties) |
| 7 | #1324 staging | P3, stays; before the first paid user |
| 8 | #1585 payments and refunds (new) | P3, after the blockers; user steps: model choice (paid or donations), e-commerce and business registration, PG contract |
| 9 | #1327 onboarding and per-user settings, #1328 feedback and usage counts | P4, stay |
| — | Epic #1302 | P3 → **P2** |

## 6. User steps that follow

- Agreement from the owner of workout-memo and health-log to open them.
- Choose paid plans or donations before the payments card starts.
- E-commerce registration, business registration and a PG contract when payments start.
- Legal check of the privacy policy and terms before launch.

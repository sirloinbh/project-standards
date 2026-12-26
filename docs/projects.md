# Project overview

<!-- Generated file. Edit registry/projects.json, then regenerate with `npm run docs`. -->

## Projects

| Slot | Project | Name | Display name | Domain | Status | DB / test DB | Service address | AWS prefix | Synced |
|---|---|---|---|---|---|---|---|---|---|
| 01 | workout-memo | Workout Log | FORM · My Workout Log | 운동 | active | workout / workout_test | workout-memo.daysofme.com | TBD | yes |
| 02 | study-log | Study Log | Study Log | 공부 | active | study / study_test | study-log.daysofme.com | TBD | yes |
| 03 | health-log | Health Log | Diet, Sleep and Health Log | 건강 | active | health / health_test | health-log.daysofme.com | TBD | yes |
| 04 | life-journal | Life Journal | Life Journal | 일기 | active | journal / journal_test | life-journal.daysofme.com | TBD | yes |
| 05 | money-ledger | Money Ledger | Ledger, Assets, Mock Trading | 재무 | active | money / money_test | money-ledger.daysofme.com | TBD | yes |
| 06 | cert-manager | Cert Manager | Cert Manager | 자격증 | active | cert / cert_test | cert-manager.daysofme.com | TBD | yes |
| 07 | plan-routine | Plan Routine | Plan · Practice · Routine · Feedback | 루틴 | active | plan / plan_test | plan-routine.daysofme.com | TBD | yes |
| 08 | dev-career-portfolio | Dev Career | Dev Career Portfolio | 커리어 | active | career / career_test | dev-career-portfolio.daysofme.com | TBD | yes |
| 13 | mock-trading | Mock Trading | Mock Trading | 투자 | active | trading / trading_test | mock-trading.daysofme.com | TBD | yes |
| 14 | news-digest | News Digest | News Digest | 뉴스 | active | news / news_test | news-digest.daysofme.com | TBD | yes |
| 15 | home | Home | Home | 홈 | active | home / home_test | home.daysofme.com | TBD | yes |
| 16 | job-hunt | Job Hunt | Job Hunt | 구직 | active | jobhunt / jobhunt_test | job-hunt.daysofme.com | TBD | yes |

## Ports

| Project | web | api | e2e api | vite | e2e web | db |
|---|---|---|---|---|---|---|
| workout-memo | 8101 | 3101 | 3201 | 5201 | 5301 | 15401 |
| study-log | 8102 | 3102 | 3202 | 5202 | 5302 | 15402 |
| health-log | 8103 | 3103 | 3203 | 5203 | 5303 | 15403 |
| life-journal | 8104 | 3104 | 3204 | 5204 | 5304 | 15404 |
| money-ledger | 8105 | 3105 | 3205 | 5205 | 5305 | 15405 |
| cert-manager | 8106 | 3106 | 3206 | 5206 | 5306 | 15406 |
| plan-routine | 8107 | 3107 | 3207 | 5207 | 5307 | 15407 |
| dev-career-portfolio | 8108 | 3108 | 3208 | 5208 | 5308 | 15408 |
| mock-trading | 8113 | 3113 | 3213 | 5213 | 5313 | 15413 |
| news-digest | 8114 | 3114 | 3214 | 5214 | 5314 | 15414 |
| home | 8115 | 3115 | 3215 | 5215 | 5315 | 15415 |
| job-hunt | 8116 | 3116 | 3216 | 5216 | 5316 | 15416 |

## Local tools

Not apps: no deploy, DB, or sync. They hold a slot so their ports never collide with an app, and use only the ports listed.

| Slot | Tool | Repository | Ports | Summary |
|---|---|---|---|---|
| 09 | file-control | file-control | web 8109 | Windows file cleanup CLI (fctl). Its local screen fctl ui serves on 127.0.0.1 only and fails instead of moving when the port is busy. |
| 12 | design-system | design-system | web 8112 | Shared design system repository: tokens, UI kit, guidelines and the Storybook showcase. Its showcase dev server uses web 8112. No subdomain until #1187. |

## Shared services

Not apps: services every app uses (ADR-0015). They hold a slot, and may use a reserved subdomain.

| Slot | Service | Repository | Address | Ports | Summary |
|---|---|---|---|---|---|
| 10 | shared-auth | shared-auth | auth.daysofme.com | web 8110, api 3110, db 15410 | Shared sign-in for all apps (GitHub and Google, owner only) and the OAuth server for AI tools and MCP clients (ADR-0015). |
| 11 | shared-ai | shared-ai | ai.daysofme.com | web 8111, api 3111, db 15411 | One AI service for all apps: the tool hub over each app's /internal/tools, the integrated MCP server, and the AI shell's Claude calls (ADR-0017, ADR-0019). |
| 17 | shared-security | shared-security | admin.daysofme.com | web 8117, api 3117, db 15417 | Security service and admin console: the append-only security event store, alert rules, scheduled host checks, and the owner-only admin console at admin (ADR-0033). |
| 18 | shared-billing | shared-billing | billing.daysofme.com | web 8118, api 3118, db 15418 | Billing service: plans, payments through a hosted checkout, webhooks and refunds. The session carries only the plan (ADR-0033 section 4). |

## Sites

Not apps: web pages behind the shared sign-in, with no API, database, or SSM keys (develop-skill#103).

| Slot | Site | Repository | Address | Who may open it | Ports | Summary |
|---|---|---|---|---|---|---|
| 19 | develop-skill-wiki | develop-skill | wiki.daysofme.com | owner-only | web 8119 | Study notes wiki: a static site in one container that lets only the signed-in owner in (develop-skill#103). |

Port formula: base value + slot. web 8100, api 3100, e2e api 3200, vite 5200, e2e web 5300, db 15400. Reserved ports (do not assign): 3000, 4173, 5173, 5432, 8080. Basis: [ADR-0006](adr/0006-port-slot-allocation.md)

## Shared values

| Item | Value |
|---|---|
| Root domain | daysofme.com |
| AWS region | ap-northeast-2 |
| AWS account alias | TBD |
| AWS shared prefix | TBD |

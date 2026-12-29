# Environment variables at a glance

<!-- Generated file (scripts/compliance.mjs). The source is each repo's .env.example. Secret values are not shown. Generated: 2026-12-29 14:32 UTC -->

Rules: [env-conventions.md](env-conventions.md)

## sirloinbh/workout-memo

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `workout` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `workout` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3101` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |

## sirloinbh/study-log

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `study` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `study` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3102` |  |  | central |
| `ANTHROPIC_API_KEY` | (no description) |  | yes | (secret) |  |  | central |
| `HOLIDAY_API_KEY` | Public Data Portal auth key (Decoding) for holiday lookup |  | yes | (secret) | backend | `/sirloinbh/shared/data-go-kr-service-key` | central |
| `SOLVEDAC_HANDLE` | solved.ac handle to import solved Baekjoon problems from |  |  |  | backend |  | central |
| `LEETCODE_USERNAME` | LeetCode username to import recent accepted submissions from |  |  |  | backend |  | central |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID for the calendar sync |  |  |  | backend |  | central |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret for the calendar sync |  | yes | (secret) | backend |  | central |
| `GOOGLE_REDIRECT_URI` | Address of the calendar sync callback (https://<site>/api/calendar-sync/callback) |  |  |  | backend |  | central |
| `CALENDAR_TOKEN_KEY` | Key (32 random bytes, base64) that encrypts the saved Google refresh token |  | yes | (secret) | backend |  | central |
| `FILE_BUCKET` | (no description) |  |  |  |  |  | central |
| `AWS_REGION` | (no description) |  |  |  |  |  | central |
| `AWS_ACCESS_KEY_ID` | (no description) |  | yes | (secret) |  |  | central |
| `AWS_SECRET_ACCESS_KEY` | (no description) |  | yes | (secret) |  |  | central |
| `REMINDER_EMAIL_TO` | Address that receives the daily review reminder |  |  |  | backend |  | central |
| `REMINDER_EMAIL_FROM` | SES-verified sender address of the review reminder |  |  |  | backend |  | central |
| `SES_REGION` | AWS region of SES for the review reminder (falls back to AWS_REGION) |  |  |  | backend |  | central |
| `SES_AWS_ACCESS_KEY_ID` | Access key ID of the SES-only user for the review reminder |  | yes | (secret) | backend |  | central |
| `SES_AWS_SECRET_ACCESS_KEY` | Secret access key of the SES-only user for the review reminder |  | yes | (secret) | backend |  | central |
| `WEB_BIND` | (no description) |  |  | `127.0.0.1` |  |  | central |
| `WEB_PORT` | (no description) |  |  | `8102` |  |  | central |
| `AUTH_INTERNAL_URL` | (no description) |  |  |  |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |

## sirloinbh/health-log

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `health` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `health` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3103` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |
| `WORKOUT_MEMO_URL` | (no description) |  |  |  |  |  | central |
| `ANTHROPIC_API_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/anthropic-api-key` | central |

## sirloinbh/life-journal

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `journal` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `journal` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3104` |  |  | central |
| `AUTH_DISABLED` | (no description) |  |  | `1` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |
| `PHOTO_BUCKET` | (no description) |  |  |  |  |  | central |
| `AWS_REGION` | (no description) |  |  | `ap-northeast-2` |  |  | central |
| `AWS_ACCESS_KEY_ID` | (no description) |  | yes | (secret) |  |  | central |
| `AWS_SECRET_ACCESS_KEY` | (no description) |  | yes | (secret) |  |  | central |

## sirloinbh/money-ledger

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `money` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `money` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3105` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |
| `OWNER_USER_ID` | shared-auth user id of the owner. The jobs and the Kakao skill act for this user, and while the database role skips row-level security only this user may use the API (empty: local development without sign-in) |  |  |  | backend, compose |  | central |
| `ME_SUMMARY_TOKEN` | Token shared-auth sends to read a user's summary at /internal/users/:id/summary. Empty: only the signed-in /api/me/summary exists |  | yes | (secret) | backend, compose |  | central |
| `KRX_API_KEY` | KRX Open API auth key (domestic daily prices, AUTH_KEY header) |  | yes | (secret) | backend | `/sirloinbh/money-ledger/krx-api-key` | central |
| `TIINGO_API_KEY` | Tiingo API token (US prices) |  | yes | (secret) | backend | `/sirloinbh/money-ledger/tiingo-api-key` | central |
| `KOREAEXIM_API_KEY` | Korea Eximbank exchange rate API auth key (KRW/USD) |  | yes | (secret) | backend | `/sirloinbh/money-ledger/koreaexim-api-key` | central |
| `PRICE_SOURCE` | (no description) |  |  |  |  |  | central |
| `PRICE_JOBS` | (no description) |  |  |  |  |  | central |
| `JOBS_MODE` | (no description) |  |  |  |  |  | central |
| `KIS_APP_KEY` | KIS Open API app key (live Korean prices) |  | yes | (secret) | backend, compose |  | central |
| `KIS_APP_SECRET` | KIS Open API app secret |  | yes | (secret) | backend, compose |  | central |
| `KAKAO_REST_API_KEY` | Kakao REST API key (Kakao Login client_id) |  | yes | (secret) | backend, compose |  | central |
| `KAKAO_CLIENT_SECRET` | Kakao client secret (Kakao Login security setting) |  | yes | (secret) | backend, compose |  | central |
| `KAKAO_REDIRECT_URI` | (no description) |  |  |  |  |  | central |
| `KAKAO_TOKEN_KEY` | 32-byte key (64 hex characters) that encrypts the stored Kakao tokens |  | yes | (secret) | backend, compose |  | central |
| `KAKAO_APP_URL` | (no description) |  |  |  |  |  | central |
| `KAKAO_SKILL_SECRET` | Shared secret the chatbot webhook requires in the x-kakao-skill-secret header (16+ characters) |  | yes | (secret) | backend |  | central |
| `KAKAO_ALLOWED_USER_IDS` | (no description) |  |  |  |  |  | central |
| `PHOTO_BUCKET` | (no description) |  |  |  |  |  | central |
| `AWS_REGION` | (no description) |  |  | `ap-northeast-2` |  |  | central |
| `AWS_ACCESS_KEY_ID` | Access key id of the app's photo bucket user (Get/Put/DeleteObject on that bucket only) |  | yes | (secret) | backend, compose |  | central |
| `AWS_SECRET_ACCESS_KEY` | Secret access key of the same user |  | yes | (secret) | backend, compose |  | central |
| `NAVER_CLIENT_ID` | NAVER API HUB client ID (news search) |  | yes | (secret) | backend | `/sirloinbh/shared/naver-client-id` | central |
| `NAVER_CLIENT_SECRET` | NAVER API HUB client secret (news search) |  | yes | (secret) | backend | `/sirloinbh/shared/naver-client-secret` | central |
| `NEWS_SOURCE` | (no description) |  |  |  |  |  | central |
| `DATA_GO_KR_SERVICE_KEY` | data.go.kr service key for the Gov24 public service data (support program lookup) |  | yes | (secret) | backend, compose | `/sirloinbh/money-ledger/data-go-kr-service-key` | central |
| `ANTHROPIC_API_KEY` | Anthropic API key for the daily Claude pick |  | yes | (secret) | backend | `/sirloinbh/money-ledger/anthropic-api-key` | central |
| `PICK_MODEL` | (no description) |  |  |  |  |  | central |
| `PICK_SOURCE` | (no description) |  |  |  |  |  | central |
| `ECOS_API_KEY` | ECOS Open API auth key (Bank of Korea base rate, for the deposit comparison) |  | yes | (secret) | backend, compose |  | central |

## sirloinbh/cert-manager

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `cert` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `cert` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3106` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |
| `FILE_BUCKET` | S3 bucket for course certificate files (#238). Set: uploads work; empty: file calls answer 503 |  |  |  | backend, compose |  | central |
| `AWS_REGION` | AWS region of that bucket |  |  |  | backend, compose |  | central |
| `AWS_ACCESS_KEY_ID` | Access key of the bucket's IAM user (get, put and delete only) |  | yes | (secret) | backend, compose |  | central |
| `AWS_SECRET_ACCESS_KEY` | Secret of that access key |  | yes | (secret) | backend, compose |  | central |

## sirloinbh/plan-routine

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `plan` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `plan` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3107` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |
| `VAPID_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/plan-routine/vapid-public-key` | central |
| `VAPID_PRIVATE_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/plan-routine/vapid-private-key` | central |
| `VAPID_SUBJECT` | (no description) |  | yes | (secret) |  | `/sirloinbh/plan-routine/vapid-subject` | central |

## sirloinbh/dev-career-portfolio

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | (no description) |  |  | `career` |  |  | central |
| `POSTGRES_USER` | (no description) |  |  | `career` |  |  | central |
| `POSTGRES_PASSWORD` | (no description) |  | yes | (secret) |  |  | central |
| `DATABASE_URL` | (no description) |  | yes | (secret) |  |  | central |
| `PORT` | (no description) |  |  | `3108` |  |  | central |
| `AI_TOOLS_PUBLIC_KEY` | (no description) |  | yes | (secret) |  | `/sirloinbh/shared/ai-tools-public-key` | central |
| `AI_SERVICE_URL` | (no description) |  |  |  |  |  | central |
| `AI_SERVICE_TOKEN` | (no description) |  | yes | (secret) |  | `/sirloinbh/dev-career-portfolio/ai-service-token` | central |

## sirloinbh/mock-trading

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | PostgreSQL database name (registry db.name) | yes |  | `trading` | compose |  | central |
| `POSTGRES_USER` | PostgreSQL user name | yes |  | `trading` | compose |  | central |
| `POSTGRES_PASSWORD` | PostgreSQL password. Change it for local use | yes | yes | (secret) | compose, backend |  | central |
| `DATABASE_URL` | Database URL the API connects to. The port is the registry db port | yes | yes | (secret) | backend, compose |  | central |
| `PORT` | API port (registry api port) | yes |  | `3113` | backend, compose |  | central |
| `NODE_AUTH_TOKEN` | GitHub Packages read token (read:packages). Needed only to install shared packages |  | yes | (secret) | npm |  | central |
| `AUTH_INTERNAL_URL` | Shared sign-in service the API asks to check each session. Leave empty for local development without sign-in; compose sets http://shared-auth-api:3110 on the server |  |  |  | backend, compose |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |
| `OWNER_USER_ID` | shared-auth user id of the owner. The jobs and the Kakao skill act for this user, and while the database role skips row-level security only this user may use the API (empty: local development without sign-in) |  |  |  | backend, compose |  | central |
| `ME_SUMMARY_TOKEN` | Token shared-auth sends to read a user's summary at /internal/users/:id/summary. Empty: only the signed-in /api/me/summary exists |  | yes | (secret) | backend, compose |  | central |
| `KRX_API_KEY` | KRX Open API auth key (domestic daily prices, AUTH_KEY header) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/krx-api-key` | project |
| `TIINGO_API_KEY` | Tiingo API token (US prices) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/tiingo-api-key` | project |
| `KOREAEXIM_API_KEY` | Korea Eximbank exchange rate API auth key (KRW/USD) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/koreaexim-api-key` | project |
| `KIS_APP_KEY` | KIS Open API app key (live Korean prices and the order book) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kis-app-key` | project |
| `KIS_APP_SECRET` | KIS Open API app secret |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kis-app-secret` | project |
| `PRICE_SOURCE` | (no description) |  |  |  |  |  | project |
| `PRICE_JOBS` | (no description) |  |  |  |  |  | project |
| `JOBS_MODE` | (no description) |  |  |  |  |  | project |
| `NAVER_CLIENT_ID` | NAVER API HUB client ID (news search) |  | yes | (secret) | backend, compose | `/sirloinbh/shared/naver-client-id` | project |
| `NAVER_CLIENT_SECRET` | NAVER API HUB client secret (news search) |  | yes | (secret) | backend, compose | `/sirloinbh/shared/naver-client-secret` | project |
| `NEWS_SOURCE` | (no description) |  |  |  |  |  | project |
| `ANTHROPIC_API_KEY` | Anthropic API key for the daily Claude pick. The shared key of credit B (ADR-0036 in project-standards) |  | yes | (secret) | backend, compose | `/sirloinbh/shared/anthropic-api-key` | project |
| `PICK_MODEL` | (no description) |  |  |  |  |  | project |
| `PICK_SOURCE` | (no description) |  |  |  |  |  | project |
| `ECOS_API_KEY` | Bank of Korea ECOS Open API auth key (base rate, for the deposit comparison) |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ecos-api-key` | project |
| `KAKAO_REST_API_KEY` | Kakao REST API key (Kakao Login client_id) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kakao-rest-api-key` | project |
| `KAKAO_CLIENT_SECRET` | Kakao client secret (Kakao Login security setting) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kakao-client-secret` | project |
| `KAKAO_REDIRECT_URI` | (no description) |  |  |  |  |  | project |
| `KAKAO_TOKEN_KEY` | 32-byte key (64 hex characters) that encrypts the stored Kakao tokens |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kakao-token-key` | project |
| `KAKAO_APP_URL` | (no description) |  |  |  |  |  | project |
| `KAKAO_SKILL_SECRET` | Shared secret the chatbot webhook requires in the x-kakao-skill-secret header (16+ characters) |  | yes | (secret) | backend, compose | `/sirloinbh/mock-trading/kakao-skill-secret` | project |
| `KAKAO_ALLOWED_USER_IDS` | (no description) |  |  |  |  |  | project |

## sirloinbh/news-digest

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | PostgreSQL database name (registry db.name) | yes |  | `news` | compose |  | central |
| `POSTGRES_USER` | PostgreSQL user name | yes |  | `news` | compose |  | central |
| `POSTGRES_PASSWORD` | PostgreSQL password. Change it for local use | yes | yes | (secret) | compose, backend |  | central |
| `DATABASE_URL` | Database URL the API connects to. The port is the registry db port | yes | yes | (secret) | backend |  | central |
| `PORT` | API port (registry api port) | yes |  | `3114` | backend, compose |  | central |
| `NODE_AUTH_TOKEN` | GitHub Packages read token (read:packages). Needed only to install shared packages |  | yes | (secret) | npm |  | central |
| `AUTH_INTERNAL_URL` | Shared sign-in service the API asks to check each session. Leave empty for local development without sign-in; compose sets http://shared-auth-api:3110 on the server |  |  |  | backend, compose |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |
| `NAVER_CLIENT_ID` | NAVER API HUB client ID for the market news search (#28). Shared with mock-trading and money-ledger. Empty: no Naver collector (the Hankyung and Maeil feeds still run) |  | yes | (secret) | backend, compose | `/sirloinbh/shared/naver-client-id` | project |
| `NAVER_CLIENT_SECRET` | NAVER API HUB client secret for the market news search (#28). Empty: no Naver collector |  | yes | (secret) | backend, compose | `/sirloinbh/shared/naver-client-secret` | project |
| `DART_API_KEY` | DART OpenAPI key for major disclosures of listed companies (#29). Empty: no disclosure collector |  | yes | (secret) | backend, compose | `/sirloinbh/shared/dart-api-key` | project |
| `ECOS_API_KEY` | Bank of Korea ECOS key for the base rate, exchange rate and consumer prices (#29). Shared with mock-trading. Empty: the indicator job skips |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ecos-api-key` | project |
| `SARAMIN_ACCESS_KEY` | Saramin Open API access key for the job postings (#16). Empty: the Saramin collector skips |  | yes | (secret) | backend, compose | `/sirloinbh/news-digest/saramin-access-key` | project |
| `WORK24_AUTH_KEY` | Work24 Open API key for the job postings (#16). Empty: the Work24 collector skips |  | yes | (secret) | backend, compose | `/sirloinbh/news-digest/work24-auth-key` | project |
| `NEWS_AI_DAILY_TOKENS` | Daily budget for summaries, in estimated tokens (characters / 3) |  |  | `60000` | backend, compose |  | project |
| `BRIEFING_CRON` | Cron (Asia/Seoul) of the morning briefing. Empty: 07:30 every day |  |  |  | backend, compose |  | project |
| `AI_SERVICE_URL` | shared-ai's service API: Korean summaries (#5), job match scores (#18) and saving a posting (#19). Leave empty to use http://shared-ai-api:3111 on the server |  |  |  | backend, compose |  | project |
| `AI_SERVICE_TOKEN` | This app's token in shared-ai's AI_SERVICE_TOKENS (an entry `news-digest:<token>:dev-career-portfolio:dev_career_portfolio__create_application`, a user step). Empty: no summaries, no match scores, no save |  | yes | (secret) | backend, compose |  | project |
| `GITHUB_SECURITY_TOKEN` | GitHub token that reads my repos' lockfiles (fine-grained, read-only Contents on the sirloinbh repos; #24 adds the alert read permissions, and a list it may not read is reported on the Security tab). Empty: the dependency check skips |  | yes | (secret) | backend, compose |  | project |
| `GITHUB_SEARCH_TOKEN` | GitHub token for the rising repositories search (any token, no scopes; raises the search limit from 10 to 30 a minute). Empty: the search runs without a token |  | yes | (secret) | backend, compose |  | project |
| `VAPID_PUBLIC_KEY` | VAPID public key for Web Push (#42), the pair shared by every app (docs/web-push.md in project-standards). Empty: push is off |  | yes | (secret) | backend, compose | `/sirloinbh/shared/web-push-vapid-public-key` | project |
| `VAPID_PRIVATE_KEY` | VAPID private key for Web Push (#42). Empty: push is off |  | yes | (secret) | backend, compose | `/sirloinbh/shared/web-push-vapid-private-key` | project |
| `VAPID_SUBJECT` | Contact for the push service, a mailto: or https: URL (VAPID subject) |  |  |  | backend, compose |  | project |
| `OWNER_USER_ID` | The owner's shared-auth user id: the jobs send push notifications to this user's devices. Empty: they send none |  |  |  | backend, compose |  | project |
| `SECURITY_REPOS` | Comma-separated owner/repo list whose lockfiles are checked. Empty: every app and shared service |  |  |  | backend, compose |  | project |

## sirloinbh/home

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | PostgreSQL database name (registry db.name) | yes |  | `home` | compose |  | central |
| `POSTGRES_USER` | PostgreSQL user name | yes |  | `home` | compose |  | central |
| `POSTGRES_PASSWORD` | PostgreSQL password. Change it for local use | yes | yes | (secret) | compose, backend |  | central |
| `DATABASE_URL` | Database URL the API connects to. The port is the registry db port | yes | yes | (secret) | backend |  | central |
| `PORT` | API port (registry api port) | yes |  | `3115` | backend, compose |  | central |
| `NODE_AUTH_TOKEN` | GitHub Packages read token (read:packages). Needed only to install shared packages |  | yes | (secret) | npm |  | central |
| `AUTH_INTERNAL_URL` | Shared sign-in service the API asks to check each session. Leave empty for local development without sign-in; compose sets http://shared-auth-api:3110 on the server |  |  |  | backend, compose |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |
| `AI_SERVICE_URL` | shared-ai's service API: the latest weekly review for the push (#8). Leave empty to use http://shared-ai-api:3111 on the server |  |  |  | backend, compose |  | project |
| `AI_SERVICE_TOKEN` | This app's token in shared-ai's AI_SERVICE_TOKENS (an entry `home:<token>`, a user step). Empty: no review push |  | yes | (secret) | backend, compose |  | project |
| `VAPID_PUBLIC_KEY` | VAPID public key for Web Push (#8), the pair shared by every app (docs/web-push.md in project-standards). Empty: push is off |  | yes | (secret) | backend, compose | `/sirloinbh/shared/web-push-vapid-public-key` | project |
| `VAPID_PRIVATE_KEY` | VAPID private key for Web Push (#8). Empty: push is off |  | yes | (secret) | backend, compose | `/sirloinbh/shared/web-push-vapid-private-key` | project |
| `VAPID_SUBJECT` | Contact for the push service, a mailto: or https: URL (VAPID subject) |  |  |  | backend, compose |  | project |
| `OWNER_USER_ID` | The owner's shared-auth user id: the jobs send push notifications to this user's devices. Empty: they send none |  |  |  | backend, compose |  | project |
| `REVIEW_PUSH_CRON` | Cron (Asia/Seoul) of the weekly review push check. Empty: every 30 minutes |  |  |  | backend, compose |  | project |

## sirloinbh/job-hunt

| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |
|---|---|---|---|---|---|---|---|
| `POSTGRES_DB` | PostgreSQL database name (registry db.name) | yes |  | `jobhunt` | compose |  | central |
| `POSTGRES_USER` | PostgreSQL user name | yes |  | `jobhunt` | compose |  | central |
| `POSTGRES_PASSWORD` | PostgreSQL password. Change it for local use | yes | yes | (secret) | compose, backend |  | central |
| `DATABASE_URL` | Database URL the API connects to. The port is the registry db port | yes | yes | (secret) | backend |  | central |
| `PORT` | API port (registry api port) | yes |  | `3116` | backend, compose |  | central |
| `NODE_AUTH_TOKEN` | GitHub Packages read token (read:packages). Needed only to install shared packages |  | yes | (secret) | npm |  | central |
| `AUTH_INTERNAL_URL` | Shared sign-in service the API asks to check each session. Leave empty for local development without sign-in; compose sets http://shared-auth-api:3110 on the server |  |  |  | backend, compose |  | central |
| `AI_TOOLS_PUBLIC_KEY` | shared-ai's Ed25519 public key (PEM, one line with \\n escapes). Set: the API serves its AI tools at /internal/tools; empty: no tools |  | yes | (secret) | backend, compose | `/sirloinbh/shared/ai-tools-public-key` | central |

<!-- Source of the GitHub profile README (#1308). Copy this file to the root of the public repo sirloinbh/sirloinbh as README.md. -->
# Hi, I'm sirloinbh

I build **daysofme**: a small platform of personal apps that share one server, one sign-in, one AI service and one set of engineering standards. Each app is a React and Express service with its own PostgreSQL. A central repo keeps their tooling, tests and conventions identical, and an AI agent does most of the implementation under written guardrails and review rules.

```mermaid
flowchart LR
  user([You]) --> nginx[one server, one nginx, one certificate]
  nginx --> apps[11 apps<br/>workout, study, health, journal, money, ...]
  apps -->|session check| auth[shared-auth<br/>sign-in and OAuth]
  ai[shared-ai<br/>tool hub, MCP server, AI shell] -->|signed tool calls| apps
  std[project-standards<br/>registry, templates, sync] -.->|sync PRs| apps
  std -.-> auth
  std -.-> ai
```

## Start here

| Repo | What it shows |
|---|---|
| [project-standards](https://github.com/sirloinbh/project-standards) | How one repo keeps 16 repos consistent: a registry, templates, sync PRs, a compliance report, and [architecture diagrams](https://github.com/sirloinbh/project-standards/blob/main/docs/architecture.md) |
| [shared-ai](https://github.com/sirloinbh/shared-ai) | One AI service for every app: a tool hub, an MCP server and an AI shell, with signed tool calls and an audit trail |
| [design-system](https://github.com/sirloinbh/design-system) | Tokens, a React UI kit, guidelines and a Storybook showcase, released with a pin that reaches the apps by pull request |

## The apps

[workout-memo](https://github.com/sirloinbh/workout-memo) 路 [study-log](https://github.com/sirloinbh/study-log) 路 [health-log](https://github.com/sirloinbh/health-log) 路 [life-journal](https://github.com/sirloinbh/life-journal) 路 [money-ledger](https://github.com/sirloinbh/money-ledger) 路 [cert-manager](https://github.com/sirloinbh/cert-manager) 路 [plan-routine](https://github.com/sirloinbh/plan-routine) 路 [dev-career-portfolio](https://github.com/sirloinbh/dev-career-portfolio) 路 [mock-trading](https://github.com/sirloinbh/mock-trading) 路 [news-digest](https://github.com/sirloinbh/news-digest) · [job-hunt](https://github.com/sirloinbh/job-hunt)

## Shared parts

[shared-auth](https://github.com/sirloinbh/shared-auth) (sign-in and OAuth server) 路 [shared-billing](https://github.com/sirloinbh/shared-billing) (payments) · [shared-security](https://github.com/sirloinbh/shared-security) (admin console and security) · [shared-aws-infrastructure](https://github.com/sirloinbh/shared-aws-infrastructure) (Terraform) 路 [file-control](https://github.com/sirloinbh/file-control) (Windows file automation CLI)

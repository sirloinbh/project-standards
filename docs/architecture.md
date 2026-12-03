# Platform architecture

Four diagrams of how the platform fits together. The reasons behind each choice are in the ADRs; this page is the picture. All diagrams are Mermaid and render on GitHub.

## 1. Server and network

One Lightsail server runs every app and the two shared services. A host nginx takes 443, one wildcard certificate covers all subdomains, and each app publishes its web container only on loopback ([ADR-0009](adr/0009-multi-app-single-lightsail.md), [ADR-0012](adr/0012-shared-domain-subdomains.md), [server-proxy.md](server-proxy.md)). Images are built in CI and pulled from GHCR ([ADR-0023](adr/0023-build-images-in-ci-pull-from-ghcr.md)); secrets are read from SSM at deploy time ([ADR-0014](adr/0014-app-secrets-ssm-paths.md)).

```mermaid
flowchart LR
  user([Browser or MCP client]) -->|HTTPS 443| nginx
  subgraph server[Lightsail server]
    nginx[nginx on the host<br/>wildcard certificate]
    subgraph appn[One compose project per app]
      web[web container<br/>127.0.0.1 port] --> api[api container]
      api --> db[(app Postgres)]
    end
    subgraph auth[shared-auth]
      authapi[Better Auth service] --> authdb[(auth Postgres)]
    end
    subgraph ai[shared-ai]
      aiapi[tool hub, MCP server, AI shell backend] --> aidb[(ai Postgres)]
    end
    nginx -->|"app.domain"| web
    nginx -->|"auth.domain"| authapi
    nginx -->|"ai.domain"| aiapi
    api -. network shared-auth .-> authapi
    aiapi -. network shared-ai .-> api
  end
  ghcr[(GHCR images)] -->|pulled by the deploy timer| server
  ssm[(AWS SSM secrets)] -->|read at deploy| server
  ci[GitHub Actions] -->|build and push| ghcr
```

## 2. Sign-in

Every app checks the session with `shared-auth` over the private `shared-auth` Docker network, never through the public address. The session cookie lives on the parent domain, so signing in once covers every subdomain ([ADR-0015](adr/0015-shared-sign-in.md)).

```mermaid
sequenceDiagram
  actor U as Owner
  participant A as App web and api
  participant C as auth-client in the api
  participant S as shared-auth
  U->>A: open the app
  A->>C: request without a session
  C->>S: check session (private network)
  S-->>C: no session
  C-->>U: redirect to sign-in (API calls get 401)
  U->>S: GitHub or Google sign-in
  S-->>U: session cookie on the parent domain
  U->>A: open the app again
  A->>C: request with the cookie
  C->>S: check session (private network)
  S-->>C: owner, scopes
  C-->>A: allowed
  A-->>U: the page
```

## 3. AI shell and tool hub

Tools live in each app. `shared-ai` lists them and offers them through one MCP connection and the AI shell. Each call carries a short-lived JWT that `shared-ai` signs; the app checks the signature, the scope and writes the audit row ([ADR-0017](adr/0017-ai-service-mcp-and-shell.md), [ADR-0024](adr/0024-audit-ai-tool-calls-only.md), [ai-tools.md](ai-tools.md)).

```mermaid
sequenceDiagram
  actor U as Owner
  participant Sh as AI shell in the app
  participant AI as shared-ai
  participant T as App /internal/tools
  participant D as App Postgres
  AI->>T: list tools (on start and every few minutes)
  T-->>AI: tool list with schemas
  U->>Sh: ask in chat
  Sh->>AI: POST /api/chat (session cookie)
  AI->>AI: Claude picks a tool
  AI->>T: POST /internal/tools/name with a signed JWT (owner, client, scopes)
  T->>T: check signature and scope
  T->>D: run the tool and write the audit row in one transaction
  T-->>AI: result
  AI-->>Sh: streamed answer
```

The client's own token is never forwarded (no token passthrough), and `/internal/tools` is reachable only on the `shared-ai` Docker network.

## 4. Standards sync and compliance

The registry and templates in this repo are the source. A merge to main makes `sync.yml` open one sync PR per downstream repo, in waves; the daily compliance run reads every repo back and reports drift ([ADR-0001](adr/0001-a-b-distribution-roles.md), [ADR-0002](adr/0002-github-app-for-sync.md), [ADR-0029](adr/0029-standards-delivery-per-repo-group.md), [ADR-0030](adr/0030-sync-prs-merge-themselves.md)).

```mermaid
flowchart TD
  reg[registry, templates, versions.json] --> pr[PR in project-standards<br/>npm run check]
  pr -->|agent reviews and merges| main[main]
  main --> sync[sync.yml with the GitHub App]
  sync --> w1[wave 1: pilot apps]
  w1 -->|CI green| w2[wave 2: other apps and services]
  w1 --> syncpr[chore/standards-sync PR per repo]
  w2 --> syncpr
  syncpr -->|CI, review, merge| repos[downstream repos]
  repos --> comp[daily compliance run<br/>scripts/compliance.mjs]
  comp --> report[docs/compliance.md, docs/metrics.md<br/>chore/compliance-report PR]
  report -->|new problems become issues| reg
```

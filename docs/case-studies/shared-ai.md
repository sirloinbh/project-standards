# Case study: one AI service across eight apps

How the apps share one MCP connection and one chat shell without giving up per-app ownership of data, and without a heavy gateway.

## The problem

The owner wanted AI to work across all web apps in two ways: one MCP connection that reaches the tools of every app, and a chat panel in every app that can read and change data in any app. Constraints: one 2 GB server shared by eight apps, a shared sign-in and a shared Claude key, personal data (journal, health, money), and every change must be traceable.

## Options considered ([ADR-0017](../adr/0017-ai-service-mcp-and-shell.md))

| | `/mcp` in each app | One service calling each app's REST API | One service over tool endpoints in each app |
|---|---|---|---|
| One connection for all apps | No | Yes | Yes |
| Where tools are defined | In each app | In the service, copying request shapes from 8 repos | In each app, with the app's own Zod schemas |
| Scope check and audit row | In the app, in the change's transaction | In the service, apart from the change | In the app, in the change's transaction |
| Changing a tool | App PR only | Service PR for every app change | App PR only |

## Decision

The third option. Each app defines its tools with `defineTool` and its own Zod 4 schemas, so a tool and its REST route cannot drift apart. The shared service `shared-ai` reads the tool list at runtime and offers it through one MCP endpoint and the AI shell. Access uses the shared sign-in as the OAuth server with `<app>:read` and `<app>:write` scopes; the service never passes the client's token through to an app, as the MCP spec requires.

Two follow-up decisions kept it small:

- [ADR-0019](../adr/0019-claude-call-tracking-without-gateway.md): Claude calls are tracked inside `shared-ai` and the Anthropic Console. LiteLLM needs about 4 GiB of memory per instance and self-hosted Langfuse needs ClickHouse, Redis and object storage, none of which fits the 2 GB server. The decision lists the facts checked and says when to revisit.
- [ADR-0024](../adr/0024-audit-ai-tool-calls-only.md): the audit log covers AI tool calls only. A survey found only one of eight apps had an audit table, writing 3 of about 26 mutating routes, and nothing read it. Auditing every route would have meant touching about 180 routes for an undo feature nobody had asked for, so the "undo" promise was dropped and the risk that matters (a non-human client changing data) stayed covered. Every tool call writes one `ok`, `denied` or `error` row in the same transaction as the change.

## Results

- 24 tools across the 8 apps are callable through one connection (counted from the `shared-ai` tool list on 2026-12-04), each with a read or write scope and an audit row.
- The shared service is a normal sync target (`service` profile) with a median CI time of about 1.1 minutes and 40 merged PRs.
- Adding a tool to an app is an app PR only; the service needs no change.

## What was learned

- Choosing where the schema lives mattered more than the protocol: reusing each app's own query functions and Zod schemas removed a whole class of drift.
- Writing down which options were rejected, with the numbers (memory floors, process counts), made the later "why not a gateway?" question a link instead of a debate.

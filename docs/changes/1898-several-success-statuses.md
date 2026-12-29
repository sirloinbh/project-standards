# 1898. Several success statuses per route in the API document

## What changed

The document builder and `expectResponse` knew one success status per route, the first in `status`. A PUT that answers 200 or 201 had its second answer documented with the error shape, and the test helper refused it.

An operation can now list further success statuses with their bodies:

```ts
'PUT /api/book-reports/:week': {
  response: ['BookReport', bookReport],
  responses: { 201: ['BookReport', bookReport] }, // null for no body
  status: [200, 201, 400],
}
```

The builder refuses an entry that is not a 2xx status, is not in `status`, repeats the first status, or gives a 204 a body.

## Decision

A second 2xx status without an entry keeps its old description (the error shape). Changing it by default would make `docs/openapi.json` out of date in the five apps that have such routes (life-journal, workout-memo, money-ledger, mock-trading, study-log) and fail their sync pull requests. Each app adds the entry when it works on the route; life-journal has a card (sirloinbh/life-journal#489).

The response schemas of the shared modules are their own card: #1926.

## Checks

In a copy of life-journal: without the new field its document stays the same; with it, both answers of `PUT /api/book-reports/:week` are described and checked. `tsc`, ESLint and Prettier are clean there.

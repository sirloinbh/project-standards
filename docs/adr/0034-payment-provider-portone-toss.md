# 0034. Payment provider: PortOne V2 with Toss Payments, donations first

- Status: Accepted (user decisions, 2026-12-16)
- Date: 2026-12-16
- Builds on: [ADR-0033](0033-multi-user-accounts-security-admin-billing.md) section 4 (billing service; card data stays on the provider's page). The comparison is in [payment-provider.md](../research/payment-provider.md).

## Context

- shared-billing needs hosted checkout, signed webhooks, refunds by API and a test mode, and the operator is one person in Korea. Stripe does not serve Korean businesses and Lemon Squeezy is closed to new sign-ups; a merchant of record (Polar, Paddle) could not be confirmed to pay out to a Korean individual.
- A business registration is not decided yet, and a live PG contract needs one.

## Decisions

| Item | Decision |
|---|---|
| Provider | **PortOne V2** as the one integration, with **Toss Payments** as the PG behind it. A different PG can replace Toss later without new billing code |
| What is built first | **Donations: one-time payments.** Paid plans (billing keys, recurring charges, the card companies' review) come later |
| Business registration and the PG contract | Decided later. Until then everything is built and tested on PortOne **test channels** only; no live key, no real payment |
| Integration | **REST only**, no PortOne SDK and no new npm package. Webhook signatures follow the Standard Webhooks spec and are verified in shared-billing with `node:crypto`: HMAC-SHA256 over `id.timestamp.body` with the raw body, a constant-time compare, a timestamp tolerance, and an idempotency key per webhook id. If this proves unsafe or too hard to keep correct, ask the user before adding the SDK (dependency policy) |
| Card data | Unchanged: never on our servers; checkout is PortOne's hosted page |
| Keys | The V2 API secret and the webhook secrets (separate for test and live) live in SSM under `/sirloinbh/shared-billing/`; never in the repo, logs or chat |

## Consequences

- #1625 (plans) starts with a donor flag or a free plan; paid plan tables wait for the paid-plans stage. #1626 builds one-time checkout, the verified webhook and the ledger; billing keys and schedules come with paid plans. #1627 refunds apply to donations first. #1628 shows donation history and receipts.
- Costs when it goes live: PG fees (card 3.4% for a new merchant plus VAT, sign-up fee 220,000 KRW and 110,000 KRW a year, [fee page](https://www.tosspayments.com/about/fee)); PortOne is free under 50 million KRW of net monthly sales.
- Registrations stay the user's work (#1629): the business registration, mail-order filing if the provider asks, the PG contract and the card companies' review.
- A hand-written signature check is security-critical code: it needs tests with the spec's vectors, a forged and a replayed webhook, and a review before any live key exists.

## Not decided

- When paid plans start, and whether donations stay after them.
- The business registration and the live contract.

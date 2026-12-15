# Choosing the payment provider for shared-billing (#1624)

- Status: the user chose option A on 2026-12-16; recorded in [ADR-0034](../adr/0034-payment-provider-portone-toss.md).
- Date: 2026-12-16
- Builds on: [ADR-0033](../adr/0033-multi-user-accounts-security-admin-billing.md) section 4 (card data stays on the provider's page; shared-billing owns plans and payments).
- Operator: one person in Korea (an individual or sole proprietor). Apps are small subscriptions or donations; volume is far below 50 million KRW a month.
- How this was gathered: official provider pages read on 2026-12-15 and 2026-12-16; each fact has its source. "Not found" means the page did not say, not that the answer is no.

## What we need

Hosted checkout (no card data on our servers), recurring charges, signed webhooks, refunds by API, a test mode, and a contract an individual or sole proprietor can get.

## The candidates

| | Toss Payments (direct) | PortOne with Toss Payments as the PG | Polar (merchant of record) | Paddle (merchant of record) | Stripe | Lemon Squeezy |
|---|---|---|---|---|---|---|
| Who sells to the customer | You | You | Polar | Paddle | You | Lemon Squeezy |
| Cost | Card 3.4% for a new merchant (lower tiers apply automatically later), transfer 2.0% (min 200 KRW), plus VAT; sign-up fee 220,000 KRW once and 110,000 KRW a year ([fee page](https://www.tosspayments.com/about/fee)) | The PG's rates above, plus PortOne's platform fee: free under 50 million KRW of net monthly sales, 100,000 KRW a month above that ([pricing](https://portone.io/pricing)) | 5% + 50 cents on the free plan, 3.8% + 40 cents at 20 dollars a month; +1.5% on cards issued outside the US; 15 dollars per dispute ([fees](https://polar.sh/docs/merchant-of-record/fees.md)) | 5% + 50 cents, no monthly fee ([pricing](https://www.paddle.com/pricing)) | Not available to a Korean business | Closed to new sign-ups, shuts down 2027-03-31 ([pricing](https://www.lemonsqueezy.com/pricing)) |
| Hosted checkout | Yes: payment window and widget | Yes: PortOne hosted checkout ([docs](https://developers.portone.io)) | Yes | Yes | n/a | n/a |
| Subscriptions | Billing key (`requestBillingAuth`, then charge with the auto-payment API); you schedule each charge; needs a risk review and an extra contract ([guide](https://docs.tosspayments.com/guides/v2/billing)) | Billing key, subscription use only ([guide](https://developers.portone.io/opi/ko/integration/start/v2/billing/readme?v=v2)); same PG review | Built in (weekly, monthly, yearly) | Built in | n/a | n/a |
| Webhook signing | Header `tosspayments-webhook-signature` with the secret key; reject if the transmission time is over 5 minutes off; retries 7 times; re-check status with the payment lookup API ([guide](https://docs.tosspayments.com/guides/v2/webhook)) | Standard Webhooks spec with official server SDKs (JS, Python, JVM); separate secrets for test and live; 5 retries ([guide](https://developers.portone.io/opi/ko/integration/webhook/readme-v2?v=v2)) | Not verified | Not checked | n/a | n/a |
| Refunds | `POST /v1/payments/{paymentKey}/cancel`, partial or full, `Idempotency-Key` supported ([reference](https://docs.tosspayments.com/reference)) | `POST /payments/{paymentId}/cancel`, partial or full ([guide](https://developers.portone.io/opi/ko/integration/cancel/v2/readme?v=v2)) | Full or partial | Through the vendor | n/a | n/a |
| Test mode | `test_` keys work without signing up; virtual approvals ([keys](https://docs.tosspayments.com/reference/using-api/api-keys)) | Test channels before any PG contract; the console sign-up is free ([ready](https://developers.portone.io/opi/ko/integration/ready/readme?v=v2)) | Sandbox (no paid plans) | Developer sandbox | n/a | n/a |
| Can a Korean one-person operator use it | A business registration flow is linked from the site; whether an individual without a business can sign up, and the review time, were not found | Live use needs business information and a contract with a PG; whether a sole proprietor is accepted is not stated | Payout list includes South Korea through Stripe Connect Express ([countries](https://polar.sh/docs/merchant-of-record/supported-countries.md)), but Stripe's own page excludes Korea, so this must be confirmed with Polar | Payouts to Korea could not be verified (the help center returned 403) | South Korea is not on the supported list ([global](https://stripe.com/global)) | Not an option |
| Korean payment methods (easy pay, transfer) | Yes: easy pay, transfer, virtual account; billing for cards and transfer, Naver Pay and Toss Pay need a separate review | Yes, through 18 or more PGs and wallets | Not verified (assume cards and a few wallets, no Korean easy pay) | Not verified (same assumption) | n/a | n/a |
| Tax and invoices | You report sales and VAT yourself; the PG gives settlement data | Same | Polar collects and remits sales tax as the seller of record; you receive payouts | Same | n/a | n/a |

## Registrations that a Korean operator should expect

From the provider pages we could read, and common practice that must be confirmed with the provider before relying on it:

- **A PG contract needs a business registration** (사업자등록, individual sole proprietor is the usual minimum). PortOne's console asks for business information before live channels. Toss lists business registration and mail-order business (통신판매업) filing as separate steps on its home page. Whether an individual without a business can sign up directly was not found. [User] ask the provider.
- **Mail-order business filing** (통신판매업 신고) is normally required to sell online to consumers in Korea. It is not needed when a merchant of record is the seller, which is the main practical advantage of option C.
- Card payments for subscriptions need the card company's review ("카드사 심사"); Toss calls it a risk review plus an extra contract for billing.
- Epic card #1629 (registrations and contract) is the user's work whichever option wins.

## Options

### A: PortOne V2 with Toss Payments (or another PG) behind it (recommended)

- One integration for checkout, billing keys, webhooks and refunds; the PG can change later without new code. Standard Webhooks has official server SDKs, so signing is a library call, not hand-written crypto.
- Cost: PG fees only while sales stay under 50 million KRW a month; the PG's sign-up fee still applies.
- Test mode works before any contract, so the whole flow can be built and tested first.
- Costs: one more vendor in the path and a PortOne SDK (needs the user's reconfirmation under the dependency policy; the REST API can be called without it).

### B: Toss Payments directly

- Fewer parties, and a test key with no sign-up. We write the schedule of charges and the signature check ourselves (no official Node SDK was found; the JS SDK is for the browser).
- Changing the PG later means a rewrite of the integration.

### C: A merchant of record (Polar first, Paddle second)

- No Korean business registration or mail-order filing is needed for the sale itself, the vendor handles tax, and the fee is simple (about 4 to 6%).
- Blockers to confirm first: payouts to a Korean individual (Polar relies on Stripe Connect, and Stripe does not list Korea), and Korean easy-pay and transfer methods are not confirmed. Fees are higher than a Korean PG and foreign-issued cards cost more.
- Lemon Squeezy is closed to new sign-ups, and Stripe is not available to a Korean business, so neither is an option.

## Recommendation

Choose **A**. It keeps card data off our servers, gives Korean payment methods, lets us build and test before any contract, and keeps the PG replaceable. If the user does not want a business registration at all, **C** is the only route, but its Korea payout eligibility must be confirmed with Polar before any code.

## Questions only the user can settle

1. Is there (or will there be) a business registration, and is mail-order filing acceptable?
2. Paid plans, donations, or both? Donations avoid billing keys (one-time payments are simpler and need no recurring review).
3. Is a PortOne server SDK acceptable, or REST only?

## Sources

- [Toss Payments fees](https://www.tosspayments.com/about/fee), [billing](https://docs.tosspayments.com/guides/v2/billing), [webhooks](https://docs.tosspayments.com/guides/v2/webhook), [API reference](https://docs.tosspayments.com/reference), [API keys](https://docs.tosspayments.com/reference/using-api/api-keys)
- [PortOne pricing](https://portone.io/pricing), [developers](https://developers.portone.io), [billing](https://developers.portone.io/opi/ko/integration/start/v2/billing/readme?v=v2), [webhooks](https://developers.portone.io/opi/ko/integration/webhook/readme-v2?v=v2), [refunds](https://developers.portone.io/opi/ko/integration/cancel/v2/readme?v=v2), [setup](https://developers.portone.io/opi/ko/integration/ready/readme?v=v2)
- [Stripe supported countries](https://stripe.com/global), [Paddle pricing](https://www.paddle.com/pricing), [Lemon Squeezy pricing](https://www.lemonsqueezy.com/pricing), [Polar fees](https://polar.sh/docs/merchant-of-record/fees.md), [Polar supported countries](https://polar.sh/docs/merchant-of-record/supported-countries.md)

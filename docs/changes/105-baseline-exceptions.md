# 105. Written exceptions in the security baseline

- A project can name tables that stay without row-level security, each with a reason (`rlsExceptions` in
  `registry/projects.json`). The compliance report counts them as excepted, not as gaps.
- Listed: the idempotency key tables of money-ledger, cert-manager and plan-routine, and `app_people` of money-ledger.
- Part of sirloinbh/shared-security#105.

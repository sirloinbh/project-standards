# plan-routine bundle budget for design-system 1.5.0

The 1.5.0 sync PR in plan-routine (sirloinbh/plan-routine#469) failed the bundle budget: the JavaScript total is 230.8 KiB
gzip against a budget of 230 KiB. The kit grew with 1.5.0 and no app code changed.

- `registry/projects.json`: plan-routine `features.bundleBudget.totalKb` 230 → 254 (current size plus 10%, as
  `docs/conventions/performance.md` says). The entry budget stays 186.

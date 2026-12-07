# dev-career-portfolio bundle budget for design-system 1.7.0

The 1.7.0 sync PR in dev-career-portfolio (sirloinbh/dev-career-portfolio#433) failed the bundle budget: the JavaScript total is 272.1 KiB gzip against a budget of 271 KiB. The kit grew with 1.7.0 and no app code changed.

- `registry/projects.json`: dev-career-portfolio `features.bundleBudget.totalKb` 271 → 299 (current size plus 10%, as `docs/conventions/performance.md` says). The entry budget stays 186.

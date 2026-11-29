# 1245 The release check gives knip a test database URL

- Problem: in five apps (life-journal, money-ledger, cert-manager, health-log, dev-career-portfolio) the design-system release check stopped at knip with "Error loading playwright.config.ts (Set E2E_DATABASE_URL or TEST_DATABASE_URL ...)". An app's own CI sets that variable for knip; the clean clone of the check did not. The v1.1.0 pin PR (#1243) could not go green because of it.
- Fix: `scripts/release-app-check.mjs` exports `stepEnv(args)`; the knip step runs with a placeholder `E2E_DATABASE_URL` and `TEST_DATABASE_URL` (knip only loads the config and never connects). A value already set is kept; the other steps run with the unchanged environment.
- Test: `scripts/test/release-app-check.test.mjs` checks that only the knip step gets the variables and that a set value is kept. `npm run check` passes.

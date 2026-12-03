# Changelog

## 1.1.0

- Adds the opt-in `strictest.json` preset: `base.json` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch` and `noPropertyAccessFromIndexSignature` (#1335). `base`, `react-app` and `node-api` are unchanged.

## 1.0.0

- First version. Splits the same compilerOptions as the 8 apps' existing `frontend/tsconfig.json` and `backend/tsconfig.json` into `base`, `react-app`, and `node-api` (#65).

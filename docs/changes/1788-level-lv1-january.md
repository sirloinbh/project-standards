# 1788. Lv1 of the Level plan can only start on January 1

## Why

The setup took any Lv1 date after Lv0, but Lv1 to Lv11 are calendar years and `levelDates` throws on any other start. The date was stored first, so every later `GET /api/level` failed and the form that could correct it never appeared.

## What changed

- `PUT /api/level/setup` answers 400 "Lv1 must start on January 1." for another day.
- The setup reads the new view inside its transaction, so a setup the page cannot show is rolled back.
- The form offers a choice of the January 1 dates in the five years after Lv0 starts, instead of a free date.

## Verification

- In a study-log checkout with these files: `standard-level.test.ts` with a real PostgreSQL 17 (11 pass, with the refused save), the page tests (10 pass), type checks and ESLint.

# #1282 Visible labels for the Level dates and curve options that fit on phones

## Why

The workout-memo#563 screenshots showed that the Lv0 setup dates ("Lv0 starts on", "Lv1 starts on") had no visible name, because `DateField` puts its label only in `aria-label`, and that at 360px the Curve select cut its option text ("Linear: the same step every yea…"). The sub-goal form's two dates ("Starts on", "Deadline") had the same gap.

## Changes

| File | Change |
|---|---|
| `templates/query/frontend/src/level/level-setup.tsx` | Each setup date is a `Label` above a `DateField` with a matching `id`, the same field pattern as the metric inputs. The curve options are short ("Linear: even steps", "Geometric: same % a year"); ADR-0032 section 3 keeps the full description |
| `templates/query/frontend/src/level/level-page.tsx` | The same visible labels for the sub-goal dates |
| `templates/query/frontend/src/level/level-page.test.tsx` | The setup test checks that each date's visible label points at its input |

The visual baselines of each app that has them (workout-memo) are updated in its sync PR.

## Tests

- In a workout-memo worktree with the three files copied in: frontend `typecheck`, ESLint, Prettier, and `vitest run src/level` (4 pass).

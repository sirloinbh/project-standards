# 1792. Correct recorded results and sub-goals on the Level page

## What changed

- The result card lists the recorded results of the chosen metric, the latest first, with a delete button behind a confirmation. It shows five and opens the rest on request.
- Under the sub-goals, "Change a sub-goal" opens one of them to rename it, move its dates or delete it. The other values (done mark, plan, measured values) stay.
- New files `level-results.tsx` and `sub-goal-editor.tsx` in `templates/query/frontend/src/level/`. The routes existed already.

## Decisions

- A select and not a button on each row, because `SubGoalList` of the kit has no row actions. Asked for in sirloinbh/design-system/issues/424.
- Milestone items are not in the result list: their checkbox already adds and removes the result.

## Verification

- `level-page.test.tsx`: delete a wrong result (cancel first, then confirm), rename and delete a sub-goal, and where focus goes.

# 1918. The Level page uses the kit's row actions and level choice

design-system 1.13.0 has what the page worked around (sirloinbh/design-system#424). This change needs that release, so it is in the same pull request as the pin.

- A sub-goal is edited and deleted from its own row. The select "Change a sub-goal" is gone. Delete asks first with a `ConfirmDialog`. Focus goes back to the button of the row, and to the list after a delete.
- Results are recorded with `LevelResultEntry` and its `levels`. `RecordResult` in `level-results.tsx` only sends the request and shows the message. It is also used for the Lv0 measurements.
- `result-form.tsx`, `sub-goal-editor.tsx` and `levelOn()` are removed. The kit picks the level of the measured day, and the page test for it (#1793) still passes.
- New: `sub-goal-form.tsx`, the edit form without the select and the delete button.

What differs on the screen:

- After a wrong value in the result form, focus stays on "Save result" and does not move to the input. The message is still linked to the input.
- The setup screen shows "Enter a value to see its status." under a Lv0 measurement, although there is no status before the plan is fixed.

## Verification

- workout-memo with the rendered sync files: the 26 tests of the page, the type check, ESLint and Prettier.

## The release check removes old files too

`scripts/release-app-check.mjs` wrote the new files over an app and left the ones that are no longer managed. So `result-form.tsx` stayed and failed the type check of every app with the Level page, although the sync PR deletes it. The check now removes such a file under the same rule as the sync (`isUntouched` in `scripts/lib/sync-pr.mjs`): a file the app edited stays.

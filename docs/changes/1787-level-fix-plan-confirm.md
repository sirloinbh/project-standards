# 1787. Fixing the Level plan waits for a save and asks first

## Why

"Fix the plan" stayed usable with unsaved edits and fixed the last saved values, while the text above it said it would use the targets on the screen. Setup is closed after that, so one early click could not be undone.

## What changed

- The button is off while the form differs from the saved setup, and the note beside it says to save first.
- A dialog lists both start dates and the final targets of every metric, and says setup cannot be opened again. The plan is fixed only after it is confirmed.
- For a curve without a baseline the dialog shows the targets from the latest Lv0 result, as the server computes them.

## Verification

- In a study-log checkout with these files: the page tests (9 pass), type checks and ESLint.

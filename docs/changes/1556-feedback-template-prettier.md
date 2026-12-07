# Format the feedback frontend template

`templates/feedback/frontend/src/lib/feedback.ts` (#1328) had three lines over the print width, so the life-journal sync PR (life-journal#383) failed `format:check`. The file is now formatted with the apps' Prettier config; no behavior change.

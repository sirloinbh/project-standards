# #1460 Use the shared Notice on the Level screens

- `templates/query/frontend/src/level/level-page.tsx` (`ErrorText`) and `level-setup.tsx` render the shared `Notice` for errors instead of hand-rolled `role="alert"` paragraphs, so the live region is always in the page and the first error is announced.
- `level-page.test.tsx` finds the alert that has text, because `Notice` keeps empty alert regions in the page.
- These files are centrally managed, so health-log gets the change through the sync PR (a direct health-log PR failed `standards-check`).
- Left by design: loading paragraphs and the Dashboard health status line.

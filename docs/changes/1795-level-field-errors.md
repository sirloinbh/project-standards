# 1795. Level form errors on the field that is wrong

## What changed

- `use-field-errors.ts` (new) keeps the messages of one form. Each wrong input is marked `aria-invalid`, its message sits under it and is linked to it, and a failed submit moves focus to the first wrong input. The same mistake twice is therefore read twice.
- Used by the target change, re-plan, sub-goal (add and change), link and result forms. The line under a form is now for server errors and confirmations only.
- The sub-goal forms also check the dates, with the server's own messages.
- The re-plan reason and its button are one form above the plan history. Before, the button sat in the history's heading, away from the field.

## Verification

- `level-page.test.tsx`: every form with an empty or wrong value, the second failed submit, and that no request is sent.

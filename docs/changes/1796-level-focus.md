# 1796. Keyboard focus on the Level page during a save

## What changed

- The buttons that start a request use the kit's `BusyButton` (`aria-disabled`, a second press is ignored) and not the native `disabled`, which drops keyboard focus. "Fix the plan" is still `disabled` while the setup has unsaved changes, because it cannot be used then.
- A milestone checkbox stays enabled while a save runs and ignores a change until it is done.
- `use-focus-after-removal.ts` (new): after a link is removed, focus goes to the next remove button, or to "Add link". Removing a metric in the setup does the same with "Add a metric". It does not move focus that is somewhere else by then.

## Verification

- `level-page.test.tsx`: the checkbox and a button keep focus while the server has not answered, a second press sends nothing, and where focus goes after each removal.

# 1789. Setup input the Level page cannot read

## What changed

- "Save setup" checks the draft first. While something in it cannot be read, nothing is sent, the first problem gets the focus and each problem is shown under its field:
  - a milestone line that is not `level | key | title` is named by its line number. Before, it was dropped without a message.
  - a number field that is not empty and not a number says "Enter a number.". Before, `1,200` was sent as `null`, and the server reads an empty baseline as "use the latest Lv0 result".
- A milestone title may contain `|`: a line is split on the first two only.
- The messages appear after the first save that fails and go away while the user types. "Fix the plan" stays disabled while there is a problem.

- When the page has more than one metric, choosing another one left the entry form of the first on the screen (a mistake of #1792 in this series). Both parts now change together.

The server is unchanged: an empty baseline still means "use the latest Lv0 result".

## Verification

- `level-page.test.tsx`: a two-part line and `1,200` show their message and send nothing; a title with `|` is saved whole.
- The Level page and the setup form (#1791 to #1796 and this change) in headless Chrome at 390 and 1280 px with made-up data: no console errors, no sideways scroll, and focus goes to the first field with a problem.

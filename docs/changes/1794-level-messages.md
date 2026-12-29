# 1794. Level page messages beside their action

## What changed

- Setup screen: saving, each Lv0 measurement and fixing the plan have their own message, in the card and under the button they belong to. Before, all three used one line in the first card.
- Level page: ticking a sub-goal and removing a link have their own message beside their list. Every action removes its earlier error when it succeeds.
- A success is announced politely: "Setup saved.", "Result saved for Lv1.", "Target changed.", "Plan updated.", "Sub-goal added.", "Link added.", "Link removed.".
- `result-form.tsx` sends its own request and is also used for the Lv0 measurements. After a save it clears the value and returns to the level of the date.

## Verification

- `level-page.test.tsx`: a failed "Fix the plan" shows its reason in the same card, a retry removes it, the save and the measurement are announced in their own cards, and a failed tick clears after the next success.

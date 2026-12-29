# 1793. Record a result for a past level

## What changed

- The result card has a "For level" choice from Lv0 to the current level. It follows the measured date, so a value measured on December 31 and entered on January 1 goes to the level of December 31. A level chosen by hand stays when the date changes.
- The preview and the saved result use the same level.
- A future date is refused in the form; the server refused it already.

## Decisions

- The page has its own form (`result-form.tsx`), because `LevelResultEntry` of the kit takes a fixed level and does not tell the page which date is entered. Asked for in sirloinbh/design-system/issues/424.
- A date before Lv0 counts as Lv0.

## Verification

- `level-page.test.tsx`: the December 31 case, a past level recorded late with today's date, and the limits of `levelOn`.

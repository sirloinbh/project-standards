# #1581 Import HomeIcon from lib/icons in the scaffold app.tsx

Sub-issue of #1577. When job-hunt was scaffolded (#1579), its first `npm run check` failed on the icon rule from #1346. The rule says app code takes shared icons from `lib/icons`, but the scaffold's `app.tsx` imported `HomeIcon` from `lucide-react`.

## Change

| File | Content |
|---|---|
| `scaffold/app/frontend/src/app.tsx` | `HomeIcon` now comes from `./lib/icons`, placed in sorted import order |

## Checks

- job-hunt: `npm run check` passed with the same edit.
- Here: `npm run check`.

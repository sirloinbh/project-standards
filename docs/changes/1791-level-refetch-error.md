# 1791. A failed refresh keeps the Level page

- `level-page.tsx` replaced the whole page with the failure screen when a background refresh failed, and an unsaved setup was lost with it. The page now stays, with the failure and a retry above it. A first load that fails still shows only the failure.
- Verification: `level-page.test.tsx` runs a failing refresh while the setup form has an unsaved value; the value is still there afterwards and after the retry.

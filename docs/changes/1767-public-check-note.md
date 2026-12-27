# Write the generated note into public-check.sh (#1767)

Line 2 of the generated `public-check.sh` was the literal text `${HEADER}`, because the `$` was escaped in the template. Bash reads that line as an empty variable, so the checks worked, but the note that says not to edit the file on the server was missing.

## What changed

- `scripts/lib/public-check.mjs`: the note is now written into the script.
- `scripts/test/public-check.test.mjs`: checks that line 2 is the note and that no `${HEADER}` is left.

## Applies to

The server's proxy files only. The server copy gets the note the next time `public-check.sh` is regenerated and copied (see #1763); there is no need to do it for this change alone.

## Verification

- The new test passes with the change. The full `npm run check` runs in the PR's CI.

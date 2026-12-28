# #1783 Guard hooks read line continuations as one command

`splitCommands` in `block-package-installs.mjs`, which both guard hooks use, joins a line that ends in a backslash or in a space and a backtick with the next one. The text after an unquoted break is also checked on its own, because the other shell reads a new command there. The limits are in `docs/agent-guardrails.md`.

## Downstream

The hook is synced to every target, so each gets the new `.claude/hooks/block-package-installs.mjs`.

## Checks

- Wrapped command lines added to `forbidden-command-hook.test.mjs` and `package-install-hook.test.mjs`
- `npm run check`

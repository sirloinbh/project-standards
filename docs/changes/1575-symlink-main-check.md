# #1575 Run template scripts' main block through a symlinked path

- Issue: [#1575](https://github.com/sirloinbh/project-standards/issues/1575)
- Branch: `fix/1575-symlink-main-check`

## Changes — 2026-12-09

`templates/app/scripts/contract.mjs` and `templates/app/scripts/claude-skills.mjs` checked whether they were run directly with `path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)`. Node gives `import.meta.url` as the real path, but `process.argv[1]` keeps symlinks, so under a symlinked folder (macOS `os.tmpdir()` is `/var/...`, a link to `/private/var/...`) the scripts did nothing and printed nothing. Both now compare `fs.realpathSync(process.argv[1])`.

## Verification

- `npm run check` on macOS: exit 0, 902 tests, 0 failed. Before the fix, `without features.contract the scaffold has no contract file or copies, and still passes standards-check` failed with empty output.

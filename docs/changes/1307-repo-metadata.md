# #1307 Keep each repo's GitHub metadata in step with the registry

## Change

- `registry/repo-metadata.json` (+ schema): English description, optional homepage and at least 3 topics for each of the 17 repos (8+2 apps, the infrastructure repo, `shared-auth`, `shared-ai`, `design-system`, `develop-skill`, `file-control` and this repo). A separate file keeps the strict `projects.json` schema untouched and covers repos that are not in `projects.json`. The homepage of an app or shared service is derived from its subdomain and the root domain.
- `scripts/repo-metadata.mjs`: dry run by default; `--apply` sends `PATCH /repos/<repo>` and `PUT /repos/<repo>/topics` with `GH_TOKEN` or `GITHUB_TOKEN` (never printed).
- `docs/compliance.md` gets a "GitHub metadata" column (description, homepage, topics, detected license) and a short list of what differs.
- `templates/common/LICENSE` (MIT) is delivered to every sync target by the common templates; this repo gets the same `LICENSE`. Sync snapshot regenerated.

## User steps

- Run `node scripts/repo-metadata.mjs` to review, then `node scripts/repo-metadata.mjs --apply` with a token that has admin on the repos (for example `$env:GH_TOKEN = (ghp auth token)`).
- Confirm MIT and the holder name `sirloinbh` in `LICENSE`; change `templates/common/LICENSE` if another license or name is wanted.

## Verification

- `npm run check`; new tests in `scripts/test/repo-metadata.test.mjs`.

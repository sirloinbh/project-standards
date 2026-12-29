# 1799. The compliance run stays below the App's hourly request limit

## Why

Every daily run since 2026-12-05 failed and no report was published. The logs say `403 API rate limit exceeded for installation ID`. The run downloaded each managed file, up to 100 more files for the Korean-text check and the security files with one request per file, more than 8,000 for all repos. An App installation has about 5,000 an hour.

## What changed

- The run downloads each repo as one archive and reads every file from it. `scripts/lib/tar.mjs` reads the archive with Node's built-in modules. A cut archive is an error, never a repo with missing files.
- The Korean-text check now reads every file, because its 100-file cap existed only for the limit. **Its numbers go up** without new Korean text; `(partial scan)` is gone.
- The end of the log says how many API requests were sent.
- A test limits a repo with 500 managed files to 50 requests.
- The manifest does not change, so no repo gets a sync PR for this. The issue's other option, a blob id per file in the manifest, would have needed one and still a request for each scanned file.

## Verification

- `node --test` for the new `scripts/test/repo-archive.test.mjs` and the seven related test files.
- The new code read all 20 repos on 2026-12-29 (read only, with the owner's login): **547 requests**, 26 to 28 per repo, 220 seconds, no unknown repo.
- Not counted there: the App's token requests (2 per repo), closing finished epics and opening the report PR.

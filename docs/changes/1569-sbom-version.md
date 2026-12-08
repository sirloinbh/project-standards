# The SBOM step builds an SBOM (#1569)

- `.github/workflows/reusable-app-ci.yml`: `npm sbom` failed in every app (`EINVALIDPURLTYPE`) because the root `package.json` has no `version`, and only a warning showed it. The step now sets `version=0.0.0` for the run, restores `package.json`, and warns when the file is empty.
- `scripts/test/license-check.test.mjs`: checks the version workaround and the restore are in the step.
- `docs/dependency-policy.md`: one sentence on the workaround.
- Reaches the apps when their `ci.yml` pin moves in the next sync PR.

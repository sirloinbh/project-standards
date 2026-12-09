# Keep the SBOM out of the workspace (#1569 follow-up)

- The SBOM step of #1573 worked, but wrote `sbom.cdx.json` into the checkout, so the apps `npm run check` (`prettier --check .`) failed on it in the wave-2 sync PRs. The file now goes to the runner temp folder and is uploaded from there.
- `scripts/test/license-check.test.mjs`: checks the file is not written into the workspace.
- No app main has the broken pin: it only moves with the sync PRs, which are held until this merges.

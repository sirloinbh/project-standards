# life-journal bundle budget for the lazy study terms chunks

life-journal#327 moves the 300 study terms from the API answer into one lazy chunk per domain (36 KiB gzip together). The JavaScript total, which counts every chunk, is 292.9 KiB gzip against a budget of 257 KiB. The entry size does not change: the chunks load only when a domain tab opens.

- `registry/projects.json`: life-journal `features.bundleBudget.totalKb` 257 → 322 (current size plus 10%, as `docs/conventions/performance.md` says). The entry budget stays 186.

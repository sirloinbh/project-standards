# 1822. Extra Content Security Policy sources per app

## What changed

The managed `frontend/nginx.conf` sent one policy to every app, and two features could not run under it. An app can now add sources through `service.csp` in `registry/projects.json`. All three keys are off when unset.

| Key | Effect | Set for |
|---|---|---|
| `wasm: true` | Adds `'wasm-unsafe-eval'` to `script-src` | workout-memo (photo text recognition, workout-memo#730) |
| `styleHosts` | Adds the hosts to `style-src` | dev-career-portfolio: `https://fonts.googleapis.com` |
| `fontHosts` | Adds the hosts to `font-src` | dev-career-portfolio: `https://fonts.gstatic.com` |

## Decisions

- **Google Fonts by name, not self-hosted files, for dev-career-portfolio.** Its decision record 0004 already says that a company theme uses a font from a fixed list of 35 families served by Google Fonts. Self-hosting would mean shipping and updating 35 families (four of them Korean) for a page that uses one at a time. The cost is that the browser of someone who opens a themed share link contacts Google.
- **No option for a script host.** The schema refuses unknown keys, wildcards, bare schemes, ports and paths. `'wasm-unsafe-eval'` allows WebAssembly only, not `eval` of JavaScript.
- workout-memo still has to serve the text recognition files itself (workout-memo#730). This change alone does not make the photo import work.

## Verification

- `scripts/test/csp-options.test.mjs`: the exact policy of each app; every app without the setting gets the shared one.

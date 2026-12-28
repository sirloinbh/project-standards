# nginx moved to the supported stable branch (#1820)

nginx 1.27 was a mainline branch that ended with the 1.28 release, so rebuilding brought no fixes. nginx.org lists 1.30.9 as stable (checked 2026-12-28).

| File | Change |
|---|---|
| `versions.json` | `images.nginx` is `nginx:1.30-alpine` pinned by digest; new `imageReview` with the date to check the branch again |
| `versions.schema.json` | `imageReview` |
| `scripts/lib/compliance.mjs`, `scripts/compliance.mjs` | The report lists a branch after its review date |
| `scripts/test/image-review.test.mjs` | The image matches the reviewed branch; the report flags it after the date |

The generated host proxy also needs this: nginx before 1.30 does not expand the wildcard `include` of the admin allow list inside `geo`, so `nginx -t` refused the config.

The digest pin means a later 1.30 patch arrives only when `versions.json` is changed.

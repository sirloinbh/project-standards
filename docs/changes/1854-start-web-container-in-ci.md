# 1854. The app CI starts the web container

## What changed

The `docker-build` job of `reusable-app-ci.yml` built the web image and never started it, so a new base image or `nginx.conf` first ran at the deploy. After the build, a step now starts the image with the limits of the `web` service in the app's `compose.yaml` (read-only root, tmpfs paths, capabilities, security options), loads the index page and runs `nginx -t`. The container's log is printed each time.

## Decisions

- The limits come from the app's own `compose.yaml`, not from a copy in the workflow. An app without a `web` service fails with a message that says so; every app has one.
- The API is not started. nginx only needs its name to resolve when it starts, so `api` points to 127.0.0.1. A request to `/api/health` would need the database too, and the e2e job covers it.

`scripts/test/web-container-ci.test.mjs` runs the same step with the managed `nginx.conf`, and checks that a config error, a missing page and a missing tmpfs path each fail it.

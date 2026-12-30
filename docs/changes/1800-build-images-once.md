# 1800. One image build on a push to main

A run on `main` built the images in `docker-build`, threw them away, and built them again in `image-push`. The server deploys only when the whole run is done, so every deploy came later by one full build.

- **On main, with `push-images` on:** `image-push` is the only build and no longer waits for `docker-build`. `docker-build` still runs and passes without building, because it is a required check.
- **On a pull request, or with `push-images` off:** nothing changes; `docker-build` builds.
- In the apps, the start of the web container with the production limits (#1854) moves with the build. It now tries the very image that production runs, and nothing is pushed before it passes.

## Risk and way back

- When the build, the container start or the push fails, the run on `main` is red and the server keeps the running version, as before.
- Way back: revert this commit in the central repo. The sync then moves each repo's `ci.yml` back to the earlier workflow. The images already pushed stay valid; their names and tags did not change.

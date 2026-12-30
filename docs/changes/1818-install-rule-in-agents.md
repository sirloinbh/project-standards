# 1818. One package install rule in the synced AGENTS.md

The `AGENTS.md` of the apps and services still asked for the user's reconfirmation before every install. It now says what `docs/dependency-policy.md` and the install hook say since #629: `npm install --ignore-scripts --save-exact` is allowed after the policy's checks; removing, updating and `npx` need the user.

Decision: services follow the same rule as apps. The policy, the hook and the settings they receive are the same files, and the user's decision of 2026-11-18 (#629) names no exception.

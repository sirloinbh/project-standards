# 1819. App summaries that match the sign-in

## What changed

- The summaries of 8 apps in `registry/projects.json` ended with "There is one user (me) and no login". They are the first lines of each app's `AGENTS.md`. They now say that the shared sign-in guards the API, who it answers (only the owner in workout-memo and health-log, any signed-in user in the other six, as `auth.mode` says), and that tables of user data have a `user_id` and row-level security.
- `std-foundation` said that login is not in the requirements. It now says not to add a second sign-in and how to scope a new table and route.

Checked in each app's `main`: a user scope migration with row-level security exists in all 8, and dev-career-portfolio has public routes for the home page and share links before the guard.

## Later

- `AGENTS.project.md` in health-log and cert-manager has a line that corrects the old sentence. It can go after the sync.

# 1938. PostgreSQL in the CI of shared-auth

- `registry/projects.json`: shared-auth has `"ci": { "postgres": true, "migration": true }` ([#1826](1826-service-postgres-ci.md)). It is the first service that turns it on.
- After the sync, its CI runs `npm run migrate:ci` twice on an empty database and gives the tests `TEST_DATABASE_URL`. The script and the tests came first, in sirloinbh/shared-auth#201.
- To undo it, remove the `ci` key; the next sync turns the database off again.

# #1327 user-settings.ts: read row columns with bracket access

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `fix/1327-user-settings-index-access`

## Changes

- `templates/user-settings/backend/src/standard/user-settings.ts`: `row['time_zone']`, `row['weight_unit']`, `row['currency']`. Apps with `noPropertyAccessFromIndexSignature` (the strictest tsconfig) failed the build with TS4111 on the dot access (study-log sync PR #733). Same cause as #1693.
- Both `user-settings.ts` templates (backend and frontend) formatted with the shared prettier options (printWidth 100); the scaffold-tests `format:check` flagged the frontend file.

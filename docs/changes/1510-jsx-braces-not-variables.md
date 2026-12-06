# #1510 Render: leave a JSX object literal such as style={{ height }} alone

## Why

design-system v1.4.0 delivers `virtualized-list.tsx` with `style={{ height }}`. The renderer treats `{{ height }}` as a template variable and throws "undefined template variable(s): height", so the pin PR (#1509) failed `check` and every app job.

## Changes

| File | Change |
|---|---|
| `scripts/lib/render.mjs` | A bare name (no dot) right after `=` (`={{ name }}`) is code, not a variable; dotted names, `={{project.title}}` and `{{name}}` elsewhere behave as before |
| `scripts/test/render.test.mjs` | The JSX case, and a bare undefined variable still fails |

## Notes

The 1.4.0 kit itself is unchanged; a later design-system release may write the style differently.

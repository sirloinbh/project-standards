# #1559 health-log frontend on the strictest tsconfig preset

Turns `features.strictestTsconfig` to `true` for health-log (sirloinbh/health-log#430, last step).
Design-system 1.7.0 (with #250) is pinned, and health-log's frontend on main (5f629b3) compiles under the preset with
0 errors (health-log#483, #485, #486, #487). The sync PR changes `frontend/tsconfig.json` to extend the strictest preset.

- `registry/projects.json`: `strictestTsconfig: true` for health-log (was `"backend"`).

// A stand-in for the few Zod builders the shared *-operations.ts files use, because this repository installs no packages. It checks
// types, enums and object keys as Zod does (unknown keys are dropped); string and number limits are accepted without a check.
// `registerZodStub()` makes `zod/v4` resolve to it, and lets the templates import each other as '.js'.
import { registerHooks } from 'node:module';

const fail = (path, message) => ({ issues: [{ path, message }] });
function schema(parse) {
  const s = {
    parse,
    safeParse(value) {
      const r = parse(value, []);
      return r.issues ? { success: false, error: r } : { success: true, data: r.data };
    },
    nullable: () => schema((v, path) => (v === null ? { data: null } : parse(v, path))),
  };
  for (const limit of ['min', 'max', 'regex', 'startsWith']) s[limit] = () => s;
  return s;
}
const typed = (name, ok) => () => schema((v, path) => (ok(v) ? { data: v } : fail(path, `expected ${name}`)));
export const z = {
  string: typed('string', (v) => typeof v === 'string'),
  number: typed('number', (v) => Number.isFinite(v)),
  int: typed('int', (v) => Number.isSafeInteger(v)),
  boolean: typed('boolean', (v) => typeof v === 'boolean'),
  literal: (value) => typed(JSON.stringify(value), (v) => v === value)(),
  enum: (values) => typed(values.join('|'), (v) => values.includes(v))(),
  array: (item) =>
    schema((v, path) => {
      if (!Array.isArray(v)) return fail(path, 'expected array');
      const parts = v.map((entry, i) => item.parse(entry, [...path, i]));
      const issues = parts.flatMap((p) => p.issues ?? []);
      return issues.length ? { issues } : { data: parts.map((p) => p.data) };
    }),
  object: (shape) =>
    schema((v, path) => {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path, 'expected object');
      const parts = Object.entries(shape).map(([key, s]) => [key, s.parse(v[key], [...path, key])]);
      const issues = parts.flatMap(([, p]) => p.issues ?? []);
      return issues.length ? { issues } : { data: Object.fromEntries(parts.map(([key, p]) => [key, p.data])) };
    }),
};
export const toJSONSchema = () => ({});

export function registerZodStub() {
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'zod/v4') return { url: import.meta.url, shortCircuit: true };
      if (specifier.endsWith('.js') && context.parentURL?.endsWith('.ts')) return next(specifier.replace(/\.js$/, '.ts'), context);
      return next(specifier, context);
    },
  });
}

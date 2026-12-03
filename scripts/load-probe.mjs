// A small load probe with Node built-ins (#1306): sends GET requests to a local or staging stack and prints p50/p95 as JSON.
//   node scripts/load-probe.mjs <base-url> <path>... [--requests 200] [--concurrency 8] > docs/metrics-latency.json
// It only sends GET requests, so it changes no data. Point it at a local stack or a staging copy, not at a live user's data volume.
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

/** The value at the given percentile (nearest rank) of numbers, or null for none. */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

/** Sends `requests` GETs to url with `concurrency` in flight; returns { p50, p95, errors } in milliseconds. */
export async function probe(url, { requests = 200, concurrency = 8, fetchImpl = fetch } = {}) {
  const times = [];
  let errors = 0;
  let next = 0;
  const worker = async () => {
    while (next < requests) {
      next += 1;
      const start = performance.now();
      try {
        const response = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
        await response.arrayBuffer();
        if (response.status >= 400) errors += 1;
        else times.push(performance.now() - start);
      } catch {
        errors += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, requests) }, worker));
  const round = (n) => (n === null ? null : Math.round(n * 10) / 10);
  return { p50: round(percentile(times, 50)), p95: round(percentile(times, 95)), errors };
}

async function main(args) {
  const flag = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Number(args[i + 1]) : fallback;
  };
  const positional = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  const [base, ...paths] = positional;
  if (!base || !paths.length) {
    console.error('usage: node scripts/load-probe.mjs <base-url> <path>... [--requests 200] [--concurrency 8]');
    process.exit(2);
  }
  const requests = flag('requests', 200);
  const concurrency = flag('concurrency', 8);
  const endpoints = [];
  for (const p of paths) endpoints.push({ path: p, ...(await probe(new URL(p, base).href, { requests, concurrency })) });
  console.log(JSON.stringify({ measuredAt: new Date().toISOString().slice(0, 10), target: new URL(base).host, requests, concurrency, endpoints }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));

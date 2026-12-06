// Node test reporter: prints a short line per test and writes progress/out/tests.json
// so the progress screen can show which checks pass. Used by `npm test`.
import { writeFileSync, mkdirSync } from 'node:fs';
export default async function* reporter(source) {
  const results = [];
  for await (const ev of source) {
    if ((ev.type === 'test:pass' || ev.type === 'test:fail') && ev.data.nesting === 0 && ev.data.details?.type !== 'suite') {
      const ok = ev.type === 'test:pass';
      results.push({ name: ev.data.name, ok, ms: Math.round(ev.data.details?.duration_ms ?? 0), error: ok ? undefined : String(ev.data.details?.error?.cause?.message ?? ev.data.details?.error?.message ?? '') });
      yield `${ok ? 'pass' : 'FAIL'}  ${ev.data.name}${ok ? '' : '\n      ' + results.at(-1).error}\n`;
    }
  }
  mkdirSync('progress/out', { recursive: true });
  writeFileSync('progress/out/tests.json', JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 1));
  const f = results.filter(r => !r.ok).length;
  yield `\n${results.length - f} passed, ${f} failed\n`;
}

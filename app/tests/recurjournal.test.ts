// ACC-12 Recurring journals and deferrals: posted on schedule through the normal voucher rules.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const id: Record<string, string> = {};
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const posted = async (name: string) => (await S.db.query(`select v.number, to_char(v.date,'YYYY-MM-DD') date, vl.dr::float dr from recurring_journal_run rr join voucher v on v.id = rr.voucher_id
  join voucher_line vl on vl.voucher_id = v.id and vl.dr > 0 join recurring_journal r on r.id = rr.journal_id where r.name = $1 and r.company_id = $2 order by v.date`, [name, S.company])).rows;
before(async () => {
  S = await signedIn('owner');
  const mk = async (k: string, name: string, g: string) => { id[k] = ok(await S.call('POST', '/api/ledgers', { name, group_id: await S.group(g) })).id; };
  await mk('dep', 'Depreciation', 'ie'); await mk('furn', 'Furniture', 'fa'); await mk('ins', 'Insurance', 'ie'); await mk('pre', 'Prepaid Insurance', 'ca'); await mk('adv', 'Income Received in Advance', 'cl'); await mk('amc', 'AMC Income', 'ii');
});
after(async () => { await S.done(); });

test('recurjournal: a fixed journal for three months, then it ends', async () => {
  assert.equal((await S.call('POST', '/api/recurring-journals', { name: 'Bad', kind: 'recurring', day: 28, start_date: '2026-04-01', lines: [{ ledger_id: id.dep, dr: 5000 }, { ledger_id: id.furn, cr: 4000 }] })).status, 400);
  ok(await S.call('POST', '/api/recurring-journals', { name: 'Furniture depreciation', kind: 'recurring', frequency: 'monthly', day: 28, start_date: '2026-04-01', total_runs: 3,
    lines: [{ ledger_id: id.dep, dr: 5000 }, { ledger_id: id.furn, cr: 5000 }], narration: 'SLM 10%' }));
  const r = ok(await S.call('POST', '/api/recurring-journals/run', { upto: '2026-07-31' }));
  assert.equal(r.made.length, 3);
  assert.deepEqual((await posted('Furniture depreciation')).map((x: any) => [x.date, x.dr]), [['2026-04-28', 5000], ['2026-05-28', 5000], ['2026-06-28', 5000]]);
  const l = ok(await S.call('GET', '/api/recurring-journals')).find((x: any) => x.name === 'Furniture depreciation');
  assert.equal(l.status, 'ended'); assert.equal(l.runs_done, 3);
});

test('recurjournal: a prepaid expense spread over 7 months, rounding in the last; ledgers checked', async () => {
  assert.match((await S.call('POST', '/api/recurring-journals', { name: 'X', kind: 'deferral', side: 'expense', day: 1, start_date: '2026-06-01', total: 12000, months: 7, pl_ledger_id: id.amc, bs_ledger_id: id.pre })).body.error, /must be an expense/);
  assert.match((await S.call('POST', '/api/recurring-journals', { name: 'X', kind: 'deferral', side: 'expense', day: 1, start_date: '2026-06-01', total: 12000, months: 7, pl_ledger_id: id.ins, bs_ledger_id: id.adv })).body.error, /asset ledger/);
  ok(await S.call('POST', '/api/recurring-journals', { name: 'Shop insurance', kind: 'deferral', side: 'expense', day: 1, start_date: '2026-06-01', total: 12000, months: 7, pl_ledger_id: id.ins, bs_ledger_id: id.pre }));
  ok(await S.call('POST', '/api/recurring-journals', { name: 'AMC billed ahead', kind: 'deferral', side: 'revenue', day: 1, start_date: '2026-06-01', total: 6000, months: 3, pl_ledger_id: id.amc, bs_ledger_id: id.adv }));
  ok(await S.call('POST', '/api/recurring-journals/run', { upto: '2026-12-31' }));
  const p = await posted('Shop insurance');
  assert.equal(p.length, 7); assert.equal(p[0].dr, 1714.28); assert.equal(p[6].dr, 1714.32);
  assert.equal(Math.round(p.reduce((a: number, x: any) => a + x.dr, 0) * 100) / 100, 12000);
  const ins = (await S.db.query(`select coalesce(sum(dr - cr), 0)::float b from book_line where ledger_id = $1`, [id.ins])).rows[0].b; assert.equal(ins, 12000);
  const amc = (await S.db.query(`select coalesce(sum(cr - dr), 0)::float b from book_line where ledger_id = $1`, [id.amc])).rows[0].b; assert.equal(amc, 6000);
});

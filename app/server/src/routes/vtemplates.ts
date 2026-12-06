// ACC-17 Voucher templates: a named set of lines for a voucher type, saved from a voucher or made by hand. Each line is a
// ledger on the Dr or Cr side with a fixed amount, a percentage of the amount entered, or the balance (at most one line on
// each side). Applying a template with an amount gives the lines, ready to check and save on the voucher screen.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const TYPES = ['journal', 'payment', 'receipt', 'contra', 'sales', 'purchase', 'creditnote', 'debitnote', 'revjournal', 'memo'];
type TLine = { ledger_id: string; side: 'dr' | 'cr'; amount?: number | null; pct?: number | null };

/** Amounts for each line: fixed, a share of `amount`, and the balancing line(s) take what is left so Dr = Cr. */
export function applyTemplate(lines: TLine[], amount: number) {
  const out = lines.map(l => ({ ledger_id: l.ledger_id, side: l.side, value: l.amount != null ? r2(l.amount) : l.pct != null ? r2(amount * l.pct / 100) : null as number | null }));
  const sum = (s: 'dr' | 'cr') => r2(out.filter(l => l.side === s && l.value != null).reduce((a, l) => a + (l.value as number), 0));
  // A side with no fixed or % amount at all (e.g. the bank paying a salary split) is the amount entered.
  for (const s of ['dr', 'cr'] as const) { const open = out.filter(l => l.side === s && l.value == null); const other = s === 'dr' ? 'cr' : 'dr';
    if (open.length === 1) { const want = out.some(l => l.side === other && l.value == null) ? amount : sum(other); open[0].value = r2(want - sum(s)); } }
  if (out.some(l => l.value == null)) throw new Bad('Give amounts or percentages so that only one line on each side is left to balance');
  if (out.some(l => (l.value as number) < 0)) throw new Bad('The fixed amounts are more than the amount entered');
  if (Math.abs(sum('dr') - sum('cr')) > 0.004) throw new Bad(`Debit ${sum('dr')} and credit ${sum('cr')} do not match: leave one line on a side to balance`);
  return out.filter(l => l.value).map(l => ({ ledger_id: l.ledger_id, [l.side]: l.value }));
}

export function registerVoucherTemplates(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/voucher-templates', h(async (req) => {
    const c = companyOf(req); const t = str(req.query?.type, 20);
    const rows = (await db.query(`select id, name, base_type, lines, narration from voucher_template where company_id = $1 and ($2 = '' or base_type = $2) order by name`, [c, t])).rows;
    const names = new Map((await db.query('select id, name from ledger where company_id = $1', [c])).rows.map((l: any) => [l.id, l.name]));
    return rows.map((r: any) => ({ ...r, lines: r.lines.map((l: TLine) => ({ ...l, ledger: names.get(l.ledger_id) || '(removed)' })) }));
  }));

  app.post('/api/voucher-templates', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const name = str(b.name, 80); if (!name) throw new Bad('Give the template a name');
    if (!TYPES.includes(b.base_type)) throw new Bad('Choose the voucher type');
    const lines: TLine[] = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l?.ledger_id).map((l: any) => ({ ledger_id: String(l.ledger_id), side: l.side === 'cr' ? 'cr' : 'dr',
      amount: l.amount === '' || l.amount == null ? null : r2(Number(l.amount)), pct: l.pct === '' || l.pct == null ? null : Number(l.pct) }));
    if (lines.length < 2) throw new Bad('A template needs at least two lines');
    if (!lines.some(l => l.side === 'dr') || !lines.some(l => l.side === 'cr')) throw new Bad('A template needs a debit and a credit line');
    for (const l of lines) { if (l.amount != null && !(l.amount > 0)) throw new Bad('Amounts must be more than nil'); if (l.pct != null && !(l.pct > 0 && l.pct <= 100)) throw new Bad('Percentages must be from 0 to 100'); }
    const ids = [...new Set(lines.map(l => l.ledger_id))];
    if ((await db.query('select count(*)::int n from ledger where company_id = $1 and id = any($2)', [c, ids])).rows[0].n !== ids.length) throw new Bad('Choose ledgers of this company');
    applyTemplate(lines, Math.max(1000, 10 * lines.reduce((a, l) => a + (l.amount || 0), 0)));   // it must balance for a reasonable amount
    const r = (await db.query(`insert into voucher_template (company_id, name, base_type, lines, narration, created_by) values ($1,$2,$3,$4,$5,$6)
      on conflict (company_id, base_type, name) do update set lines = excluded.lines, narration = excluded.narration returning id`, [c, name, b.base_type, JSON.stringify(lines), str(b.narration, 300) || null, req.user.id])).rows[0];
    await audit(db, req, 'voucher_template', r.id, 'insert', null, { name, base_type: b.base_type, lines: lines.length });
    return { id: r.id };
  }));

  app.post('/api/voucher-templates/:id/apply', h(async (req) => {
    const c = companyOf(req); const t = (await db.query('select * from voucher_template where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!t) throw new Bad('No such template', 404);
    const amount = r2(Number(req.body?.amount) || 0);
    const needs = t.lines.some((l: TLine) => l.pct != null) || (t.lines.filter((l: TLine) => l.amount == null && l.pct == null).length === 2);
    if (needs && !(amount > 0)) throw new Bad('Enter the amount to apply the template to');
    const names = new Map((await db.query('select id, name from ledger where company_id = $1', [c])).rows.map((l: any) => [l.id, l.name]));
    return { narration: t.narration, lines: applyTemplate(t.lines, amount).map((l: any) => ({ ...l, ledger: names.get(l.ledger_id) })) };
  }));

  app.delete('/api/voucher-templates/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = (await db.query('delete from voucher_template where id = $1 and company_id = $2 returning name', [req.params.id, c])).rows[0];
    if (!r) throw new Bad('No such template', 404);
    await audit(db, req, 'voucher_template', req.params.id, 'delete', { name: r.name }, null); return { ok: true };
  }));
}

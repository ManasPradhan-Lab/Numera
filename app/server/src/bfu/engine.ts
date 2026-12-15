// What happens to fed lines: bank rules post them, UPI credits are fitted to open invoices, payers' UPI IDs are learned.
import type { FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { Books } from './common.ts';
import { firstRule, fillNarration, fitCredit, type Rule, type FedLine, type OpenBill } from './core.ts';

export type Line = FedLine & { id: string; date: string; ref: string | null; matched: boolean; how: string | null; rule_id: string | null };
export async function settings(db: pg.Pool, c: string) {
  return (await db.query(`select auto_match, auto_upi, learn_vpa, clearing_ledger_id, fee_ledger_id from bfu_setting where company_id = $1`, [c])).rows[0]
    ?? { auto_match: true, auto_upi: true, learn_vpa: true, clearing_ledger_id: null, fee_ledger_id: null };
}
export async function rules(db: pg.Pool, c: string): Promise<Rule[]> {
  return (await db.query(`select id, name, priority, bank_ledger_id, side, op, value, mode, amount_min::float, amount_max::float, target_ledger_id, narration, auto_post, active from bfu_rule where company_id = $1`, [c])).rows;
}
/** Statement lines with what the feed read from them. `ids` limits to those lines; `open` to lines not in the books yet. */
export async function lines(db: pg.Pool, c: string, p: { ids?: string[]; ledger?: string | null; open?: boolean; from?: string; to?: string; limit?: number }): Promise<Line[]> {
  return (await db.query(`select s.id, s.ledger_id, to_char(s.txn_date,'YYYY-MM-DD') date, s.description, s.ref, s.withdrawal::float withdrawal, s.deposit::float deposit,
      s.matched_line_id is not null matched, b.mode, b.utr, b.vpa, b.party_name "name", b.how, b.rule_id
    from bank_statement_line s left join bfu_line b on b.statement_line_id = s.id
    where s.company_id = $1 and ($2::uuid[] is null or s.id = any($2)) and ($3::uuid is null or s.ledger_id = $3) and (not $4 or s.matched_line_id is null)
      and ($5::date is null or s.txn_date >= $5) and ($6::date is null or s.txn_date <= $6)
    order by s.txn_date, s.imported_at limit $7`, [c, p.ids ?? null, p.ledger ?? null, !!p.open, p.from ?? null, p.to ?? null, p.limit ?? 5000])).rows;
}
const mark = (db: pg.Pool, c: string, sid: string, how: string, rule: string | null = null) =>
  db.query(`insert into bfu_line (statement_line_id, company_id, how, rule_id) values ($1,$2,$3,$4) on conflict (statement_line_id) do update set how = excluded.how, rule_id = coalesce(excluded.rule_id, bfu_line.rule_id)`, [sid, c, how, rule]);

/** Remember a payer's or payee's UPI ID against the party it was posted to. */
export async function learnVpa(db: pg.Pool, c: string, vpa: string | null | undefined, party: string) {
  if (!vpa) return;
  const g = (await db.query(`select g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [party, c])).rows[0]?.code;
  if (!g || ['bank', 'bod', 'cash'].includes(g)) return;
  await db.query(`insert into bfu_vpa (company_id, vpa, own, party_ledger_id, source) values ($1,$2,false,$3,'learned') on conflict (company_id, vpa) do nothing`, [c, vpa.toLowerCase(), party]).catch((e) => { if (process.env.BFU_DEBUG) console.error('learn', e.message); });
}

/** Post lines that fit a bank rule. `autoOnly`: only rules marked to post on import. */
export async function runRules(db: pg.Pool, B: Books, req: FastifyRequest, c: string, ls: Line[], autoOnly: boolean) {
  const rs = (await rules(db, c)).filter(r => r.active && (!autoOnly || r.auto_post)); if (!rs.length) return { posted: 0, failed: [] as string[] };
  let posted = 0; const failed: string[] = [];
  for (const l of ls.filter(x => !x.matched)) {
    const r = firstRule(rs, l); if (!r) continue;
    try { await B.postLine(req, l.id, { ledger_id: r.target_ledger_id, narration: fillNarration(r.narration, l) }); await mark(db, c, l.id, 'rule', r.id);
      await db.query(`update bfu_rule set hits = hits + 1, last_hit = $2 where id = $1`, [r.id, l.date]); posted++; l.matched = true;
    } catch (e: any) { failed.push(`${l.date} ₹${l.deposit || l.withdrawal}: ${e.message}`); }
  }
  return { posted, failed };
}

/** UPI IDs known for parties. */
export async function vpaMap(db: pg.Pool, c: string) {
  return new Map<string, string>((await db.query(`select vpa, party_ledger_id from bfu_vpa where company_id = $1 and not own`, [c])).rows.map((r: any) => [r.vpa, r.party_ledger_id]));
}
/** Credits by UPI / IMPS not yet in the books, each with the invoices it could settle. */
export async function upiCandidates(db: pg.Pool, B: Books, c: string, ls: Line[]) {
  const credits = ls.filter(l => !l.matched && l.deposit > 0 && ['UPI', 'IMPS'].includes(String(l.mode || '')));
  if (!credits.length) return [];
  const bills: OpenBill[] = await B.openBills(c); const vm = await vpaMap(db, c);
  return credits.map(l => ({ line: l, ...fitCredit(l.deposit, `${l.description} ${l.ref ?? ''}`, l.vpa ? vm.get(l.vpa) ?? null : null, bills) }));
}
/** Post the UPI credits that fit exactly one invoice (or a known payer on account). */
export async function runUpi(db: pg.Pool, B: Books, req: FastifyRequest, c: string, ls: Line[]) {
  let posted = 0; const failed: string[] = []; const s = await settings(db, c);
  for (const x of await upiCandidates(db, B, c, ls)) {
    if (!x.sure) continue;
    try { await B.postLine(req, x.line.id, { ledger_id: x.sure.ledger_id, bill: x.sure.bill, narration: `UPI from ${x.line.name || x.sure.party}${x.line.vpa ? ' (' + x.line.vpa + ')' : ''}${x.sure.bill ? ' against ' + x.sure.bill : ' on account'}${x.line.utr ? ', RRN ' + x.line.utr : ''}` });
      await mark(db, c, x.line.id, 'upi'); if (s.learn_vpa) await learnVpa(db, c, x.line.vpa, x.sure.ledger_id); posted++; x.line.matched = true;
    } catch (e: any) { failed.push(`${x.line.date} ₹${x.line.deposit}: ${e.message}`); }
  }
  return { posted, failed };
}
export { mark };

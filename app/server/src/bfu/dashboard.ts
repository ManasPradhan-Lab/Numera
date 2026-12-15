// BFU-07 balances and alerts (bank balance against the books, statements with gaps, feeds not updated, low balance, large
// debits, AA consents expiring) and BFU-08 the bank feeds dashboard and cash position across banks.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, todayIst } from '../routes/common.ts';
import { books } from './common.ts';
import { r2 } from './core.ts';

const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export function registerBfuDashboard(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  async function dashboard(c: string) {
    const on = todayIst(), wk = plus(on, -7), soon = plus(on, 15);
    const banks = (await db.query(`select k.id, k.ledger_id, l.name bank, k.method, k.status, k.low_balance::float, k.large_debit::float, k.last_balance::float, to_char(k.last_balance_on,'YYYY-MM-DD') last_balance_on,
        to_char(k.last_sync_at at time zone 'Asia/Kolkata','YYYY-MM-DD') last_sync,
        (select count(*)::int from bank_statement_line s where s.ledger_id = k.ledger_id and s.matched_line_id is null) open_lines,
        (select coalesce(sum(s.deposit),0)::float from bank_statement_line s where s.ledger_id = k.ledger_id and s.matched_line_id is null) open_in,
        (select coalesce(sum(s.withdrawal),0)::float from bank_statement_line s where s.ledger_id = k.ledger_id and s.matched_line_id is null) open_out,
        (select s2.balance_ok from bfu_sync s2 where s2.connection_id = k.id order by s2.created_at desc limit 1) last_ok
      from bfu_connection k join ledger l on l.id = k.ledger_id where k.company_id = $1 order by l.name`, [c])).rows;
    for (const b of banks) { b.book = await B.bookBalance(c, b.ledger_id, b.last_balance_on || on); b.gap = b.last_balance != null && b.book != null ? r2(b.last_balance - b.book) : null;
      b.stale = b.status === 'active' && (!b.last_sync || b.last_sync < plus(on, -3)); b.low = b.low_balance != null && b.last_balance != null && b.last_balance < b.low_balance; }
    const big = (await db.query(`select s.id, l.name bank, to_char(s.txn_date,'YYYY-MM-DD') date, s.description, s.withdrawal::float amount from bank_statement_line s join bfu_connection k on k.ledger_id = s.ledger_id
        join ledger l on l.id = s.ledger_id where k.company_id = $1 and k.large_debit is not null and s.withdrawal >= k.large_debit and (s.txn_date >= $2 or s.imported_at >= now() - interval '7 days') order by s.withdrawal desc limit 20`, [c, wk])).rows;
    const how = (await db.query(`select coalesce(b.how, case when s.matched_line_id is null then 'open' else 'matched' end) how, count(*)::int n from bank_statement_line s left join bfu_line b on b.statement_line_id = s.id
        join bfu_connection k on k.ledger_id = s.ledger_id where k.company_id = $1 and (s.txn_date >= $2 or s.imported_at >= now() - interval '30 days') group by 1`, [c, plus(on, -30)])).rows;
    const H: Record<string, number> = Object.fromEntries(how.map((x: any) => [x.how, x.n])); const all = Object.values(H).reduce((s, n) => s + n, 0);
    const upi = (await db.query(`select count(*)::int n, coalesce(sum(s.deposit),0)::float amount, count(*) filter (where s.matched_line_id is not null)::int done from bank_statement_line s join bfu_line b on b.statement_line_id = s.id
        where b.company_id = $1 and b.mode in ('UPI','IMPS') and s.deposit > 0 and s.txn_date between $2 and $3`, [c, on.slice(0, 8) + '01', on])).rows[0];
    const consents = (await db.query(`select x.id, l.name bank, x.aa_name, to_char(x.expires_on,'YYYY-MM-DD') expires_on, x.status from bfu_consent x join bfu_connection k on k.id = x.connection_id join ledger l on l.id = k.ledger_id
        where x.company_id = $1 and x.status in ('active','pending') and x.expires_on <= $2 order by x.expires_on`, [c, soon])).rows;
    const st = (await db.query(`select count(*) filter (where status = 'open')::int open, coalesce(sum(net) filter (where status = 'open'),0)::float open_net from bfu_settlement where company_id = $1`, [c])).rows[0];
    const gaps = (await db.query(`select s.id, l.name bank, s.file_name, s.breaks, to_char(s.created_at,'YYYY-MM-DD') at from bfu_sync s join bfu_connection k on k.id = s.connection_id join ledger l on l.id = k.ledger_id
        where s.company_id = $1 and s.balance_ok = false and s.created_at >= now() - interval '30 days' order by s.created_at desc limit 10`, [c])).rows;
    return { on, banks, cash: r2(banks.reduce((s: number, b: any) => s + (b.last_balance ?? 0), 0)), book_cash: r2(banks.reduce((s: number, b: any) => s + (b.book ?? 0), 0)),
      open_lines: banks.reduce((s: number, b: any) => s + b.open_lines, 0), auto_rate: all ? Math.round(((H.rule ?? 0) + (H.upi ?? 0) + (H.matched ?? 0) + (H.settlement ?? 0)) / all * 100) : null, how: H,
      upi, big, consents, settlements: st, gaps };
  }
  app.get('/api/bfu/dashboard', h(async (req) => dashboard(companyOf(req))));
  app.get('/api/bfu/alerts', h(async (req) => { const d = await dashboard(companyOf(req)); const out: any[] = [];
    const add = (code: string, level: string, n: number, title: string, detail: string, go: string) => { if (n > 0) out.push({ code, level, title, detail, count: n, go }); };
    const gap = d.banks.filter((b: any) => b.gap && Math.abs(b.gap) >= 1 && !b.open_lines), stale = d.banks.filter((b: any) => b.stale), low = d.banks.filter((b: any) => b.low);
    add('bfu_gap', 'warn', gap.length, `${gap.length} bank${gap.length > 1 ? 's' : ''} differ from the books with nothing left to post`, gap.map((b: any) => `${b.bank} ₹${b.gap}`).join(', '), 'BFD1');
    add('bfu_breaks', 'warn', d.gaps.length, `${d.gaps.length} statement${d.gaps.length > 1 ? 's' : ''} with missing lines`, d.gaps.slice(0, 3).map((g: any) => g.bank).join(', ') + ': the running balance jumps', 'BFS1');
    add('bfu_stale', 'info', stale.length, `${stale.length} bank feed${stale.length > 1 ? 's' : ''} not updated for 3 days`, stale.map((b: any) => b.bank).join(', '), 'BFC1');
    add('bfu_low', 'error', low.length, `${low.length} bank balance${low.length > 1 ? 's' : ''} below the set minimum`, low.map((b: any) => `${b.bank} ₹${b.last_balance}`).join(', '), 'BFD1');
    add('bfu_big', 'info', d.big.length, `${d.big.length} large debit${d.big.length > 1 ? "s" : ""} in the last 7 days`, d.big.slice(0, 3).map((x: any) => `${x.bank} ₹${x.amount}`).join(', '), 'BFL1');
    add('bfu_consent', 'warn', d.consents.length, `${d.consents.length} Account Aggregator consent${d.consents.length > 1 ? 's' : ''} expire within 15 days`, d.consents.map((x: any) => `${x.bank} (${x.aa_name})`).join(', '), 'BFA1');
    add('bfu_open', 'info', d.open_lines, `${d.open_lines} bank line${d.open_lines > 1 ? 's' : ''} not in the books yet`, 'Post them from Feed Lines, or add a rule', 'BFL1');
    return out; }));
}

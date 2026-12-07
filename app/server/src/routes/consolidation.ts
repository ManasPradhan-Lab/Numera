// PLT-11 Multi-company consolidation: one Balance Sheet and Profit & Loss for a group of companies the user can see,
// with dealings between them taken out (inter-company sales/purchases and balances), as AS 21 asks for group accounts.
// Each company keeps its own books; nothing is posted. Matching of group companies: ledger GSTIN = the other company's
// GSTIN, or ledger name = its name or legal name. Only the amount both sides agree on is eliminated, so the total stays
// balanced; any difference is listed for the accountant to reconcile.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, h } from './common.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const SEE = ['owner', 'accountant', 'ca_reviewer', 'viewer'];
type Fns = { balanceSheet: (c: string, asOn: string) => Promise<any>; profitAndLoss: (c: string, from: string, to: string) => Promise<any> };

export function registerConsolidation(app: FastifyInstance, db: pg.Pool, f: Fns) {
  /** Companies this user may consolidate: their own, with a role that can read the books. */
  const allowed = async (userId: string) => (await db.query(`select c.id, c.name, c.legal_name, r.code role,
      coalesce((select array_agg(g.gstin) from gst_registration g where g.company_id = c.id), '{}') gstins
    from user_company uc join company c on c.id = uc.company_id join role r on r.id = uc.role_id where uc.user_id = $1 order by c.created_at`, [userId])).rows;

  app.get('/api/reports/consolidated/companies', h(async (req) => (await allowed(req.user!.id)).map(c => ({ id: c.id, name: c.name, can: SEE.includes(c.role) }))));

  app.get('/api/reports/consolidated', h(async (req) => {
    const all = await allowed(req.user!.id);
    const ids = String(req.query?.companies || '').split(',').map(s => s.trim()).filter(Boolean);
    const cos = ids.length ? all.filter(c => ids.includes(c.id)) : all.filter(c => SEE.includes(c.role));
    if (ids.length && cos.length !== new Set(ids).size) throw new Bad('You do not have access to one of those companies', 403);
    const no = cos.find(c => !SEE.includes(c.role)); if (no) throw new Bad(`Your role in ${no.name} cannot see its accounts`, 403);
    if (cos.length < 2) throw new Bad('Pick at least two companies to combine');
    const asOn = isDate(req.query?.to) ? req.query.to : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const each: { id: string; name: string; bs: any; from: string }[] = [];
    for (const c of cos) { const bs = await f.balanceSheet(c.id, asOn); each.push({ id: c.id, name: c.name, bs, from: bs.fy.starts_on }); }

    // Inter-company: for each ordered pair (A books B as a party) the balance and the sales / purchases in A's period.
    const key = (s: string) => (s || '').trim().toLowerCase();
    const pairs: any[] = [];
    for (const a of each) for (const b of cos) {
      if (a.id === b.id) continue;
      const ls = (await db.query(`select l.id, l.name from ledger l where l.company_id = $1 and (l.gstin = any($2::text[]) or lower(trim(l.name)) = any($3::text[]))`,
        [a.id, b.gstins, [key(b.name), key(b.legal_name)].filter(Boolean)])).rows;
      if (!ls.length) continue;
      const lids = ls.map(l => l.id);
      const bal = +(await db.query(`select coalesce(sum(t.closing), 0)::float v from trial_balance($1, $2, $3) t where t.ledger_id = any($4::uuid[])`, [a.id, a.from, asOn, lids])).rows[0].v;
      const tr = (await db.query(`select coalesce(sum(case when g.schedule3 = 'pl.revenue' then bl.cr - bl.dr else 0 end), 0)::float sales,
          coalesce(sum(case when g.schedule3 = 'pl.purchases' then bl.dr - bl.cr else 0 end), 0)::float purchases
        from book_line bl join voucher v on v.id = bl.voucher_id join ledger l on l.id = bl.ledger_id join account_group g on g.id = l.group_id
        where bl.company_id = $1 and bl.date between $2 and $3 and v.party_ledger_id = any($4::uuid[]) and (bl.reverse_on is null or bl.reverse_on > $3)`, [a.id, a.from, asOn, lids])).rows[0];
      pairs.push({ from: a.id, to: b.id, ids: lids, ledgers: ls.map(l => l.name), balance: r2(bal), sales: r2(tr.sales), purchases: r2(tr.purchases) });
    }
    const pair = (x: string, y: string) => pairs.find(p => p.from === x && p.to === y);
    const elim: any[] = []; const adj: Record<string, Record<string, number>> = {}; // company -> head key -> amount to take off
    const take = (c: string, k: string, v: number) => { (adj[c] ??= {})[k] = r2((adj[c][k] || 0) + v); };
    // BUG-19: a balance leaves the head its ledgers actually sit in (a loan to a group company is not a trade receivable).
    const spread = (c: string, ids: string[], side: 'A' | 'L', amount: number) => {
      let left = amount; const bs = each.find(e => e.id === c)!.bs;
      for (const hd of bs.heads.filter((x: any) => x.side === side)) for (const l of hd.ledgers || []) {
        if (left <= 0) break; if (!ids.includes(l.id) || !(l.amount > 0)) continue;
        const t = r2(Math.min(left, l.amount)); take(c, side + ':' + hd.key, t); left = r2(left - t);
      }
      if (left > 0) take(c, side === 'A' ? 'A:tr' : 'L:tp', left);
    };
    for (let i = 0; i < cos.length; i++) for (let j = i + 1; j < cos.length; j++) {
      const A = cos[i], B = cos[j], ab = pair(A.id, B.id), ba = pair(B.id, A.id);
      if (!ab && !ba) continue;
      // Balances: A's debit on B (receivable) against B's credit on A (payable), and the other way round.
      const aDr = Math.max(ab?.balance || 0, 0), bCr = Math.max(-(ba?.balance || 0), 0), bDr = Math.max(ba?.balance || 0, 0), aCr = Math.max(-(ab?.balance || 0), 0);
      const m1 = r2(Math.min(aDr, bCr)), m2 = r2(Math.min(bDr, aCr));
      if (m1) { spread(A.id, ab!.ids, 'A', m1); spread(B.id, ba!.ids, 'L', m1); }
      if (m2) { spread(B.id, ba!.ids, 'A', m2); spread(A.id, ab!.ids, 'L', m2); }
      // Trading: A's sales to B against B's purchases from A, and the other way round.
      const s1 = r2(Math.min(ab?.sales || 0, ba?.purchases || 0)), s2 = r2(Math.min(ba?.sales || 0, ab?.purchases || 0));
      if (s1) { take(A.id, 'P:rev', s1); take(B.id, 'P:pur', s1); }
      if (s2) { take(B.id, 'P:rev', s2); take(A.id, 'P:pur', s2); }
      elim.push({ a: A.name, b: B.name, balances: r2(m1 + m2), trading: r2(s1 + s2),
        balanceGap: r2(Math.abs(aDr - bCr) + Math.abs(bDr - aCr)), tradingGap: r2(Math.abs((ab?.sales || 0) - (ba?.purchases || 0)) + Math.abs((ba?.sales || 0) - (ab?.purchases || 0))),
        ledgersInA: ab?.ledgers || [], ledgersInB: ba?.ledgers || [] });
    }

    // UX-24 (AS 21): profit a group company made on goods still in another group company's closing stock is not yet earned
    // by the group. Estimate per sale: amount sold x share of the buyer's purchases still in its stock (closing stock / purchases,
    // at most all) x the seller's gross margin. The accountant can replace the total (?upr=), shared out in the same proportions.
    const plOf = (c: string) => each.find(e => e.id === c)!.bs.pl;
    const headAmt = (pl: any, k: string) => pl.heads.find((x: any) => x.key === k)?.amount || 0;
    const uLines: any[] = [];
    for (const p of pairs) {
      const back = pair(p.to, p.from); const sold = r2(Math.min(p.sales || 0, back?.purchases || 0)); if (!(sold > 0)) continue;
      const S = plOf(p.from), B = plOf(p.to); const rev = headAmt(S, 'rev'), bPur = headAmt(B, 'pur');
      const margin = rev > 0 ? Math.max(0, (S.grossProfit || 0) / rev) : 0; const held = bPur > 0 ? Math.min(1, Math.max(0, (B.stock?.closing || 0) / bPur)) : 0;
      uLines.push({ seller: p.from, buyer: p.to, sold, marginPct: r2(margin * 100), heldPct: r2(held * 100), amount: r2(sold * held * margin) });
    }
    const estimate = r2(uLines.reduce((a, x) => a + x.amount, 0));
    const given = req.query?.upr !== undefined && req.query.upr !== '' ? Number(req.query.upr) : null;
    if (given !== null && !(given >= 0)) throw new Bad('Give the unrealised profit as an amount of 0 or more');
    if (given !== null && given > 0 && !uLines.length) throw new Bad('There are no sales between these companies to hold unrealised profit');
    const used = given ?? estimate;
    for (const x of uLines) {
      x.used = r2(estimate > 0 ? used * x.amount / estimate : used / uLines.length);
      if (x.used) { take(x.buyer, 'A:invt', x.used); take(x.seller, 'L:reserves', x.used); }
      x.seller = cos.find(c => c.id === x.seller)!.name; x.buyer = cos.find(c => c.id === x.buyer)!.name;
    }
    const usedTotal = r2(uLines.reduce((a, x) => a + x.used, 0));

    // Combine head by head; per-company figures, eliminations and the group total side by side.
    const heads = each[0].bs.heads.map((hd: any) => {
      const per = each.map(e => r2(e.bs.heads.find((x: any) => x.key === hd.key)?.amount || 0));
      const out = r2(each.reduce((a, e) => a + (adj[e.id]?.[hd.side + ':' + hd.key] || 0), 0));
      return { side: hd.side, section: hd.section, key: hd.key, label: hd.label, per, elim: out, total: r2(per.reduce((a: number, x: number) => a + x, 0) - out) };
    });
    const plKeys = each[0].bs.pl.heads.map((x: any) => ({ key: x.key, label: x.label, income: x.income }));
    const plHeads = plKeys.map((k: any) => {
      const per = each.map(e => r2(e.bs.pl.heads.find((x: any) => x.key === k.key)?.amount || 0));
      const out = r2(each.reduce((a, e) => a + (adj[e.id]?.['P:' + k.key] || 0), 0));
      return { ...k, per, elim: out, total: r2(per.reduce((a: number, x: number) => a + x, 0) - out) };
    });
    const sum = (k: string) => r2(each.reduce((a, e) => a + (e.bs.pl[k] || 0), 0));
    const liabilities = r2(heads.filter((x: any) => x.side === 'L').reduce((a: number, x: any) => a + x.total, 0));
    const assets = r2(heads.filter((x: any) => x.side === 'A').reduce((a: number, x: any) => a + x.total, 0));
    return { asOn, companies: each.map(e => ({ id: e.id, name: e.name, from: e.from, profit: e.bs.profit, assets: e.bs.assets, liabilities: e.bs.liabilities, difference: e.bs.difference })),
      heads, liabilities, assets, difference: r2(assets - liabilities),
      pl: { heads: plHeads, stockChange: each.map(e => e.bs.pl.stock.change), income: sum('income'), expense: sum('expense'), profit: r2(sum('profit') - usedTotal), unrealised: usedTotal,
        otherIncome: each.map(e => r2(e.bs.pl.income - e.bs.pl.heads.filter((x: any) => x.income).reduce((a: number, x: any) => a + x.amount, 0))) },
      unrealised: { estimate, used: usedTotal, given: given !== null, lines: uLines },
      eliminations: elim, unmatched: pairs.filter(p => !pair(p.to, p.from)).map(p => ({ in: cos.find(c => c.id === p.from)!.name, party: cos.find(c => c.id === p.to)!.name, balance: p.balance })) };
  }));
}

// LNS-05 credit guarantees on Treasury loans (CGTMSE, CGFMU for Mudra, CGSSI for Stand-Up India, ECLGS ...) with the annual fee
// worked out on the outstanding and paid with GST; LNS-06 loan applications to banks and NBFCs with scheme limits, Mudra
// category, document checklist, status, and booking a sanctioned loan into Treasury.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, L_CG_FEE, L_CG_GST } from './common.ts';
import { cgtmseFeePct, guaranteeFee, mudraCategory, schemeProblem, docsFor, SCHEMES, isDate, r2, addMonths, daysBetween } from './core.ts';

const uuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || '')) ? String(v) : null;
export const GSCHEMES: Record<string, string> = { CGTMSE: 'CGTMSE (micro and small enterprises)', CGFMU: 'CGFMU (Mudra loans)', CGSSI: 'CGSSI (Stand-Up India)', CGSSD: 'CGSSD (stressed MSMEs)', ECLGS: 'ECLGS (emergency credit line)', NCGTC: 'Other NCGTC scheme', other: 'Other guarantee' };
const APP_STATUS: Record<string, string> = { preparing: 'Preparing', submitted: 'Submitted', query: 'Query from Lender', sanctioned: 'Sanctioned', rejected: 'Rejected', withdrawn: 'Withdrawn', booked: 'Booked in Treasury' };
const APP_NEXT: Record<string, string[]> = { preparing: ['submitted', 'withdrawn'], submitted: ['query', 'sanctioned', 'rejected', 'withdrawn'], query: ['submitted', 'sanctioned', 'rejected', 'withdrawn'], sanctioned: ['withdrawn'], rejected: [], withdrawn: [], booked: [] };

/** Guarantees with the fee year now running, its base (outstanding at the year's start), fee and whether it is paid. */
export async function guaranteeList(db: pg.Pool, B: ReturnType<typeof books>, c: string, on = todayIst()) {
  const rows = (await db.query(`select g.id, g.borrowing_id, b.lender, b.ledger_id, l.name ledger, b.kind, g.scheme, g.guarantee_no, g.cover_pct::float, g.covered_amount::float, g.fee_pct::float, to_char(g.start_on,'YYYY-MM-DD') start_on,
      to_char(g.end_on,'YYYY-MM-DD') end_on, g.status, g.note,
      (select json_agg(json_build_object('year_from', to_char(f.year_from,'YYYY-MM-DD'), 'base', f.base::float, 'fee', f.fee::float, 'gst', f.gst::float, 'paid_on', to_char(f.paid_on,'YYYY-MM-DD'), 'voucher', v.number) order by f.year_from)
         from lns_guarantee_fee f left join voucher v on v.id = f.voucher_id where f.guarantee_id = g.id) fees
    from lns_guarantee g join borrowing b on b.id = g.borrowing_id join ledger l on l.id = b.ledger_id where g.company_id = $1 order by g.status, b.lender`, [c])).rows;
  const out = [];
  for (const g of rows) {
    let y = g.start_on; while (addMonths(y, 12) <= on) y = addMonths(y, 12);      // the fee year now running
    const paid = (g.fees ?? []).map((f: any) => f.year_from); const yearsDue: string[] = [];
    for (let d = g.start_on; d <= y; d = addMonths(d, 12)) if (!paid.includes(d) && (!g.end_on || d <= g.end_on)) yearsDue.push(d);
    const next = yearsDue[0] ?? addMonths(y, 12);
    const base = next === g.start_on ? g.covered_amount : r2(Math.min(g.covered_amount, Math.max(0, await B.outstanding(c, g.ledger_id, next))));
    out.push({ ...g, scheme_name: GSCHEMES[g.scheme], fees: g.fees ?? [], next_year: next, next_due_days: daysBetween(on, next), unpaid_years: g.status === 'active' ? yearsDue : [], next_base: base, next_fee: guaranteeFee(base, g.fee_pct) });
  }
  return out;
}

export function registerLnsLoans(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const gOf = async (c: string, id: unknown) => { const g = (await guaranteeList(db, B, c)).find(x => x.id === uuid(id)); if (!g) throw new Bad('No such guarantee', 404); return g; };

  app.get('/api/lns/guarantees', h(async (req) => guaranteeList(db, B, companyOf(req))));
  app.get('/api/lns/guarantee-rate', h(async (req) => ({ fee_pct: cgtmseFeePct(+req.query?.amount || 0) })));
  app.post('/api/lns/guarantees', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const L = await B.loan(c, b.borrowing_id); if (!GSCHEMES[b.scheme]) throw new Bad('Choose the guarantee scheme');
    const covered = r2(+b.covered_amount || L.sanction); if (!(covered > 0)) throw new Bad('Give the amount guaranteed');
    const fee = b.fee_pct === '' || b.fee_pct == null ? (b.scheme === 'CGTMSE' ? cgtmseFeePct(covered) : null) : +b.fee_pct;
    if (fee == null) throw new Bad('Give the annual fee % the bank charges (above ₹1 crore CGTMSE rates depend on the loan)'); if (!(fee >= 0 && fee <= 5)) throw new Bad('Fee: 0 to 5% a year');
    const cover = b.cover_pct ? +b.cover_pct : 75; if (!(cover > 0 && cover <= 100)) throw new Bad('Cover: up to 100%');
    const start = isDate(b.start_on) ? b.start_on : todayIst(); if (b.end_on && (!isDate(b.end_on) || b.end_on < start)) throw new Bad('The end date is before the start');
    try { return { id: (await db.query(`insert into lns_guarantee (company_id, borrowing_id, scheme, guarantee_no, cover_pct, covered_amount, fee_pct, start_on, end_on, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, L.id, b.scheme, str(b.guarantee_no, 40) || null, cover, covered, fee, start, b.end_on || null, str(b.note, 300) || null])).rows[0].id, fee_pct: fee }; }
    catch (e: any) { if (e.code === '23505') throw new Bad('That loan already has this guarantee', 409); throw e; } }));
  app.post('/api/lns/guarantees/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const g = await gOf(c, req.params.id); const s = req.body?.status;
    if (!['active', 'closed', 'invoked'].includes(s)) throw new Bad('Choose active, closed or invoked'); await db.query(`update lns_guarantee set status = $2, end_on = coalesce(end_on, $3) where id = $1`, [g.id, s, s === 'active' ? null : todayIst()]); return { ok: true }; }));
  /** Pay the fee for the oldest unpaid year: fee on the outstanding at the year's start (the guaranteed amount in year one), GST 18%. */
  app.post('/api/lns/guarantees/:id/pay', h(async (req) => { edit(req); const c = companyOf(req); const g = await gOf(c, req.params.id); const b = req.body || {};
    const year = isDate(b.year_from) ? b.year_from : g.unpaid_years[0]; if (!year) throw new Bad('No fee is due yet', 409);
    if ((g.fees as any[]).some(f => f.year_from === year)) throw new Bad('That year is paid', 409);
    const base = r2(b.base != null && b.base !== '' ? +b.base : year === g.start_on ? g.covered_amount : Math.min(g.covered_amount, Math.max(0, await B.outstanding(c, g.ledger_id, year))));
    const f = guaranteeFee(base, g.fee_pct); const date = isDate(b.date) ? b.date : todayIst();
    // the bank usually debits the fee to the loan or current account; we post it from the account given
    const from = b.bank_ledger_id ? await B.bank(c, b.bank_ledger_id) : g.ledger_id;
    const v = await B.payment(req, { date, bank: from, ref: g.guarantee_no, narration: `${g.scheme} annual guarantee fee ${year.split('-').reverse().join('-')} on ₹${base.toLocaleString('en-IN')} at ${g.fee_pct}% (${g.lender})`,
      lines: [{ ledger_id: await B.ledger(c, L_CG_FEE), amount: f.fee }, { ledger_id: await B.ledger(c, L_CG_GST), amount: f.gst }] });
    await db.query(`insert into lns_guarantee_fee (guarantee_id, year_from, base, fee, gst, paid_on, voucher_id) values ($1,$2,$3,$4,$5,$6,$7)`, [g.id, year, base, f.fee, f.gst, date, v.id]);
    return { voucher: v.number, ...f }; }));

  // ---------- LNS-06 applications ----------
  const appList = async (c: string, id: string | null = null) => (await db.query(`select a.id, a.number, a.lender, a.product, a.scheme, a.amount::float, a.purpose, a.status, to_char(a.submitted_on,'YYYY-MM-DD') submitted_on, to_char(a.decided_on,'YYYY-MM-DD') decided_on,
      a.sanctioned::float, a.rate::float, a.tenure_months, a.docs, a.borrowing_id, a.reason, a.note, to_char(a.created_at,'YYYY-MM-DD') created_on
    from lns_application a where a.company_id = $1 and ($2::uuid is null or a.id = $2) order by a.created_at desc`, [c, id])).rows.map((a: any) => ({ ...a, status_name: APP_STATUS[a.status], scheme_name: SCHEMES[a.scheme ?? 'none'],
      mudra: a.scheme === 'mudra' ? mudraCategory(a.amount) : null, docs_done: a.docs.filter((d: any) => d.done).length, waiting_days: ['submitted', 'query'].includes(a.status) && a.submitted_on ? daysBetween(a.submitted_on, todayIst()) : null }));
  const appOf = async (c: string, id: unknown) => { const a = (await appList(c, uuid(id)))[0]; if (!a) throw new Bad('No such application', 404); return a; };
  app.get('/api/lns/applications', h(async (req) => appList(companyOf(req))));
  app.get('/api/lns/docs', h(async (req) => docsFor(req.query?.scheme || null, String(req.query?.product || 'term_loan'))));
  app.post('/api/lns/applications', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const lender = str(b.lender, 80); if (!lender) throw new Bad('Give the bank or NBFC'); const product = ['term_loan', 'cash_credit', 'overdraft', 'wcdl', 'vehicle_loan', 'other'].includes(b.product) ? b.product : 'term_loan';
    const scheme = SCHEMES[b.scheme] ? b.scheme : 'none'; const amount = r2(+b.amount); if (!(amount > 0)) throw new Bad('Give the amount asked for');
    const p = schemeProblem(scheme, amount); if (p) throw new Bad(p);
    const docs = (Array.isArray(b.docs) && b.docs.length ? b.docs.map((d: any) => str(typeof d === 'string' ? d : d.doc, 120)).filter(Boolean) : docsFor(scheme, product)).map((d: string) => ({ doc: d, done: false }));
    let id = ''; for (let k = 0; k < 5 && !id; k++) {
      const n = 'LA/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from lns_application where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      id = (await db.query(`insert into lns_application (company_id, number, lender, product, scheme, amount, purpose, docs, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (company_id, number) do nothing returning id`,
        [c, n, lender, product, scheme, amount, str(b.purpose, 300) || null, JSON.stringify(docs), str(b.note, 300) || null, req.user.id])).rows[0]?.id ?? ''; }
    if (!id) throw new Bad('Could not number it: try again', 409); return { id, docs: docs.length, mudra: scheme === 'mudra' ? mudraCategory(amount) : null }; }));
  app.post('/api/lns/applications/:id/docs', h(async (req) => { edit(req); const c = companyOf(req); const a = await appOf(c, req.params.id); const b = req.body || {};
    let docs = a.docs as { doc: string; done: boolean }[];
    if (b.add) { const d = str(b.add, 120); if (d && !docs.some(x => x.doc === d)) docs = [...docs, { doc: d, done: false }]; }
    if (b.doc != null) { const i = docs.findIndex(x => x.doc === b.doc); if (i < 0) throw new Bad('No such document'); docs = docs.map((x, j) => j === i ? { ...x, done: b.done !== false } : x); }
    await db.query(`update lns_application set docs = $2, updated_at = now() where id = $1`, [a.id, JSON.stringify(docs)]); return { docs }; }));
  app.post('/api/lns/applications/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const a = await appOf(c, req.params.id); const b = req.body || {};
    const to = String(b.status || ''); if (!APP_NEXT[a.status]?.includes(to)) throw new Bad(`An application that is ${APP_STATUS[a.status].toLowerCase()} cannot be marked ${(APP_STATUS[to] ?? to).toLowerCase()}`, 409);
    const date = isDate(b.date) ? b.date : todayIst();
    if (to === 'submitted' && a.status === 'preparing') { const left = a.docs.filter((d: any) => !d.done).map((d: any) => d.doc); if (left.length && !b.force) throw new Bad(`Documents not ready: ${left.slice(0, 3).join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}`); }
    if (to === 'sanctioned') { const amt = r2(+b.sanctioned || a.amount); const rate = +b.rate; if (!(rate >= 0 && rate <= 40) || b.rate === '' || b.rate == null) throw new Bad('Give the sanctioned interest rate');
      await db.query(`update lns_application set status = 'sanctioned', decided_on = $2, sanctioned = $3, rate = $4, tenure_months = $5, updated_at = now() where id = $1`, [a.id, date, amt, rate, b.tenure_months ? Math.round(+b.tenure_months) : null]); return { ok: true }; }
    if (['rejected', 'withdrawn'].includes(to) && !str(b.reason, 300)) throw new Bad('Say why');
    await db.query(`update lns_application set status = $2, submitted_on = case when $2 = 'submitted' and submitted_on is null then $3::date else submitted_on end, decided_on = case when $2 in ('rejected','withdrawn') then $3::date else decided_on end,
      reason = coalesce($4, reason), updated_at = now() where id = $1`, [a.id, to, date, str(b.reason, 300) || null]); return { ok: true }; }));
  /** A sanctioned application becomes a Treasury borrowing (its own ledger, schedule, disbursement and EMIs). */
  app.post('/api/lns/applications/:id/book', h(async (req) => { edit(req); const c = companyOf(req); const a = await appOf(c, req.params.id); const b = req.body || {};
    if (a.status !== 'sanctioned') throw new Bad('Only a sanctioned application is booked', 409);
    const loan = await B.bookLoan(req, { kind: a.product, lender: a.lender, account_no: str(b.account_no, 40) || undefined, sanction: a.sanctioned, sanctioned_on: a.decided_on, rate: a.rate, tenure_months: a.tenure_months ?? b.tenure_months,
      moratorium_months: b.moratorium_months ?? 0, repayment: b.repayment ?? 'emi', notes: `From loan application ${a.number}${a.scheme && a.scheme !== 'none' ? ' under ' + SCHEMES[a.scheme] : ''}` });
    await db.query(`update lns_application set status = 'booked', borrowing_id = $2, updated_at = now() where id = $1`, [a.id, loan.id]);
    await audit(db, req, 'lns_application', a.id, 'update', { status: 'sanctioned' }, { status: 'booked', borrowing: loan.id }); return { borrowing_id: loan.id }; }));
}

// GEM-05 EMD and bid security (GTE1), GEM-08 performance security (GTP1). Money paid (online, DD, FDR) goes to the books as
// "EMD and Security Deposits"; refunds, forfeits and releases are booked back. Bank guarantees (and GeM ePBG) are made in
// Treasury (LCs and Guarantees, LG01) when Treasury is on, so margin money, commission and expiry are kept in one place.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { edit, settings, caller, on, L, bankLedger, n } from './common.ts';
import { emdRule, r2, isDate } from './core.ts';

const MODES = ['online', 'dd', 'bg', 'fdr', 'exempt', 'declaration', 'epbg'];
const BG = ['bg', 'epbg'];

export function registerTenderSecurity(app: FastifyInstance, db: pg.Pool) {
  const call = caller(app);
  const list = async (c: string, where = '', args: any[] = []) => (await db.query(`select s.id, s.kind, s.mode, s.amount::float amount, s.ref_no, s.status, s.exempt_reason, s.note, s.tender_id, s.order_id,
      to_char(s.paid_on,'YYYY-MM-DD') paid_on, to_char(s.valid_to,'YYYY-MM-DD') valid_to, to_char(s.claim_until,'YYYY-MM-DD') claim_until, to_char(s.closed_on,'YYYY-MM-DD') closed_on,
      t.number tender_number, t.ref_no tender_ref, t.title tender_title, t.status tender_status, coalesce(o.buyer_org, t.buyer_org) buyer, o.order_no, b.name bank, v.number voucher, cv.number close_voucher, s.lc_bg_id, i.number bg_number, i.status bg_status
    from gt_security s left join gt_tender t on t.id = s.tender_id left join gt_order o on o.id = s.order_id left join ledger b on b.id = s.bank_ledger_id
      left join voucher v on v.id = s.voucher_id left join voucher cv on cv.id = s.close_voucher_id left join lc_bg i on i.id = s.lc_bg_id
    where s.company_id = $1 ${where} order by s.status in ('held') desc, s.valid_to nulls last, s.created_at desc`, [c, ...args])).rows.map(r => ({ ...r,
      days_left: r.status === 'held' && (r.claim_until || r.valid_to) ? Math.round((Date.parse(r.claim_until || r.valid_to) - Date.parse(todayIst())) / 864e5) : null,
      refund_due: r.kind === 'emd' && r.status === 'held' && ['lost', 'cancelled', 'no_go'].includes(r.tender_status) }));
  const one = async (c: string, id: string) => { const s = (await list(c, 'and s.id = $2', [id]).catch(() => []))[0]; if (!s) throw new Bad('No such EMD or security', 404); return s; };

  app.get('/api/tenders/security', h(async (req) => { const c = companyOf(req); const kind = ['emd', 'pbg'].includes(req.query?.kind) ? req.query.kind : null;
    const rows = await list(c, kind ? 'and s.kind = $2' : '', kind ? [kind] : []);
    const held = rows.filter(r => r.status === 'held');
    return { rows, totals: { held: r2(held.reduce((a, r) => a + r.amount, 0)), held_count: held.length, refund_due: rows.filter(r => r.refund_due).length, expiring: held.filter(r => r.days_left != null && r.days_left <= 30).length } }; }));

  app.post('/api/tenders/security', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {};
    const kind = b.kind === 'pbg' ? 'pbg' : 'emd'; const mode = MODES.includes(b.mode) ? b.mode : null; if (!mode) throw new Bad('Choose how it is given');
    if (kind === 'pbg' && ['exempt', 'declaration'].includes(mode)) throw new Bad('Performance security cannot be exempt here: record it as given');
    if (kind === 'emd' && mode === 'epbg') throw new Bad('ePBG is for performance security');
    const date = isDate(b.paid_on) ? b.paid_on : todayIst();
    let tender: any = null, order: any = null, amount = r2(Number(b.amount) || 0), status = 'held', reason: string | null = null;
    if (kind === 'emd') {
      tender = (await db.query(`select id, number, ref_no, title, buyer_org, emd_amount::float emd_amount, emd_exempt_ok, status, to_char(due_at at time zone 'Asia/Kolkata','YYYY-MM-DD') due_on from gt_tender where id = $1 and company_id = $2`, [b.tender_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!tender) throw new Bad('Choose the tender');
      if (['won', 'lost', 'cancelled'].includes(tender.status)) throw new Bad(`The tender is ${tender.status}`, 409);
      if ((await db.query(`select 1 from gt_security where tender_id = $1 and kind = 'emd' and status in ('held','exempt')`, [tender.id])).rowCount) throw new Bad('This tender already has its EMD', 409);
      const rule = emdRule((await settings(db, c)).profile, tender, tender.due_on || date);
      if (mode === 'exempt') { if (!rule.exempt) throw new Bad(!(tender.emd_amount > 0) ? 'No EMD is asked' : `Not exempt: ${rule.reason}. Update the tender profile (GTS1) if you are an MSE or startup`); status = 'exempt'; amount = 0; reason = rule.reason; }
      else if (mode === 'declaration') { status = 'exempt'; amount = 0; reason = 'Bid security declaration given (GFR 170)'; }
      else if (!amount) amount = tender.emd_amount;
    } else {
      order = (await db.query(`select id, order_no, buyer_org, value::float value, pbg_pct::float pbg_pct from gt_order where id = $1 and company_id = $2`, [b.order_id, c]).catch(() => ({ rows: [] as any[] }))).rows[0];
      if (!order) throw new Bad('Choose the order');
      if ((await db.query(`select 1 from gt_security where order_id = $1 and kind = 'pbg' and status = 'held'`, [order.id])).rowCount) throw new Bad('This order already has its performance security', 409);
      if (!amount) amount = r2(order.value * order.pbg_pct / 100);
    }
    if (status === 'held' && !(amount > 0)) throw new Bad('Give the amount');
    const validTo = isDate(b.valid_to) ? b.valid_to : null; const claim = isDate(b.claim_until) ? b.claim_until : null;
    if (BG.includes(mode) && !validTo) throw new Bad('Give the guarantee expiry date'); if (validTo && validTo < date) throw new Bad('It expires before it is given'); if (claim && validTo && claim < validTo) throw new Bad('The claim period ends on or after expiry');
    const bank = status === 'held' && (mode !== 'epbg' || b.bank_ledger_id) ? await bankLedger(db, c, b.bank_ledger_id) : null;
    const ref = str(b.ref_no, 60) || null; if (BG.includes(mode) && !ref) throw new Bad('Give the guarantee number');
    const who = tender ? `${tender.number}${tender.ref_no ? ' (' + tender.ref_no + ')' : ''}` : `order ${order.order_no}`;
    const beneficiary = (tender?.buyer_org || order?.buyer_org || 'Government buyer').slice(0, 120);
    // Books first, so nothing is saved when the entry is refused.
    let voucher: any = null, bg: any = null;
    if (status === 'held' && BG.includes(mode)) {
      if (await on(db, c, 'treasury')) bg = await call(req, 'POST', '/api/treasury/instruments', { kind: 'bg', bank_ledger_id: bank, number: ref, beneficiary, purpose: `${kind === 'emd' ? 'EMD (bid security)' : 'Performance security'} for ${who}`,
        amount, issued_on: date, expiry: validTo, claim_until: claim, margin_pct: Number(b.margin_pct) || 0, commission: Number(b.commission) || 0 });
    } else if (status === 'held' && b.books !== false) {
      voucher = await call(req, 'POST', '/api/vouchers', { type: 'payment', date, narration: `${kind === 'emd' ? 'EMD' : 'Performance security'} ${mode.toUpperCase()} ${ref ?? ''} for ${who}`.replace(/\s+/g, ' '),
        lines: [{ ledger_id: await L.emd(db, c), dr: amount }, { ledger_id: bank, cr: amount }] });
    }
    const lcbg = bg ? (await db.query(`select id from lc_bg where company_id = $1 and kind = 'bg' and number = $2`, [c, ref])).rows[0]?.id : null;
    const id = (await db.query(`insert into gt_security (company_id, kind, tender_id, order_id, mode, amount, ref_no, bank_ledger_id, paid_on, valid_to, claim_until, status, exempt_reason, voucher_id, lc_bg_id, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`, [c, kind, tender?.id ?? null, order?.id ?? null, mode, amount, ref, bank, date, validTo, claim, status, reason, voucher?.id ?? null, lcbg, str(b.note, 300) || null, req.user.id])).rows[0].id;
    await audit(db, req, 'gt_security', id, 'insert', null, { kind, mode, amount, status, voucher: voucher?.number });
    return { id, status, amount, exempt_reason: reason, voucher: voucher?.number ?? null, bg: !!lcbg, margin_voucher: bg?.margin_voucher ?? null }; }));

  /** Close: refund (EMD back), forfeit (kept by the buyer), adjust (EMD turned into security for the order), release (PBG back), invoke (guarantee claimed). */
  app.post('/api/tenders/security/:id/close', h(async (req) => { edit(req); const c = companyOf(req); const s = await one(c, req.params.id); const b: any = req.body || {};
    if (s.status !== 'held') throw new Bad(s.status === 'exempt' ? 'Nothing was paid: nothing to close' : `It is already ${s.status}`, 409);
    const action = String(b.action || ''); const date = isDate(b.date) ? b.date : todayIst(); if (date < s.paid_on) throw new Bad('The date is before it was given');
    const map: Record<string, string> = { refund: 'refunded', forfeit: 'forfeited', adjust: 'adjusted', release: 'released', invoke: 'invoked' };
    if (!map[action]) throw new Bad('Choose what happened to it');
    if (s.kind === 'emd' && action === 'release') throw new Bad('An EMD is refunded, forfeited or adjusted');
    if (s.kind === 'pbg' && ['refund', 'adjust'].includes(action)) throw new Bad('A performance security is released or invoked');
    const isBg = BG.includes(s.mode); let cv: any = null;
    const amt = r2(n(b.amount) ?? s.amount); if (!(amt > 0 && amt <= s.amount)) throw new Bad('The amount is more than was given');
    const who = s.tender_number ? `${s.tender_number}${s.tender_ref ? ' (' + s.tender_ref + ')' : ''}` : `order ${s.order_no}`;
    if (isBg) {
      if (s.lc_bg_id && s.bg_status === 'open') await call(req, 'POST', `/api/treasury/instruments/${s.lc_bg_id}/close`, { status: ['forfeit', 'invoke'].includes(action) ? 'invoked' : 'closed', date, amount: amt });
    } else if (s.voucher) {
      const emdL = await L.emd(db, c); const bank = (await db.query(`select bank_ledger_id from gt_security where id = $1`, [s.id])).rows[0].bank_ledger_id;
      if (['refund', 'release'].includes(action)) cv = await call(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `${s.kind === 'emd' ? 'EMD refunded' : 'Performance security released'} for ${who}`, lines: [{ ledger_id: bank, dr: s.amount }, { ledger_id: emdL, cr: s.amount }] });
      else if (['forfeit', 'invoke'].includes(action)) { const lines: any[] = [{ ledger_id: await L.forfeit(db, c), dr: amt }, { ledger_id: emdL, cr: s.amount }]; if (s.amount - amt > 0) lines.push({ ledger_id: bank, dr: r2(s.amount - amt) });
        cv = await call(req, 'POST', '/api/vouchers', { type: 'journal', date, narration: `${s.kind === 'emd' ? 'EMD forfeited' : 'Performance security invoked'} by ${s.buyer ?? 'the buyer'} on ${who}`, lines }); }
    }
    let pbgId: string | null = null;
    if (action === 'adjust') { // EMD becomes (part of) the performance security of the order won from this tender
      const o = (await db.query(`select id, value::float value, pbg_pct::float pbg_pct from gt_order where tender_id = $1 and company_id = $2 order by created_at limit 1`, [s.tender_id, c])).rows[0];
      if (!o) throw new Bad('Record the order won from this tender first (GTO1)', 409);
      if ((await db.query(`select 1 from gt_security where order_id = $1 and kind = 'pbg' and status = 'held'`, [o.id])).rowCount) throw new Bad('The order already has its performance security', 409);
      pbgId = (await db.query(`insert into gt_security (company_id, kind, order_id, mode, amount, ref_no, bank_ledger_id, paid_on, valid_to, claim_until, voucher_id, lc_bg_id, note, created_by)
        select company_id, 'pbg', $2, mode, amount, ref_no, bank_ledger_id, $3, valid_to, claim_until, voucher_id, lc_bg_id, 'Adjusted from the EMD of ' || $4, $5 from gt_security where id = $1 returning id`, [s.id, o.id, date, who, req.user.id])).rows[0].id;
    }
    await db.query(`update gt_security set status = $2, closed_on = $3, close_voucher_id = $4 where id = $1`, [s.id, map[action], date, cv?.id ?? null]);
    await audit(db, req, 'gt_security', s.id, 'update', { status: 'held' }, { status: map[action], voucher: cv?.number }); return { ok: true, voucher: cv?.number ?? null, pbg_id: pbgId }; }));
}

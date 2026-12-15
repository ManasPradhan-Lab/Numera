// TRD-01 platform registrations and counterparties, TRD-02 factoring units from our sales invoices, TRD-03 bids and the
// best one, TRD-04 financing posted without recourse, TRD-05 as a buyer: our suppliers' units accepted, moved to TReDS dues
// and paid to the platform on the due date.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, L_DISCOUNT, L_CHARGES, L_GST, L_PAYABLE } from './common.ts';
import { PLATFORMS, STATUS_NAMES, canMove, discountFor, chargesFor, rankBids, effectiveRate, versusCc, msmeCheck, isDate, r2, addDays, daysBetween, type Status } from './core.ts';

const uuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || '')) ? String(v) : null;
export async function trdSettings(db: pg.Pool, c: string) {
  return (await db.query(`select discount_ledger_id, charges_ledger_id, gst_ledger_id, payable_ledger_id, gst_on_fee::float, mandate_turnover::float from trd_setting where company_id = $1`, [c])).rows[0]
    ?? { discount_ledger_id: null, charges_ledger_id: null, gst_ledger_id: null, payable_ledger_id: null, gst_on_fee: 18, mandate_turnover: 2500000000 };
}
export async function unitList(db: pg.Pool, c: string, p: { side?: string | null; id?: string | null } = {}) {
  return (await db.query(`select u.id, u.number, u.side, u.platform_id, p.platform, u.party_ledger_id, l.name party, l.msme_type, u.platform_ref, u.amount::float, to_char(u.invoice_date,'YYYY-MM-DD') invoice_date,
      to_char(u.due_date,'YYYY-MM-DD') due_date, u.status, to_char(u.uploaded_on,'YYYY-MM-DD') uploaded_on, to_char(u.accepted_on,'YYYY-MM-DD') accepted_on, to_char(u.financed_on,'YYYY-MM-DD') financed_on,
      u.financier, u.rate::float, u.discount::float, u.charges::float, u.charges_gst::float, u.net::float, v.number voucher, pv.number paid_voucher, to_char(u.settled_on,'YYYY-MM-DD') settled_on, u.reason, u.note,
      (select json_agg(json_build_object('bill', b.bill_name, 'date', to_char(b.bill_date,'YYYY-MM-DD'), 'amount', b.amount::float) order by b.bill_name) from trd_unit_bill b where b.unit_id = u.id) bills,
      (select count(*)::int from trd_bid x where x.unit_id = u.id and x.status = 'open') open_bids
    from trd_unit u join trd_platform p on p.id = u.platform_id join ledger l on l.id = u.party_ledger_id left join voucher v on v.id = u.voucher_id left join voucher pv on pv.id = u.paid_voucher_id
    where u.company_id = $1 and ($2::text is null or u.side = $2) and ($3::uuid is null or u.id = $3) order by u.due_date, u.number`, [c, p.side ?? null, p.id ?? null])).rows.map((u: any) => ({ ...u, platform_name: PLATFORMS[u.platform]?.name ?? u.platform, status_name: STATUS_NAMES[u.status as Status], bills: u.bills ?? [] }));
}

export function registerTrdUnits(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const platformOf = async (c: string, id: unknown) => { const p = (await db.query(`select * from trd_platform where id = $1 and company_id = $2`, [uuid(id), c])).rows[0]; if (!p) throw new Bad('Choose the TReDS platform'); return p; };
  const unitOf = async (c: string, id: unknown) => { const u = (await unitList(db, c, { id: uuid(id) }))[0]; if (!u) throw new Bad('No such factoring unit', 404); return u; };
  const ledgers = async (c: string) => { const s = await trdSettings(db, c);
    return { discount: s.discount_ledger_id || await B.ledger(c, L_DISCOUNT), charges: s.charges_ledger_id || await B.ledger(c, L_CHARGES), gst: s.gst_ledger_id || await B.ledger(c, L_GST), payable: s.payable_ledger_id || await B.ledger(c, L_PAYABLE), gstPct: s.gst_on_fee }; };

  // ---------- TRD-01 platforms and counterparties ----------
  app.get('/api/trd/meta', h(async (req) => { const c = companyOf(req); const ledgers = (await db.query(`select id, name from ledger where company_id = $1 and is_active order by name`, [c])).rows;
    return { platforms: PLATFORMS, statuses: STATUS_NAMES, ...(await B.lists(c)), ledgers, settings: await trdSettings(db, c), cc_rate: await B.ccRate(c) }; }));
  app.get('/api/trd/platforms', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select p.id, p.platform, p.role, p.reg_no, to_char(p.registered_on,'YYYY-MM-DD') registered_on, p.bank_ledger_id, l.name bank, p.annual_fee::float, p.fee_pct::float, p.fee_min::float,
        to_char(p.renew_on,'YYYY-MM-DD') renew_on, p.status, p.note, (select count(*)::int from trd_counterparty x where x.platform_id = p.id) parties,
        (select count(*)::int from trd_unit u where u.platform_id = p.id and u.status in ('uploaded','accepted','financed')) live_units
      from trd_platform p left join ledger l on l.id = p.bank_ledger_id where p.company_id = $1 order by p.platform`, [c])).rows.map((p: any) => ({ ...p, name: PLATFORMS[p.platform].name, by: PLATFORMS[p.platform].by })); }));
  const cleanPlatform = async (c: string, b: any) => {
    if (!PLATFORMS[b.platform]) throw new Bad('Choose the TReDS platform'); if (!['seller', 'buyer', 'both'].includes(b.role)) throw new Bad('Say whether the company sells, buys or both on it');
    for (const k of ['registered_on', 'renew_on']) if (b[k] && !isDate(b[k])) throw new Bad('Give dates as yyyy-mm-dd');
    const fee = (v: unknown, max = 1e9) => { const n = v === '' || v == null ? 0 : +v!; if (!(n >= 0 && n <= max)) throw new Bad('Fees must be zero or more'); return r2(n); };
    return { platform: b.platform, role: b.role, reg_no: str(b.reg_no, 40) || null, registered_on: b.registered_on || null, bank: b.bank_ledger_id ? await B.bank(c, b.bank_ledger_id) : null,
      annual_fee: fee(b.annual_fee), fee_pct: fee(b.fee_pct, 5), fee_min: fee(b.fee_min), renew_on: b.renew_on || null, status: ['applied', 'active', 'suspended', 'closed'].includes(b.status) ? b.status : 'active', note: str(b.note, 300) || null };
  };
  app.post('/api/trd/platforms', h(async (req) => { edit(req); const c = companyOf(req); const x = await cleanPlatform(c, req.body || {});
    try { const r = (await db.query(`insert into trd_platform (company_id, platform, role, reg_no, registered_on, bank_ledger_id, annual_fee, fee_pct, fee_min, renew_on, status, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, x.platform, x.role, x.reg_no, x.registered_on, x.bank, x.annual_fee, x.fee_pct, x.fee_min, x.renew_on, x.status, x.note])).rows[0]; return { id: r.id }; }
    catch (e: any) { if (e.code === '23505') throw new Bad(`Already registered on ${PLATFORMS[x.platform].name}`, 409); throw e; } }));
  app.put('/api/trd/platforms/:id', h(async (req) => { edit(req); const c = companyOf(req); const p = await platformOf(c, req.params.id); const x = await cleanPlatform(c, { ...req.body, platform: p.platform });
    await db.query(`update trd_platform set role = $2, reg_no = $3, registered_on = $4, bank_ledger_id = $5, annual_fee = $6, fee_pct = $7, fee_min = $8, renew_on = $9, status = $10, note = $11 where id = $1`,
      [p.id, x.role, x.reg_no, x.registered_on, x.bank, x.annual_fee, x.fee_pct, x.fee_min, x.renew_on, x.status, x.note]); return { ok: true }; }));
  app.get('/api/trd/parties', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select x.id, x.ledger_id, l.name, x.platform_id, p.platform, x.side, x.code, x.limit_amount::float, x.max_days, l.msme_type,
        (select coalesce(sum(u.amount),0)::float from trd_unit u where u.party_ledger_id = x.ledger_id and u.platform_id = x.platform_id and u.status in ('uploaded','accepted','financed')) live
      from trd_counterparty x join ledger l on l.id = x.ledger_id join trd_platform p on p.id = x.platform_id where x.company_id = $1 order by x.side, l.name`, [c])).rows.map((r: any) => ({ ...r, platform_name: PLATFORMS[r.platform].name })); }));
  app.post('/api/trd/parties', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const side = b.side === 'supplier' ? 'supplier' : 'buyer'; const p = await platformOf(c, b.platform_id);
    if (side === 'buyer' && p.role === 'buyer') throw new Bad(`On ${PLATFORMS[p.platform].name} the company is registered only as a buyer: it cannot raise units on its customers there`);
    if (side === 'supplier' && p.role === 'seller') throw new Bad(`On ${PLATFORMS[p.platform].name} the company is registered only as a seller`);
    const L = await B.party(c, b.ledger_id, side); const md = b.max_days ? +b.max_days : 180; if (!(md >= 1 && md <= 365)) throw new Bad('Longest credit: 1 to 365 days');
    try { const r = (await db.query(`insert into trd_counterparty (company_id, ledger_id, platform_id, side, code, limit_amount, max_days) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, L.id, p.id, side, str(b.code, 40) || null, b.limit_amount ? r2(+b.limit_amount) : null, md])).rows[0]; return { id: r.id }; }
    catch (e: any) { if (e.code === '23505') throw new Bad(`${L.name} is already on that platform`, 409); throw e; } }));
  app.delete('/api/trd/parties/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from trd_counterparty where id = $1 and company_id = $2`, [uuid(req.params.id), c]); if (!r.rowCount) throw new Bad('No such party', 404); return { ok: true }; }));

  // ---------- TRD-02 / TRD-05 units ----------
  /** Open bills of a party that are not already in a live unit. */
  const freeBills = async (c: string, party: string, side: 'buyer' | 'supplier', except: string | null = null) => {
    const used = new Map<string, number>((await db.query(`select b.bill_name, sum(b.amount)::float a from trd_unit_bill b join trd_unit u on u.id = b.unit_id
        where u.company_id = $1 and u.party_ledger_id = $2 and u.status in ('draft','uploaded','accepted') and ($3::uuid is null or u.id <> $3) group by 1`, [c, party, except])).rows.map((r: any) => [r.bill_name, r.a]));
    return (await B.bills(party, side)).map(b => ({ ...b, free: r2(b.pending - (used.get(b.bill) ?? 0)) })).filter(b => b.free > 0.004);
  };
  app.get('/api/trd/bills', h(async (req) => { const c = companyOf(req); const side = req.query?.side === 'supplier' ? 'supplier' : 'buyer'; const L = await B.party(c, req.query?.party, side); return freeBills(c, L.id, side); }));
  app.get('/api/trd/units', h(async (req) => { const c = companyOf(req); const on = todayIst();
    return (await unitList(db, c, { side: ['sell', 'buy'].includes(req.query?.side) ? req.query.side : null })).map(u => ({ ...u, days_to_due: daysBetween(on, u.due_date),
      msme: u.side === 'buy' && u.msme_type && u.msme_type !== 'medium' ? msmeCheck(u.invoice_date, u.accepted_on, on) : null })); }));
  app.get('/api/trd/units/:id', h(async (req) => { const c = companyOf(req); const u = await unitOf(c, req.params.id); const on = todayIst();
    const bids = (await db.query(`select id, financier, rate::float, fee::float, to_char(valid_to,'YYYY-MM-DD') valid_to, status from trd_bid where unit_id = $1 order by created_at`, [u.id])).rows;
    const p = await platformOf(c, u.platform_id); const s = await trdSettings(db, c); const ch = chargesFor(u.amount, +p.fee_pct, +p.fee_min, s.gst_on_fee);
    const from = u.financed_on ?? on; const rk = rankBids(bids, u.amount, from, u.due_date); const days = Math.max(0, daysBetween(from, u.due_date));
    const best = rk.best ? (() => { const cost = r2(rk.best.cost + ch.charges + ch.gst); const net = r2(u.amount - cost);
      return { ...rk.best, charges: ch.charges, gst: ch.gst, net, effective: effectiveRate(cost, net, days), vs_cc: versusCc(u.amount, days, cost, null) }; })() : null;
    const cc = await B.ccRate(c); if (best) best.vs_cc = versusCc(u.amount, days, r2(best.cost + ch.charges + ch.gst), cc);
    const ranked = rk.ranked.map(r => ({ ...r, net: r2(u.amount - r.cost - ch.charges - ch.gst) }));
    return { ...u, bids: (ranked as any[]).concat(bids.filter((b: any) => !rk.ranked.some(r => r.id === b.id))), best, days, cc_rate: cc, platform_charges: ch,
      msme: u.side === 'buy' && u.msme_type && u.msme_type !== 'medium' ? msmeCheck(u.invoice_date, u.accepted_on, on) : null }; }));
  app.post('/api/trd/units', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const side: 'sell' | 'buy' = b.side === 'buy' ? 'buy' : 'sell'; const ps = side === 'sell' ? 'buyer' : 'supplier';
    const p = await platformOf(c, b.platform_id); if (p.status !== 'active') throw new Bad(`The registration on ${PLATFORMS[p.platform].name} is not active`);
    const L = await B.party(c, b.party_ledger_id, ps);
    const cp = (await db.query(`select max_days, limit_amount::float from trd_counterparty where company_id = $1 and ledger_id = $2 and platform_id = $3 and side = $4`, [c, L.id, p.id, ps])).rows[0];
    if (!cp) throw new Bad(`${L.name} is not on ${PLATFORMS[p.platform].name}: add them under TReDS Parties first`);
    const free = new Map((await freeBills(c, L.id, ps)).map(x => [x.bill, x]));
    const picks = (Array.isArray(b.bills) ? b.bills : []).map((x: any) => ({ bill: str(x.bill, 40), amount: r2(+x.amount || 0) })).filter((x: any) => x.bill);
    if (!picks.length) throw new Bad('Choose the invoices to put in the unit');
    for (const x of picks) { const f = free.get(x.bill); if (!f) throw new Bad(`${x.bill} is not an open bill of ${L.name} (or is already in a unit)`);
      if (!(x.amount > 0)) x.amount = f.free; if (x.amount > f.free + 0.004) throw new Bad(`${x.bill}: at most ₹${f.free} is open`); }
    const amount = r2(picks.reduce((s: number, x: any) => s + x.amount, 0));
    const dates = picks.map((x: any) => free.get(x.bill)!.date).sort(); const invoiceDate = dates[0];
    const dues = picks.map((x: any) => free.get(x.bill)!.due).filter(Boolean).sort() as string[];
    const due = isDate(b.due_date) ? b.due_date : dues[dues.length - 1] ?? addDays(dates[dates.length - 1], Math.min(cp.max_days, side === 'buy' ? 45 : cp.max_days));
    if (due < invoiceDate) throw new Bad('The due date is before the invoice date');
    if (daysBetween(invoiceDate, due) > cp.max_days) throw new Bad(`Due date is more than ${cp.max_days} days after the invoice, the longest allowed for ${L.name}`);
    if (cp.limit_amount != null) { const live = (await db.query(`select coalesce(sum(amount),0)::float s from trd_unit where company_id = $1 and party_ledger_id = $2 and platform_id = $3 and status in ('uploaded','accepted','financed')`, [c, L.id, p.id])).rows[0].s;
      if (live + amount > cp.limit_amount + 0.004) throw new Bad(`Over ${L.name}'s limit on the platform: ₹${r2(cp.limit_amount - live)} left`); }
    const prefix = side === 'sell' ? 'FU/' : 'FB/'; const cl = await db.connect();
    try { await cl.query('begin');
      let id = ''; for (let k = 0; k < 5 && !id; k++) {
        const n = prefix + String(+(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from trd_unit where company_id = $1 and number like $2`, [c, prefix + '%'])).rows[0].n + 1).padStart(4, '0');
        id = (await cl.query(`insert into trd_unit (company_id, number, side, platform_id, party_ledger_id, platform_ref, amount, invoice_date, due_date, status, uploaded_on, note, created_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (company_id, number) do nothing returning id`,
          [c, n, side, p.id, L.id, str(b.platform_ref, 60) || null, amount, invoiceDate, due, side === 'buy' ? 'uploaded' : 'draft', side === 'buy' ? (isDate(b.uploaded_on) ? b.uploaded_on : todayIst()) : null, str(b.note, 300) || null, req.user.id])).rows[0]?.id ?? ''; }
      if (!id) throw new Bad('Could not number it: try again', 409);
      for (const x of picks) await cl.query(`insert into trd_unit_bill (unit_id, bill_name, bill_date, amount) values ($1,$2,$3,$4)`, [id, x.bill, free.get(x.bill)!.date, x.amount]);
      await cl.query('commit'); await audit(db, req, 'trd_unit', id, 'insert', null, { side, party: L.name, amount }); return { id, amount, due_date: due };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } }));

  /** Move a unit along: uploaded (with the platform's FU id), accepted, rejected, expired, cancelled. */
  app.post('/api/trd/units/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const u = await unitOf(c, req.params.id); const b = req.body || {};
    const to = String(b.status || '') as Status; if (!['uploaded', 'accepted', 'rejected', 'expired', 'cancelled'].includes(to)) throw new Bad('Choose uploaded, accepted, rejected, expired or cancelled');
    if (!canMove(u.status, to)) throw new Bad(`A unit that is ${STATUS_NAMES[u.status as Status].toLowerCase()} cannot be marked ${STATUS_NAMES[to].toLowerCase()}`, 409);
    const date = isDate(b.date) ? b.date : todayIst(); const ref = str(b.platform_ref, 60) || u.platform_ref;
    if (to === 'uploaded' && !ref) throw new Bad('Give the factoring unit id the platform gave');
    if (['rejected', 'cancelled'].includes(to) && !str(b.reason, 200) && to === 'rejected') throw new Bad('Say why the buyer rejected it');
    await db.query(`update trd_unit set status = $2, platform_ref = $3, uploaded_on = case when $2 = 'uploaded' then $4::date else uploaded_on end, accepted_on = case when $2 = 'accepted' then $4::date else accepted_on end,
      due_date = case when $2 = 'accepted' and $5::date is not null then $5::date else due_date end, reason = coalesce($6, reason), updated_at = now() where id = $1`, [u.id, to, ref, date, isDate(b.due_date) ? b.due_date : null, str(b.reason, 200) || null]);
    if (to !== 'accepted') await db.query(`update trd_bid set status = 'lapsed' where unit_id = $1 and status = 'open'`, [u.id]);
    return { ok: true }; }));

  // ---------- TRD-03 bids ----------
  app.post('/api/trd/units/:id/bids', h(async (req) => { edit(req); const c = companyOf(req); const u = await unitOf(c, req.params.id); const b = req.body || {};
    if (u.side !== 'sell') throw new Bad('Bids are on units we sell'); if (u.status !== 'accepted') throw new Bad('Financiers bid once the buyer has accepted the unit', 409);
    const rate = +b.rate; if (!(rate > 0 && rate < 50)) throw new Bad('Give the discount rate, % a year'); const fin = str(b.financier, 80); if (!fin) throw new Bad('Give the financier');
    if (b.valid_to && !isDate(b.valid_to)) throw new Bad('Valid to: a date');
    const r = (await db.query(`insert into trd_bid (unit_id, financier, rate, fee, valid_to) values ($1,$2,$3,$4,$5) returning id`, [u.id, fin, r2(rate * 100) / 100, r2(+b.fee || 0), b.valid_to || null])).rows[0]; return { id: r.id }; }));
  app.delete('/api/trd/bids/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`update trd_bid set status = 'withdrawn' from trd_unit u where trd_bid.id = $1 and u.id = trd_bid.unit_id and u.company_id = $2 and trd_bid.status = 'open'`, [uuid(req.params.id), c]);
    if (!r.rowCount) throw new Bad('No such open bid', 404); return { ok: true }; }));

  // ---------- TRD-04 financing ----------
  /** Sell: the financier pays us (without recourse). Journal: bank Dr net, discount Dr, charges and GST Dr, customer Cr against each invoice.
   *  Buy: the financier paid our supplier. Journal: supplier Dr against each bill, TReDS Dues Payable Cr; we pay the platform on the due date. */
  app.post('/api/trd/units/:id/finance', h(async (req) => { edit(req); const c = companyOf(req); const u = await unitOf(c, req.params.id); const b = req.body || {};
    if (u.status !== 'accepted') throw new Bad('Only an accepted unit can be financed', 409);
    const date = isDate(b.date) ? b.date : todayIst(); if (date > u.due_date) throw new Bad('Financed after the due date? Mark it expired instead');
    const p = await platformOf(c, u.platform_id); const L = await ledgers(c);
    const bills = u.bills.map((x: any) => ({ ref_type: 'against', bill_name: x.bill, amount: x.amount }));
    if (u.side === 'sell') {
      const bids = (await db.query(`select id, financier, rate::float, fee::float, to_char(valid_to,'YYYY-MM-DD') valid_to, status from trd_bid where unit_id = $1`, [u.id])).rows;
      const bid = b.bid_id ? bids.find((x: any) => x.id === b.bid_id && x.status === 'open') : rankBids(bids, u.amount, date, u.due_date).best;
      if (!bid) throw new Bad(b.bid_id ? 'That bid is not open' : 'No open bid to accept');
      const bank = b.bank_ledger_id ? await B.bank(c, b.bank_ledger_id) : p.bank_ledger_id; if (!bank) throw new Bad('Choose the bank the money came into (or set it on the platform)');
      const discount = r2(discountFor(u.amount, bid.rate, date, u.due_date) + bid.fee); const ch = chargesFor(u.amount, +p.fee_pct, +p.fee_min, L.gstPct);
      const net = r2(u.amount - discount - ch.charges - ch.gst); if (!(net > 0)) throw new Bad('The discount and charges are more than the unit');
      const v = await B.journal(req, { date, ref: str(u.platform_ref || u.number, 30), narration: `TReDS ${PLATFORMS[p.platform].name} ${u.number}${u.platform_ref ? ' (' + u.platform_ref + ')' : ''} financed by ${bid.financier} at ${bid.rate}% to ${u.due_date.split('-').reverse().join('-')}, without recourse`,
        lines: [{ ledger_id: bank, dr: net }, { ledger_id: L.discount, dr: discount }, { ledger_id: L.charges, dr: ch.charges }, { ledger_id: L.gst, dr: ch.gst }, { ledger_id: u.party_ledger_id, cr: u.amount, bills }] });
      await db.query(`update trd_unit set status = 'financed', financed_on = $2, financier = $3, rate = $4, discount = $5, charges = $6, charges_gst = $7, net = $8, voucher_id = $9, updated_at = now() where id = $1`, [u.id, date, bid.financier, bid.rate, discount, ch.charges, ch.gst, net, v.id]);
      await db.query(`update trd_bid set status = case when id = $2 then 'accepted' else 'lapsed' end where unit_id = $1 and status = 'open'`, [u.id, bid.id]);
      const days = daysBetween(date, u.due_date);
      return { voucher: v.number, net, discount, charges: ch.charges, gst: ch.gst, effective: effectiveRate(r2(discount + ch.charges + ch.gst), net, days) };
    }
    const fin = str(b.financier, 80) || null; const rate = b.rate ? +b.rate : null;
    const v = await B.journal(req, { date, ref: str(u.platform_ref || u.number, 30), narration: `TReDS ${PLATFORMS[p.platform].name} ${u.number}${u.platform_ref ? ' (' + u.platform_ref + ')' : ''}: ${u.party}'s bills financed${fin ? ' by ' + fin : ''}; due to the platform on ${u.due_date.split('-').reverse().join('-')}`,
      lines: [{ ledger_id: u.party_ledger_id, dr: u.amount, bills }, { ledger_id: L.payable, cr: u.amount }] });
    await db.query(`update trd_unit set status = 'financed', financed_on = $2, financier = $3, rate = $4, voucher_id = $5, updated_at = now() where id = $1`, [u.id, date, fin, rate, v.id]);
    return { voucher: v.number }; }));

  /** Buy: pay the platform on the due date (from the designated account). Sell: the buyer paid the financier; nothing to post. */
  app.post('/api/trd/units/:id/settle', h(async (req) => { edit(req); const c = companyOf(req); const u = await unitOf(c, req.params.id); const b = req.body || {};
    if (u.status !== 'financed') throw new Bad('Only a financed unit settles', 409); const date = isDate(b.date) ? b.date : todayIst();
    if (u.side === 'sell') { await db.query(`update trd_unit set status = 'settled', settled_on = $2, updated_at = now() where id = $1`, [u.id, date]); return { ok: true }; }
    const p = await platformOf(c, u.platform_id); const L = await ledgers(c);
    const bank = b.bank_ledger_id ? await B.bank(c, b.bank_ledger_id) : p.bank_ledger_id; if (!bank) throw new Bad('Choose the bank to pay from (or set it on the platform)');
    const ch = b.charges ? r2(+b.charges) : 0; const gst = ch ? r2(ch * L.gstPct / 100) : 0;
    const v = await B.payment(req, { date, from: bank, ref: str(u.platform_ref || u.number, 30), narration: `TReDS ${PLATFORMS[p.platform].name} ${u.number}: paid on due date for ${u.party}${date > u.due_date ? ` (${daysBetween(u.due_date, date)} days late)` : ''}`,
      lines: [{ ledger_id: L.payable, amount: u.amount }, { ledger_id: L.charges, amount: ch }, { ledger_id: L.gst, amount: gst }] });
    await db.query(`update trd_unit set status = 'settled', settled_on = $2, paid_voucher_id = $3, charges = $4, charges_gst = $5, updated_at = now() where id = $1`, [u.id, date, v.id, ch, gst]);
    return { voucher: v.number, late_days: Math.max(0, daysBetween(u.due_date, date)) }; }));
  app.delete('/api/trd/units/:id', h(async (req) => { edit(req); const c = companyOf(req); const u = await unitOf(c, req.params.id);
    if (u.status !== 'draft') throw new Bad('Only a draft can be deleted; cancel the others', 409); await db.query(`delete from trd_unit where id = $1`, [u.id]); return { ok: true }; }));

  app.put('/api/trd/settings', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const opt = async (id: unknown) => { if (!id) return null; const r = (await db.query(`select id from ledger where id = $1 and company_id = $2`, [uuid(id), c])).rows[0]; if (!r) throw new Bad('Choose a ledger of this company'); return r.id; };
    const g = b.gst_on_fee == null || b.gst_on_fee === '' ? 18 : +b.gst_on_fee; if (!(g >= 0 && g <= 28)) throw new Bad('GST on charges: 0 to 28%');
    const m = b.mandate_turnover == null || b.mandate_turnover === '' ? 2500000000 : +b.mandate_turnover; if (!(m > 0)) throw new Bad('Give the turnover limit in rupees');
    await db.query(`insert into trd_setting (company_id, discount_ledger_id, charges_ledger_id, gst_ledger_id, payable_ledger_id, gst_on_fee, mandate_turnover, updated_at) values ($1,$2,$3,$4,$5,$6,$7,now())
      on conflict (company_id) do update set discount_ledger_id = excluded.discount_ledger_id, charges_ledger_id = excluded.charges_ledger_id, gst_ledger_id = excluded.gst_ledger_id, payable_ledger_id = excluded.payable_ledger_id,
        gst_on_fee = excluded.gst_on_fee, mandate_turnover = excluded.mandate_turnover, updated_at = now()`, [c, await opt(b.discount_ledger_id), await opt(b.charges_ledger_id), await opt(b.gst_ledger_id), await opt(b.payable_ledger_id), g, m]);
    return { ok: true }; }));
}

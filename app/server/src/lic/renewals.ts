// LIC-04 Renewal workflow and LIC-05 fees to books. A renewal (or amendment, or first application) moves through
// documents ready -> applied (with the acknowledgement number) -> inspection -> approved (new number and validity; the old
// period goes into the history) or rejected. The fee and late fee are posted once as a payment voucher, to the fees ledger
// or, for a fee covering more than a year, to Prepaid Licence Fees and spread over the validity by monthly journals.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, numbered, typeOf } from './common.ts';
import { isDate, r2, spreadTo, validTo, addDays, daysBetween } from './core.ts';

export function registerLicRenewals(app: FastifyInstance, db: pg.Pool, licence: (c: string, id: unknown) => Promise<any>) {
  const B = books(app, db);
  const renewal = async (c: string, id: unknown) => { const r = id ? (await db.query(`select r.*, to_char(r.applied_on,'YYYY-MM-DD') applied, to_char(r.paid_on,'YYYY-MM-DD') paid, to_char(r.inspection_on,'YYYY-MM-DD') insp, (select v.status from voucher v where v.id = r.voucher_id) v_status, l.title, l.type_code, l.valid_to l_valid_to, to_char(l.valid_to,'YYYY-MM-DD') l_to, l.number l_number, to_char(l.valid_from,'YYYY-MM-DD') l_from, l.status l_status
      from lic_renewal r join lic_licence l on l.id = r.licence_id where r.id = $1 and r.company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null; if (!r) throw new Bad('No renewal like that', 404); return r; };
  const list = async (c: string, status?: string) => (await db.query(`select r.id, r.number, r.kind, r.status, r.licence_id, l.title, l.type_code, l.site, l.number licence_no, to_char(l.valid_to,'YYYY-MM-DD') valid_to,
      r.docs_done, to_char(r.applied_on,'YYYY-MM-DD') applied_on, r.app_ref, to_char(r.inspection_on,'YYYY-MM-DD') inspection_on, to_char(r.approved_on,'YYYY-MM-DD') approved_on,
      r.new_number, to_char(r.new_from,'YYYY-MM-DD') new_from, to_char(r.new_to,'YYYY-MM-DD') new_to, r.fee::float fee, r.late_fee::float late_fee, to_char(r.paid_on,'YYYY-MM-DD') paid_on, r.paid_from_ledger_id,
      r.prepaid, r.amortised::float amortised, r.voucher_id, v.number voucher, v.status voucher_status, r.note, (select count(*)::int from lic_file f where f.renewal_id = r.id) files
    from lic_renewal r join lic_licence l on l.id = r.licence_id left join voucher v on v.id = r.voucher_id where r.company_id = $1 ${status === 'open' ? `and r.status in ('open','applied')` : status ? 'and r.status = $2' : ''}
    order by r.status in ('open','applied') desc, l.valid_to nulls last, r.created_at desc limit 500`, status && status !== 'open' ? [c, status] : [c])).rows;

  app.get('/api/lic/renewals', h(async (req) => list(companyOf(req), (req.query as any)?.status)));
  app.get('/api/lic/renewals/:id', h(async (req) => { const c = companyOf(req); const r = await renewal(c, req.params.id); const t = await typeOf(db, c, r.type_code).catch(() => null);
    return { ...(await list(c)).find(x => x.id === r.id), docs_needed: t?.docs ?? [], validity_months: t?.validity_months ?? null }; }));
  app.post('/api/lic/renewals', h(async (req) => { edit(req); const c = companyOf(req); const b: any = req.body || {}; const l = await licence(c, b.licence_id);
    if (['surrendered', 'cancelled'].includes(l.status)) throw new Bad('This licence is closed');
    const kind = ['renewal', 'amendment', 'new'].includes(b.kind) ? b.kind : l.status === 'applied' ? 'new' : 'renewal';
    if (kind === 'renewal' && !l.valid_to) throw new Bad('This licence has no expiry: use an amendment for changes');
    const r = await numbered(db, c, 'lic_renewal', 'LR/', async n => (await db.query(`insert into lic_renewal (company_id, licence_id, number, kind, note, created_by) values ($1,$2,$3,$4,$5,$6) returning id, number`,
      [c, l.id, n, kind, str(b.note, 1000) || null, req.user?.id ?? null]).catch(e => { if (e.constraint === 'lic_renewal_one_open') throw new Bad('A renewal is already open for this licence', 409); throw e; })).rows[0]);
    await audit(db, req, 'lic_renewal', r.id, 'insert', null, { licence: l.title, kind }); return r; }));
  app.put('/api/lic/renewals/:id', h(async (req) => { edit(req); const c = companyOf(req); const r = await renewal(c, req.params.id); const b: any = req.body || {};
    const closed = !['open', 'applied'].includes(r.status), FEEK = ['fee', 'late_fee', 'paid_on', 'paid_from_ledger_id', 'prepaid'];
    const changed: Record<string, (v: any) => boolean> = { fee: v => r2(+v || 0) !== Number(r.fee), late_fee: v => r2(+v || 0) !== Number(r.late_fee), paid_on: v => (v || null) !== r.paid,
      paid_from_ledger_id: v => (v || null) !== r.paid_from_ledger_id, prepaid: v => !!v !== r.prepaid, applied_on: v => (v || null) !== r.applied, app_ref: v => (str(v, 80) || null) !== r.app_ref,
      inspection_on: v => (v || null) !== r.insp, docs_done: v => JSON.stringify(v ?? []) !== JSON.stringify(r.docs_done) };
    const moved = Object.keys(b).filter(k => changed[k]?.(b[k]));
    if (closed && moved.some(k => !FEEK.includes(k))) throw new Bad('This renewal is closed: only its fee can still be entered');
    if (r.status === 'cancelled' && moved.length) throw new Bad('This renewal is cancelled');
    if (r.voucher_id && r.v_status !== 'cancelled' && moved.some(k => FEEK.includes(k))) throw new Bad('The fee is in the books: cancel that voucher to change it');
    for (const k of ['applied_on', 'inspection_on', 'paid_on']) if (b[k] && (!isDate(b[k]) || b[k] > todayIst())) throw new Bad('A date is not right (not in the future)');
    const money = (v: any, cur: number) => { if (v === undefined) return cur; const x = v === '' || v == null ? 0 : Number(v); if (!(x >= 0) || !Number.isFinite(x)) throw new Bad('Fees are 0 or more'); return r2(x); };
    const fee = money(b.fee, Number(r.fee)), late = money(b.late_fee, Number(r.late_fee));
    const from = b.paid_from_ledger_id === undefined ? r.paid_from_ledger_id : b.paid_from_ledger_id ? await B.moneyLedger(c, b.paid_from_ledger_id) : null;
    const applied = b.applied_on === undefined ? r.applied : b.applied_on || null;
    const status = ['open', 'applied'].includes(r.status) ? (applied ? 'applied' : 'open') : r.status;
    const docs = Array.isArray(b.docs_done) ? b.docs_done.map((x: any) => str(x, 160)).filter(Boolean).slice(0, 40) : r.docs_done;
    await db.query(`update lic_renewal set docs_done=$2, applied_on=$3, app_ref=$4, inspection_on=$5, fee=$6, late_fee=$7, paid_on=$8, paid_from_ledger_id=$9, prepaid=$10, note=$11, status=$12 where id = $1`,
      [r.id, docs, applied, b.app_ref === undefined ? r.app_ref : str(b.app_ref, 80) || null, b.inspection_on === undefined ? r.insp : b.inspection_on || null, fee, late,
        b.paid_on === undefined ? r.paid : b.paid_on || null, from, b.prepaid === undefined ? r.prepaid : !!b.prepaid, b.note === undefined ? r.note : str(b.note, 1000) || null, status]);
    await audit(db, req, 'lic_renewal', r.id, 'update', { status: r.status, fee: Number(r.fee) }, { status, fee, applied_on: applied }); return { ok: true, status }; }));
  app.post('/api/lic/renewals/:id/approve', h(async (req) => { edit(req); const c = companyOf(req); const r = await renewal(c, req.params.id); const b: any = req.body || {};
    if (!['open', 'applied'].includes(r.status)) throw new Bad('This renewal is closed');
    if (!r.applied && r.kind !== 'amendment') throw new Bad('Enter the date it was applied first');
    const on = isDate(b.approved_on) ? b.approved_on : todayIst(); if (on > todayIst()) throw new Bad('The approval date cannot be in the future');
    const t = await typeOf(db, c, r.type_code).catch(() => null);
    // New period: given, else from the day after the old expiry (or the approval day) for the type's usual validity.
    let nf = b.new_from || null, nt = b.new_to || null; if (nf && !isDate(nf) || nt && !isDate(nt)) throw new Bad('A date is not right');
    if (r.kind !== 'amendment') { if (!nf) nf = r.l_to && r.l_to >= addDays(on, -400) ? addDays(r.l_to, 1) : on; if (!nt && t?.validity_months) nt = validTo(nf, t.validity_months);
      if (!nt && t?.validity_months) throw new Bad('Give the new valid-to date'); if (nt && nt < nf) throw new Bad('New valid-to is before valid-from'); if (nt && r.l_to && nt <= r.l_to) throw new Bad('The new validity must end after the old one'); }
    const num = str(b.new_number, 80) || r.l_number;
    const cl = await db.connect();
    try { await cl.query('begin');
      if (r.kind !== 'amendment' && r.l_status !== 'applied') await cl.query(`insert into lic_period (licence_id, number, valid_from, valid_to, renewal_id) values ($1,$2,$3,$4,$5)`, [r.licence_id, r.l_number, r.l_from, r.l_to, r.id]);
      await cl.query(`update lic_renewal set status = 'approved', approved_on = $2, new_number = $3, new_from = $4, new_to = $5 where id = $1`, [r.id, on, num, nf, nt]);
      if (r.kind === 'amendment') await cl.query(`update lic_licence set number = coalesce($2, number), updated_at = now() where id = $1`, [r.licence_id, num]);
      else await cl.query(`update lic_licence set number = $2, valid_from = $3, valid_to = $4, issued_on = $5, status = 'active', updated_at = now() where id = $1`, [r.licence_id, num, nf, nt, on]);
      await cl.query('commit'); } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    await audit(db, req, 'lic_renewal', r.id, 'approve', { valid_to: r.l_to }, { valid_to: nt, number: num }); return { ok: true, valid_from: nf, valid_to: nt }; }));
  for (const act of ['reject', 'cancel'] as const)
    app.post(`/api/lic/renewals/:id/${act}`, h(async (req) => { edit(req); const c = companyOf(req); const r = await renewal(c, req.params.id);
      if (!['open', 'applied'].includes(r.status)) throw new Bad('This renewal is closed'); if (act === 'reject' && !r.applied) throw new Bad('Only an application that was made can be rejected');
      await db.query(`update lic_renewal set status = $2, note = coalesce(note || E'\\n', '') || $3 where id = $1`, [r.id, act === 'reject' ? 'rejected' : 'cancelled', `${act === 'reject' ? 'Rejected' : 'Cancelled'} ${todayIst()}${str(req.body?.reason) ? ': ' + str(req.body.reason, 300) : ''}`]);
      await audit(db, req, 'lic_renewal', r.id, act === 'cancel' ? 'cancel' : 'update', { status: r.status }, { status: act === 'reject' ? 'rejected' : 'cancelled' }); return { ok: true }; }));

  // ---------- LIC-05 fees to books ----------
  app.post('/api/lic/renewals/:id/post', h(async (req) => { edit(req); const c = companyOf(req); const r = await renewal(c, req.params.id);
    if (r.voucher_id && r.v_status !== 'cancelled') throw new Bad('The fee is already in the books'); if (r.status === 'cancelled') throw new Bad('This renewal is cancelled');
    const fee = Number(r.fee), late = Number(r.late_fee); if (!(fee + late > 0)) throw new Bad('Enter the fee first');
    if (!r.paid) throw new Bad('Enter the date the fee was paid'); if (!r.paid_from_ledger_id) throw new Bad('Choose the cash or bank account it was paid from');
    const from = await B.moneyLedger(c, r.paid_from_ledger_id);
    const lines: { ledger_id: string; amount: number; narration?: string }[] = [];
    if (fee > 0) lines.push({ ledger_id: r.prepaid ? await B.prepaidLedger(c) : await B.feeLedger(c), amount: fee, narration: `${r.title} ${r.kind} fee` });
    if (late > 0) lines.push({ ledger_id: await B.penaltyLedger(c), amount: late, narration: `${r.title} late fee` });
    const v = await B.pay(req, c, { date: r.paid, narration: `${r.title}: ${r.kind} ${r.number}${r.app_ref ? ' (' + r.app_ref + ')' : ''}`, from, lines });
    await db.query(`update lic_renewal set voucher_id = $2 where id = $1`, [r.id, v.id]);
    await audit(db, req, 'lic_renewal', r.id, 'post', null, { voucher: v.number, fee, late }); return v; }));

  /** Prepaid fees: what should be expense by `upto` and what has been moved so far. */
  const prepaid = async (c: string, upto: string) => (await db.query(`select r.id, r.number, l.title, r.fee::float fee, r.amortised::float amortised, to_char(coalesce(r.new_from, r.paid_on),'YYYY-MM-DD') from_d,
      to_char(coalesce(r.new_to, l.valid_to),'YYYY-MM-DD') to_d from lic_renewal r join lic_licence l on l.id = r.licence_id join voucher v on v.id = r.voucher_id and v.status = 'posted'
    where r.company_id = $1 and r.prepaid and r.fee > r.amortised order by l.title`, [c])).rows
    .map((x: any) => { const due = x.to_d && x.from_d ? spreadTo(x.fee, x.from_d, x.to_d, upto) : x.fee; return { ...x, should_be: due, to_move: r2(Math.max(0, due - x.amortised)), months: x.to_d ? Math.round(daysBetween(x.from_d, x.to_d) / 30.4) : null }; });
  app.get('/api/lic/prepaid', h(async (req) => { const q: any = req.query || {}; return prepaid(companyOf(req), isDate(q.upto) ? q.upto : todayIst()); }));
  app.post('/api/lic/prepaid/post', h(async (req) => { edit(req); const c = companyOf(req); const upto = isDate(req.body?.upto) ? req.body.upto : todayIst(); if (upto > todayIst()) throw new Bad('Spread up to today at most');
    const rows = (await prepaid(c, upto)).filter(x => x.to_move > 0); if (!rows.length) throw new Bad('Nothing to move to expense up to that date');
    const total = r2(rows.reduce((s, x) => s + x.to_move, 0));
    const v = await B.journal(req, c, { date: upto, narration: `Licence fees used up to ${upto}: ${rows.map(x => x.title).join(', ').slice(0, 150)}`, dr: await B.feeLedger(c), cr: await B.prepaidLedger(c), amount: total });
    for (const x of rows) await db.query(`update lic_renewal set amortised = amortised + $2 where id = $1`, [x.id, x.to_move]);
    await audit(db, req, 'lic_renewal', c, 'post', null, { voucher: v.number, total }); return { ...v, amount: total }; }));
}

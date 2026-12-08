// CPT-05 Documents, TDS certificates and balance confirmations.
// Form 16A: a customer who deducted TDS on our bills uploads the certificate (quarter, certificate number, TAN, section, TDS) and
// says which bills it is on. Staff check it against Form 26AS / AIS and book it (CPF1): Dr TDS Receivable, Cr the customer
// against those bills (what a bill no longer owes goes on account), so the bill no longer shows short by the TDS.
// Balance confirmations: staff ask customers to confirm their balance as on a date (year-end audit); the customer confirms or
// gives their figure and the reason. Documents: staff share files (price list, agreement) with one customer or all; customers
// upload theirs (purchase order, GST certificate). Files: PDF or picture, up to 5 MB, type checked from the bytes.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { fileOf } from '../routes/vendors.ts';
import { cpOf, cpLog, cpSettings, isDate, isUuid, nextNo, r2 } from './core.ts';
import { cpBooks } from './books.ts';

const TAN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
const FY = /^20\d\d-\d\d$/;
export const DOC_KINDS: Record<string, string> = { price_list: 'Price list', agreement: 'Agreement', po: 'Purchase order', gst: 'GST certificate', pan: 'PAN card', catalogue: 'Catalogue', other: 'Other' };

export function registerCpDocs(app: FastifyInstance, db: pg.Pool) {
  const B = cpBooks(app, db);

  // ---------- Form 16A ----------
  const tdsRows = async (c: string, ledger: string | null, id?: string) => (await db.query(`select t.id, t.number, t.ledger_id, l.name customer, t.fy, t.quarter, t.cert_no, t.tan, t.section, t.amount_paid::float amount_paid, t.tds::float tds, t.bills, t.file_name,
      t.status, t.reason, vv.number voucher, to_char(t.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') sent_on, p.name person
    from cp_tds t join ledger l on l.id = t.ledger_id left join voucher vv on vv.id = t.voucher_id left join cp_login p on p.id = t.login_id
    where t.company_id = $1 and ($2::uuid is null or t.ledger_id = $2) and ($3::uuid is null or t.id = $3) order by (t.status = 'new') desc, t.created_at desc limit 300`, [c, ledger, id ?? null])).rows;
  app.get('/api/cp/tds', h(async (req) => { const v = await cpOf(req); return tdsRows(v.company_id, v.ledger_id); }));
  app.post('/api/cp/tds', h(async (req) => { const v = await cpOf(req); const s = await cpSettings(db, v.company_id); if (!s.allow_tds) throw new Bad('Please e-mail your TDS certificates to us', 404);
    const b: any = req.body || {};
    const fy = str(b.fy, 7); if (!FY.test(fy) || +fy.slice(5) !== (+fy.slice(2, 4) + 1) % 100) throw new Bad('Choose the financial year, like 2026-27');
    const quarter = ['Q1', 'Q2', 'Q3', 'Q4'].includes(b.quarter) ? b.quarter : null; if (!quarter) throw new Bad('Choose the quarter');
    const cert = str(b.cert_no, 20).toUpperCase().replace(/\s/g, ''); if (!/^[A-Z0-9]{6,20}$/.test(cert)) throw new Bad('Enter the certificate number as printed on Form 16A');
    const tan = str(b.tan, 10).toUpperCase(); if (tan && !TAN.test(tan)) throw new Bad('The TAN looks wrong (like PNES12345A)');
    const tds = r2(Number(b.tds)); if (!(tds > 0)) throw new Bad('Enter the TDS amount in the certificate');
    const paid = r2(Number(b.amount_paid || 0)); if (paid < 0 || (paid > 0 && tds > paid)) throw new Bad('TDS cannot be more than the amount paid');
    const open = new Map((await B.pending(v.ledger_id)).map(x => [x.bill_name, r2(x.pending)]));
    const bills: { bill: string; tds: number }[] = []; for (const x of Array.isArray(b.bills) ? b.bills : []) { const n = str(x?.bill, 60), a = r2(Number(x?.tds)); if (!n || !(a > 0)) continue;
      if (!open.has(n)) throw new Bad(`${n} is not open with us`); if (a > (open.get(n) as number) + 0.004) throw new Bad(`${n}: only ₹${(open.get(n) as number).toFixed(2)} is open`); bills.push({ bill: n, tds: a }); }
    if (bills.reduce((a, x) => a + x.tds, 0) > tds + 0.004) throw new Bad('The TDS put on bills is more than the certificate');
    const f = fileOf(b);
    for (let k = 0; k < 5; k++) { const number = await nextNo(db, v.company_id, 'cp_tds', 'TDC');
      try { const r = (await db.query(`insert into cp_tds (company_id, ledger_id, login_id, number, fy, quarter, cert_no, tan, section, amount_paid, tds, bills, file_name, file_mime, file) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
        [v.company_id, v.ledger_id, v.login_id, number, fy, quarter, cert, tan || null, str(b.section, 10) || null, paid, tds, JSON.stringify(bills), f.name, f.mime, f.buf])).rows[0];
        await cpLog(v, 'form16a', `${number} ${fy} ${quarter} ₹${tds.toFixed(2)}`); return { id: r.id, number, message: `Thank you. ${number} is with us for checking.` }; }
      catch (e: any) { if (e.code === '23505' && String(e.constraint || '').includes('cert_no')) throw new Bad('This certificate number is already with us', 409); if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number it', 409); }));
  app.get('/api/cportal/tds', h(async (req) => tdsRows(companyOf(req), isUuid(req.query?.ledger) ? req.query.ledger : null)));
  app.get('/api/cportal/tds/:id/file', h(async (req) => { const c = companyOf(req); const r = isUuid(req.params.id) ? (await db.query(`select file_name, file_mime, file from cp_tds where id = $1 and company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!r?.file) throw new Bad('No file', 404); return { name: r.file_name, mime: r.file_mime, file: Buffer.from(r.file).toString('base64') }; }));
  app.post('/api/cportal/tds/:id/:act', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const t = isUuid(req.params.id) ? (await db.query(`select t.*, l.name customer from cp_tds t join ledger l on l.id = t.ledger_id where t.id = $1 and t.company_id = $2`, [req.params.id, c])).rows[0] : null;
    if (!t) throw new Bad('Not found', 404); if (t.status !== 'new') throw new Bad(`Already ${t.status}`, 409);
    if (req.params.act === 'reject') { const why = str(req.body?.reason, 200); if (!why) throw new Bad('Say why (for example, not in Form 26AS)');
      await db.query(`update cp_tds set status = 'rejected', reason = $2, checked_by = $3 where id = $1`, [t.id, why, req.user.id]); await audit(db, req, 'cp_tds', t.id, 'cancel', null, { reason: why }); return { ok: true }; }
    if (req.params.act !== 'book') throw new Bad('Unknown action', 404);
    const date = isDate(req.body?.date) ? req.body.date : todayIst();
    const open = new Map((await B.pending(t.ledger_id)).map(x => [x.bill_name, r2(x.pending)]));
    let rest = r2(+t.tds); const bills: { bill: string; amount: number }[] = [];
    for (const x of t.bills as any[]) { const a = r2(Math.min(+x.tds, open.get(x.bill) ?? 0, rest)); if (a > 0) { bills.push({ bill: x.bill, amount: a }); rest = r2(rest - a); } }
    const j = await B.tdsJournal(B.asReq(req), { date, c, party: t.ledger_id, bills, on_account: rest, narration: `TDS by ${t.customer}: Form 16A ${t.cert_no}, ${t.fy} ${t.quarter}${t.section ? ', section ' + t.section : ''} (${t.number})` });
    await db.query(`update cp_tds set status = 'booked', voucher_id = $2, checked_by = $3 where id = $1`, [t.id, j.id, req.user.id]);
    await audit(db, req, 'cp_tds', t.id, 'post', { status: 'new' }, { voucher: j.number }); return { voucher: j.number }; }));

  // ---------- balance confirmations ----------
  const confRows = async (c: string, ledger: string | null) => (await db.query(`select k.id, k.ledger_id, l.name customer, to_char(k.as_on,'YYYY-MM-DD') as_on, k.our_balance::float our_balance, k.status, k.their_balance::float their_balance, k.note,
      to_char(k.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') sent_on, to_char(k.answered_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') answered_at, p.name person
    from cp_confirm k join ledger l on l.id = k.ledger_id left join cp_login p on p.id = k.login_id where k.company_id = $1 and ($2::uuid is null or k.ledger_id = $2) order by k.created_at desc limit 500`, [c, ledger])).rows;
  app.get('/api/cp/confirmations', h(async (req) => { const v = await cpOf(req); return confRows(v.company_id, v.ledger_id); }));
  app.post('/api/cp/confirmations/:id', h(async (req) => { const v = await cpOf(req); const b: any = req.body || {};
    const k = isUuid(req.params.id) ? (await db.query(`select * from cp_confirm where id = $1 and company_id = $2 and ledger_id = $3`, [req.params.id, v.company_id, v.ledger_id])).rows[0] : null; if (!k) throw new Bad('Not found', 404);
    if (k.status !== 'sent') throw new Bad('Already answered', 409);
    if (b.agree === true) await db.query(`update cp_confirm set status = 'confirmed', login_id = $2, answered_at = now() where id = $1`, [k.id, v.login_id]);
    else { const theirs = Number(b.their_balance); if (b.their_balance === '' || b.their_balance == null || !Number.isFinite(theirs)) throw new Bad('Enter the balance in your books'); const note = str(b.note, 500); if (!note) throw new Bad('Tell us what makes the difference');
      await db.query(`update cp_confirm set status = 'disputed', their_balance = $2, note = $3, login_id = $4, answered_at = now() where id = $1`, [k.id, r2(theirs), note, v.login_id]); }
    await cpLog(v, b.agree === true ? 'balance_confirmed' : 'balance_disputed', String(k.as_on)); return { ok: true }; }));
  app.get('/api/cportal/confirmations', h(async (req) => confRows(companyOf(req), isUuid(req.query?.ledger) ? req.query.ledger : null)));
  app.post('/api/cportal/confirmations', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const asOn = isDate(b.as_on) ? b.as_on : null; if (!asOn || asOn > todayIst()) throw new Bad('Choose the date the balance is as on (not in the future)');
    const ids: string[] = b.all ? (await db.query(`select distinct ledger_id from cp_login where company_id = $1 and status = 'active'`, [c])).rows.map((r: any) => r.ledger_id)
      : (Array.isArray(b.ledger_ids) ? b.ledger_ids : []).filter(isUuid);
    if (!ids.length) throw new Bad('Choose the customers (only customers with a portal sign-in can answer)');
    let n = 0;
    for (const id of ids) { const ok = (await db.query(`select 1 from cp_login where company_id = $1 and ledger_id = $2 and status = 'active'`, [c, id])).rowCount; if (!ok) continue;
      if ((await db.query(`select 1 from cp_confirm where company_id = $1 and ledger_id = $2 and as_on = $3 and status = 'sent'`, [c, id, asOn])).rowCount) continue;
      await db.query(`insert into cp_confirm (company_id, ledger_id, as_on, our_balance, sent_by) values ($1,$2,$3,$4,$5)`, [c, id, asOn, await B.balance(id, asOn), req.user.id]); n++; }
    if (!n) throw new Bad('Nothing sent: these customers have no portal sign-in, or a request for that date is already open');
    await audit(db, req, 'cp_confirm', c, 'insert', null, { as_on: asOn, sent: n }); return { sent: n }; }));
  app.post('/api/cportal/confirmations/:id/withdraw', h(async (req) => { mustEdit(req); const c = companyOf(req);
    const r = await db.query(`update cp_confirm set status = 'withdrawn' where id = $1 and company_id = $2 and status = 'sent'`, [isUuid(req.params.id) ? req.params.id : null, c]); if (!r.rowCount) throw new Bad('Nothing to withdraw', 409); return { ok: true }; }));

  // ---------- documents ----------
  const docRows = async (c: string, ledger: string | null, staff: boolean) => (await db.query(`select d.id, d.ledger_id, l.name customer, d.direction, d.title, d.kind, d.file_name, d.seen, to_char(d.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') added_on, coalesce(p.name, u.name) by_name
    from cp_doc d left join ledger l on l.id = d.ledger_id left join cp_login p on p.id = d.login_id left join app_user u on u.id = d.user_id
    where d.company_id = $1 and ($3 or d.ledger_id = $2 or (d.ledger_id is null and d.direction = 'to_customer')) order by d.created_at desc limit 300`, [c, ledger, staff])).rows.map((r: any) => ({ ...r, kind_name: DOC_KINDS[r.kind] }));
  const fileRow = async (c: string, id: unknown, ledger: string | null) => { const r = isUuid(id) ? (await db.query(`select id, file_name, file_mime, file, ledger_id, direction from cp_doc where id = $1 and company_id = $2`, [id, c])).rows[0] : null;
    if (!r || (ledger && r.ledger_id !== ledger && !(r.ledger_id == null && r.direction === 'to_customer'))) throw new Bad('No such document', 404); return r; };
  app.get('/api/cp/docs', h(async (req) => { const v = await cpOf(req); return docRows(v.company_id, v.ledger_id, false); }));
  app.get('/api/cp/docs/:id/file', h(async (req) => { const v = await cpOf(req); const r = await fileRow(v.company_id, req.params.id, v.ledger_id); await cpLog(v, 'doc', r.file_name);
    return { name: r.file_name, mime: r.file_mime, file: Buffer.from(r.file).toString('base64') }; }));
  app.post('/api/cp/docs', h(async (req) => { const v = await cpOf(req); const b: any = req.body || {}; const title = str(b.title, 120); if (!title) throw new Bad('Give the document a title');
    if ((await db.query(`select count(*)::int n from cp_doc where ledger_id = $1 and direction = 'from_customer' and created_at > now() - interval '1 day'`, [v.ledger_id])).rows[0].n >= 20) throw new Bad('Up to 20 uploads a day', 429);
    const f = fileOf(b); const r = (await db.query(`insert into cp_doc (company_id, ledger_id, direction, title, kind, file_name, file_mime, file, login_id) values ($1,$2,'from_customer',$3,$4,$5,$6,$7,$8) returning id`,
      [v.company_id, v.ledger_id, title, DOC_KINDS[b.kind] ? b.kind : 'other', f.name, f.mime, f.buf, v.login_id])).rows[0];
    await cpLog(v, 'upload', title); return { id: r.id, message: 'Thank you, it is with us.' }; }));
  app.get('/api/cportal/docs', h(async (req) => docRows(companyOf(req), null, true)));
  app.get('/api/cportal/docs/:id/file', h(async (req) => { const c = companyOf(req); const r = await fileRow(c, req.params.id, null); await db.query(`update cp_doc set seen = true where id = $1 and direction = 'from_customer'`, [r.id]);
    return { name: r.file_name, mime: r.file_mime, file: Buffer.from(r.file).toString('base64') }; }));
  app.post('/api/cportal/docs', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const title = str(b.title, 120); if (!title) throw new Bad('Give the document a title');
    let ledger: string | null = null; if (b.ledger_id) { const l = isUuid(b.ledger_id) ? (await db.query(`select id from ledger where id = $1 and company_id = $2`, [b.ledger_id, c])).rows[0] : null; if (!l) throw new Bad('Choose the customer'); ledger = l.id; }
    const f = fileOf(b); const r = (await db.query(`insert into cp_doc (company_id, ledger_id, direction, title, kind, file_name, file_mime, file, user_id, seen) values ($1,$2,'to_customer',$3,$4,$5,$6,$7,$8,true) returning id`,
      [c, ledger, title, DOC_KINDS[b.kind] ? b.kind : 'other', f.name, f.mime, f.buf, req.user.id])).rows[0];
    await audit(db, req, 'cp_doc', r.id, 'insert', null, { title, ledger }); return { id: r.id }; }));
  app.delete('/api/cportal/docs/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = await db.query(`delete from cp_doc where id = $1 and company_id = $2 and direction = 'to_customer'`, [isUuid(req.params.id) ? req.params.id : null, c]); if (!r.rowCount) throw new Bad('Only documents you shared can be removed', 404);
    await audit(db, req, 'cp_doc', req.params.id, 'delete', null, null); return { ok: true }; }));
}

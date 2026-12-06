// Banking: bank reconciliation (BRS), statement import with auto-matching, cheque register.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, str, num, h } from './common.ts';
import { inWords } from '../lib/words.ts';

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;
const today = () => new Date().toLocaleDateString('en-CA');

export function registerBank(app: FastifyInstance, db: pg.Pool) {
  /** The ledger must be a bank (or bank OD) ledger of this company. */
  const bankLedger = async (c: string, id: string) => {
    const l = (await db.query(`
      with recursive up(id, code, parent_id) as (select g.id, g.code, g.parent_id from ledger l join account_group g on g.id = l.group_id where l.id = $1
        union all select p.id, p.code, p.parent_id from up join account_group p on p.id = up.parent_id)
      select l.id, l.name, l.opening_balance::float ob, l.bank from ledger l where l.id = $1 and l.company_id = $2 and exists (select 1 from up where code in ('bank','bod'))`, [id, c])).rows[0];
    if (!l) throw new Bad('Choose a bank ledger', 404);
    return l;
  };

  app.get('/api/bank/ledgers', h(async (req) => (await db.query(`
    with recursive g(id) as (select id from account_group where company_id = $1 and code in ('bank','bod') union all select a.id from account_group a join g on a.parent_id = g.id)
    select l.id, l.name, l.bank from ledger l where l.company_id = $1 and l.group_id in (select id from g) and l.is_active order by l.name`, [companyOf(req)])).rows));

  // ---------- Reconciliation ----------
  app.get('/api/bank/:id/reco', h(async (req) => {
    const c = companyOf(req); const L = await bankLedger(c, req.params.id);
    const asOn = isDate(req.query?.to) ? req.query.to : today();
    const showAll = req.query?.all === '1';
    const books = +(await db.query(`select $3::numeric + coalesce(sum(dr - cr), 0) b from book_line where company_id = $1 and ledger_id = $2 and date <= $4 and (reverse_on is null or reverse_on > $4)`, [c, L.id, L.ob, asOn])).rows[0].b;
    const lines = (await db.query(`
      select vl.id, v.id voucher_id, to_char(v.date,'YYYY-MM-DD') date, v.number, vt.name type, vt.base_type, vl.dr::float dr, vl.cr::float cr, to_char(vl.bank_date,'YYYY-MM-DD') bank_date,
        bi.mode, bi.instrument_no, to_char(bi.instrument_date,'YYYY-MM-DD') instrument_date, v.narration,
        (select string_agg(distinct l2.name, ', ') from voucher_line x join ledger l2 on l2.id = x.ledger_id where x.voucher_id = v.id and x.id <> vl.id) particulars
      from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id left join bank_instrument bi on bi.voucher_line_id = vl.id
      where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date <= $3
        and ($4 or vl.bank_date is null or vl.bank_date > $3)
      order by v.date, v.created_at`, [c, L.id, asOn, showAll])).rows;
    const pending = lines.filter((l: any) => !l.bank_date || l.bank_date > asOn);
    const notCredited = r2(pending.reduce((a: number, l: any) => a + l.dr, 0));   // deposited in books, not yet in bank
    const notPresented = r2(pending.reduce((a: number, l: any) => a + l.cr, 0));  // paid in books, not yet out of bank
    const stmt = (await db.query(`select id, to_char(txn_date,'YYYY-MM-DD') date, description, ref, withdrawal::float withdrawal, deposit::float deposit, balance::float balance
      from bank_statement_line where company_id = $1 and ledger_id = $2 and matched_line_id is null and txn_date <= $3 order by txn_date`, [c, L.id, asOn])).rows;
    const lastBal = (await db.query(`select balance::float b, to_char(txn_date,'YYYY-MM-DD') d from bank_statement_line where company_id = $1 and ledger_id = $2 and txn_date <= $3 and balance is not null
      order by txn_date desc, imported_at desc limit 1`, [c, L.id, asOn])).rows[0];
    const asPerBank = r2(books - notCredited + notPresented);
    // Check against the bank's own closing balance on the statement's last date: books then, less what had not cleared by then,
    // plus bank lines not yet in the books (charges, interest...), must equal the statement balance.
    let statementBalance = null as null | { value: number; date: string; expected: number; difference: number };
    if (lastBal) {
      const D = lastBal.d;
      const x = (await db.query(`
        select (select $3::numeric + coalesce(sum(dr - cr), 0) from book_line where company_id = $1 and ledger_id = $2 and date <= $4 and (reverse_on is null or reverse_on > $4)) books,
          (select coalesce(sum(vl.dr - vl.cr), 0) from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
            where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.affects_books and v.date <= $4 and (vl.bank_date is null or vl.bank_date > $4)) uncleared,
          (select coalesce(sum(deposit - withdrawal), 0) from bank_statement_line where company_id = $1 and ledger_id = $2 and matched_line_id is null and txn_date <= $4) notinbooks`, [c, L.id, L.ob, D])).rows[0];
      const expected = r2(+x.books - +x.uncleared + +x.notinbooks);
      statementBalance = { value: lastBal.b, date: D, expected, difference: r2(expected - lastBal.b) };
    }
    return { ledger: { id: L.id, name: L.name }, asOn, books: r2(books), notCredited, notPresented, asPerBank, statementBalance, lines, unmatchedStatement: stmt };
  }));

  app.put('/api/bank/reco', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const items: any[] = Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 2000) : [];
    let n = 0;
    for (const it of items) {
      const bd = it.bank_date ? String(it.bank_date) : null;
      if (bd && !isDate(bd)) throw new Bad('Invalid bank date');
      const row = (await db.query(`select vl.id, to_char(v.date,'YYYY-MM-DD') date from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.id = $1 and v.company_id = $2`, [it.id, c])).rows[0];
      if (!row) throw new Bad('No such entry', 404);
      if (bd && bd < row.date) throw new Bad(`The bank date ${bd} is before the voucher date ${row.date}`);
      await db.query('update voucher_line set bank_date = $2 where id = $1', [row.id, bd]);
      if (!bd) await db.query('update bank_statement_line set matched_line_id = null where matched_line_id = $1', [row.id]);
      n++;
    }
    return { updated: n };
  }));

  // ---------- Statement import and matching ----------
  app.post('/api/bank/:id/statement', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const L = await bankLedger(c, req.params.id);
    const rows: any[] = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) throw new Bad('No statement lines to import');
    if (rows.length > 5000) throw new Bad('Import at most 5,000 lines at a time');
    let added = 0, skipped = 0;
    const cl = await db.connect();
    try {
      await cl.query('begin');
      for (const [i, r] of rows.entries()) {
        if (!isDate(r.date)) throw new Bad(`Line ${i + 1}: date not understood`);
        const w = num(r.withdrawal), d = num(r.deposit);
        if ((w > 0) === (d > 0) || w < 0 || d < 0) throw new Bad(`Line ${i + 1}: give either a withdrawal or a deposit`);
        const bal = r.balance === '' || r.balance == null ? null : num(r.balance);
        const desc = str(r.description, 300), ref = str(r.ref, 60) || null;
        const fp = [r.date, w, d, bal ?? '', ref ?? '', desc].join('|');
        const x = await cl.query(`insert into bank_statement_line (company_id, ledger_id, txn_date, description, ref, withdrawal, deposit, balance, fingerprint, imported_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (ledger_id, fingerprint) do nothing`, [c, L.id, r.date, desc, ref, w, d, bal, fp, req.user.id]);
        if (x.rowCount) added++; else skipped++;
      }
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    await audit(db, req, 'bank_statement', L.id, 'insert', null, { added, skipped });
    return { added, skipped };
  }));

  /** Match statement lines to book entries: same amount and side; cheque/UTR number or closest date (within 10 days) wins. */
  app.post('/api/bank/:id/auto-match', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const L = await bankLedger(c, req.params.id);
    const stmt = (await db.query(`select id, to_char(txn_date,'YYYY-MM-DD') date, ref, description, withdrawal::float w, deposit::float d from bank_statement_line
      where company_id = $1 and ledger_id = $2 and matched_line_id is null order by txn_date`, [c, L.id])).rows;
    const open = (await db.query(`select vl.id, to_char(v.date,'YYYY-MM-DD') date, vl.dr::float dr, vl.cr::float cr, coalesce(bi.instrument_no,'') no, coalesce(v.ref_no,'') ref
      from voucher_line vl join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id left join bank_instrument bi on bi.voucher_line_id = vl.id
      where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vt.affects_books and vl.bank_date is null`, [c, L.id])).rows;
    const used = new Set<string>(); let matched = 0;
    const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
    for (const s of stmt) {
      const text = ((s.ref || '') + ' ' + s.description).toUpperCase();
      const cands = open.filter((o: any) => !used.has(o.id) && (s.d ? o.dr === s.d : o.cr === s.w) && o.date <= s.date && days(o.date, s.date) <= 10);
      if (!cands.length) continue;
      const byNo = cands.find((o: any) => (o.no && text.includes(String(o.no).toUpperCase())) || (o.ref && o.ref.length >= 4 && text.includes(String(o.ref).toUpperCase())));
      const best = byNo || cands.sort((a: any, b: any) => days(a.date, s.date) - days(b.date, s.date))[0];
      // two equally close entries of the same amount and no number to tell them apart: leave it for a person
      if (!byNo && cands.filter((o: any) => days(o.date, s.date) === days(best.date, s.date)).length > 1) continue;
      used.add(best.id);
      await db.query('update voucher_line set bank_date = $2 where id = $1', [best.id, s.date]);
      await db.query('update bank_statement_line set matched_line_id = $2 where id = $1', [s.id, best.id]);
      matched++;
    }
    return { matched, left: stmt.length - matched };
  }));

  app.post('/api/bank/statement/:sid/match', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const s = (await db.query(`select id, ledger_id, to_char(txn_date,'YYYY-MM-DD') date, withdrawal::float w, deposit::float d from bank_statement_line where id = $1 and company_id = $2`, [req.params.sid, c])).rows[0];
    if (!s) throw new Bad('No such statement line', 404);
    const l = (await db.query(`select vl.id, vl.dr::float dr, vl.cr::float cr, to_char(v.date,'YYYY-MM-DD') date from voucher_line vl join voucher v on v.id = vl.voucher_id where vl.id = $1 and v.company_id = $2 and vl.ledger_id = $3`, [req.body?.line_id, c, s.ledger_id])).rows[0];
    if (!l) throw new Bad('Choose an entry of the same bank ledger');
    if ((s.d && l.dr !== s.d) || (s.w && l.cr !== s.w)) throw new Bad('Amounts differ: the statement line and the entry must be the same amount on the same side');
    if (l.date > s.date) throw new Bad('The entry is dated after the statement line');
    await db.query('update voucher_line set bank_date = $2 where id = $1', [l.id, s.date]);
    await db.query('update bank_statement_line set matched_line_id = $2 where id = $1', [s.id, l.id]);
    return { ok: true };
  }));

  app.delete('/api/bank/statement/:sid', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = await db.query('delete from bank_statement_line where id = $1 and company_id = $2 and matched_line_id is null', [req.params.sid, c]);
    if (!r.rowCount) throw new Bad('Only an unmatched statement line can be removed', 409);
    return { ok: true };
  }));

  // ---------- Cheque register ----------
  app.get('/api/bank/cheques', h(async (req) => {
    const c = companyOf(req);
    return (await db.query(`
      select vl.id, v.id voucher_id, vt.base_type, l.name bank, to_char(v.date,'YYYY-MM-DD') date, v.number, bi.instrument_no cheque_no, to_char(bi.instrument_date,'YYYY-MM-DD') cheque_date,
        coalesce(bi.favouring, p.name) party, (vl.dr + vl.cr)::float amount, case when vl.cr > 0 then 'issued' else 'received' end direction,
        case when v.status = 'cancelled' then 'cancelled' when vl.bank_date is not null then 'cleared' else 'pending' end status, to_char(vl.bank_date,'YYYY-MM-DD') bank_date
      from bank_instrument bi join voucher_line vl on vl.id = bi.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      join ledger l on l.id = vl.ledger_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and bi.mode = 'cheque' and ($2 = '' or vl.ledger_id::text = $2) and v.status <> 'draft'
      order by v.date desc, bi.instrument_no`, [c, str(req.query?.ledger, 40)])).rows;
  }));

  // ---------- Post-dated cheques ----------
  app.get('/api/bank/pdc', h(async (req) => {
    const c = companyOf(req); const t = today();
    const rows = (await db.query(`
      select vl.id, v.id voucher_id, vt.base_type, v.number, to_char(v.date,'YYYY-MM-DD') date, l.name bank, coalesce(bi.favouring, p.name) party, bi.instrument_no cheque_no,
        (vl.dr + vl.cr)::float amount, case when vl.cr > 0 then 'issued' else 'received' end direction, (v.date - $2::date) days
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_line vl on vl.voucher_id = v.id join ledger l on l.id = vl.ledger_id
      left join bank_instrument bi on bi.voucher_line_id = vl.id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and v.status = 'posted' and (v.is_postdated or v.date > $2::date) and v.date >= $2::date
        and vl.ledger_id in (with recursive g(id) as (select id from account_group where company_id = $1 and code in ('bank','bod') union all select a.id from account_group a join g on a.parent_id = g.id)
          select id from ledger where group_id in (select id from g))
      order by v.date`, [c, t])).rows;
    const sum = (f: (r: any) => boolean) => Math.round(rows.filter(f).reduce((a: number, r: any) => a + r.amount, 0) * 100) / 100;
    return { today: t, rows, totals: { issued: sum(r => r.direction === 'issued'), received: sum(r => r.direction === 'received'),
      dueWeekIssued: sum(r => r.direction === 'issued' && r.days <= 7), dueWeekReceived: sum(r => r.direction === 'received' && r.days <= 7) } };
  }));

  // ---------- Cheque printing ----------
  // Positions in millimetres from the top-left of a CTS-2010 cheque (202 × 92 mm). Each bank ledger can keep its own adjustments.
  const DEFAULT_LAYOUT = { width: 202, height: 92, date: { x: 158, y: 8, spacing: 5.0 }, payee: { x: 22, y: 21, w: 150 }, words1: { x: 32, y: 30, w: 140 }, words2: { x: 10, y: 38, w: 130 },
    figures: { x: 160, y: 37 }, acPayee: true, acPayeeAt: { x: 12, y: 10 }, signLabel: '' };
  app.get('/api/bank/:id/cheque-layout', h(async (req) => {
    const c = companyOf(req); const L = await bankLedger(c, req.params.id);
    return { ...DEFAULT_LAYOUT, ...(L.bank?.cheque || {}) };
  }));
  app.put('/api/bank/:id/cheque-layout', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const L = await bankLedger(c, req.params.id);
    const lay = req.body || {}; const clean: any = {};
    for (const k of Object.keys(DEFAULT_LAYOUT) as (keyof typeof DEFAULT_LAYOUT)[]) if (lay[k] !== undefined) clean[k] = lay[k];
    await db.query(`update ledger set bank = coalesce(bank, '{}'::jsonb) || jsonb_build_object('cheque', $2::jsonb) where id = $1`, [L.id, JSON.stringify(clean)]);
    return { ...DEFAULT_LAYOUT, ...clean };
  }));
  app.get('/api/bank/cheque/:lineId', h(async (req) => {
    const c = companyOf(req);
    const r = (await db.query(`select vl.id, vl.ledger_id, vl.cr::float amount, coalesce(bi.instrument_date, v.date) cdate, to_char(coalesce(bi.instrument_date, v.date),'DDMMYYYY') ddmmyyyy,
        coalesce(bi.favouring, p.name, '') payee, bi.instrument_no, bi.mode, v.number, l.name bank
      from voucher_line vl join voucher v on v.id = vl.voucher_id left join bank_instrument bi on bi.voucher_line_id = vl.id left join ledger p on p.id = v.party_ledger_id join ledger l on l.id = vl.ledger_id
      where vl.id = $1 and v.company_id = $2`, [req.params.lineId, c])).rows[0];
    if (!r) throw new Bad('No such entry', 404);
    if (!(r.amount > 0)) throw new Bad('Only a payment from the bank (credit side) can be printed as a cheque');
    const L = await bankLedger(c, r.ledger_id);
    return { ...r, words: inWords(r.amount), figures: r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), layout: { ...DEFAULT_LAYOUT, ...(L.bank?.cheque || {}) } };
  }));
}

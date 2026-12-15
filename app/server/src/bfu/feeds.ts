// BFU-01 bank feed connections and imports (statement files of Indian banks, MT940, CAMT.053), BFU-02 Account Aggregator
// consents and FI data, pushes from a bank or AA provider through an API key, every import kept with its balance check,
// and BFU-06 lines from the feed: posted by hand, by rule or by UPI fit, and learned.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit } from './common.ts';
import { parseAny, parseAA, readNarration, balanceBreaks, isDate, r2, BANKS, type Parsed, type Row } from './core.ts';
import { settings, lines, runRules, runUpi, mark, learnVpa, upiCandidates } from './engine.ts';

const METHODS: Record<string, string> = { file: 'Statement file (CSV, Excel, MT940, CAMT.053)', aa: 'Account Aggregator (RBI AA framework)', api: 'Bank or provider API (push with an API key)', email: 'Statement e-mailed by the bank' };
const AAS = ['OneMoney', 'Finvu', 'CAMS Finserv', 'Anumati (Perfios)', 'NADL', 'Saafe', 'PhonePe AA', 'Protean SurakshAA', 'Yodlee AA', 'Other'];
const money = (v: unknown) => v === '' || v == null ? null : (Number.isFinite(+v!) && +v! >= 0 ? r2(+v!) : (() => { throw new Bad('Give an amount of zero or more'); })());

export function registerBfuFeeds(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const conn = async (c: string, id: unknown) => { const r = (await db.query(`select k.*, l.name bank from bfu_connection k join ledger l on l.id = k.ledger_id where k.id = $1 and k.company_id = $2`, [String(id || ''), c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!r) throw new Bad('No such bank feed', 404); return r; };

  /** Save parsed lines as one sync and run them through matching, rules and UPI. */
  async function take(req: FastifyRequest, c: string, k: any, p: Parsed, source: string, fileName: string | null) {
    if (k.status !== 'active') throw new Bad('This feed is paused: resume it first', 409);
    if (p.rows.length > 5000) throw new Bad('At most 5,000 lines at a time');
    const reads = p.rows.map(r => readNarration(r.description, r.mode, r.ref));
    const chk = balanceBreaks(p.rows, p.opening);
    const cl = await db.connect(); let syncId = ''; let ids: (string | null)[] = [];
    try {
      await cl.query('begin');
      syncId = (await cl.query(`insert into bfu_sync (company_id, connection_id, source, format, file_name, lines, from_date, to_date, opening, closing, balance_ok, breaks, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`, [c, k.id, source, p.format, fileName, p.rows.length, p.rows[0].date, p.rows[p.rows.length - 1].date, p.opening, p.closing, chk.ok, JSON.stringify(chk.breaks.slice(0, 50)), (req as any).user.id])).rows[0].id;
      ids = await B.addLines(cl, c, k.ledger_id, (req as any).user.id, p.rows.map((r, i) => ({ ...r, utr: reads[i].utr })));
      for (const [i, sid] of ids.entries()) if (sid) await cl.query(`insert into bfu_line (statement_line_id, company_id, sync_id, mode, utr, vpa, party_name, txn_id) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [sid, c, syncId, reads[i].mode, reads[i].utr, reads[i].vpa, reads[i].name, p.rows[i].txn_id ?? null]);
      const added = ids.filter(Boolean).length;
      await cl.query(`update bfu_sync set added = $2, duplicates = $3 where id = $1`, [syncId, added, p.rows.length - added]);
      const last = [...p.rows].reverse().find(r => r.balance != null);
      await cl.query(`update bfu_connection set last_sync_at = now(), last_balance = coalesce($2, last_balance), last_balance_on = case when $2::numeric is null then last_balance_on else $3::date end where id = $1`, [k.id, p.closing ?? last?.balance ?? null, p.rows[p.rows.length - 1].date]);
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    // into the books: match first, then rules that post on import, then UPI credits that fit one invoice
    const s = await settings(db, c); let matched = 0, posted = 0; const failed: string[] = [];
    const fresh = ids.filter(Boolean) as string[];
    if (fresh.length) {
      if (s.auto_match) { const before = new Set((await lines(db, c, { ids: fresh })).filter(l => l.matched).map(l => l.id));
        await B.autoMatch(req, k.ledger_id).catch((e) => { if (process.env.BFU_DEBUG) console.error("automatch", e.message); return null; });
        for (const l of (await lines(db, c, { ids: fresh })).filter(l => l.matched && !before.has(l.id))) { await mark(db, c, l.id, 'matched'); matched++; } }
      let ls = await lines(db, c, { ids: fresh, open: true });
      const a = await runRules(db, B, req, c, ls, true); posted += a.posted; failed.push(...a.failed);
      if (s.auto_upi) { ls = await lines(db, c, { ids: fresh, open: true }); const u = await runUpi(db, B, req, c, ls); posted += u.posted; failed.push(...u.failed); }
      await db.query(`update bfu_sync set auto_matched = $2, auto_posted = $3 where id = $1`, [syncId, matched, posted]);
    }
    await audit(db, req, 'bfu_sync', syncId, 'insert', null, { bank: k.bank, source, lines: p.rows.length, added: fresh.length });
    const left = fresh.length ? (await lines(db, c, { ids: fresh, open: true })).length : 0;
    return { sync_id: syncId, format: p.format, lines: p.rows.length, added: fresh.length, duplicates: p.rows.length - fresh.length, skipped: p.skipped, matched, posted, left,
      balance_ok: chk.ok, breaks: chk.breaks.slice(0, 10), opening: p.opening, closing: p.closing, failed: failed.slice(0, 10) };
  }
  const parse = (text: unknown): Parsed => { const t = String(text ?? ''); if (!t.trim()) throw new Bad('Choose the statement file'); if (t.length > 8_000_000) throw new Bad('The file is over 8 MB');
    try { return parseAny(t); } catch (e: any) { throw new Bad(e.message); } };

  // ---------- connections ----------
  app.get('/api/bfu/meta', h(async (req) => { const c = companyOf(req);
    return { methods: METHODS, aas: AAS, banks: BANKS.map(b => ({ code: b.code, name: b.name })), standards: ['MT940', 'CAMT.053', 'Account Aggregator JSON'], ledgers: await B.banks(c), parties: await B.parties(c), settings: await settings(db, c) }; }));
  app.get('/api/bfu/connections', h(async (req) => { const c = companyOf(req); const on = todayIst();
    const rows = (await db.query(`select k.id, k.ledger_id, l.name bank, k.method, k.bank_code, k.account_mask, k.aa_handle, k.status, k.low_balance::float, k.large_debit::float,
        to_char(k.last_sync_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') last_sync, k.last_balance::float, to_char(k.last_balance_on,'YYYY-MM-DD') last_balance_on,
        (select count(*)::int from bank_statement_line s where s.ledger_id = k.ledger_id and s.matched_line_id is null) open_lines,
        (select max(s.txn_date) from bank_statement_line s where s.ledger_id = k.ledger_id)::text last_line,
        (select c2.status from bfu_consent c2 where c2.connection_id = k.id order by c2.created_at desc limit 1) consent
      from bfu_connection k join ledger l on l.id = k.ledger_id where k.company_id = $1 order by l.name`, [c])).rows;
    for (const r of rows) { r.book_balance = await B.bookBalance(c, r.ledger_id, r.last_balance_on || on); r.gap = r.last_balance != null && r.book_balance != null ? r2(r.last_balance - r.book_balance) : null; r.method_name = METHODS[r.method]; }
    return rows; }));
  const clean = async (c: string, b: any, old?: any) => {
    const method = String(b.method ?? old?.method ?? 'file'); if (!METHODS[method]) throw new Bad('Choose how the statement comes in');
    const bank = str(b.bank_code ?? old?.bank_code, 20) || null; if (bank && !BANKS.some(x => x.code === bank)) throw new Bad('Choose the bank from the list');
    const aa = str(b.aa_handle ?? old?.aa_handle, 120) || null; if (method === 'aa' && !aa) throw new Bad('Give the customer id at the Account Aggregator, like 98xxxxxx@onemoney');
    return { method, bank, mask: str(b.account_mask ?? old?.account_mask, 30) || null, aa, low: money(b.low_balance ?? old?.low_balance), large: money(b.large_debit ?? old?.large_debit) };
  };
  app.post('/api/bfu/connections', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const L = await B.bankLedger(c, b.ledger_id); const x = await clean(c, b);
    if ((await db.query(`select 1 from bfu_connection where company_id = $1 and ledger_id = $2`, [c, L.id])).rowCount) throw new Bad(`${L.name} already has a feed`, 409);
    const r = (await db.query(`insert into bfu_connection (company_id, ledger_id, method, bank_code, account_mask, aa_handle, low_balance, large_debit, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, L.id, x.method, x.bank, x.mask, x.aa, x.low, x.large, req.user.id])).rows[0];
    await audit(db, req, 'bfu_connection', r.id, 'insert', null, { bank: L.name, method: x.method }); return { id: r.id }; }));
  app.put('/api/bfu/connections/:id', h(async (req) => { edit(req); const c = companyOf(req); const k = await conn(c, req.params.id); const x = await clean(c, req.body || {}, k);
    await db.query(`update bfu_connection set method = $2, bank_code = $3, account_mask = $4, aa_handle = $5, low_balance = $6, large_debit = $7 where id = $1`, [k.id, x.method, x.bank, x.mask, x.aa, x.low, x.large]); return { ok: true }; }));
  app.post('/api/bfu/connections/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const k = await conn(c, req.params.id); const s = String(req.body?.status || '');
    if (!['active', 'paused'].includes(s)) throw new Bad('Pause or resume'); await db.query(`update bfu_connection set status = $2 where id = $1`, [k.id, s]); return { ok: true }; }));
  app.delete('/api/bfu/connections/:id', h(async (req) => { edit(req); const c = companyOf(req); const k = await conn(c, req.params.id);
    await db.query(`delete from bfu_connection where id = $1`, [k.id]); await audit(db, req, 'bfu_connection', k.id, 'delete', { bank: k.bank }, null); return { ok: true }; }));

  // ---------- imports ----------
  app.post('/api/bfu/connections/:id/preview', h(async (req) => { const c = companyOf(req); await conn(c, req.params.id); const p = parse(req.body?.text);
    const chk = balanceBreaks(p.rows, p.opening);
    return { format: p.format, source: p.source, lines: p.rows.length, skipped: p.skipped, from: p.rows[0].date, to: p.rows[p.rows.length - 1].date, opening: p.opening, closing: p.closing, account: p.account ?? null,
      deposits: r2(p.rows.reduce((s, r) => s + r.deposit, 0)), withdrawals: r2(p.rows.reduce((s, r) => s + r.withdrawal, 0)), balance_ok: chk.ok, breaks: chk.breaks.slice(0, 10),
      sample: p.rows.slice(0, 15).map(r => ({ ...r, ...readNarration(r.description, r.mode, r.ref) })) }; }));
  app.post('/api/bfu/connections/:id/import', h(async (req) => { edit(req); const c = companyOf(req); const k = await conn(c, req.params.id); const p = parse(req.body?.text);
    return take(req, c, k, p, p.source, str(req.body?.file_name, 120) || null); }));
  /** A bank's API or an Account Aggregator provider sends lines here, signed in with an API key (Settings › API and Webhooks):
   *  { data: <AA FI JSON> } or { rows: [{ date, description, ref, withdrawal, deposit, balance, txn_id }] }. */
  app.post('/api/bfu/connections/:id/push', h(async (req) => { edit(req); const c = companyOf(req); const k = await conn(c, req.params.id); const b = req.body || {};
    if (b.data) { let p: Parsed; try { p = parseAA(b.data); } catch (e: any) { throw new Bad(e.message); } return take(req, c, k, p, 'aa', 'Account Aggregator'); }
    const rows: Row[] = (Array.isArray(b.rows) ? b.rows : []).map((r: any, i: number) => {
      const w = r2(+r.withdrawal || 0), d = r2(+r.deposit || 0);
      if (!isDate(r.date)) throw new Bad(`Line ${i + 1}: date as yyyy-mm-dd`); if ((w > 0) === (d > 0) || w < 0 || d < 0) throw new Bad(`Line ${i + 1}: give either a withdrawal or a deposit`);
      return { date: r.date, description: str(r.description, 300), ref: str(r.ref, 60) || null, withdrawal: w, deposit: d, balance: r.balance == null || r.balance === '' ? null : r2(+r.balance), txn_id: str(r.txn_id, 80) || null, mode: str(r.mode, 10).toUpperCase() || null };
    });
    if (!rows.length) throw new Bad('Nothing to add: send data (Account Aggregator) or rows');
    rows.sort((a, b2) => a.date.localeCompare(b2.date));
    return take(req, c, k, { format: 'API', source: 'csv', rows, skipped: 0, opening: null, closing: null }, 'api', 'Pushed by API'); }));

  app.get('/api/bfu/syncs', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select s.id, s.connection_id, l.name bank, s.source, s.format, s.file_name, s.lines, s.added, s.duplicates, to_char(s.from_date,'YYYY-MM-DD') from_date, to_char(s.to_date,'YYYY-MM-DD') to_date,
        s.opening::float, s.closing::float, s.balance_ok, s.breaks, s.auto_matched, s.auto_posted, to_char(s.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at, u.name by
      from bfu_sync s join bfu_connection k on k.id = s.connection_id join ledger l on l.id = k.ledger_id left join app_user u on u.id = s.created_by
      where s.company_id = $1 and ($2::uuid is null or s.connection_id = $2) order by s.created_at desc limit 200`, [c, /^[0-9a-f-]{36}$/.test(String(req.query?.connection_id || '')) ? req.query.connection_id : null])).rows; }));

  // ---------- Account Aggregator consents ----------
  const consentOut = (r: any, on: string) => ({ ...r, status: ['active', 'pending', 'paused'].includes(r.status) && r.expires_on < on ? 'expired' : r.status });
  app.get('/api/bfu/consents', h(async (req) => { const c = companyOf(req); const on = todayIst();
    return (await db.query(`select x.id, x.connection_id, l.name bank, x.aa_name, x.handle, x.purpose, to_char(x.fi_from,'YYYY-MM-DD') fi_from, to_char(x.fi_to,'YYYY-MM-DD') fi_to, x.frequency,
        to_char(x.expires_on,'YYYY-MM-DD') expires_on, x.status, x.note, to_char(x.created_at,'YYYY-MM-DD') created_on
      from bfu_consent x join bfu_connection k on k.id = x.connection_id join ledger l on l.id = k.ledger_id where x.company_id = $1 order by x.created_at desc`, [c])).rows.map(r => consentOut(r, on)); }));
  app.post('/api/bfu/consents', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {}; const k = await conn(c, b.connection_id);
    const aa = str(b.aa_name, 60); if (!AAS.includes(aa)) throw new Bad('Choose the Account Aggregator');
    if (!isDate(b.fi_from)) throw new Bad('Give the date the data should start from'); if (b.fi_to && !isDate(b.fi_to)) throw new Bad('Data up to: give a date or leave it blank for ongoing');
    if (!isDate(b.expires_on) || b.expires_on <= todayIst()) throw new Bad('The consent must run to a date after today');
    const freq = String(b.frequency || 'daily'); if (!['once', 'hourly', 'daily', 'weekly', 'monthly'].includes(freq)) throw new Bad('Choose how often data is fetched');
    const r = (await db.query(`insert into bfu_consent (company_id, connection_id, aa_name, handle, fi_from, fi_to, frequency, expires_on, note, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, k.id, aa, str(b.handle, 120) || null, b.fi_from, b.fi_to || null, freq, b.expires_on, str(b.note, 300) || null, req.user.id])).rows[0];
    if (k.method !== 'aa') await db.query(`update bfu_connection set method = 'aa' where id = $1`, [k.id]);
    return { id: r.id }; }));
  app.post('/api/bfu/consents/:id/status', h(async (req) => { edit(req); const c = companyOf(req); const s = String(req.body?.status || '');
    if (!['active', 'paused', 'revoked', 'rejected'].includes(s)) throw new Bad('Choose approved, paused, revoked or rejected');
    const x = (await db.query(`select status from bfu_consent where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] as any[] }))).rows[0]; if (!x) throw new Bad('No such consent', 404);
    if (['revoked', 'rejected'].includes(x.status)) throw new Bad('A revoked or rejected consent cannot change: raise a new one', 409);
    await db.query(`update bfu_consent set status = $2, handle = coalesce($3, handle), updated_at = now() where id = $1`, [req.params.id, s, str(req.body?.handle, 120) || null]); return { ok: true }; }));

  // ---------- lines from the feed ----------
  app.get('/api/bfu/lines', h(async (req) => { const c = companyOf(req); const q = req.query || {};
    const ls = await lines(db, c, { ledger: /^[0-9a-f-]{36}$/.test(String(q.ledger || '')) ? q.ledger : null, open: q.open === '1', from: isDate(q.from) ? q.from : undefined, to: isDate(q.to) ? q.to : undefined, limit: 2000 });
    const fits = new Map((await upiCandidates(db, B, c, ls)).map(x => [x.line.id, x.fits]));
    return ls.map(l => ({ ...l, fits: fits.get(l.id) ?? [] })); }));
  app.post('/api/bfu/lines/:sid/post', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const l = (await lines(db, c, { ids: [String(req.params.sid)] }).catch(() => []))[0]; if (!l) throw new Bad('No such statement line', 404);
    const v = await B.postLine(req, l.id, { ledger_id: str(b.ledger_id, 40), bill: str(b.bill, 40) || null, narration: str(b.narration, 200) || undefined });
    await mark(db, c, l.id, 'manual'); if ((await settings(db, c)).learn_vpa) await learnVpa(db, c, l.vpa, str(b.ledger_id, 40));
    return v; }));
  app.post('/api/bfu/lines/run', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    let ls = await lines(db, c, { ledger: /^[0-9a-f-]{36}$/.test(String(b.ledger || '')) ? b.ledger : null, open: true });
    const r = await runRules(db, B, req, c, ls, false);
    ls = await lines(db, c, { ledger: /^[0-9a-f-]{36}$/.test(String(b.ledger || '')) ? b.ledger : null, open: true });
    const u = await runUpi(db, B, req, c, ls);
    return { by_rule: r.posted, by_upi: u.posted, failed: [...r.failed, ...u.failed].slice(0, 20), left: ls.filter(l => !l.matched).length }; }));

  app.put('/api/bfu/settings', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const opt = async (id: unknown) => id ? (await B.ledgerOf(c, id)).id : null;
    await db.query(`insert into bfu_setting (company_id, auto_match, auto_upi, learn_vpa, clearing_ledger_id, fee_ledger_id, updated_at) values ($1,$2,$3,$4,$5,$6,now())
      on conflict (company_id) do update set auto_match = excluded.auto_match, auto_upi = excluded.auto_upi, learn_vpa = excluded.learn_vpa, clearing_ledger_id = excluded.clearing_ledger_id, fee_ledger_id = excluded.fee_ledger_id, updated_at = now()`,
      [c, b.auto_match !== false, b.auto_upi !== false, b.learn_vpa !== false, await opt(b.clearing_ledger_id), await opt(b.fee_ledger_id)]);
    return { ok: true }; }));
}

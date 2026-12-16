// AI helpers (Claude API): AI-01 purchase bill scanning, AI-02 trusted-supplier auto-posting, AI-04/AI-14 invoice from a
// typed or spoken order in any Indian language, AI-15 paper-book digitiser, AI-03/AI-19 questions about the books.
// What the AI reads becomes a draft. Drafts are posted through the normal invoice and voucher routes (app.inject with the
// user's cookie), so every check, approval rule, lock date and role limit applies exactly as for hand entry.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { Bad, companyOf, mustEdit, audit, h, str, GSTIN } from './common.ts';
import { setting } from './settings.ts';
import { aiStatus, aiJson, aiAsk, fileBlock, bestMatch, norm, usedThisMonth, type AiTool } from '../lib/ai.ts';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100;
const N = { type: ['number', 'null'] } as const; const S = { type: ['string', 'null'] } as const;
const obj = (properties: Record<string, any>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

// ---------- what the AI must return ----------
const BILL = obj({
  is_bill: { type: 'boolean' },
  supplier_name: S, supplier_gstin: S, bill_no: S, bill_date: S, buyer_gstin: S,
  lines: { type: 'array', items: obj({ description: { type: 'string' }, hsn: S, qty: N, unit: S, rate: N, discount_pct: N, gst_rate: N, taxable: N }) },
  taxable_total: N, cgst: N, sgst: N, igst: N, cess: N, round_off: N, grand_total: N,
  legible: { type: 'string', enum: ['clear', 'partly', 'poor'] }, notes: S,
});
const ORDER = obj({
  customer: S, date: S, language: S,
  lines: { type: 'array', items: obj({ item: { type: 'string' }, said_as: { type: 'string' }, qty: N, unit: S, rate: N, discount_pct: N }) },
  payment: { type: 'string', enum: ['credit', 'cash', 'upi', 'bank', 'not_said'] }, notes: S,
});
const BOOK = obj({
  doc_type: { type: 'string', enum: ['ledger_page', 'cash_book', 'kachcha_bill', 'challan', 'day_book', 'other'] },
  entries: { type: 'array', items: obj({
    date: S, party: S, particulars: { type: 'string' }, amount: N,
    direction: { type: 'string', enum: ['received', 'paid', 'sold', 'bought', 'other'] },
    mode: { type: 'string', enum: ['cash', 'bank', 'credit', 'not_written'] },
    items: { type: 'array', items: obj({ name: { type: 'string' }, qty: N, rate: N }) },
    unsure: { type: 'boolean' },
  }) },
  page_total: N, legible: { type: 'string', enum: ['clear', 'partly', 'poor'] }, notes: S,
});

const BILL_SYS = `You read Indian purchase bills (GST tax invoices, bills of supply, cash memos) from photos or PDFs, for the buyer's accounts.
Copy what is printed or written; never guess a figure you cannot see: use null instead. Dates as YYYY-MM-DD (Indian bills write day first).
GSTINs are 15 characters. Quantities and rates as plain numbers without commas. One line per item row; leave out totals rows, freight and round-off from lines.
taxable on a line is the amount before GST. If this is not a bill at all, set is_bill false. legible says how well you could read it.`;

export function registerAi(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    let body: any = null; try { body = x.body ? JSON.parse(x.body) : null; } catch { body = null; }
    return { status: x.statusCode, body };
  };
  const parties = async (c: string, side: 'supplier' | 'customer') => (await db.query(`
    select l.id, l.name, l.alias, l.gstin from ledger l join account_group g on g.id = l.group_id
    where l.company_id = $1 and l.is_active is not false and (g.code = $2 or l.party_type in ($3, 'both')) order by l.name`, [c, side === 'supplier' ? 'sc' : 'sd', side])).rows;
  const items = async (c: string) => (await db.query(`select id, name, code alias, hsn, uqc, sale_rate::float sale_rate, purchase_rate::float purchase_rate, is_service from item where company_id = $1 and is_active is not false order by name`, [c])).rows;
  const draftOut = (d: any) => d && ({ ...d, read: d.read, body: d.body, problems: d.problems });
  const getDraft = async (c: string, id: string) => {
    const d = (await db.query(`select d.*, to_char(d.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') created, p.name party, u.name created_by_name,
      (select coalesce(json_agg(json_build_object('id', v.id, 'number', v.number, 'status', v.status)), '[]') from voucher v where v.id = any(d.voucher_ids)) vouchers
      from ai_draft d left join ledger p on p.id = d.party_ledger_id left join app_user u on u.id = d.created_by where d.id = $1 and d.company_id = $2`, [id, c])).rows[0];
    if (!d) throw new Bad('No such AI draft', 404); return d;
  };
  const sameFile = async (c: string, sha: string) => {
    const d = (await db.query(`select id, kind, status from ai_draft where company_id = $1 and source_sha256 = $2 and status <> 'discarded'`, [c, sha])).rows[0];
    if (d) throw new Bad(`This file was already read (${d.status === 'posted' ? 'and posted' : 'draft waiting for review'}). Open it from the list.`, 409);
  };

  // ---------- status, settings and usage ----------
  app.get('/api/ai/status', h(async (req) => {
    const c = companyOf(req); const st = await aiStatus(db, c);
    const by = (await db.query(`select feature, count(*)::int calls, sum(input_tokens)::int input, sum(output_tokens)::int output, sum(case when ok then 0 else 1 end)::int failed
      from ai_usage where company_id = $1 and at >= date_trunc('month', now()) group by feature order by feature`, [c])).rows;
    return { ...st, trust_after: Number(await setting(db, c, 'ai.trust_after') ?? 5), auto_post: (await setting(db, c, 'ai.auto_post')) !== false, by_feature: by };
  }));

  // ---------- drafts ----------
  app.get('/api/ai/drafts', h(async (req) => {
    const c = companyOf(req); const q = req.query || {};
    return (await db.query(`select d.id, d.kind, d.status, d.auto_posted, d.source_name, left(coalesce(d.prompt, ''), 120) prompt, jsonb_array_length(d.problems) problems, d.edited,
        to_char(d.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') created, p.name party, d.read->>'bill_no' bill_no, d.read->>'grand_total' read_total,
        (select string_agg(v.number, ', ') from voucher v where v.id = any(d.voucher_ids)) numbers
      from ai_draft d left join ledger p on p.id = d.party_ledger_id
      where d.company_id = $1 and ($2 = '' or d.kind = $2) and ($3 = '' or d.status = $3) order by d.created_at desc limit 300`, [c, str(q.kind, 10), str(q.status, 10)])).rows;
  }));
  app.get('/api/ai/drafts/:id', h(async (req) => draftOut(await getDraft(companyOf(req), req.params.id))));

  // A person corrects the draft (party, items, quantities...) before posting. Checked again on save.
  app.put('/api/ai/drafts/:id', h(async (req) => {
    const c = companyOf(req); const d = await getDraft(c, req.params.id); mustEdit(req, d.kind === 'bill' ? 'pur' : d.kind === 'invoice' ? 'sales' : 'acc');
    if (d.status !== 'review') throw new Bad('Only a draft waiting for review can be changed', 409);
    const body = req.body?.body; if (!body || typeof body !== 'object') throw new Bad('Nothing to save');
    const checked = d.kind === 'book' ? await checkBook(req, c, body) : await checkTrade(req, c, body, d.kind === 'bill' ? 'purchase' : 'sales', d.read);
    await db.query(`update ai_draft set body = $2, problems = $3, party_ledger_id = $4, edited = true where id = $1`, [d.id, JSON.stringify(checked.body), JSON.stringify(checked.problems), checked.party || null]);
    return draftOut(await getDraft(c, d.id));
  }));
  app.post('/api/ai/drafts/:id/discard', h(async (req) => {
    const c = companyOf(req); const d = await getDraft(c, req.params.id); mustEdit(req, d.kind === 'bill' ? 'pur' : d.kind === 'invoice' ? 'sales' : 'acc');
    if (d.status !== 'review') throw new Bad('Only a draft waiting for review can be discarded', 409);
    await db.query(`update ai_draft set status = 'discarded' where id = $1`, [d.id]); await audit(db, req, 'ai_draft', d.id, 'cancel', null, null); return { ok: true };
  }));
  app.post('/api/ai/drafts/:id/post', h(async (req) => {
    const c = companyOf(req); const d = await getDraft(c, req.params.id); mustEdit(req, d.kind === 'bill' ? 'pur' : d.kind === 'invoice' ? 'sales' : 'acc');
    return postDraft(req, c, d, false);
  }));

  async function postDraft(req: any, c: string, d: any, auto: boolean) {
    if (d.status !== 'review') throw new Bad('This draft is already ' + d.status, 409);
    if (d.kind !== 'book') {
      if ((d.problems || []).some((p: any) => p.block)) throw new Bad('Fix the points marked on the draft first: ' + d.problems.filter((p: any) => p.block).map((p: any) => p.text).join('; '), 409);
      const r = await inject(req, 'POST', '/api/invoices', d.body);
      if (r.status !== 200) throw new Bad(r.body?.error || 'Could not post', r.status);
      await db.query(`update ai_draft set status = 'posted', auto_posted = $2, voucher_ids = $3, posted_by = $4, posted_at = now() where id = $1`, [d.id, auto, [r.body.id], req.user.id]);
      await audit(db, req, 'ai_draft', d.id, 'post', null, { voucher: r.body.id, number: r.body.number, auto });
      return { ok: true, posted: [{ id: r.body.id, number: r.body.number }], auto, warning: r.body.warning || null };
    }
    // A page of paper books: each entry is posted on its own; entries already posted are skipped on a retry.
    const entries = d.body.entries || []; const posted: any[] = [];
    if (!entries.some((e: any) => !e.skip && !e.voucher_id)) throw new Bad('No entries left to post', 409);
    const bad = entries.findIndex((e: any) => !e.skip && !e.voucher_id && (e.problems || []).some((p: any) => p.block));
    if (bad >= 0) throw new Bad(`Entry ${bad + 1}: ${entries[bad].problems.filter((p: any) => p.block).map((p: any) => p.text).join('; ')}. Fix it or mark it Skip.`, 409);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]; if (e.skip || e.voucher_id) continue;
      const r = await inject(req, 'POST', e.route, e.request);
      if (r.status !== 200) {
        await db.query(`update ai_draft set body = $2, voucher_ids = $3 where id = $1`, [d.id, JSON.stringify({ ...d.body, entries }), [...d.voucher_ids, ...posted.map(p => p.id)]]);
        throw new Bad(`Entry ${i + 1} (${e.particulars || ''}) could not be posted: ${r.body?.error || r.status}.${posted.length ? ` ${posted.length} earlier entries were posted.` : ''}`, r.status);
      }
      e.voucher_id = r.body.id; e.number = r.body.number; posted.push({ id: r.body.id, number: r.body.number });
    }
    await db.query(`update ai_draft set status = 'posted', body = $2, voucher_ids = $3, posted_by = $4, posted_at = now() where id = $1`, [d.id, JSON.stringify({ ...d.body, entries }), [...d.voucher_ids, ...posted.map(p => p.id)], req.user.id]);
    await audit(db, req, 'ai_draft', d.id, 'post', null, { vouchers: posted.map(p => p.number) });
    return { ok: true, posted, auto: false };
  }

  // ---------- checks shared by bills and invoices ----------
  async function checkTrade(req: any, c: string, body: any, kind: 'purchase' | 'sales', read: any) {
    const problems: { text: string; block?: boolean; line?: number }[] = [];
    const b: any = { kind, date: isDate(body.date) ? body.date : today(), party_id: body.party_id || null, lines: [] as any[] };
    if (kind === 'purchase') { b.ref_no = str(body.ref_no, 40) || null; if (isDate(body.ref_date)) b.ref_date = body.ref_date; }
    if (body.narration) b.narration = str(body.narration, 300);
    if (!b.party_id) problems.push({ text: kind === 'purchase' ? 'Choose the supplier' : 'Choose the customer', block: true });
    else if (!(await db.query('select 1 from ledger where id = $1 and company_id = $2', [b.party_id, c])).rowCount) { b.party_id = null; problems.push({ text: 'Choose the party again', block: true }); }
    (Array.isArray(body.lines) ? body.lines : []).forEach((l: any, i: number) => {
      if (l.skip) return;
      const line: any = { item_id: l.item_id || null, qty: Number(l.qty) || 0, rate: Number(l.rate) || 0 };
      if (Number(l.discount_pct)) line.discount_pct = Number(l.discount_pct);
      if (l.description) line.description = str(l.description, 200);
      if (l.read_as) line.read_as = str(l.read_as, 200);
      if (!line.item_id) problems.push({ text: `Line ${i + 1}: choose the item for "${l.read_as || l.description || ''}"`, block: true, line: i });
      if (!(line.qty > 0)) problems.push({ text: `Line ${i + 1}: quantity missing`, block: true, line: i });
      if (!(line.rate > 0)) problems.push({ text: `Line ${i + 1}: rate missing`, block: true, line: i });
      b.lines.push(line);
    });
    if (!b.lines.length) problems.push({ text: 'No item lines', block: true });
    let total: number | null = null;
    if (!problems.some(p => p.block)) {
      const pv = await inject(req, 'POST', '/api/invoices/preview', { ...b, lines: b.lines.map(({ read_as, ...x }: any) => x) });
      if (pv.status !== 200) problems.push({ text: pv.body?.error || 'The entry is not accepted', block: true });
      else total = Number(pv.body.doc?.totals?.total ?? 0);
    }
    if (kind === 'purchase') {
      const want = Number(read?.grand_total);
      if (total != null && want > 0 && Math.abs(total - want) > 1) problems.push({ text: `Total works out to ₹${total.toFixed(2)} but the bill says ₹${want.toFixed(2)}: check rates, discounts and GST`, block: true });
      if (b.party_id && b.ref_no) {
        const dup = (await db.query(`select v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'purchase' and lower(v.ref_no) = lower($3) and v.status <> 'cancelled' limit 1`, [c, b.party_id, b.ref_no])).rows[0];
        if (dup) problems.push({ text: `Bill ${b.ref_no} from this supplier is already entered (${dup.number})`, block: true });
      }
    }
    return { body: { ...b, lines: b.lines.map(({ read_as, ...x }: any) => x), read_as: b.lines.map((l: any) => l.read_as || null) }, problems, party: b.party_id, total };
  }

  // ---------- AI-01 bill scanning + AI-02 trusted suppliers ----------
  async function trust(c: string, party: string | null) {
    if (!party) return { streak: 0, trusted: false, need: 0 };
    const need = Number(await setting(db, c, 'ai.trust_after') ?? 5);
    const rows = (await db.query(`select edited from ai_draft where company_id = $1 and kind = 'bill' and status = 'posted' and party_ledger_id = $2 order by posted_at desc limit 200`, [c, party])).rows;
    let streak = 0; for (const r of rows) { if (r.edited) break; streak++; }
    return { streak, need, trusted: need > 0 && streak >= need };
  }
  app.get('/api/ai/trust', h(async (req) => {
    const c = companyOf(req); const need = Number(await setting(db, c, 'ai.trust_after') ?? 5);
    const rows = (await db.query(`select d.party_ledger_id id, l.name, count(*)::int bills, sum(case when d.edited then 1 else 0 end)::int corrected, sum(case when d.auto_posted then 1 else 0 end)::int auto,
        to_char(max(d.posted_at) at time zone 'Asia/Kolkata','YYYY-MM-DD') last
      from ai_draft d join ledger l on l.id = d.party_ledger_id where d.company_id = $1 and d.kind = 'bill' and d.status = 'posted' group by d.party_ledger_id, l.name order by l.name`, [c])).rows;
    for (const r of rows) Object.assign(r, await trust(c, r.id));
    return { need, auto_post: (await setting(db, c, 'ai.auto_post')) !== false, rows };
  }));

  app.post('/api/ai/bills', { bodyLimit: 16 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const f = fileBlock(b.file, b.mime); const sha = createHash('sha256').update(Buffer.from(f.data, 'base64')).digest('hex');
    await sameFile(c, sha);
    const { out, model, tokens } = await aiJson<any>(db, req, 'bill', { system: BILL_SYS, content: [f.block, { type: 'text', text: 'Read this purchase bill.' }], schema: BILL });
    if (!out.is_bill) throw new Bad('This does not look like a bill. Take a clearer photo of the whole bill.', 422);
    const sups = await parties(c, 'supplier'); const its = await items(c);
    const gst = String(out.supplier_gstin || '').toUpperCase().replace(/\s/g, '');
    let party = GSTIN.test(gst) ? sups.find((s: any) => s.gstin === gst) || null : null;
    const pm = party ? { row: party, score: 1 } : bestMatch(out.supplier_name, sups); party = pm.row;
    const lines = (out.lines || []).map((l: any) => {
      let m = bestMatch(l.description, its); if (!m.row && l.hsn) { const byHsn = its.filter((x: any) => x.hsn && String(l.hsn).startsWith(x.hsn)); if (byHsn.length === 1) m = { row: byHsn[0], score: 0.5 }; }
      return { item_id: m.row?.id || null, qty: l.qty, rate: l.rate ?? (l.taxable && l.qty ? r2(l.taxable / l.qty) : null), discount_pct: l.discount_pct || 0, read_as: l.description, match: m.score };
    });
    const ours = (await db.query(`select string_agg(gstin, ',') g from gst_registration where company_id = $1`, [c]).catch(() => ({ rows: [{ g: '' }] }))).rows[0]?.g || '';
    const checked = await checkTrade(req, c, { date: isDate(out.bill_date) ? out.bill_date : today(), ref_no: out.bill_no, ref_date: isDate(out.bill_date) ? out.bill_date : undefined, party_id: party?.id, lines }, 'purchase', out);
    if (!party) checked.problems.unshift({ text: `Supplier "${out.supplier_name || '?'}"${gst ? ` (${gst})` : ''} is not in your books: choose or create it`, block: true });
    if (out.buyer_gstin && ours && !ours.includes(String(out.buyer_gstin).toUpperCase())) checked.problems.push({ text: `The bill is made out to GSTIN ${out.buyer_gstin}, which is not yours: ITC needs your GSTIN on the bill` });
    if (out.legible !== 'clear') checked.problems.push({ text: out.legible === 'poor' ? 'The photo was hard to read: check every figure' : 'Parts of the photo were unclear: check the figures' });
    if (pm.score < 1 && party) checked.problems.push({ text: `Supplier matched by name to ${party.name}: check it is the same` });
    const d = (await db.query(`insert into ai_draft (company_id, kind, source_name, source_mime, source_sha256, read, body, problems, party_ledger_id, model, input_tokens, output_tokens, created_by)
      values ($1,'bill',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, str(b.name, 200) || 'bill', b.mime, sha, JSON.stringify(out), JSON.stringify(checked.body), JSON.stringify(checked.problems), party?.id || null, model, tokens.input, tokens.output, req.user.id])).rows[0];
    await audit(db, req, 'ai_draft', d.id, 'insert', null, { kind: 'bill', supplier: party?.name || out.supplier_name, bill_no: out.bill_no });
    // AI-02: a supplier whose last N AI-read bills needed no correction: post now (owner can switch this off).
    const t = await trust(c, party?.id || null);
    if (t.trusted && !checked.problems.length && (await setting(db, c, 'ai.auto_post')) !== false) {
      const draft = await getDraft(c, d.id);
      try { const p = await postDraft(req, c, draft, true); return { ...draftOut(await getDraft(c, d.id)), trust: t, posted: p.posted }; }
      catch (e: any) { await db.query(`update ai_draft set problems = problems || $2::jsonb where id = $1`, [d.id, JSON.stringify([{ text: 'Could not post automatically: ' + e.message, block: true }])]); }
    }
    return { ...draftOut(await getDraft(c, d.id)), trust: t };
  }));

  // ---------- AI-04 / AI-14 invoice from a typed or spoken order ----------
  app.post('/api/ai/invoice', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const text = str(req.body?.text, 2000); if (text.length < 3) throw new Bad('Type or say what was sold');
    const custs = await parties(c, 'customer'); const its = await items(c);
    const cat = its.slice(0, 600).map((x: any) => `${x.name}${x.uqc ? ` [${x.uqc}]` : ''}${x.sale_rate ? ` @${x.sale_rate}` : ''}`).join('\n');
    const who = custs.slice(0, 600).map((x: any) => x.name + (x.alias ? ` (${x.alias})` : '')).join('\n');
    const system = `You turn a shopkeeper's order note into a sales invoice draft. The note may be in English, Hindi, Hinglish, Marathi, Gujarati, Tamil, Telugu, Kannada, Bengali, Punjabi or another Indian language, typed or from speech.
Today is ${today()}. Use the business's own names: pick the item from the ITEMS list and the customer from the CUSTOMERS list when one clearly fits (copy it exactly); otherwise give the name as said.
Numbers said in words become digits ("dus" = 10, "saadhe teen sau" = 350). rate is the price per unit only when the note says it (a total for a line: divide by quantity); otherwise null. "kal" means yesterday for a past sale.
said_as is the words used for that line. language is the language of the note. payment: credit (udhaar), cash, upi, bank, or not_said.

ITEMS (name [unit] @usual rate):
${cat || '(none yet)'}

CUSTOMERS:
${who || '(none yet)'}`;
    const { out, model, tokens } = await aiJson<any>(db, req, 'invoice', { system, content: [{ type: 'text', text }], schema: ORDER, effort: 'low' });
    const cm = bestMatch(out.customer, custs);
    const lines = (out.lines || []).map((l: any) => { const m = bestMatch(l.item, its); const it: any = m.row;
      return { item_id: it?.id || null, qty: l.qty, rate: l.rate ?? it?.sale_rate ?? null, discount_pct: l.discount_pct || 0, read_as: l.said_as || l.item, match: m.score }; });
    const checked = await checkTrade(req, c, { date: isDate(out.date) ? out.date : today(), party_id: cm.row?.id, lines, narration: out.payment && out.payment !== 'not_said' && out.payment !== 'credit' ? `Paid by ${out.payment} (as said in the order)` : undefined }, 'sales', out);
    if (!cm.row) checked.problems.unshift({ text: out.customer ? `Customer "${out.customer}" is not in your books: choose or create it` : 'No customer named: choose one', block: true });
    else if (cm.score < 1) checked.problems.push({ text: `Customer matched to ${cm.row.name}: check it is the same` });
    if (out.payment && !['credit', 'not_said'].includes(out.payment)) checked.problems.push({ text: `Paid by ${out.payment}: record the receipt after posting` });
    const d = (await db.query(`insert into ai_draft (company_id, kind, prompt, read, body, problems, party_ledger_id, model, input_tokens, output_tokens, created_by)
      values ($1,'invoice',$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, text, JSON.stringify(out), JSON.stringify(checked.body), JSON.stringify(checked.problems), cm.row?.id || null, model, tokens.input, tokens.output, req.user.id])).rows[0];
    await audit(db, req, 'ai_draft', d.id, 'insert', null, { kind: 'invoice', prompt: text.slice(0, 200) });
    return { ...draftOut(await getDraft(c, d.id)), total: checked.total };
  }));

  // ---------- AI-15 paper-book digitiser ----------
  async function checkBook(req: any, c: string, body: any) {
    const entries = Array.isArray(body.entries) ? body.entries : []; const problems: any[] = [];
    for (const [i, e] of entries.entries()) {
      if (e.voucher_id || e.skip) continue;
      const p: any[] = []; const date = isDate(e.date) ? e.date : null; if (!date) p.push({ text: 'Date missing', block: true });
      const amt = r2(Number(e.amount) || 0); if (!(amt > 0) && !['sold', 'bought'].includes(e.direction)) p.push({ text: 'Amount missing', block: true });
      if (!e.party_id && e.direction !== 'other') p.push({ text: `Choose the party for "${e.party || e.particulars || ''}"`, block: true });
      let route = '', request: any = null;
      if (e.direction === 'received' || e.direction === 'paid') {
        const cashOrBank = e.contra_id || null; if (!cashOrBank) p.push({ text: 'Choose cash or bank', block: true });
        route = '/api/vouchers';
        request = { type: e.direction === 'received' ? 'receipt' : 'payment', date, narration: str(e.particulars, 300) || null,
          lines: e.direction === 'received' ? [{ ledger_id: cashOrBank, dr: amt }, { ledger_id: e.party_id, cr: amt }] : [{ ledger_id: e.party_id, dr: amt }, { ledger_id: cashOrBank, cr: amt }] };
      } else if (e.direction === 'sold' || e.direction === 'bought') {
        const ls = (e.lines || []).filter((l: any) => !l.skip);
        if (!ls.length) p.push({ text: 'Add the items sold or bought', block: true });
        ls.forEach((l: any, k: number) => { if (!l.item_id) p.push({ text: `Item ${k + 1}: choose the item for "${l.read_as || ''}"`, block: true }); if (!(Number(l.qty) > 0) || !(Number(l.rate) > 0)) p.push({ text: `Item ${k + 1}: quantity and rate needed`, block: true }); });
        route = '/api/invoices';
        request = { kind: e.direction === 'sold' ? 'sales' : 'purchase', date, party_id: e.party_id, lines: ls.map((l: any) => ({ item_id: l.item_id, qty: Number(l.qty), rate: Number(l.rate) })),
          ...(e.direction === 'bought' ? { ref_no: str(e.ref_no, 40) || `PB-${date}-${i + 1}` } : {}), narration: str(e.particulars, 300) || null };
      } else p.push({ text: 'Not a receipt, payment, sale or purchase: enter it by hand, or Skip', block: true });
      e.route = route; e.request = request; e.problems = p; e.amount = amt;
      if (p.length) problems.push(...p.map(x => ({ ...x, text: `Entry ${i + 1}: ${x.text}` })));
    }
    return { body: { ...body, entries }, problems, party: null };
  }

  app.post('/api/ai/books', { bodyLimit: 16 * 1024 * 1024 }, h(async (req) => {
    mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const f = fileBlock(b.file, b.mime); const sha = createHash('sha256').update(Buffer.from(f.data, 'base64')).digest('hex'); await sameFile(c, sha);
    const year = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, today()]).catch(() => ({ rows: [] as any[] }))).rows[0];
    const system = `You read pages of Indian paper account books (bahi-khata, rokad/cash book, khata ledger pages), kachcha bills and delivery challans, handwritten or printed, in English, Hindi or any Indian language or script, for entry into accounting software.
One entry per written line or bill. For each: date as YYYY-MM-DD (day first in India; if only day and month are written, use the year ${year ? `of ${year.s} to ${year.e}` : 'of today ' + today()}), the party's name in Latin letters as pronounced, particulars in English, amount in rupees.
direction: received (jama / credit side of a cash book: money came in), paid (naam / debit side: money went out), sold, bought, other. mode: cash, bank, credit (udhaar), not_written.
items only for sold or bought entries that list goods. Set unsure true where you are not certain of a figure or name. Never invent an entry; leave out balance carried forward (c/f, b/f) lines and totals.${b.hint ? `\nThe user says about this page: ${str(b.hint, 300)}` : ''}`;
    const { out, model, tokens } = await aiJson<any>(db, req, 'books', { system, content: [f.block, { type: 'text', text: 'Read every entry on this page.' }], schema: BOOK, effort: 'high' });
    const pp = [...await parties(c, 'customer'), ...await parties(c, 'supplier')].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
    const its = await items(c);
    const cash = (await db.query(`select id from ledger where company_id = $1 and system_code = 'cash'`, [c])).rows[0]?.id || null;
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'bank' order by l.name limit 1`, [c])).rows[0]?.id || null;
    const entries = (out.entries || []).map((e: any) => {
      const m = bestMatch(e.party, pp);
      return { date: e.date, party: e.party, party_id: m.row?.id || null, party_match: m.score, particulars: e.particulars, amount: e.amount, direction: e.direction, mode: e.mode, unsure: !!e.unsure,
        contra_id: e.mode === 'bank' ? bank : cash, lines: (e.items || []).map((l: any) => { const im = bestMatch(l.name, its); return { item_id: im.row?.id || null, qty: l.qty, rate: l.rate, read_as: l.name }; }) };
    });
    const checked = await checkBook(req, c, { doc_type: out.doc_type, page_total: out.page_total, entries });
    const sum = r2(entries.reduce((a: number, e: any) => a + (Number(e.amount) || 0), 0));
    if (out.page_total && Math.abs(sum - out.page_total) > 1) checked.problems.unshift({ text: `Entries add up to ₹${sum} but the page total reads ₹${out.page_total}: an entry may be missed or misread` });
    if (entries.some((e: any) => e.unsure)) checked.problems.push({ text: 'Some figures or names were hard to read (marked): check them against the page' });
    if (out.legible === 'poor') checked.problems.push({ text: 'The page was hard to read: check every entry' });
    const d = (await db.query(`insert into ai_draft (company_id, kind, source_name, source_mime, source_sha256, prompt, read, body, problems, model, input_tokens, output_tokens, created_by)
      values ($1,'book',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [c, str(b.name, 200) || 'page', b.mime, sha, str(b.hint, 300) || null, JSON.stringify(out), JSON.stringify(checked.body), JSON.stringify(checked.problems), model, tokens.input, tokens.output, req.user.id])).rows[0];
    await audit(db, req, 'ai_draft', d.id, 'insert', null, { kind: 'book', entries: entries.length });
    return draftOut(await getDraft(c, d.id));
  }));

  // ---------- AI-03 / AI-19 questions about the books, in any language ----------
  app.post('/api/ai/ask', h(async (req) => {
    const c = companyOf(req); const question = str(req.body?.question, 1000); if (question.length < 2) throw new Bad('Type or say a question');
    const co = (await db.query(`select name from company where id = $1`, [c])).rows[0];
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, today()]).catch(() => ({ rows: [] as any[] }))).rows[0];
    const { tools, sources } = booksTools(db, req, inject, c, fy);
    const prev = (Array.isArray(req.body?.history) ? req.body.history : []).slice(-6).flatMap((t: any) => [{ role: 'user', content: str(t.q, 1000) || '...' }, { role: 'assistant', content: str(t.a, 3000) || '...' }]);
    const system = `You answer questions about the accounts of ${co?.name || 'this business'} in India, for its owner or staff. Today is ${today()}${fy ? `; the financial year runs ${fy.s} to ${fy.e}` : ''}.
Use only figures from the tools; never estimate a figure. If the tools cannot answer, say so plainly. Say which period a figure is for.
Reply in the language and script the question was asked in (Hindi in Devanagari, Hinglish in Latin letters, Tamil in Tamil script, and so on), short and plain, as a helpful accountant would speak.
Amounts in rupees with Indian grouping (₹12,34,567.00). When a figure comes from particular entries, name their voucher numbers so the user can open them.`;
    const r = await aiAsk(db, req, 'ask', system, [...prev, { role: 'user', content: question }], tools);
    const src = [...sources.values()].slice(0, 40);
    await db.query(`insert into ai_question (company_id, user_id, question, answer, sources) values ($1,$2,$3,$4,$5)`, [c, req.user.id, question, r.answer, JSON.stringify(src)]);
    return { answer: r.answer, sources: src, tools: r.used.map(u => u.tool), tokens: r.tokens };
  }));
  app.get('/api/ai/questions', h(async (req) => (await db.query(`select id, question, answer, sources, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from ai_question where company_id = $1 and user_id = $2 order by at desc limit 50`, [companyOf(req), req.user.id])).rows));

  // Usage figure for the alerts / settings screen.
  app.get('/api/ai/usage', h(async (req) => ({ used: await usedThisMonth(db, companyOf(req)) })));
}

/** AI-03/19 read-only tools over the books, shared by Ask Your Books and Ask Numera. Every figure comes through the normal
 *  report routes with the user's own cookie (app.inject), so roles and permission profiles apply. */
export function booksTools(db: pg.Pool, req: any, inject: (req: any, method: string, url: string, payload?: any) => Promise<{ status: number; body: any }>, c: string, fy?: { s: string; e: string }) {
    const sources = new Map<string, any>();
    const keep = (rows: any[]) => { for (const r of rows || []) if (r?.id && r?.number) sources.set(r.id, { id: r.id, number: r.number, date: r.date, party: r.party ?? null, amount: r.amount ?? null, type: r.type ?? null, base_type: r.base_type ?? null }); return rows; };
    const get = async (url: string) => { const r = await inject(req, 'GET', url); if (r.status !== 200) throw new Error(r.body?.error || 'Not available'); return r.body; };
    const qs = (o: Record<string, any>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString();
    const period = { from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } };
    const ledgerByName = async (name: string) => { const all = (await db.query(`select id, name, alias from ledger where company_id = $1`, [c])).rows; const m = bestMatch(name, all); if (!m.row) throw new Error(`No ledger like "${name}"`); return m.row; };
    const tools: AiTool[] = [
      { name: 'profit_and_loss', description: 'Sales, purchases, gross profit, expenses and net profit for a period.', input_schema: { type: 'object', properties: period, required: ['from', 'to'] },
        run: async (i) => { const r = await get(`/api/reports/profit-loss?${qs(i)}`); return { from: r.from, to: r.to, heads: (r.heads || []).map((x: any) => ({ head: x.label, income: x.income, amount: x.amount, top: (x.ledgers || []).slice(0, 8).map((l: any) => ({ name: l.name || l.ledger, amount: l.amount })) })), stock: r.stock, income: r.income, expense: r.expense, grossProfit: r.grossProfit, profit: r.profit, previous: r.previous ? { from: r.previous.from, to: r.previous.to, profit: r.previous.profit, grossProfit: r.previous.grossProfit } : null }; } },
      { name: 'outstanding', description: 'Money customers owe us (receivable) or we owe suppliers (payable), by party, with overdue bills. Optionally one party.', input_schema: { type: 'object', properties: { side: { type: 'string', enum: ['receivable', 'payable'] }, party: { type: 'string' } }, required: ['side'] },
        run: async (i) => { const r = await get(`/api/reports/outstanding?${qs({ side: i.side })}`); let rows = r.parties || []; if (i.party) { const m = bestMatch(i.party, rows); rows = m.row ? [m.row] : []; } return { side: r.side, asOn: r.asOn, totals: r.totals, parties: rows.slice(0, 40).map((p: any) => ({ name: p.name, balance: p.balance, overdue: p.overdue, onAccount: p.onAccount, bills: (p.items || []).slice(0, 15) })) }; } },
      { name: 'stock', description: 'Closing stock quantity and value by item, optionally for items whose name contains some words.', input_schema: { type: 'object', properties: { item: { type: 'string' }, to: { type: 'string' } } },
        run: async (i) => { const r = await get(`/api/stock/summary?${qs({ to: i.to })}`); const rows = i.item ? r.rows.filter((x: any) => norm(x.name).includes(norm(i.item)) || bestMatch(i.item, [x]).row) : r.rows; return { to: r.to, total: r.total, items: rows.slice(0, 60).map((x: any) => ({ name: x.name, qty: x.qty, unit: x.uqc, value: x.value, reorder: x.reorder })) }; } },
      { name: 'ledger_statement', description: 'Opening, entries and closing balance of one ledger account (a party, bank, expense...) for a period. Positive balance = debit.', input_schema: { type: 'object', properties: { name: { type: 'string' }, ...period }, required: ['name'] },
        run: async (i) => { const l = await ledgerByName(i.name); const r = await get(`/api/reports/ledger/${l.id}?${qs({ from: i.from, to: i.to })}`); const rows = (r.entries || []).map((x: any) => ({ id: x.voucher_id, number: x.number, date: x.date, party: l.name, amount: x.dr ? x.dr : -x.cr, type: x.type, base_type: x.base_type, narration: x.narration })); keep(rows); return { ledger: l.name, from: r.from, to: r.to, opening: r.opening, closing: r.closing, entries: rows.slice(-50) }; } },
      { name: 'find_entries', description: 'Find vouchers (sales, purchase, receipt, payment, journal...) in a period, optionally by type and by words in number, narration or party.', input_schema: { type: 'object', properties: { ...period, type: { type: 'string', enum: ['sales', 'purchase', 'receipt', 'payment', 'journal', 'contra', 'credit_note', 'debit_note'] }, text: { type: 'string' } } },
        run: async (i) => { const rows = await get(`/api/vouchers?${qs({ from: i.from, to: i.to, type: i.type, q: i.text })}`); keep(rows.slice(0, 50).map((x: any) => ({ ...x }))); return { count: rows.length, total: r2(rows.filter((x: any) => x.status === 'posted').reduce((a: number, x: any) => a + (x.amount || 0), 0)), entries: rows.slice(0, 50).map((x: any) => ({ id: x.id, number: x.number, date: x.date, type: x.type, party: x.party, amount: x.amount, status: x.status })) }; } },
      { name: 'sales_by', description: 'Sales or purchases (taxable value before GST, and quantity) grouped by party, item or month for a period.', input_schema: { type: 'object', properties: { kind: { type: 'string', enum: ['sales', 'purchase'] }, by: { type: 'string', enum: ['party', 'item', 'month'] }, ...period }, required: ['kind', 'by', 'from', 'to'] },
        run: async (i) => { const key = i.by === 'item' ? 'it.name' : i.by === 'month' ? `to_char(v.date,'YYYY-MM')` : 'p.name';
          const rows = (await db.query(`select ${key} k, sum(vi.taxable)::float value, sum(vi.qty * vi.factor)::float qty, count(distinct v.id)::int bills
            from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id join item it on it.id = vi.item_id left join ledger p on p.id = v.party_ledger_id
            where v.company_id = $1 and vt.base_type = $2 and v.status = 'posted' and not v.is_optional and v.date between $3 and $4 group by 1 order by ${i.by === 'month' ? '1' : '2 desc'} limit 50`,
            [c, i.kind === 'purchase' ? 'purchase' : 'sales', isDate(i.from) ? i.from : fy?.s || today(), isDate(i.to) ? i.to : today()])).rows;
          return { kind: i.kind, by: i.by, rows: rows.map((r: any) => ({ [i.by]: r.k, value: r2(r.value), qty: r.qty, bills: r.bills })) }; } },
      { name: 'cash_and_bank', description: 'Current balances of cash and bank accounts.', input_schema: { type: 'object', properties: { to: { type: 'string' } } },
        run: async (i) => { const to = isDate(i.to) ? i.to : today(); return (await db.query(`select l.name, g.code grp, (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $2), 0))::float balance
            from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('cash','bank') order by g.code, l.name`, [c, to])).rows; } },
    ];
    return { tools, sources };
}

// POS-01 counter billing, POS-02 barcode billing (catalogue with barcodes for the scanner), POS-03 cash drawer, shifts
// and day-end, POS-04 offline bills (each carries an offline id; sending it again returns the bill already made).
// A POS bill is a normal sales invoice (walk-in customer unless one is chosen) and one receipt voucher per way of payment,
// so stock, GST returns and the books need nothing special.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, audit } from './common.ts';
import { sysLedger } from './gst.ts';
import { stockValuation } from './stock.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
type Db = pg.Pool | pg.PoolClient;
export const MODES = ['cash', 'upi', 'card'] as const;
const NOTES = [500, 200, 100, 50, 20, 10, 5, 2, 1];

/** The counters of a company; the first is made with sensible defaults the first time POS is opened. */
async function counters(db: Db, c: string) {
  let rows = (await db.query('select * from pos_counter where company_id = $1 order by name', [c])).rows;
  if (!rows.length) {
    const cash = await sysLedger(db, c, 'cash', 'Cash', 'cash');
    const bank = (await db.query(`select l.id from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'bank' order by l.name limit 1`, [c])).rows[0]?.id ?? null;
    const walk = await sysLedger(db, c, 'pos_walkin', 'Counter Customer (Walk-in)', 'sd');
    await db.query('update ledger set is_bill_wise = true where id = $1', [walk]);
    const g = (await db.query('select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1', [c])).rows[0]?.id ?? null;
    await db.query(`insert into pos_counter (company_id, name, godown_id, cash_ledger_id, upi_ledger_id, card_ledger_id, walkin_ledger_id) values ($1,'Counter 1',$2,$3,$4,$4,$5) on conflict do nothing`, [c, g, cash, bank, walk]);
    rows = (await db.query('select * from pos_counter where company_id = $1 order by name', [c])).rows;
  }
  return rows;
}

/** Cash the drawer should hold: opening + cash taken (net of change) + paid in − paid out. */
async function shiftFigures(db: Db, s: any) {
  const bills = (await db.query(`select b.*, v.status vstatus from pos_bill b left join voucher v on v.id = b.voucher_id where b.shift_id = $1 order by b.at`, [s.id])).rows.filter((b: any) => b.vstatus === 'posted');
  const by: Record<string, number> = { cash: 0, upi: 0, card: 0, credit: 0 };
  for (const b of bills) { for (const p of b.payments) by[p.mode] = r2((by[p.mode] || 0) + Number(p.amount)); by.credit = r2(by.credit + Number(b.on_credit)); }
  const moves = (await db.query(`select kind, amount::float amount, note, to_char(at,'HH24:MI') at from pos_cash_move where shift_id = $1 order by at`, [s.id])).rows;
  const pin = r2(moves.filter((m: any) => m.kind === 'pay_in').reduce((a: number, m: any) => a + m.amount, 0)), pout = r2(moves.filter((m: any) => m.kind === 'pay_out').reduce((a: number, m: any) => a + m.amount, 0));
  const expected = r2(Number(s.opening_cash) + by.cash + pin - pout);
  return { bills: bills.length, sales: r2(bills.reduce((a: number, b: any) => a + Number(b.total), 0)), by_mode: by, pay_in: pin, pay_out: pout, moves, expected,
    average: bills.length ? r2(bills.reduce((a: number, b: any) => a + Number(b.total), 0) / bills.length) : 0 };
}

export function registerPos(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  const shiftOf = async (c: string, id: unknown) => {
    const s = (await db.query(`select s.*, to_char(s.date,'YYYY-MM-DD') date, k.name counter, k.godown_id, k.cash_ledger_id, k.upi_ledger_id, k.card_ledger_id, k.walkin_ledger_id
      from pos_shift s join pos_counter k on k.id = s.counter_id where s.id = $1 and s.company_id = $2`, [id, c])).rows[0];
    if (!s) throw new Bad('No such shift', 404); return s;
  };

  /** Counters, the open shift of each, and the item catalogue with barcodes, rates and stock (kept by the screen for offline use). */
  app.get('/api/pos/setup', h(async (req) => {
    const c = companyOf(req); const ks = await counters(db, c);
    const open = (await db.query(`select id, counter_id, number, to_char(date,'YYYY-MM-DD') date, opening_cash::float opening_cash, opened_at from pos_shift where company_id = $1 and status = 'open'`, [c])).rows;
    const stock = new Map((await stockValuation(db, c, today())).map(r => [r.item_id, r.qty]));
    const items = (await db.query(`select i.id, i.code, i.name, i.uqc, i.is_service, coalesce(i.sale_rate, 0)::float rate,
        coalesce((select json_agg(u.barcode) filter (where u.barcode is not null) from item_unit u where u.item_id = i.id), '[]') barcodes
      from item i where i.company_id = $1 and i.is_active order by i.name`, [c])).rows.map((i: any) => ({ ...i, stock: i.is_service ? null : stock.get(i.id) ?? 0 }));
    const ledgers = (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code in ('cash','bank','sd') order by l.name`, [c])).rows;
    return { counters: ks.map((k: any) => ({ ...k, shift: open.find((s: any) => s.counter_id === k.id) ?? null })), items, ledgers, notes: NOTES, at: new Date().toISOString() };
  }));

  app.put('/api/pos/counters/:id', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const k = (await db.query('select id from pos_counter where id = $1 and company_id = $2', [req.params.id, c])).rows[0]; if (!k) throw new Bad('No such counter', 404);
    const led = async (id: unknown, codes: string[], what: string) => { if (!id) return null; const r = (await db.query('select l.id from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2 and g.code = any($3)', [id, c, codes])).rows[0]; if (!r) throw new Bad(`Choose a ${what} ledger`); return r.id; };
    const name = String(b.name || '').trim().slice(0, 40); if (!name) throw new Bad('Name the counter');
    await db.query(`update pos_counter set name = $2, cash_ledger_id = coalesce($3, cash_ledger_id), upi_ledger_id = $4, card_ledger_id = $5, godown_id = coalesce($6, godown_id) where id = $1`,
      [k.id, name, await led(b.cash_ledger_id, ['cash'], 'cash'), await led(b.upi_ledger_id, ['bank'], 'bank'), await led(b.card_ledger_id, ['bank'], 'bank'), b.godown_id || null]);
    await audit(db, req, 'pos_counter', k.id, 'update', null, { name }); return { ok: true };
  }));
  app.post('/api/pos/counters', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const ks = await counters(db, c); const name = String(req.body?.name || '').trim().slice(0, 40); if (!name) throw new Bad('Name the counter');
    if (ks.some((k: any) => k.name.toLowerCase() === name.toLowerCase())) throw new Bad('A counter of that name exists');
    const f = ks[0]; return (await db.query(`insert into pos_counter (company_id, name, godown_id, cash_ledger_id, upi_ledger_id, card_ledger_id, walkin_ledger_id) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c, name, f.godown_id, f.cash_ledger_id, f.upi_ledger_id, f.card_ledger_id, f.walkin_ledger_id])).rows[0];
  }));

  app.post('/api/pos/shifts/open', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const k = (await counters(db, c)).find((x: any) => x.id === b.counter_id) ?? (b.counter_id ? null : (await counters(db, c))[0]); if (!k) throw new Bad('Choose the counter');
    const cash = r2(Number(b.opening_cash || 0)); if (!(cash >= 0)) throw new Bad('Opening cash cannot be below nil');
    const date = isDate(b.date) ? b.date : today();
    if ((await db.query(`select 1 from pos_shift where counter_id = $1 and status = 'open'`, [k.id])).rows[0]) throw new Bad(`${k.name} already has an open shift: close it first`, 409);
    const n = +(await db.query(`select count(*) n from pos_shift where company_id = $1 and date = $2`, [c, date])).rows[0].n;
    const number = `SH/${date.replace(/-/g, '').slice(2)}/${n + 1}`;
    const r = (await db.query(`insert into pos_shift (company_id, counter_id, number, date, opened_by, opening_cash) values ($1,$2,$3,$4,$5,$6) returning id`, [c, k.id, number, date, req.user.id, cash])).rows[0];
    await audit(db, req, 'pos_shift', r.id, 'insert', null, { number, counter: k.name, opening_cash: cash });
    return { id: r.id, number, date };
  }));

  /** A counter bill. Payments by mode must cover the total unless a named customer takes the rest on credit; cash may exceed (change). */
  app.post('/api/pos/bills', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {};
    const oid = b.offline_id ? String(b.offline_id).slice(0, 64) : null;
    if (oid) { const old = (await db.query('select id, number, total::float total, change_given::float change from pos_bill where company_id = $1 and offline_id = $2', [c, oid])).rows[0]; if (old) return { ...old, repeat: true }; }
    const s = await shiftOf(c, b.shift_id); if (s.status !== 'open') throw new Bad(`Shift ${s.number} is closed`, 409);
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id && Number(l.qty) > 0);
    if (!lines.length) throw new Bad('Add an item to the bill');
    const date = isDate(b.date) ? b.date : s.date;
    const pays = (Array.isArray(b.payments) ? b.payments : []).map((p: any) => ({ mode: String(p.mode), amount: r2(Number(p.amount || 0)), ref: String(p.ref || '').slice(0, 40) || null })).filter((p: any) => p.amount > 0);
    for (const p of pays) { if (!MODES.includes(p.mode as any)) throw new Bad('Pay by cash, UPI or card'); if (p.mode !== 'cash' && !s[p.mode + '_ledger_id']) throw new Bad(`No bank ledger is set for ${p.mode.toUpperCase()} on ${s.counter}`); }
    const customer = b.customer_id || null;
    // Check the bill before making anything: the invoice preview gives the total.
    const inv = { kind: 'sales', date, party_id: customer || s.walkin_ledger_id, narration: `POS ${s.counter}, shift ${s.number}`,
      lines: lines.map((l: any) => ({ item_id: l.item_id, qty: Number(l.qty), rate: Number(l.rate), discount_pct: Number(l.discount_pct || 0), godown_id: s.godown_id || undefined, uqc: l.uqc || undefined })) };
    const pv = await inject(req, 'POST', '/api/invoices/preview', inv); const total = r2(pv.doc?.totals?.total ?? pv.totals?.total);
    if (b.cash_exact && !customer) { const other = r2(pays.filter((p: any) => p.mode !== 'cash').reduce((a: number, p: any) => a + p.amount, 0)); if (!pays.some((p: any) => p.mode === 'cash') && total - other > 0) pays.push({ mode: 'cash', amount: r2(total - other), ref: null }); }
    const paid = r2(pays.reduce((a: number, p: any) => a + p.amount, 0)); const nonCash = r2(pays.filter((p: any) => p.mode !== 'cash').reduce((a: number, p: any) => a + p.amount, 0));
    if (nonCash > total + 0.004) throw new Bad('UPI and card together cannot be more than the bill');
    const change = r2(Math.max(0, paid - total)); const credit = r2(Math.max(0, total - paid));
    if (credit > 0.004 && !customer) throw new Bad(`₹${credit} is still to be paid. Take the full amount, or choose the customer to give credit`);
    // Cash taken into the drawer is net of change.
    let cashLeft = r2(total - nonCash);
    const books = pays.map((p: any) => { if (p.mode !== 'cash') return p; const a = r2(Math.min(p.amount, Math.max(0, cashLeft))); cashLeft = r2(cashLeft - a); return { ...p, amount: a }; }).filter((p: any) => p.amount > 0);
    const v = await inject(req, 'POST', '/api/invoices', inv);
    try {
      const party = customer || s.walkin_ledger_id;
      const billWise = (await db.query('select is_bill_wise from ledger where id = $1', [party])).rows[0]?.is_bill_wise;
      for (const p of books) {
        const r = await inject(req, 'POST', '/api/vouchers', { type: 'receipt', date, narration: `POS ${v.number} by ${p.mode.toUpperCase()}${p.ref ? ' ' + p.ref : ''}`,
          lines: [{ ledger_id: s[p.mode + '_ledger_id'], dr: p.amount }, { ledger_id: party, cr: p.amount, ...(billWise ? { bills: [{ ref_type: 'against', bill_name: v.number, amount: p.amount }] } : {}) }] });
        p.voucher_id = r.id;
      }
    } catch (e) {
      for (const p of books) if (p.voucher_id) await inject(req, 'POST', `/api/vouchers/${p.voucher_id}/cancel`, { reason: 'POS bill not completed' }).catch(() => {});
      await inject(req, 'POST', `/api/vouchers/${v.id}/cancel`, { reason: 'POS bill not completed' }).catch(() => {});
      throw e;
    }
    const r = (await db.query(`insert into pos_bill (company_id, shift_id, voucher_id, number, total, payments, tendered, change_given, on_credit, offline_id, made_offline_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [c, s.id, v.id, v.number, total, JSON.stringify(books), paid || null, change, credit, oid, b.made_at && !isNaN(Date.parse(b.made_at)) ? b.made_at : null])).rows[0];
    return { id: r.id, voucher_id: v.id, number: v.number, total, change, on_credit: credit, warning: v.warning ?? null };
  }));

  app.post('/api/pos/shifts/:id/cash', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {}; const s = await shiftOf(c, req.params.id);
    if (s.status !== 'open') throw new Bad(`Shift ${s.number} is closed`, 409);
    const kind = b.kind === 'pay_in' ? 'pay_in' : 'pay_out'; const amount = r2(Number(b.amount)); if (!(amount > 0)) throw new Bad('Enter the amount');
    const note = String(b.note || '').trim().slice(0, 200); if (!note) throw new Bad('Say what the money is for');
    const other = (await db.query('select id from ledger where id = $1 and company_id = $2', [b.ledger_id, c])).rows[0]; if (!other) throw new Bad(kind === 'pay_out' ? 'Choose the expense or ledger it is paid to' : 'Choose where the money comes from');
    if (other.id === s.cash_ledger_id) throw new Bad('Choose a ledger other than the drawer’s cash');
    const v = await inject(req, 'POST', '/api/vouchers', kind === 'pay_out'
      ? { type: 'payment', date: s.date, narration: `POS ${s.counter} paid out: ${note}`, lines: [{ ledger_id: other.id, dr: amount }, { ledger_id: s.cash_ledger_id, cr: amount }] }
      : { type: 'receipt', date: s.date, narration: `POS ${s.counter} paid in: ${note}`, lines: [{ ledger_id: s.cash_ledger_id, dr: amount }, { ledger_id: other.id, cr: amount }] });
    await db.query('insert into pos_cash_move (company_id, shift_id, kind, amount, note, voucher_id) values ($1,$2,$3,$4,$5,$6)', [c, s.id, kind, amount, note, v.id]);
    return { ok: true, voucher: v.number };
  }));

  /** Shift (X) report while open, day-end (Z) report once closed. */
  const report = async (c: string, id: string) => {
    const s = await shiftOf(c, id); const f = await shiftFigures(db, s);
    const items = (await db.query(`select i.name item, vi.uqc, sum(vi.qty)::float qty, sum(vi.taxable)::float taxable, sum(vi.cgst + vi.sgst + vi.igst + vi.cess)::float tax
      from pos_bill b join voucher v on v.id = b.voucher_id and v.status = 'posted' join voucher_item vi on vi.voucher_id = v.id join item i on i.id = vi.item_id where b.shift_id = $1 group by 1, 2 order by 4 desc`, [s.id])).rows;
    const bills = (await db.query(`select b.id, b.number, to_char(b.at,'HH24:MI') at, b.total::float total, b.payments, b.change_given::float change, b.on_credit::float on_credit, b.offline_id is not null offline, v.status, l.name customer
      from pos_bill b left join voucher v on v.id = b.voucher_id left join ledger l on l.id = v.party_ledger_id where b.shift_id = $1 order by b.at`, [s.id])).rows;
    return { shift: { id: s.id, number: s.number, counter: s.counter, date: s.date, status: s.status, opening_cash: Number(s.opening_cash), opened_at: s.opened_at, closed_at: s.closed_at,
      counted_cash: s.counted_cash == null ? null : Number(s.counted_cash), difference: s.difference == null ? null : Number(s.difference), denominations: s.denominations },
      ...f, items, taxable: r2(items.reduce((a: number, x: any) => a + x.taxable, 0)), tax: r2(items.reduce((a: number, x: any) => a + x.tax, 0)), list: bills };
  };
  app.get('/api/pos/shifts/:id/report', h(async (req) => report(companyOf(req), req.params.id)));
  app.get('/api/pos/shifts', h(async (req) => (await db.query(`select s.id, s.number, to_char(s.date,'YYYY-MM-DD') date, k.name counter, s.status, s.opening_cash::float opening_cash, s.counted_cash::float counted_cash, s.difference::float difference,
      (select count(*)::int from pos_bill b where b.shift_id = s.id) bills, (select coalesce(sum(b.total), 0)::float from pos_bill b join voucher v on v.id = b.voucher_id and v.status = 'posted' where b.shift_id = s.id) sales
    from pos_shift s join pos_counter k on k.id = s.counter_id where s.company_id = $1 order by s.opened_at desc limit 200`, [companyOf(req)])).rows));

  /** Day-end: count the drawer by notes and coins; a shortage or excess is booked to Cash Short and Excess. */
  app.post('/api/pos/shifts/:id/close', h(async (req) => {
    mustEdit(req, 'sales'); const c = companyOf(req); const b = req.body || {}; const s = await shiftOf(c, req.params.id);
    if (s.status !== 'open') throw new Bad(`Shift ${s.number} is already closed`, 409);
    const den: Record<string, number> = {}; let counted = 0;
    for (const n of NOTES) { const k = Number(b.denominations?.[n] || 0); if (!(k >= 0) || !Number.isInteger(k)) throw new Bad(`Count of ₹${n} must be a whole number`); if (k) { den[n] = k; counted += n * k; } }
    if (b.counted_cash != null && b.counted_cash !== '' && !Object.keys(den).length) counted = Number(b.counted_cash);
    counted = r2(counted); if (!(counted >= 0)) throw new Bad('Enter the cash counted');
    const f = await shiftFigures(db, s); const diff = r2(counted - f.expected);
    let vid: string | null = null;
    if (Math.abs(diff) >= 0.01) {
      if (Math.abs(diff) > 0 && !String(b.notes || '').trim() && Math.abs(diff) > 100) throw new Bad(`Cash is ${diff < 0 ? 'short' : 'over'} by ₹${Math.abs(diff)}: add a note`);
      const ex = await sysLedger(db, c, 'cash_short', 'Cash Short and Excess', 'ie');
      const v = await inject(req, 'POST', '/api/vouchers', { type: 'journal', date: s.date, narration: `POS ${s.counter} shift ${s.number}: cash ${diff < 0 ? 'short' : 'excess'}`,
        lines: diff < 0 ? [{ ledger_id: ex, dr: -diff }, { ledger_id: s.cash_ledger_id, cr: -diff }] : [{ ledger_id: s.cash_ledger_id, dr: diff }, { ledger_id: ex, cr: diff }] });
      vid = v.id;
    }
    await db.query(`update pos_shift set status = 'closed', closed_at = now(), closed_by = $2, denominations = $3, counted_cash = $4, expected_cash = $5, difference = $6, diff_voucher_id = $7, notes = $8 where id = $1`,
      [s.id, req.user.id, JSON.stringify(den), counted, f.expected, diff, vid, String(b.notes || '').slice(0, 300) || null]);
    await audit(db, req, 'pos_shift', s.id, 'update', null, { closed: true, expected: f.expected, counted, difference: diff });
    return report(c, s.id);
  }));
}

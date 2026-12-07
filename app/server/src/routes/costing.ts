// CST-01..03 Costing and MIS: standard cost per product and variances against production (CST-01), profitability by product, customer,
// plant and channel after allocating expenses (CST-02), and the monthly board MIS pack with budget comparison and commentary (CST-03).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { costOn } from '../lib/margin.ts';
import { stockValuation } from './stock.ts';
import { variance as budgetVariance } from './budgets.ts';
import { aiJson } from '../lib/ai.ts';

const r2 = (n: number) => Math.round(n * 100) / 100, r4 = (n: number) => Math.round(n * 10000) / 10000;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isMonth = (v: any): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const monthEnd = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
const addMonths = (m: string, n: number) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const pct = (a: number, b: number) => b ? Math.round(a / b * 1000) / 10 : null;

type StdLine = { item_id: string; item?: string; qty: number; rate: number };
/** Variance of one production entry against standard. Positive = favourable (cheaper than standard). */
export function productionVariance(std: { lines: StdLine[]; labour: number; overhead: number }[], outputs: number[], consumed: { item_id: string; item?: string; qty: number; value: number }[], extra: number) {
  const want = new Map<string, { item: string; qty: number; rate: number }>();
  std.forEach((s, k) => { for (const l of s.lines) { const x = want.get(l.item_id) ?? { item: l.item ?? '', qty: 0, rate: l.rate }; x.qty += l.qty * outputs[k]; want.set(l.item_id, x); } });
  const got = new Map<string, { item: string; qty: number; value: number }>();
  for (const c of consumed) { const x = got.get(c.item_id) ?? { item: c.item ?? '', qty: 0, value: 0 }; x.qty += c.qty; x.value += c.value; got.set(c.item_id, x); }
  const lines = [...new Set([...want.keys(), ...got.keys()])].map(id => {
    const w = want.get(id), g = got.get(id); const aq = g?.qty ?? 0, av = g?.value ?? 0, sq = w?.qty ?? 0;
    const sr = w ? w.rate : aq ? av / aq : 0;            // an input not in the standard is valued at what it cost
    return { item_id: id, item: w?.item || g?.item || '', std_qty: r4(sq), actual_qty: r4(aq), std_rate: r4(sr), std_value: r2(sq * sr), actual_value: r2(av), price: r2(sr * aq - av), usage: r2((sq - aq) * sr) };
  });
  const conv = r2(std.reduce((a, s, k) => a + (s.labour + s.overhead) * outputs[k], 0));
  const material_std = r2(lines.reduce((a, l) => a + l.std_value, 0)), material_actual = r2(lines.reduce((a, l) => a + l.actual_value, 0));
  return { lines, material_std, material_actual, price: r2(lines.reduce((a, l) => a + l.price, 0)), usage: r2(lines.reduce((a, l) => a + l.usage, 0)),
    conversion_std: conv, conversion_actual: r2(extra), conversion: r2(conv - extra), total_std: r2(material_std + conv), total_actual: r2(material_actual + extra), total: r2(material_std + conv - material_actual - extra) };
}
/** Spread an amount over rows by a weight, the rounding left on the largest row. */
export function allocate(total: number, weights: number[]) {
  const sum = weights.reduce((a, w) => a + Math.max(0, w), 0); if (!sum || !total) return weights.map(() => 0);
  const out = weights.map(w => r2(total * Math.max(0, w) / sum)); const diff = r2(total - out.reduce((a, x) => a + x, 0));
  if (diff) { const i = weights.indexOf(Math.max(...weights)); out[i] = r2(out[i] + diff); } return out;
}

export function registerCosting(app: FastifyInstance, db: pg.Pool) {
  const get = async (req: any, url: string) => {
    const x = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const b = x.body ? JSON.parse(x.body) : {}; if (x.statusCode !== 200) throw new Bad(b.error || `${url} failed`, x.statusCode); return b; };

  // ---------- CST-01 standard costs ----------
  const stds = async (c: string, on?: string) => (await db.query(`select s.id, s.item_id, i.name item, i.code item_code, i.uqc, to_char(s.from_date,'YYYY-MM-DD') from_date, s.lines, s.material::float material, s.labour::float labour, s.overhead::float overhead, s.note,
      (s.material + s.labour + s.overhead)::float total
    from std_cost s join item i on i.id = s.item_id where s.company_id = $1 ${on ? `and s.from_date = (select max(x.from_date) from std_cost x where x.item_id = s.item_id and x.from_date <= $2)` : ''} order by i.name, s.from_date desc`, on ? [c, on] : [c])).rows;
  app.get('/api/costing/standards', h(async (req) => { const c = companyOf(req); const on = isDate(req.query?.on) ? req.query.on : todayIst();
    const current = await stds(c, on); const all = await stds(c);
    const made = (await db.query(`select distinct b.item_id, i.name from bom b join item i on i.id = b.item_id where b.company_id = $1 and b.is_active`, [c])).rows;
    return { on, current, history: all, without: made.filter((m: any) => !current.some((s: any) => s.item_id === m.item_id)) }; }));
  // Standard material from the default bill of materials (inputs with wastage, per one unit of output) at the rate on the BOM, else the purchase rate, else stock value.
  const fromBom = async (c: string, item: string, on: string) => {
    const b = (await db.query(`select id, output_qty::float out from bom where company_id = $1 and item_id = $2 and is_active order by is_default desc, created_at limit 1`, [c, item])).rows[0];
    if (!b) throw new Bad('This item has no bill of materials: give the standard materials yourself');
    const val = new Map((await stockValuation(db, c, on)).map(r => [r.item_id, r.rate]));
    return (await db.query(`select l.item_id, i.name item, l.qty::float qty, l.wastage_pct::float w, l.rate::float rate, i.purchase_rate::float pr from bom_line l join item i on i.id = l.item_id where l.bom_id = $1 and l.kind = 'input' order by l.line_no`, [b.id])).rows
      .map((l: any) => ({ item_id: l.item_id, item: l.item, qty: r4(l.qty / b.out * (1 + l.w / 100)), rate: r4(l.rate ?? (l.pr || val.get(l.item_id) || 0)) }));
  };
  app.post('/api/costing/standards/preview', h(async (req) => { const c = companyOf(req); return { lines: await fromBom(c, req.body?.item_id, isDate(req.body?.from_date) ? req.body.from_date : todayIst()) }; }));
  app.post('/api/costing/standards', h(async (req) => { mustEdit(req); const c = companyOf(req); const b: any = req.body || {};
    const it = (await db.query(`select id, name, is_service from item where id = $1 and company_id = $2`, [b.item_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!it || it.is_service) throw new Bad('Choose the product (a stock item)');
    const from = isDate(b.from_date) ? b.from_date : todayIst();
    let lines: StdLine[] = Array.isArray(b.lines) && b.lines.some((l: any) => l?.item_id) ? b.lines.filter((l: any) => l?.item_id) : await fromBom(c, it.id, from);
    const names = new Map((await db.query(`select id, name from item where company_id = $1 and id = any($2)`, [c, lines.map(l => l.item_id)]).catch(() => ({ rows: [] }))).rows.map((r: any) => [r.id, r.name]));
    lines = lines.map((l, i) => { if (!names.has(l.item_id)) throw new Bad(`Material line ${i + 1}: choose an item`); if (l.item_id === it.id) throw new Bad('A product cannot be its own material');
      const qty = +l.qty, rate = +l.rate; if (!(qty > 0) || !(rate >= 0)) throw new Bad(`Material line ${i + 1}: give the quantity per unit and the standard rate`); return { item_id: l.item_id, item: names.get(l.item_id), qty: r4(qty), rate: r4(rate) }; });
    const labour = +b.labour || 0, overhead = +b.overhead || 0; if (labour < 0 || overhead < 0) throw new Bad('Labour and overhead cannot be below nil');
    const material = r4(lines.reduce((a, l) => a + l.qty * l.rate, 0)); if (!(material + labour + overhead > 0)) throw new Bad('The standard cost comes to nil');
    const r = (await db.query(`insert into std_cost (company_id, item_id, from_date, lines, material, labour, overhead, note) values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (company_id, item_id, from_date) do update set lines = excluded.lines, material = excluded.material, labour = excluded.labour, overhead = excluded.overhead, note = excluded.note returning id`,
      [c, it.id, from, JSON.stringify(lines), material, labour, overhead, str(b.note) || null])).rows[0];
    await audit(db, req, 'std_cost', r.id, 'insert', null, { item: it.name, from, total: r2(material + labour + overhead) }); return { id: r.id, material, total: r4(material + labour + overhead) }; }));

  app.get('/api/costing/variance', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : to.slice(0, 8) + '01';
    if (from > to) throw new Bad('The period ends before it starts');
    const docs = (await db.query(`select id, number, to_char(date,'YYYY-MM-DD') date, lines, coalesce(extra_cost,0)::float extra from stock_doc where company_id = $1 and kind = 'journal' and purpose in ('production','conversion') and status = 'posted' and date between $2 and $3 order by date, number`, [c, from, to])).rows;
    const all = await stds(c); const stdOn = (item: string, d: string) => all.find((s: any) => s.item_id === item && s.from_date <= d);
    const rows: any[] = [], missing = new Map<string, string>();
    for (const d of docs) {
      const prod = d.lines.filter((l: any) => l.side === 'produce'); const withStd = prod.map((l: any) => ({ l, s: stdOn(l.item_id, d.date) })).filter((x: any) => x.s);
      for (const l of prod) if (!stdOn(l.item_id, d.date)) missing.set(l.item_id, l.item);
      if (!withStd.length) continue;
      const v = productionVariance(withStd.map((x: any) => x.s), withStd.map((x: any) => +x.l.qty * (+x.l.factor || 1)), d.lines.filter((l: any) => l.side === 'consume').map((l: any) => ({ item_id: l.item_id, item: l.item, qty: +l.qty * (+l.factor || 1), value: +l.value })), d.extra);
      rows.push({ id: d.id, number: d.number, date: d.date, products: withStd.map((x: any) => `${x.l.item} ${x.l.qty} ${x.l.uqc}`).join(', '), item_ids: withStd.map((x: any) => x.l.item_id), output: withStd.reduce((a: number, x: any) => a + +x.l.qty * (+x.l.factor || 1), 0), ...v });
    }
    const byProduct = new Map<string, any>();
    for (const r of rows) { const k = r.item_ids.join('+'); const x = byProduct.get(k) ?? { products: r.products.replace(/ [\d.]+ \w+/g, ''), runs: 0, output: 0, total_std: 0, total_actual: 0, price: 0, usage: 0, conversion: 0, total: 0 };
      x.runs++; for (const f of ['output', 'total_std', 'total_actual', 'price', 'usage', 'conversion', 'total']) x[f] = r2(x[f] + r[f]); byProduct.set(k, x); }
    const t = (f: string) => r2(rows.reduce((a, r) => a + r[f], 0));
    return { from, to, rows, products: [...byProduct.values()].map(p => ({ ...p, unit_std: p.output ? r2(p.total_std / p.output) : null, unit_actual: p.output ? r2(p.total_actual / p.output) : null })),
      no_standard: [...missing.values()], totals: { total_std: t('total_std'), total_actual: t('total_actual'), price: t('price'), usage: t('usage'), conversion: t('conversion'), total: t('total') } }; }));

  // ---------- CST-02 profitability ----------
  const BY = ['product', 'customer', 'plant', 'channel'] as const;
  const groupTotal = async (c: string, code: string, from: string, to: string) => +(await db.query(`with recursive g as (select id from account_group where company_id = $1 and code = $2 union all select a.id from account_group a join g on a.parent_id = g.id)
      select coalesce(sum(b.dr - b.cr),0)::float x from book_line b join ledger l on l.id = b.ledger_id where l.company_id = $1 and l.group_id in (select id from g) and b.date between $3 and $4`, [c, code, from, to])).rows[0].x;
  const profitability = async (c: string, q: any) => {
    const to = isDate(q.to) ? q.to : todayIst(), from = isDate(q.from) ? q.from : to.slice(0, 8) + '01'; if (from > to) throw new Bad('The period ends before it starts');
    const by = BY.includes(q.by) ? q.by : 'product', basis = ['revenue', 'none'].includes(q.allocate) ? q.allocate : 'revenue';
    const lines = (await db.query(`select to_char(v.date,'YYYY-MM-DD') date, vt.base_type t, vi.item_id, i.name item, i.is_service, i.purchase_rate::float pr, (vi.qty * vi.factor)::float qty, vi.taxable::float taxable,
        v.party_ledger_id party_id, p.name party, coalesce(br.name, 'Head office') plant, coalesce(pg.name, 'Other') channel
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id join voucher_item vi on vi.voucher_id = v.id join item i on i.id = vi.item_id
        left join ledger p on p.id = v.party_ledger_id left join account_group pg on pg.id = p.group_id left join branch br on br.id = v.branch_id
      where v.company_id = $1 and v.status = 'posted' and not v.is_optional and vt.base_type in ('sales','creditnote') and v.date between $2 and $3`, [c, from, to])).rows;
    const cache = new Map<string, Map<string, number>>(); const rows = new Map<string, any>();
    for (const l of lines) { const sign = l.t === 'creditnote' ? -1 : 1; const unit = l.is_service ? 0 : ((await costOn(db, c, l.date, cache)).get(l.item_id) ?? l.pr ?? 0);
      const key = by === 'product' ? l.item_id : by === 'customer' ? l.party_id ?? '-' : by === 'plant' ? l.plant : l.channel;
      const name = by === 'product' ? l.item : by === 'customer' ? l.party ?? 'No party' : by === 'plant' ? l.plant : l.channel;
      const x = rows.get(key) ?? { key, name, qty: 0, revenue: 0, cost: 0 }; x.qty = r2(x.qty + sign * l.qty); x.revenue = r2(x.revenue + sign * l.taxable); x.cost = r2(x.cost + sign * l.qty * unit); rows.set(key, x); }
    const list = [...rows.values()]; const direct = r2(await groupTotal(c, 'de', from, to)), indirect = r2(await groupTotal(c, 'ie', from, to));
    const w = list.map(r => r.revenue); const ad = basis === 'none' ? list.map(() => 0) : allocate(direct, w), ai = basis === 'none' ? list.map(() => 0) : allocate(indirect, w);
    const out = list.map((r, i) => { const gross = r2(r.revenue - r.cost), net = r2(gross - ad[i] - ai[i]);
      return { ...r, gross, gross_pct: pct(gross, r.revenue), direct: ad[i], indirect: ai[i], net, net_pct: pct(net, r.revenue) }; }).sort((a, b) => b.revenue - a.revenue);
    const t = (f: string) => r2(out.reduce((a, r: any) => a + r[f], 0));
    return { from, to, by, allocate: basis, rows: out, expenses: { direct, indirect },
      totals: { revenue: t('revenue'), cost: t('cost'), gross: t('gross'), gross_pct: pct(t('gross'), t('revenue')), direct: t('direct'), indirect: t('indirect'), net: t('net'), net_pct: pct(t('net'), t('revenue')) } };
  };
  app.get('/api/costing/profitability', h(async (req) => profitability(companyOf(req), req.query || {})));

  // ---------- CST-03 board MIS pack ----------
  const head = (x: any, k: string) => x?.heads?.find((hd: any) => hd.key === k)?.amount ?? 0;
  const build = async (req: any, c: string, month: string, budgetId?: string | null) => {
    const to = monthEnd(month), from = month + '-01';
    const fy = (await db.query(`select id, to_char(starts_on,'YYYY-MM-DD') s, label from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, to])).rows[0];
    if (!fy) throw new Bad('No financial year covers that month');
    const plOf = (x: any) => ({ revenue: head(x, 'rev'), other_income: head(x, 'oi'), gross_profit: x.grossProfit ?? 0, profit: x.profit ?? 0, expenses: r2(head(x, 'oe') + head(x, 'fin') + head(x, 'emp') + head(x, 'dep')) });
    const m = await get(req, `/api/reports/profit-loss?from=${from}&to=${to}`), ytd = await get(req, `/api/reports/profit-loss?from=${fy.s}&to=${to}`);
    const bs = await get(req, `/api/reports/balance-sheet?to=${to}`); const ratios = (await get(req, `/api/reports/ratios?from=${fy.s}&to=${to}`)).ratios ?? [];
    const trend: any[] = []; for (let k = 5; k >= 0; k--) { const mm = addMonths(month, -k); const f = mm + '-01'; if (f < fy.s) continue;
      try { const x = await get(req, `/api/reports/profit-loss?from=${f}&to=${monthEnd(mm)}`); trend.push({ month: mm, revenue: head(x, 'rev'), profit: x.profit ?? 0 }); } catch { /* month outside the books */ } }
    let budget: any = null; const bid = budgetId || (await db.query(`select id from budget where company_id = $1 and fiscal_year_id = $2 and is_active order by created_at desc limit 1`, [c, fy.id]).catch(() => ({ rows: [] }))).rows[0]?.id;
    if (bid) { try { const bm = await budgetVariance(db, c, bid, { from: month, to: month }), by = await budgetVariance(db, c, bid, { from: fy.s.slice(0, 7), to: month });
      budget = { id: bid, name: bm.budget.name, month: bm.totals, ytd: by.totals, over: bm.rows.filter((r: any) => r.status === 'over' || r.status === 'short').slice(0, 8).map((r: any) => ({ name: r.name, budget: r.budget, actual: r.actual, diff: r.diff })) }; } catch { budget = null; } }
    const top = (await db.query(`select p.name, sum(coalesce((v.doc->'totals'->>'taxable')::numeric, (v.doc->'totals'->>'total')::numeric, 0))::float revenue from voucher v join voucher_type vt on vt.id = v.voucher_type_id join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and v.status = 'posted' and not v.is_optional and vt.base_type = 'sales' and v.date between $2 and $3 group by p.name order by 2 desc nulls last limit 5`, [c, from, to])).rows;
    const R = (n: string) => ratios.find((r: any) => r.name === n)?.value ?? null;
    return { month, fy: fy.label, month_pl: plOf(m), ytd_pl: plOf(ytd), previous_year_month: m.previous ? plOf(m.previous) : null, previous_ytd: ytd.previous ? plOf(ytd.previous) : null, budget, trend,
      position: { cash: head(bs, 'cash'), receivables: head(bs, 'tr'), inventories: head(bs, 'invt'), payables: head(bs, 'tp'), borrowings: r2(head(bs, 'ltb') + head(bs, 'stb')), net_worth: r2(head(bs, 'equity') + head(bs, 'reserves')),
        working_capital: r2(head(bs, 'tr') + head(bs, 'invt') - head(bs, 'tp')) },
      kpis: { gross_margin: R('Gross profit margin'), net_margin: R('Net profit margin'), current_ratio: R('Current ratio'), debt_equity: R('Debt-equity ratio'), debtor_days: R('Debtor days'), creditor_days: R('Creditor days'), inventory_days: R('Inventory days') },
      top_customers: top, made_on: todayIst() };
  };
  const packOf = async (c: string, month: string) => (await db.query(`select id, month, budget_id, figures, commentary, status, finalised_at from mis_pack where company_id = $1 and month = $2`, [c, month])).rows[0];
  app.get('/api/costing/mis', h(async (req) => (await db.query(`select month, status, to_char(created_at,'YYYY-MM-DD') made_on from mis_pack where company_id = $1 order by month desc`, [companyOf(req)])).rows));
  app.get('/api/costing/mis/:month', h(async (req) => { const c = companyOf(req); const month = req.params.month; if (!isMonth(month)) throw new Bad('Give the month as YYYY-MM');
    const saved = await packOf(c, month); if (saved && (saved.status === 'final' || req.query?.fresh !== '1')) return { ...saved, saved: true };
    return { month, figures: await build(req, c, month, saved?.budget_id ?? (req.query?.budget_id || null)), commentary: saved?.commentary ?? '', status: saved?.status ?? 'new', saved: false }; }));
  app.post('/api/costing/mis/:month', h(async (req) => { mustEdit(req); const c = companyOf(req); const month = req.params.month; if (!isMonth(month)) throw new Bad('Give the month as YYYY-MM');
    const old = await packOf(c, month); if (old?.status === 'final') throw new Bad('The pack for this month is final and cannot change', 409);
    const figures = await build(req, c, month, req.body?.budget_id || old?.budget_id || null);
    await db.query(`insert into mis_pack (company_id, month, budget_id, figures, commentary) values ($1,$2,$3,$4,$5) on conflict (company_id, month) do update set budget_id = excluded.budget_id, figures = excluded.figures, commentary = excluded.commentary`,
      [c, month, figures.budget?.id ?? null, JSON.stringify(figures), req.body?.commentary === undefined ? old?.commentary ?? null : str(req.body.commentary) || null]);
    await audit(db, req, 'mis_pack', month, old ? 'update' : 'insert', null, { month }); return { ok: true }; }));
  app.post('/api/costing/mis/:month/final', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await packOf(c, req.params.month); if (!p) throw new Bad('Save the pack first');
    if (p.status === 'final') throw new Bad('Already final', 409); if (!str(p.commentary)) throw new Bad('Write the commentary before making the pack final');
    await db.query(`update mis_pack set status = 'final', finalised_at = now() where id = $1`, [p.id]); await audit(db, req, 'mis_pack', p.month, 'update', { status: 'draft' }, { status: 'final' }); return { ok: true }; }));
  app.post('/api/costing/mis/:month/draft-commentary', h(async (req) => { mustEdit(req); const c = companyOf(req); const month = req.params.month; if (!isMonth(month)) throw new Bad('Give the month as YYYY-MM');
    const figures = (await packOf(c, month))?.figures ?? await build(req, c, month);
    const r = await aiJson<{ commentary: string }>(db, req, 'mis_commentary', { system: 'You write the management commentary for a monthly board MIS pack of an Indian company. Plain English, short paragraphs: results for the month and year to date against budget and last year, margins, cash and working capital, borrowings, and what needs the board\'s attention. Use only the figures given; amounts in rupees with Indian grouping. No headings, no markdown.',
      content: [{ type: 'text', text: JSON.stringify(figures) }], schema: { type: 'object', properties: { commentary: { type: 'string' } }, required: ['commentary'], additionalProperties: false } });
    return { commentary: r.out.commentary }; }));
}

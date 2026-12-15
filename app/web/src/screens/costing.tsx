// CST-01..03 Costing and MIS: STC1 Standard Costing (standards and variances), PPF1 Plant and Product Profit, MIS1 Board MIS Pack.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { STC1: 'Standard Costing', PPF1: 'Plant and Product Profit', MIS1: 'Board MIS Pack' };
const today = () => new Date().toLocaleDateString('en-CA');
const monthStart = () => today().slice(0, 8) + '01';
const lastMonth = () => { const d = new Date(); d.setDate(0); return d.toLocaleDateString('en-CA').slice(0, 7); };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
/** A variance: favourable (positive) plain, adverse in brackets with the bad colour. */
const Var = ({ v }: { v: number }) => v < 0 ? <span className="neg-t">({amt(-v)})</span> : <span>{amt(v) || '0'}</span>;
const P = (v: number | null) => v == null ? '—' : v + '%';

export function CostingScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'STC1';
  return <div>
    <div className="path no-print">Finance › Costing and MIS › <b>{TABS[t]}</b></div>
    {t === 'STC1' && <Standards {...c} />}{t === 'PPF1' && <Profit {...c} />}{t === 'MIS1' && <Mis {...c} />}
  </div>;
}

// ---------- STC1 ----------
function Standards({ go, toast }: Ctx) {
  const { data: st, reload } = useLoad<any>('/api/costing/standards'); const { data: items } = useLoad<any[]>('/api/items');
  const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(today()); const { data: v, err } = useLoad<any>(`/api/costing/variance?from=${from}&to=${to}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [cur, setCur] = useState<any>(null);
  const goods = (items ?? []).filter(i => !i.is_service);
  const set = (k: string, val: any) => setF({ ...f, [k]: val });
  const bom = async () => { setMsg(''); try { const r = await send('POST', '/api/costing/standards/preview', { item_id: f.item_id, from_date: f.from_date }); set('lines', r.lines); } catch (x: any) { setMsg(x.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/costing/standards', f); toast(`Standard cost ₹${r.total} a unit saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const lset = (i: number, k: string, val: any) => set('lines', f.lines.map((l: any, j: number) => j === i ? { ...l, [k]: val } : l));
  const mat = f ? f.lines.reduce((a: number, l: any) => a + (+l.qty || 0) * (+l.rate || 0), 0) : 0;
  const exp = () => v && csv(`Variances ${from} to ${to}`, [['Entry', 'Date', 'Products', 'Standard', 'Actual', 'Price', 'Usage', 'Conversion', 'Total'], ...v.rows.map((r: any) => [r.number, r.date, r.products, r.total_std, r.total_actual, r.price, r.usage, r.conversion, r.total])]);
  return <>
    <div className="ph"><div><h1>Standard Costing</h1><p>What each product should cost a unit: materials (from its bill of materials with wastage, at standard rates), labour and overhead. Every production entry is then measured against it: price variance (materials dearer or cheaper than standard), usage variance (more or less material than standard) and conversion variance (labour and overhead against the extra cost entered). Adverse variances are in brackets.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={exp} disabled={!v}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF({ item_id: st?.without?.[0]?.item_id ?? goods[0]?.id ?? '', from_date: today(), labour: '', overhead: '', note: '', lines: [] }); }}>Set Standard</button></div></div>
    <Tabs t="STC1" go={go} />
    {v && <section className="kp">{[['Standard Cost of Output', v.totals.total_std], ['Actual Cost', v.totals.total_actual], ['Price Variance', v.totals.price], ['Usage Variance', v.totals.usage], ['Conversion Variance', v.totals.conversion], ['Total Variance', v.totals.total]]
      .map(([l, x]) => <div key={l as string}><small>{l}</small><b>{(x as number) < 0 ? `(₹${amt(-(x as number))})` : `₹${amt(x as number) || '0'}`}</b></div>)}</section>}
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Production Against Standard</h2><div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Products</th><th className="num">Standard</th><th className="num">Actual</th><th className="num">Price</th><th className="num">Usage</th><th className="num">Conversion</th><th className="num">Total</th></tr></thead>
        <tbody>{v?.rows?.length ? v.rows.map((r: any) => <tr key={r.id} className="click" onClick={() => { setF(null); setCur(r); }}><td className="mono">{r.number}<small>{ddmmyyyy(r.date)}</small></td><td>{r.products}</td><td className="num">{amt(r.total_std)}</td><td className="num">{amt(r.total_actual)}</td>
          <td className="num"><Var v={r.price} /></td><td className="num"><Var v={r.usage} /></td><td className="num"><Var v={r.conversion} /></td><td className="num"><b><Var v={r.total} /></b></td></tr>)
          : <tr><td colSpan={8} className="empty">{v ? 'No production with a standard cost in the period.' : 'Loading…'}</td></tr>}</tbody></table></div>
        {v?.no_standard?.length > 0 && <p className="note">No standard yet for: {v.no_standard.join(', ')}.</p>}</div>
      <div className="cd"><h2 data-sn="2">Standard Costs</h2><div className="tw"><table className="rp"><thead><tr><th>Product</th><th>From</th><th className="num">Material</th><th className="num">Labour</th><th className="num">Overhead</th><th className="num">Total a Unit</th></tr></thead>
        <tbody>{st?.current?.length ? st.current.map((s: any) => <tr key={s.id} className="click" onClick={() => { setMsg(''); setCur(null); setF({ item_id: s.item_id, from_date: today(), labour: s.labour, overhead: s.overhead, note: s.note ?? '', lines: s.lines }); }}><td><b>{s.item}</b><small>per {s.uqc}</small></td><td>{ddmmyyyy(s.from_date)}</td>
          <td className="num">{s.material.toFixed(2)}</td><td className="num">{s.labour.toFixed(2)}</td><td className="num">{s.overhead.toFixed(2)}</td><td className="num"><b>{s.total.toFixed(2)}</b></td></tr>)
          : <tr><td colSpan={6} className="empty">{st ? 'No standard costs yet. Set one with Set Standard.' : 'Loading…'}</td></tr>}</tbody></table></div>
        {st?.without?.length > 0 && <p className="note">Products with a bill of materials but no standard: {st.without.map((w: any) => w.name).join(', ')}.</p>}</div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">Standard Cost</h2><div className="fg">
        <label className="fld"><span>Product</span><select className="in" autoFocus value={f.item_id} onChange={e => set('item_id', e.target.value)}>{goods.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => set('from_date', e.target.value)} /></label>
        <label className="fld"><span>Labour a Unit (₹)</span><input className="in" inputMode="decimal" value={f.labour} onChange={e => set('labour', e.target.value)} /></label>
        <label className="fld"><span>Overhead a Unit (₹)</span><input className="in" inputMode="decimal" value={f.overhead} onChange={e => set('overhead', e.target.value)} /></label></div>
        <h2 data-sn="4">Materials for One Unit</h2><div className="tw"><table className="rp grid"><thead><tr><th>Material</th><th className="num">Qty</th><th className="num">Standard Rate</th><th className="num">Amount</th></tr></thead>
          <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" aria-label="material" value={l.item_id} onChange={e => lset(i, 'item_id', e.target.value)}><option value="">Choose…</option>{goods.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></td>
            <td><input className="in" aria-label="qty" value={l.qty} onChange={e => lset(i, 'qty', e.target.value)} /></td><td><input className="in" aria-label="rate" value={l.rate} onChange={e => lset(i, 'rate', e.target.value)} /></td><td className="num">{((+l.qty || 0) * (+l.rate || 0)).toFixed(2)}</td></tr>)}
            <tr className="tot"><td colSpan={3}>Material a unit</td><td className="num">{mat.toFixed(2)}</td></tr></tbody></table></div>
        <div className="fg"><div className="fld"><span>&nbsp;</span><button className="btn" onClick={bom} disabled={!f.item_id}>Take from Bill of Materials</button></div><div className="fld"><span>&nbsp;</span><button className="btn" onClick={() => set('lines', [...f.lines, { item_id: '', qty: '', rate: '' }])}>Add Material</button></div></div>
        <p className="note">Left empty, materials are taken from the product's bill of materials at the BOM rate, else the purchase rate, else stock value on the date.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && !f && <div className="col view"><div className="cd"><h2 data-sn="5">{cur.number} <small>{ddmmyyyy(cur.date)} · {cur.products}</small></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Material</th><th className="num">Std Qty</th><th className="num">Actual Qty</th><th className="num">Std Rate</th><th className="num">Actual Value</th><th className="num">Price</th><th className="num">Usage</th></tr></thead>
          <tbody>{cur.lines.map((l: any) => <tr key={l.item_id}><td>{l.item}</td><td className="num">{l.std_qty}</td><td className="num">{l.actual_qty}</td><td className="num">{l.std_rate}</td><td className="num">{amt(l.actual_value)}</td><td className="num"><Var v={l.price} /></td><td className="num"><Var v={l.usage} /></td></tr>)}
            <tr><td colSpan={4}>Labour and overhead (standard {amt(cur.conversion_std)})</td><td className="num">{amt(cur.conversion_actual)}</td><td></td><td className="num"><Var v={cur.conversion} /></td></tr>
            <tr className="tot"><td colSpan={4}>Total (standard {amt(cur.total_std)})</td><td className="num">{amt(cur.total_actual)}</td><td colSpan={2} className="num"><Var v={cur.total} /></td></tr></tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button></div></div></div>}</div>
  </>;
}

// ---------- PPF1 ----------
const BYS: Record<string, string> = { product: 'Product', customer: 'Customer', plant: 'Plant / Branch', channel: 'Channel (customer group)' };
function Profit({ go }: Ctx) {
  const [by, setBy] = useState('product'); const [alloc, setAlloc] = useState('revenue'); const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(today());
  const { data: p, err } = useLoad<any>(`/api/costing/profitability?by=${by}&allocate=${alloc}&from=${from}&to=${to}`);
  const exp = () => p && csv(`Profitability by ${by} ${from} to ${to}`, [[BYS[by], 'Qty', 'Revenue', 'Cost of goods', 'Gross', 'Gross %', 'Direct expenses', 'Overheads', 'Net', 'Net %'], ...p.rows.map((r: any) => [r.name, r.qty, r.revenue, r.cost, r.gross, r.gross_pct ?? '', r.direct, r.indirect, r.net, r.net_pct ?? ''])]);
  return <>
    <div className="ph"><div><h1>Plant and Product Profit</h1><p>Profit by product, customer, plant or channel for the period: sales less returns, cost of goods at stock value on the sale date, then direct and indirect expenses from the books spread by share of revenue (or left out), down to the net profit each one makes. The biggest earners come first.</p></div>
      <div className="tools rp-bar"><select className="in" value={by} onChange={e => setBy(e.target.value)}>{Object.entries(BYS).map(([k, n]) => <option key={k} value={k}>By {n}</option>)}</select>
        <select className="in" value={alloc} onChange={e => setAlloc(e.target.value)}><option value="revenue">Spread expenses by revenue</option><option value="none">Gross only, no spreading</option></select>
        <label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn p" onClick={exp} disabled={!p}>Export</button></div></div>
    <Tabs t="PPF1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {p && <><section className="kp">{[['Revenue', '₹' + (amt(p.totals.revenue) || '0')], ['Gross Profit', `₹${amt(p.totals.gross) || '0'} · ${P(p.totals.gross_pct)}`], ['Expenses Spread', '₹' + (amt(p.totals.direct + p.totals.indirect) || '0')], ['Net Profit', `₹${amt(p.totals.net) || '0'} · ${P(p.totals.net_pct)}`]].map(([l, x]) => <div key={l}><small>{l}</small><b>{x}</b></div>)}</section>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>{BYS[by]}</th>{by === 'product' && <th className="num">Qty</th>}<th className="num">Revenue</th><th className="num">Cost of Goods</th><th className="num">Gross</th><th className="num">Gross %</th><th className="num">Direct Exp.</th><th className="num">Overheads</th><th className="num">Net</th><th className="num">Net %</th></tr></thead>
        <tbody>{p.rows.length ? p.rows.map((r: any) => <tr key={r.key}><td><b>{r.name}</b></td>{by === 'product' && <td className="num">{r.qty}</td>}<td className="num">{amt(r.revenue)}</td><td className="num">{amt(r.cost)}</td><td className="num">{amt(r.gross)}</td><td className="num">{P(r.gross_pct)}</td>
          <td className="num">{amt(r.direct)}</td><td className="num">{amt(r.indirect)}</td><td className="num">{r.net < 0 ? <span className="neg-t">({amt(-r.net)})</span> : amt(r.net)}</td><td className="num">{P(r.net_pct)}</td></tr>)
          : <tr><td colSpan={10} className="empty">No sales in the period.</td></tr>}
          {p.rows.length > 0 && <tr className="tot"><td>Total</td>{by === 'product' && <td></td>}<td className="num">{amt(p.totals.revenue)}</td><td className="num">{amt(p.totals.cost)}</td><td className="num">{amt(p.totals.gross)}</td><td className="num">{P(p.totals.gross_pct)}</td><td className="num">{amt(p.totals.direct)}</td><td className="num">{amt(p.totals.indirect)}</td><td className="num">{amt(p.totals.net)}</td><td className="num">{P(p.totals.net_pct)}</td></tr>}</tbody></table></div>
        <p className="note">Direct expenses ₹{amt(p.expenses.direct) || '0'} and indirect expenses ₹{amt(p.expenses.indirect) || '0'} in the books for the period. Finance costs, depreciation and tax are in indirect expenses where the books keep them there.</p></div></>}
  </>;
}

// ---------- MIS1 ----------
function Mis({ go, toast }: Ctx) {
  const [month, setMonth] = useState(lastMonth()); const [fresh, setFresh] = useState(0);
  const { data: m, err, reload } = useLoad<any>(`/api/costing/mis/${month}${fresh ? '?fresh=1' : ''}`); const { data: packs, reload: rl } = useLoad<any[]>('/api/costing/mis');
  const [text, setText] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const com = text ?? m?.commentary ?? ''; const f = m?.figures; const fin = m?.status === 'final';
  const run = async (fn: () => Promise<string>) => { setMsg(''); try { toast(await fn()); setText(null); setFresh(0); reload(); rl(); } catch (x: any) { setMsg(x.message); } };
  const ai = async () => { setMsg(''); setBusy(true); try { setText((await send('POST', `/api/costing/mis/${month}/draft-commentary`, {})).commentary); } catch (x: any) { setMsg(x.message); } finally { setBusy(false); } };
  const row = (l: string, a: any, b: any, c2?: any, d?: any) => <tr><td>{l}</td><td className="num">{a}</td><td className="num">{b}</td><td className="num">{c2 ?? ''}</td><td className="num">{d ?? ''}</td></tr>;
  const A = (n: number | null | undefined) => n == null ? '' : n < 0 ? `(${amt(-n)})` : amt(n) || '0';
  return <>
    <div className="ph no-print"><div><h1>Board MIS Pack</h1><p>The monthly management pack for the board: results for the month and year to date against budget and last year, the trend of six months, cash, working capital and borrowings, key ratios and top customers, with the management commentary. Save it as a draft while you work; once final it is kept exactly as presented.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Month</span><input className="in" type="month" value={month} onChange={e => { setMonth(e.target.value); setText(null); setFresh(0); }} /></label>
        {m?.saved && !fin && <button className="btn" onClick={() => setFresh(fresh + 1)}>Refresh Figures</button>}<button className="btn" onClick={() => window.print()} disabled={!f}>Print</button>
        {!fin && <button className="btn" onClick={() => run(async () => { await send('POST', `/api/costing/mis/${month}/final`, {}); return 'Pack made final'; })} disabled={!m?.saved}>Make Final</button>}
        {!fin && <button className="btn p" onClick={() => run(async () => { await send('POST', `/api/costing/mis/${month}`, { commentary: com }); return 'Pack saved'; })} disabled={!f}>Save Pack</button>}</div></div>
    <Tabs t="MIS1" go={go} />
    {err && <div className="cd empty">{err}</div>}<Err msg={msg} />
    {f && <div className="inv mis print-solo">
      <h2 data-sn="1">Management Information: {new Date(month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
      <p className="note">{f.fy} · {fin ? 'final' : m.saved ? 'draft saved' : 'not saved yet'} · figures as on {ddmmyyyy(f.made_on)}</p>
      <div className="tw"><table className="rp"><thead><tr><th>Results (₹)</th><th className="num">Month</th><th className="num">Same Month Last Year</th><th className="num">Year to Date</th><th className="num">Last Year to Date</th></tr></thead>
        <tbody>{row('Revenue from operations', A(f.month_pl.revenue), A(f.previous_year_month?.revenue), A(f.ytd_pl.revenue), A(f.previous_ytd?.revenue))}
          {row('Other income', A(f.month_pl.other_income), A(f.previous_year_month?.other_income), A(f.ytd_pl.other_income), A(f.previous_ytd?.other_income))}
          {row('Gross profit', A(f.month_pl.gross_profit), A(f.previous_year_month?.gross_profit), A(f.ytd_pl.gross_profit), A(f.previous_ytd?.gross_profit))}
          {row('Profit before tax', A(f.month_pl.profit), A(f.previous_year_month?.profit), A(f.ytd_pl.profit), A(f.previous_ytd?.profit))}</tbody></table></div>
      {f.budget ? <div className="tw"><table className="rp"><thead><tr><th>Against Budget: {f.budget.name}</th><th className="num">Month Budget</th><th className="num">Month Actual</th><th className="num">YTD Budget</th><th className="num">YTD Actual</th></tr></thead>
        <tbody>{row('Income', A(f.budget.month.income.budget), A(f.budget.month.income.actual), A(f.budget.ytd.income.budget), A(f.budget.ytd.income.actual))}
          {row('Expenses', A(f.budget.month.expense.budget), A(f.budget.month.expense.actual), A(f.budget.ytd.expense.budget), A(f.budget.ytd.expense.actual))}
          {row('Profit', A(f.budget.month.profit.budget), A(f.budget.month.profit.actual), A(f.budget.ytd.profit.budget), A(f.budget.ytd.profit.actual))}
          {f.budget.over.map((o: any) => row('  ' + o.name, A(o.budget), A(o.actual), A(o.diff), ''))}</tbody></table></div>
        : <p className="note">No active budget for the year: set one in Accounting › Budgets to compare.</p>}
      <div className="ent"><div className="col view"><div className="tw"><table className="rp"><thead><tr><th>Position at Month End</th><th className="num">₹</th></tr></thead>
        <tbody>{[['Cash and bank', f.position.cash], ['Trade receivables', f.position.receivables], ['Inventories', f.position.inventories], ['Trade payables', f.position.payables], ['Working capital (receivables + stock − payables)', f.position.working_capital], ['Borrowings', f.position.borrowings], ['Net worth', f.position.net_worth]]
          .map(([l, x]) => <tr key={l}><td>{l}</td><td className="num">{A(x)}</td></tr>)}</tbody></table></div></div>
        <div className="col view"><div className="tw"><table className="rp"><thead><tr><th>Key Ratios (year to date)</th><th className="num">Value</th></tr></thead>
          <tbody>{[['Gross margin', P(f.kpis.gross_margin)], ['Net margin', P(f.kpis.net_margin)], ['Current ratio', f.kpis.current_ratio ?? '—'], ['Debt-equity', f.kpis.debt_equity ?? '—'], ['Debtor days', f.kpis.debtor_days ?? '—'], ['Creditor days', f.kpis.creditor_days ?? '—'], ['Inventory days', f.kpis.inventory_days ?? '—']]
            .map(([l, x]) => <tr key={l as string}><td>{l}</td><td className="num">{x}</td></tr>)}</tbody></table></div></div></div>
      <div className="ent"><div className="col view"><div className="tw"><table className="rp"><thead><tr><th>Six-Month Trend</th><th className="num">Revenue</th><th className="num">Profit</th></tr></thead>
        <tbody>{f.trend.map((t: any) => <tr key={t.month}><td>{new Date(t.month + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</td><td className="num">{A(t.revenue)}</td><td className="num">{A(t.profit)}</td></tr>)}</tbody></table></div></div>
        <div className="col view"><div className="tw"><table className="rp"><thead><tr><th>Top Customers This Month</th><th className="num">Revenue</th></tr></thead>
          <tbody>{f.top_customers.length ? f.top_customers.map((t: any) => <tr key={t.name}><td>{t.name}</td><td className="num">{A(t.revenue)}</td></tr>) : <tr><td colSpan={2} className="empty">No sales this month.</td></tr>}</tbody></table></div></div></div>
      <h2 data-sn="2">Management Commentary</h2>
      {fin ? <p className="mis-c">{m.commentary}</p> : <><textarea className="in no-print" rows={7} value={com} onChange={e => setText(e.target.value)} placeholder="Results, margins, cash, what the board should note…" />
        <p className="mis-c print-only">{com}</p><div className="no-print"><button className="btn" onClick={ai} disabled={busy}>{busy ? 'Writing…' : 'Draft with AI'}</button></div></>}
    </div>}
    {packs && packs.length > 0 && <div className="cd no-print"><h2 data-sn="3">Saved Packs</h2><div className="tw"><table className="rp"><tbody>{packs.map(p => <tr key={p.month} className="click" onClick={() => { setMonth(p.month); setText(null); setFresh(0); }}><td>{p.month}</td><td>{p.status === 'final' ? 'Final' : 'Draft'}</td><td>{ddmmyyyy(p.made_on)}</td></tr>)}</tbody></table></div></div>}
  </>;
}

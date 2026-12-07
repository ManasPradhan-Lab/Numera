// MRP1 Material Planning (MFG-06), CS01 Product Costing (MFG-08), SCR1 Scrap and By-products (MFG-05).
import { useState } from 'react';
import { useLoad, ddmmyyyy, DateInput } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number | null) => n == null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q3 = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const TABS: Record<string, string> = { MRP1: 'Material Planning', WIP1: 'Work in Progress', CS01: 'Product Costing', SCR1: 'Scrap and By-products' };

export function MfgPlan({ tab, go }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'MRP1';
  const { p, setP, qs, ready } = usePeriod();
  const { data: plan, err: e1 } = useLoad<any>(t === 'MRP1' ? '/api/mfg/mrp' : null);
  const { data: cost, err: e2 } = useLoad<any>(t === 'CS01' && ready ? `/api/mfg/costing?${qs}` : null);
  const { data: scrap, err: e3 } = useLoad<any>(t === 'SCR1' && ready ? `/api/mfg/scrap?${qs}` : null);
  const [on, setOn] = useState(new Date().toLocaleDateString('en-CA'));
  const { data: wip, err: e4 } = useLoad<any>(t === 'WIP1' ? `/api/mfg/wip?on=${on}` : null);
  const err = e1 || e2 || e3 || e4;
  const exp = () => {
    if (t === 'CS01' && cost) csv(`Product costing ${p.from} to ${p.to}`, [['Product', 'Qty made', 'Material', 'Labour and overheads', 'By-product credit', 'Total', 'Cost per unit', 'Standard', 'Variance %'],
      ...cost.rows.map((r: any) => [r.item, r.qty, r.material, r.extra, r.credit, r.total, r.unit, r.standard ?? '', r.variance ?? ''])]);
    if (t === 'SCR1' && scrap) csv(`Scrap ${p.from} to ${p.to}`, [['Item', 'Kind', 'Made', 'Value', 'Sold', 'Sale value', 'In stock'], ...scrap.rows.map((r: any) => [r.item, r.kind, r.made, r.made_value, r.sold, r.sold_value, r.in_stock])]);
    if (t === 'WIP1' && wip) csv(`Work in progress ${wip.on}`, [['Order', 'Date', 'Product', 'Material', 'Qty', 'Rate', 'Value'], ...wip.rows.flatMap((r: any) => r.lines.map((l: any) => [r.number, r.date, r.product, l.item, l.qty, l.rate, l.value]))]);
    if (t === 'MRP1' && plan) csv(`Material plan ${plan.on}`, [['Item', 'Needed', 'In stock', 'On order', 'To buy', 'For'], ...plan.buy.map((r: any) => [r.item, r.needed, r.in_stock, r.on_order, r.to_buy, r.for.join('; ')])]);
  };
  return <div>
    <div className="path">Inventory › Manufacturing › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'MRP1' ? 'What to make for open sales orders (after stock and production already under way), and the materials to buy for that and for open production orders (after stock and purchase orders).'
      : t === 'WIP1' ? 'Materials issued to production orders and not yet used, by order, valued at stock rates. They stay in stock (in the Work in Progress godown), so the balance sheet does not change; this shows where the goods are.'
      : t === 'CS01' ? 'Actual cost per unit of each product made in the period: materials consumed, labour and overheads added on the production entry, less scrap and by-products at their set rate. Standard is the default bill of materials at today’s stock rates.'
      : 'Scrap and by-products made in production (at their set rate), sold in the period, and in stock. Sell scrap with GST at its own rate and HSN.'}</p></div>
      {t === 'WIP1' ? <div className="tools rp-bar"><DateInput className="in" value={on} onChange={e => setOn(e.target.value)} /><button className="btn" onClick={exp} disabled={!wip}>Export</button></div>
        : t === 'MRP1' ? <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!plan}>Export</button></div> : <PeriodBar p={p} setP={setP} onCsv={exp} />}</div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}

    {t === 'MRP1' && plan && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Products to make</span><b>{plan.make.filter((x: any) => x.to_make > 0).length}</b></div><div className="cd"><span>Materials to buy</span><b>{plan.buy.filter((x: any) => x.to_buy > 0).length}</b></div>
        <div className="cd"><span>Value to buy (stock rates)</span><b>₹{f2(plan.buy_value)}</b></div></div>
      <div className="cd"><h2 data-sn="1">Make</h2><div className="tw"><table className="rp"><thead><tr><th>Product</th><th className="num">On Sales Orders</th><th className="num">In Stock</th><th className="num">In Production</th><th className="num">To Make</th><th></th></tr></thead>
        <tbody>{plan.make.length ? plan.make.map((m: any) => <tr key={m.item_id}><td><b>{m.item}</b><small>{m.orders.join(', ')}{!m.bom_id ? ' · no bill of materials (bought in)' : ''}</small></td><td className="num">{q3(m.ordered)}</td>
          <td className="num">{q3(m.in_stock)}</td><td className="num">{q3(m.in_production)}</td><td className="num"><b>{q3(m.to_make || m.to_buy)}</b></td>
          <td className="row-act">{m.to_make > 0 && <button className="btn t" onClick={() => go('PRD1')}>Production Order</button>}</td></tr>)
          : <tr><td colSpan={6} className="empty">No open sales orders.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Buy</h2><div className="tw"><table className="rp"><thead><tr><th>Material</th><th className="num">Needed</th><th className="num">In Stock</th><th className="num">On Order</th><th className="num">To Buy</th><th className="num">Value ₹</th><th></th></tr></thead>
        <tbody>{plan.buy.length ? plan.buy.map((m: any) => <tr key={m.item_id}><td><b>{m.item}</b><small>for {m.for.join(', ')}</small></td><td className="num">{q3(m.needed)} {m.uqc}</td><td className="num">{q3(m.in_stock)}</td>
          <td className="num">{q3(m.on_order)}</td><td className="num"><b>{q3(m.to_buy)}</b></td><td className="num">{f2(m.to_buy * m.rate)}</td>
          <td className="row-act">{m.to_buy > 0 && <button className="btn t" onClick={() => go('PO01')}>Purchase Order</button>}</td></tr>)
          : <tr><td colSpan={7} className="empty">Nothing to buy.</td></tr>}</tbody></table></div><p className="note">As on {ddmmyyyy(plan.on)}.</p></div>
    </div>}

    {t === 'WIP1' && wip && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Orders with WIP</span><b>{wip.rows.length}</b></div><div className="cd"><span>WIP value</span><b>₹{f2(wip.total)}</b></div>
        <div className="cd"><span>{wip.godown.name} stock</span><b>₹{f2(wip.godown_value)}</b></div></div>
      <div className="cd">{wip.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Material</th><th className="num">Qty</th><th className="num">Rate ₹</th><th className="num">Value ₹</th></tr></thead>
        <tbody>{wip.rows.map((r: any) => r.lines.map((l: any, k: number) => <tr key={r.order_id + l.item_id}>{k === 0 && <td rowSpan={r.lines.length}><b>{r.number}</b><small>{r.product} · {ddmmyyyy(r.date)} · {r.days} days</small>
          {r.flag && <span className={'pill ' + (r.flag === 'left_in_wip' ? 'bad' : 'warn')}>{r.flag === 'left_in_wip' ? `Order ${r.status}: return to store` : 'Over 30 days'}</span>}</td>}
          <td>{l.item}</td><td className="num">{q3(l.qty)} {l.uqc}</td><td className="num">{f2(l.rate)}</td><td className="num">{f2(l.value)}</td></tr>))}</tbody></table></div>
          : <p className="note cd-pad">Nothing in Work in Progress. Issue materials from a <button className="lnk" onClick={() => go('PRD1')}>Production Order</button>.</p>}
        {Math.abs(wip.untagged) >= 0.01 && <p className="note">₹{f2(wip.untagged)} of stock in {wip.godown.name} is not tagged to any production order (moved there by a plain stock transfer).</p>}</div>
    </div>}

    {t === 'CS01' && cost && <div className="cd">{cost.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Product</th><th className="num">Made</th><th className="num">Material ₹/unit</th><th className="num">Labour, Overheads ₹/unit</th><th className="num">Scrap Credit ₹/unit</th><th className="num">Cost ₹/unit</th><th className="num">Standard ₹/unit</th><th className="num">Variance</th></tr></thead>
      <tbody>{cost.rows.map((r: any) => <tr key={r.item_id}><td><b>{r.item}</b><small>{r.entries} production entr{r.entries === 1 ? 'y' : 'ies'} · total ₹{f2(r.total)}</small></td><td className="num">{q3(r.qty)} {r.uqc}</td>
        <td className="num">{f2(r.per_unit.material)}</td><td className="num">{f2(r.per_unit.extra)}</td><td className="num">{f2(r.per_unit.credit)}</td><td className="num"><b>{f2(r.unit)}</b></td><td className="num">{f2(r.standard)}</td>
        <td className="num">{r.variance != null && <span className={'pill ' + (r.variance > 5 ? 'bad' : r.variance < -5 ? 'ok' : 'info')}>{r.variance > 0 ? '+' : ''}{r.variance}%</span>}</td></tr>)}</tbody></table></div>
      : <p className="note cd-pad">Nothing produced in this period. Record production in <button className="lnk" onClick={() => go('SJ01')}>Stock Journal</button> from a bill of materials.</p>}</div>}

    {t === 'SCR1' && scrap && <div className="cd">{scrap.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Made</th><th className="num">At Set Rate ₹</th><th className="num">Sold</th><th className="num">Sale Value ₹</th><th className="num">Gain per Unit ₹</th><th className="num">In Stock</th><th className="num">Stock Value ₹</th></tr></thead>
      <tbody>{scrap.rows.map((r: any) => <tr key={r.item_id}><td><b>{r.item}</b><small>{r.kind === 'byproduct' ? 'By-product' : 'Scrap'}</small></td><td className="num">{q3(r.made)}</td><td className="num">{f2(r.made_value)}</td>
        <td className="num">{q3(r.sold)}</td><td className="num">{f2(r.sold_value)}</td><td className="num">{f2(r.realised)}</td><td className="num">{q3(r.in_stock)}</td><td className="num">{f2(r.stock_value)}</td></tr>)}</tbody></table></div>
      : <p className="note cd-pad">No scrap or by-products in any bill of materials yet.</p>}</div>}
  </div>;
}

// MG01 Margin Guard (AI-13): sales in the period whose items went below cost or below the minimum margin, after
// discounts and schemes, against cost on the day of sale. The same check warns on the Sales Invoice while it is made.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const LV: Record<string, [string, string]> = { below_cost: ['Below Cost', 'bad'], below_min: ['Below Minimum', 'warn'] };

export function MarginGuard({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [only, setOnly] = useState('');
  const { data: r, err } = useLoad<any>(ready ? `/api/margin/report?${qs}` : null);
  const rows = (r?.rows || []).filter((x: any) => !only || x.level === only);
  const exp = () => r && csv(`Margin guard ${r.from} to ${r.to}`, [['Date', 'Invoice', 'Customer', 'Item', 'Qty', 'Selling rate', 'Cost', 'Margin %', 'Minimum %', 'Status', 'Loss'],
    ...r.rows.map((x: any) => [x.date, x.number, x.party, x.name, x.qty, x.sell, x.cost, x.margin, x.min, LV[x.level][0], x.loss])]);
  return <div>
    <div className="path">Sales › Checks › <b>Margin Guard</b></div>
    <div className="ph"><div><h1>Margin Guard</h1><p>Sales whose selling price, after discounts and free goods, went below cost or below the minimum margin. Cost is the item's cost on the day of sale by its valuation method. The Sales Invoice warns while the invoice is being made; set the minimum margin and whether to block in Company Settings, Sales, or per item.</p></div>
      <div className="tools"><PeriodBar p={p} setP={setP} onCsv={exp} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Invoices Checked</span><b>{r.invoices}</b></div><div className="cd"><span>Below Cost</span><b className={r.totals.belowCost ? 'neg-t' : ''}>{r.totals.belowCost}</b></div>
        <div className="cd"><span>Below Minimum Margin</span><b>{r.totals.belowMin}</b></div><div className="cd"><span>Sold Under Cost By</span><b>₹{f2(r.totals.loss)}</b></div></div>
      <div className="cd"><div className="tabs">{[['', 'All'], ['below_cost', 'Below Cost'], ['below_min', 'Below Minimum']].map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{n}</button>)}</div>
        {rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th>Item</th><th className="num">Qty</th><th className="num">Selling ₹</th><th className="num">Cost ₹</th><th className="num">Margin</th><th>Status</th><th className="num">Loss ₹</th></tr></thead>
          <tbody>{rows.map((x: any, i: number) => <tr key={i} className="click" onClick={() => openInvoicePrint(x.voucher_id, go)}><td>{ddmmyyyy(x.date)}</td><td className="code">{x.number}</td><td>{x.party}</td><td>{x.name}</td>
            <td className="num">{x.qty} {x.uqc}</td><td className="num">{f2(x.sell)}</td><td className="num">{f2(x.cost)}</td><td className="num">{x.margin}%{x.min ? <small>min {x.min}%</small> : null}</td>
            <td><span className={'pill ' + LV[x.level][1]}>{LV[x.level][0]}</span></td><td className="num">{x.loss ? f2(x.loss) : ''}</td></tr>)}</tbody></table></div>
          : <p className="note cd-pad">No sale below cost{r.rows.length ? ' in this view' : ' or minimum margin in this period'}.</p>}
      </div></div>}
  </div>;
}

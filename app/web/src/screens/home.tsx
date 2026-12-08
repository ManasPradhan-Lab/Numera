// HOME: Dashboard (PLT-05). Sales, purchases, cash, stock and dues at a glance, for this month and the financial year to date.
// Every figure opens the report it comes from, so the numbers here always match the books.
import { useEffect, useState } from 'react';
import { api, inr, rupee } from '../lib/api';
import { Icon } from '../lib/icons';
import { openLedger } from './ledgerreport';
import type { Ctx } from '../shell/Shell';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mon = (m: string) => MON[+m.slice(5, 7) - 1];
const rs = (n: number) => rupee(n);
const trim = (n: number, d: number) => n.toFixed(d).replace(/\.0$/, '');
/** Short Indian form for axes and tiles: 12.5 L, 1.2 Cr, 45 k. */
const short = (n: number) => { const a = Math.abs(n), s = n < 0 ? '-' : '';
  return a >= 1e7 ? `${s}${trim(a / 1e7, a >= 1e8 ? 0 : 1)} Cr` : a >= 1e5 ? `${s}${trim(a / 1e5, a >= 1e6 ? 0 : 1)} L` : a >= 1e3 ? `${s}${Math.round(a / 1e3)} k` : `${s}${Math.round(a)}`; };
const nice = (v: number) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };

type Month = { month: string; sales: number; purchases: number; moneyIn: number; moneyOut: number };

/** Sales and purchases by month: grouped bars on one axis, legend, hover tooltip, and a table view. */
function MonthChart({ months }: { months: Month[] }) {
  const [hov, setHov] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 640, H = 210, L = 44, B = 22, T = 8, R = 6;
  const max = nice(Math.max(...months.flatMap(m => [m.sales, m.purchases]), 0) / 4) * 4;
  const cw = (W - L - R) / Math.max(months.length, 1), bw = Math.min(18, (cw - 10) / 2);
  const y = (v: number) => T + (H - T - B) * (1 - Math.max(v, 0) / max);
  const bar = (x: number, v: number) => { const top = y(v), base = H - B, r = Math.min(4, (base - top) / 2, bw / 2);
    return v <= 0 ? '' : `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bw - r}Q${x + bw},${top} ${x + bw},${top + r}V${base}Z`; };
  const h = hov != null ? months[hov] : null;
  return <div className="dash-ch">
    <div className="dash-lg"><span><i className="s1" />Sales</span><span><i className="s2" />Purchases</span>
      <button className="btn t" onClick={() => setTable(!table)}>{table ? 'Chart' : 'Table'}</button></div>
    {table ? <table className="rp"><thead><tr><th>Month</th><th className="num">Sales</th><th className="num">Purchases</th><th className="num">Money In</th><th className="num">Money Out</th></tr></thead>
      <tbody>{months.map(m => <tr key={m.month}><td>{mon(m.month)} {m.month.slice(0, 4)}</td><td className="num">{inr(m.sales)}</td><td className="num">{inr(m.purchases)}</td><td className="num">{inr(m.moneyIn)}</td><td className="num">{inr(m.moneyOut)}</td></tr>)}</tbody></table>
      : <div className="dash-plot" onMouseLeave={() => setHov(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales and purchases by month">
          {[0, 1, 2, 3, 4].map(k => { const v = max * k / 4; return <g key={k}><line className="gl" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text className="ax" x={L - 6} y={y(v) + 4} textAnchor="end">{short(v)}</text></g>; })}
          {months.map((m, i) => { const x0 = L + i * cw, x = x0 + (cw - 2 * bw - 2) / 2;
            return <g key={m.month} className={hov === i ? 'on' : ''}>
              {hov === i && <rect className="hl" x={x0 + 2} y={T} width={cw - 4} height={H - T - B} />}
              <path className="s1" d={bar(x, m.sales)} /><path className="s2" d={bar(x + bw + 2, m.purchases)} />
              <text className="ax" x={x0 + cw / 2} y={H - 6} textAnchor="middle">{mon(m.month)}</text>
              <rect className="hit" x={x0} y={0} width={cw} height={H} onMouseEnter={() => setHov(i)} />
            </g>; })}
        </svg>
        {h && <div className={'dash-tip ' + (hov! >= months.length / 2 ? 'l' : 'r')} style={{ left: `${((L + (hov! + (hov! >= months.length / 2 ? 0 : 1)) * cw) / W) * 100}%` }}>
          <b>{mon(h.month)} {h.month.slice(0, 4)}</b><span><i className="s1" />Sales<em>{rs(h.sales)}</em></span><span><i className="s2" />Purchases<em>{rs(h.purchases)}</em></span>
          <span className="m">Money in<em>{rs(h.moneyIn)}</em></span><span className="m">Money out<em>{rs(h.moneyOut)}</em></span></div>}
      </div>}
  </div>;
}

/** Ageing as one horizontal bar per bucket (single series, so no legend). */
function Ageing({ d, overdueFrom = 1 }: { d: any; overdueFrom?: number }) {
  const max = Math.max(...d.buckets.map((b: any) => b.amount), 1);
  return <div className="bars">{d.buckets.map((b: any, i: number) =>
    <div key={b.key} className={'br dash-br' + (i >= overdueFrom && b.amount > 0 ? ' late' : '')} title={`${b.label}: ${rs(b.amount)}`}>
      <small>{b.label}</small><div><span style={{ width: `${(b.amount / max) * 100}%` }} /></div><em>{short(b.amount)}</em></div>)}</div>;
}

export function Home({ go }: Ctx) {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api('/api/dashboard').then(setD).catch(() => setD(false)); }, []);
  // the signed-in person's first name (was fixed text; every customer now has their own users)
  const [who, setWho] = useState(''); useEffect(() => { api<any>('/api/auth/me').then(r => setWho(String(r?.user?.name || '').split(' ')[0])).catch(() => {}); }, []);
  const hr = new Date().getHours();
  const chg = d && d.month.salesLast > 0 ? Math.round((d.month.sales - d.month.salesLast) / d.month.salesLast * 100) : null;
  return <>
    <div className="path">Home › <b>Dashboard</b></div>
    <div className="ph"><div><h1>{hr < 12 ? 'Good Morning' : hr < 17 ? 'Good Afternoon' : 'Good Evening'}{who ? ', ' + who : ''}</h1>
      <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{d ? ` · ${d.fy.label}, figures up to today` : ''}</p></div>
      <div className="tools"><button className="btn" onClick={() => go('DB01')}><Icon k="doc" />Day Book</button><button className="btn p" onClick={() => go('SI01')}><Icon k="plus" />New Sales Invoice</button></div></div>
    {d === false && <p className="note">The dashboard could not be loaded. Check that the server is running.</p>}
    {d && <>
      <section className="kp dash-kp">
        <button onClick={() => go('DB01')}><small>Sales this month</small><b>{rs(d.month.sales)}</b>
          <span className="note">{chg == null ? 'No sales last month to this date' : `${chg >= 0 ? '▲' : '▼'} ${Math.abs(chg)}% on last month to this date`}</span></button>
        <button onClick={() => go('PL01')}><small>Sales this year</small><b>{rs(d.year.sales)}</b><span className="note">Purchases {rs(d.year.purchases)}</span></button>
        <button onClick={() => go('PL01')}><small>Profit this year</small><b>{d.year.profit == null ? '—' : rs(d.year.profit)}</b><span className="note">{d.year.grossProfit == null ? '' : `Gross profit ${rs(d.year.grossProfit)}`}</span></button>
        <button onClick={() => go('CF01')}><small>Cash and bank</small><b>{rs(d.cash.total)}</b><span className="note">{d.cash.ledgers.length} account{d.cash.ledgers.length === 1 ? '' : 's'}</span></button>
      </section>
      <section className="kp dash-kp">
        <button onClick={() => go('AR01')}><small>Customers owe</small><b>{d.receivable ? rs(d.receivable.total) : '—'}</b>
          <span className={'note' + (d.receivable?.overdue > 0 ? ' late' : '')}>{d.receivable ? `${rs(d.receivable.overdue)} overdue` : 'Not open to your role'}</span></button>
        <button onClick={() => go('AP01')}><small>We owe suppliers</small><b>{d.payable ? rs(d.payable.total) : '—'}</b>
          <span className="note">{d.payable ? `${rs(d.payable.overdue)} past due` : 'Not open to your role'}</span></button>
        <button onClick={() => go('ST01')}><small>Stock value</small><b>{d.stock ? rs(d.stock.value) : '—'}</b>
          <span className="note">{d.stock ? `${d.stock.items} items${d.stock.belowReorder ? `, ${d.stock.belowReorder} below reorder` : ''}` : 'Not open to your role'}</span></button>
        <button onClick={() => go('CF01')}><small>Money in and out this year</small><b>{rs(d.year.moneyIn - d.year.moneyOut)}</b>
          <span className="note">In {short(d.year.moneyIn)}, out {short(d.year.moneyOut)}</span></button>
      </section>
      <div className="g"><div className="col">
        <div className="cd"><h2 data-sn="1">Sales and Purchases by Month<button className="btn t" onClick={() => go('PL01')}>Profit and Loss</button></h2><MonthChart months={d.months} /></div>
        <div className="cd"><h2 data-sn="2">Top Customers This Year<button className="btn t" onClick={() => go('AR01')}>Receivables</button></h2>
          {d.topCustomers.length ? <table className="rp"><tbody>{d.topCustomers.map((p: any) => <tr key={p.id} className="click" onClick={() => openLedger(p.id, go)}>
            <td>{p.name}</td><td className="num">{rs(p.amount)}</td><td className="num note">{d.year.sales ? Math.round(p.amount / d.year.sales * 100) : 0}%</td></tr>)}</tbody></table>
            : <p className="cd-pad note">No sales yet this year.</p>}</div>
        <div className="cd"><h2 data-sn="3">Top Items This Year<button className="btn t" onClick={() => go('ST01')}>Stock Summary</button></h2>
          {d.topItems.length ? <table className="rp"><thead><tr><th>Item</th><th className="num">Quantity</th><th className="num">Sold (before GST)</th></tr></thead>
            <tbody>{d.topItems.map((i: any) => <tr key={i.id}><td>{i.name}</td><td className="num">{inr(i.qty, i.qty % 1 ? 2 : 0)} {i.uqc}</td><td className="num">{rs(i.amount)}</td></tr>)}</tbody></table>
            : <p className="cd-pad note">No item sales yet this year.</p>}</div>
      </div><div className="col">
        <div className="cd"><h2 data-sn="4">Cash and Bank<button className="btn t" onClick={() => go('BR01')}>Reconcile</button></h2><ul className="ls">
          {d.cash.ledgers.map((l: any) => <li key={l.id}><button onClick={() => openLedger(l.id, go)}>{l.name}</button><span className="r num">{rs(l.balance)}</span></li>)}
          {!d.cash.ledgers.length && <li className="note">No cash or bank balance.</li>}</ul></div>
        {d.receivable && <div className="cd"><h2 data-sn="5">Customers Owe, by Age<button className="btn t" onClick={() => go('CD01')}>Collections</button></h2><Ageing d={d.receivable} /></div>}
        {d.payable && <div className="cd"><h2 data-sn="6">We Owe Suppliers, by Age<button className="btn t" onClick={() => go('AP01')}>Payables</button></h2><Ageing d={d.payable} /></div>}
      </div></div>
    </>}
  </>;
}

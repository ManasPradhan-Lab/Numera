// DMS-01..04 Dealers and distributors: DLR1 Dealers (set-up, credit, private order link, stock count and dealer stock),
// DLO1 Dealer Orders (credit-checked, approve into a sales order), SEC1 Secondary Sales, SCL1 Schemes and Claims,
// FV01 Field Visits (check-in/out, beat compliance); and DealerPortal, the dealer's own ordering page (private link, no sign-in).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';
import { DealerAccount } from './dealerplus';

const TABS: Record<string, string> = { DLR1: 'Dealers', DLO1: 'Dealer Orders', SEC1: 'Secondary Sales', SCL1: 'Scheme Claims', FV01: 'Field Visits' };
const STATE: Record<string, [string, string]> = { active: ['Active', 'ok'], hold: ['On hold', 'bad'], closed: ['Closed', 'mute'], placed: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'],
  cancelled: ['Cancelled', 'mute'], claimed: ['Claimed', 'warn'], settled: ['Settled', 'ok'] };
const TIER: Record<string, string> = { distributor: 'Distributor', dealer: 'Dealer', retailer: 'Retailer' };
const OUT: Record<string, string> = { order: 'Order taken', collection: 'Payment collected', no_order: 'No order', closed: 'Shop closed', complaint: 'Complaint' };
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const linkFor = (t: string) => `${location.origin}${location.pathname}#/dealer/${t}`;
const Credit = ({ c }: { c: any }) => <small className={c.overdue > 0 || (c.available != null && c.available < 0) ? 'neg-t' : ''}>{c.limit != null ? `limit ${rs(c.limit)}, free ${rs(c.available)}` : 'no limit'}{c.overdue > 0 ? `, ${rs(c.overdue)} overdue` : ''}</small>;

export function DealerScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'DLR1';
  return <div>
    <div className="path">Sales › Dealers › <b>{TABS[t]}</b></div>
    {t === 'DLR1' && <Dealers {...c} />}{t === 'DLO1' && <Orders {...c} />}{t === 'SEC1' && <Secondary {...c} />}{t === 'SCL1' && <Schemes {...c} />}{t === 'FV01' && <Visits {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/dealers-summary'); if (!s) return null;
  return <section className="kp">{[['Dealers', `${s.dealers}${s.on_hold ? ` · ${s.on_hold} on hold` : ''}`], ['Orders Waiting', `${s.placed} · ${rs(s.placed_value)}`], ['Claims to Check', s.claims]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}
const Lines = ({ items, lines, set }: { items: any[]; lines: any[]; set: (l: any[]) => void }) => <>
  <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th></tr></thead>
    <tbody>{lines.map((l, i) => <tr key={i}><td><select className="in" aria-label={'item ' + (i + 1)} value={l.item_id} onChange={e => set(lines.map((x, j) => j === i ? { ...x, item_id: e.target.value } : x))}><option value="">Choose…</option>{items.filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
      <td><input className="in num" aria-label={'qty ' + (i + 1)} inputMode="decimal" value={l.qty} onChange={e => set(lines.map((x, j) => j === i ? { ...x, qty: e.target.value } : x))} /></td></tr>)}</tbody></table></div>
  <button className="btn" onClick={() => set([...lines, { item_id: '', qty: '' }])}>Add Item</button></>;

// ---------- DLR1 ----------
function Dealers({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/dealers'); const { data: ledgers } = useLoad<any[]>('/api/ledgers'); const { data: men } = useLoad<any[]>('/api/salesmen'); const { data: items } = useLoad<any[]>('/api/items');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [mode, setMode] = useState(''); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState(''); const [link, setLink] = useState('');
  const { data: stock, reload: reloadStock } = useLoad<any>(sel ? `/api/dealers/${sel.id}/stock` : null);
  const customers = (ledgers ?? []).filter(l => l.group_code === 'sd'); const dists = (list ?? []).filter(d => d.tier === 'distributor' && d.id !== f?.id);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const run = async (fn: () => Promise<any>, m: (r: any) => string, after?: (r: any) => void) => { setMsg(''); try { const r = await fn(); toast(m(r)); setMode(''); after?.(r); reload(); reloadStock(); } catch (e: any) { setMsg(e.message); } };
  const save = () => run(() => f.id ? send('PUT', '/api/dealers/' + f.id, f) : send('POST', '/api/dealers', f), () => 'Dealer saved', () => setF(null));
  const exp = () => list && csv('Dealers', [['Dealer', 'Type', 'Under', 'Territory', 'Salesman', 'Credit limit', 'Balance', 'Orders waiting', 'Overdue', 'Status'], ...list.map(d => [d.name, TIER[d.tier], d.parent ?? '', d.territory ?? '', d.salesman ?? '', d.credit.limit ?? '', d.credit.balance, d.credit.open_orders, d.credit.overdue, STATE[d.status]?.[0]])]);
  return <>
    <div className="ph"><div><h1>Dealers</h1><p>Distributors, dealers and retailers you sell through. Each is a customer ledger with a credit limit; add the type, who they buy through, territory and salesman. Give a dealer a private link to order, report their own sales and claim schemes without signing in.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ ledger_id: '', tier: 'dealer', parent_id: '', territory: '', salesman_id: '', min_order: '' }); }}>New Dealer</button></div></div>
    <Tabs t="DLR1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Dealer</th><th>Type</th><th>Territory</th><th className="num">Balance</th><th className="num">Orders Waiting</th><th>Credit</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(d => <tr key={d.id} className="click" onClick={() => { setMsg(''); setF(null); setMode(''); setLink(''); setSel(d); }}><td>{d.name}{d.parent ? <small>under {d.parent}</small> : null}</td><td>{TIER[d.tier]}</td><td>{d.territory ?? ''}{d.salesman ? <small>{d.salesman}</small> : null}</td>
        <td className="num">{amt(d.credit.balance)}</td><td className="num">{amt(d.credit.open_orders)}</td><td><Credit c={d.credit} /></td><td><Pill s={d.status} />{d.link_live ? <small>link till {ddmmyyyy(d.link_expires)}</small> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No dealers yet. Set one up with New Dealer.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && !f && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.name}</h2>
        <p className="note">{TIER[sel.tier]}{sel.parent ? ` under ${sel.parent}` : ''}. Balance {rs(sel.credit.balance)}, orders waiting {rs(sel.credit.open_orders)}{sel.credit.limit != null ? `, credit limit ${rs(sel.credit.limit)}` : ''}{sel.min_order ? `, minimum order ${rs(sel.min_order)}` : ''}.{sel.status === 'hold' ? ` On hold: ${sel.hold_reason}.` : ''}</p>
        {link && <div className="tw"><table className="rp"><tbody><tr><td className="mono"><small>{link}</small></td><td><button className="btn" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button></td></tr></tbody></table></div>}
        <h2 data-sn="2">Stock at the Dealer</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Last Count</th><th className="num">Billed Since</th><th className="num">Sold Since</th><th className="num">In Hand</th><th className="num">Days Cover</th></tr></thead>
          <tbody>{stock?.items?.length ? stock.items.map((s: any) => <tr key={s.item_id}><td>{s.item}</td><td>{s.counted_on ? `${s.counted} on ${ddmmyyyy(s.counted_on)}` : 'not counted'}</td><td className="num">{s.billed_since}</td><td className="num">{s.sold_since}</td><td className="num">{s.closing} {s.uqc}</td>
            <td className={'num' + (s.cover_days > 60 ? ' neg-t' : '')}>{s.cover_days ?? ''}</td></tr>) : <tr><td colSpan={6} className="empty">{stock ? 'Nothing billed or counted yet.' : 'Loading…'}</td></tr>}</tbody></table></div>
        {mode === 'count' && <><h2 data-sn="3">Stock Count</h2><div className="fg"><label className="fld"><span>Counted On</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label></div>
          <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty Counted</th></tr></thead><tbody>{(items ?? []).filter(i => !i.is_service).map(i => <tr key={i.id}><td>{i.name}</td>
            <td><input className="in num" aria-label={'count ' + i.name} inputMode="decimal" value={x.q[i.id] ?? ''} onChange={e => setX({ ...x, q: { ...x.q, [i.id]: e.target.value } })} /></td></tr>)}</tbody></table></div></>}
        {mode === 'hold' && <div className="fg"><label className="fld wide"><span>Reason for Hold</span><input className="in" autoFocus value={x.hold_reason} onChange={e => setX({ ...x, hold_reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => { setMsg(''); setSel(null); setF({ ...sel, parent_id: sel.parent_id ?? '', territory: sel.territory ?? '', salesman_id: sel.salesman_id ?? '', min_order: sel.min_order || '' }); }}>Edit</button>
          {!mode && <button className="btn" onClick={() => run(() => send('POST', `/api/dealers/${sel.id}/link`, { days: 180 }), r => `Link valid till ${ddmmyyyy(r.expires)}`, r => setLink(linkFor(r.token)))}>{sel.link_live ? 'New Link' : 'Make Link'}</button>}
          {!mode && sel.link_live && <button className="btn" onClick={() => run(() => send('DELETE', `/api/dealers/${sel.id}/link`), () => 'Link withdrawn', () => { setLink(''); setSel({ ...sel, link_live: false }); })}>Withdraw Link</button>}
          {!mode && (sel.status === 'hold' ? <button className="btn" onClick={() => run(() => send('PUT', '/api/dealers/' + sel.id, { status: 'active' }), () => 'Hold lifted', () => setSel({ ...sel, status: 'active' }))}>Lift Hold</button>
            : <button className="btn" onClick={() => { setMsg(''); setMode('hold'); setX({ hold_reason: '' }); }}>Put on Hold</button>)}
          <span className="r"></span><button className="btn" onClick={() => { if (mode) setMode(''); else setSel(null); }}>Close</button>
          {!mode && <button className="btn p" onClick={() => { setMsg(''); setMode('count'); setX({ date: today(), q: {} }); }}>Enter Stock Count</button>}
          {mode === 'count' && <button className="btn p" onClick={() => run(() => send('PUT', `/api/dealers/${sel.id}/stock-count`, { date: x.date, lines: Object.entries(x.q).map(([item_id, qty]) => ({ item_id, qty })) }), r => `${r.items} items counted`)}>Save Count</button>}
          {mode === 'hold' && <button className="btn p" onClick={() => run(() => send('PUT', '/api/dealers/' + sel.id, { status: 'hold', hold_reason: x.hold_reason }), () => 'Dealer on hold: orders need the owner', () => setSel({ ...sel, status: 'hold', hold_reason: x.hold_reason }))}>Put on Hold</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="4">{f.id ? `Edit ${f.name}` : 'New Dealer'}</h2><div className="fg">
        {!f.id && <label className="fld wide"><span>Customer Ledger</span><select className="in" autoFocus value={f.ledger_id} onChange={e => set('ledger_id', e.target.value)}><option value="">Choose…</option>{customers.filter(l => !(list ?? []).some(d => d.ledger_id === l.id)).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
        <label className="fld"><span>Type</span><select className="in" value={f.tier} onChange={e => set('tier', e.target.value)}>{Object.entries(TIER).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {f.tier !== 'distributor' && <label className="fld"><span>Buys Through</span><select className="in" value={f.parent_id} onChange={e => set('parent_id', e.target.value)}><option value="">Direct from us</option>{dists.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        <label className="fld"><span>Territory</span><input className="in" value={f.territory} onChange={e => set('territory', e.target.value)} /></label>
        <label className="fld"><span>Salesman</span><select className="in" value={f.salesman_id} onChange={e => set('salesman_id', e.target.value)}><option value="">None</option>{(men ?? []).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="fld"><span>Minimum Order ₹ (before GST)</span><input className="in" inputMode="decimal" value={f.min_order} onChange={e => set('min_order', e.target.value)} /></label></div>
        <p className="note">Credit limit and credit days come from the customer ledger: change them there.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div></>;
}

// ---------- DLO1 ----------
function Orders({ go, toast }: Ctx) {
  const [status, setStatus] = useState('placed'); const { data: list, reload } = useLoad<any[]>('/api/dealer-orders' + (status ? '?status=' + status : ''));
  const { data: dealers } = useLoad<any[]>('/api/dealers'); const { data: items } = useLoad<any[]>('/api/items');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [mode, setMode] = useState(''); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setMode(''); setSel(null); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Dealer Orders', [['Order', 'Date', 'Dealer', 'From', 'Value', 'Credit', 'Status', 'Sales order'], ...list.map(o => [o.number, o.date, o.dealer, o.source, o.total, o.credit?.ok ? 'OK' : (o.credit?.reasons ?? []).join('; '), STATE[o.status]?.[0], o.sales_order ?? ''])]);
  return <>
    <div className="ph"><div><h1>Dealer Orders</h1><p>Orders from dealers' own links, from salesmen on visits and entered here. Each is priced from the dealer's price list and checked against credit limit, overdue bills and hold. Approving makes a sales order; an order that fails the check can only be approved by the owner.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option>{['placed', 'approved', 'rejected', 'cancelled'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ dealer_id: '', lines: [{ item_id: '', qty: '' }], note: '' }); }}>New Order</button></div></div>
    <Tabs t="DLO1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Dealer</th><th>From</th><th className="num">Value</th><th>Credit Check</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(o => <tr key={o.id} className="click" onClick={() => { setMsg(''); setF(null); setMode(''); setSel(o); }}><td className="mono">{o.number}<small>{ddmmyyyy(o.date)}</small></td><td>{o.dealer}<small>{TIER[o.tier]}</small></td>
        <td>{{ link: 'Dealer link', field: 'Field visit', office: 'Office' }[o.source as string]}</td><td className="num">{amt(o.total)}</td>
        <td>{o.credit?.ok ? <span className="pill ok">Within limit</span> : <><span className="pill bad">Check</span><small className="neg-t">{(o.credit?.reasons ?? []).join('; ')}</small></>}</td><td><Pill s={o.status} />{o.sales_order ? <small>{o.sales_order}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No orders here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.dealer}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Disc %</th><th className="num">Amount</th></tr></thead>
          <tbody>{sel.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}{l.scheme ? <small>{l.scheme}{l.free ? `: ${l.free} free` : ''}</small> : null}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{amt(l.rate)}</td><td className="num">{l.discount_pct || ''}</td><td className="num">{amt(l.amount)}</td></tr>)}
            <tr><td colSpan={4}><b>Total before GST</b></td><td className="num"><b>{amt(sel.total)}</b></td></tr></tbody></table></div>
        <p className="note">At order time: balance {rs(sel.credit?.balance)}, other orders waiting {rs(sel.credit?.open_orders)}{sel.credit?.limit != null ? `, limit ${rs(sel.credit.limit)}` : ''}.{sel.note ? ` Note: ${sel.note}` : ''}{sel.reason ? ` ${sel.reason}` : ''}</p>
        {mode && <div className="fg">{mode === 'approve' ? <label className="fld wide chkl"><input type="checkbox" checked={!!x.allow} onChange={e => setX({ ...x, allow: e.target.checked })} /> <span>Allow even if over credit, overdue or on hold (owner only)</span></label>
          : <label className="fld wide"><span>Reason</span><input className="in" autoFocus value={x.reason ?? ''} onChange={e => setX({ ...x, reason: e.target.value })} /></label>}</div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'placed' && !mode && <><button className="btn" onClick={() => { setMsg(''); setMode('reject'); setX({}); }}>Reject</button><button className="btn" onClick={() => { setMsg(''); setMode('cancel'); setX({}); }}>Cancel Order</button></>}
          {sel.sales_order_id && <button className="btn" onClick={() => go('SO01')}>Sales Orders</button>}
          <span className="r"></span><button className="btn" onClick={() => { if (mode) setMode(''); else setSel(null); }}>Close</button>
          {sel.status === 'placed' && (!mode || mode === 'approve') && <button className="btn p" onClick={() => mode ? run(() => send('POST', `/api/dealer-orders/${sel.id}/approve`, x), r => `${r.sales_order} made`) : (setMode('approve'), setX({ allow: false }))}>Approve</button>}
          {(mode === 'reject' || mode === 'cancel') && <button className="btn p" onClick={() => run(() => send('POST', `/api/dealer-orders/${sel.id}/${mode}`, x), () => mode === 'reject' ? 'Order rejected' : 'Order cancelled')}>{mode === 'reject' ? 'Reject' : 'Cancel Order'}</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Dealer Order</h2><div className="fg">
        <label className="fld wide"><span>Dealer</span><select className="in" autoFocus value={f.dealer_id} onChange={e => setF({ ...f, dealer_id: e.target.value })}><option value="">Choose…</option>{(dealers ?? []).filter(d => d.status !== 'closed').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div>
        <Lines items={items ?? []} lines={f.lines} set={l => setF({ ...f, lines: l })} />
        <div className="fg"><label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <p className="note">Rates come from the dealer's price list when the order is saved.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/dealer-orders', f), r => `${r.number} placed${r.credit.ok ? '' : ': credit check failed, owner to approve'}`)}>Place Order</button></div></div></div>}
    </div></>;
}

// ---------- SEC1 ----------
function Secondary({ go, toast }: Ctx) {
  const [p, setP] = useState({ from: plus(-29), to: today() }); const { data, reload } = useLoad<any>(`/api/dealer-secondary?from=${p.from}&to=${p.to}`);
  const { data: dealers } = useLoad<any[]>('/api/dealers'); const { data: items } = useLoad<any[]>('/api/items');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('POST', `/api/dealers/${f.dealer_id}/sales`, { ...f, lines: f.lines.map((l: any) => ({ ...l })) }); toast('Sale recorded'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => data && csv('Secondary Sales', [['Dealer', 'Type', 'Territory', 'Primary (billed)', 'Secondary (sold on)', 'Entries', 'Last sale', 'Stock qty', 'Slow items'], ...data.dealers.map((d: any) => [d.dealer, TIER[d.tier], d.territory ?? '', d.primary, d.secondary, d.entries, d.last_sale ?? '', d.stock_qty, d.slow])]);
  return <>
    <div className="ph"><div><h1>Secondary Sales</h1><p>What we billed to each distributor and dealer (primary) against what they sold on to retailers and customers (secondary), and the stock left with them. Dealers report sales on their link; you can also enter them here. Slow items have more than 60 days' cover.</p></div>
      <div className="tools rp-bar"><DateInput className="in" aria-label="from" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /><DateInput className="in" aria-label="to" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} />
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn p" onClick={() => { setMsg(''); setF({ dealer_id: '', date: today(), retailer: '', lines: [{ item_id: '', qty: '', value: '' }] }); }}>Record Sale</button></div></div>
    <Tabs t="SEC1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Dealer</th><th>Territory</th><th className="num">Primary</th><th className="num">Secondary</th><th className="num">Sell-through</th><th>Last Sale</th><th className="num">Stock Qty</th><th className="num">Slow Items</th></tr></thead>
      <tbody>{data?.dealers?.length ? data.dealers.map((d: any) => <tr key={d.dealer_id}><td>{d.dealer}<small>{TIER[d.tier]}</small></td><td>{d.territory ?? ''}</td><td className="num">{amt(d.primary)}</td><td className="num">{amt(d.secondary)}</td>
        <td className="num">{d.primary > 0 ? Math.round(d.secondary / d.primary * 100) + '%' : ''}</td><td>{d.last_sale ? ddmmyyyy(d.last_sale) : <small className="neg-t">none reported</small>}</td><td className="num">{d.stock_qty}</td><td className={'num' + (d.slow ? ' neg-t' : '')}>{d.slow || ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'No distributors or dealers yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">Record Secondary Sale</h2><div className="fg">
        <label className="fld"><span>Dealer</span><select className="in" autoFocus value={f.dealer_id} onChange={e => setF({ ...f, dealer_id: e.target.value })}><option value="">Choose…</option>{(dealers ?? []).filter(d => d.tier !== 'retailer').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>Sold To</span><input className="in" value={f.retailer} placeholder="Retailer or customer" onChange={e => setF({ ...f, retailer: e.target.value })} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Value ₹</th></tr></thead><tbody>{f.lines.map((l: any, i: number) => { const L = (k: string, v: string) => setF({ ...f, lines: f.lines.map((y: any, j: number) => j === i ? { ...y, [k]: v } : y) }); return <tr key={i}>
          <td><select className="in" aria-label={'item ' + (i + 1)} value={l.item_id} onChange={e => L('item_id', e.target.value)}><option value="">Choose…</option>{(items ?? []).filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
          <td><input className="in num" aria-label={'qty ' + (i + 1)} value={l.qty} onChange={e => L('qty', e.target.value)} /></td><td><input className="in num" aria-label={'value ' + (i + 1)} value={l.value} onChange={e => L('value', e.target.value)} /></td></tr>; })}</tbody></table></div>
        <button className="btn" onClick={() => setF({ ...f, lines: [...f.lines, { item_id: '', qty: '', value: '' }] })}>Add Item</button><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div></>;
}

// ---------- SCL1 ----------
function Schemes({ go, toast }: Ctx) {
  const { data: prog, reload } = useLoad<any[]>('/api/dealer-schemes/progress'); const { data: list, reload: reloadS } = useLoad<any[]>('/api/dealer-schemes'); const { data: claims, reload: reloadC } = useLoad<any[]>('/api/dealer-claims'); const { data: items } = useLoad<any[]>('/api/items');
  const [f, setF] = useState<any>(null); const [k, setK] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setK(null); reload(); reloadS(); reloadC(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => prog && csv('Scheme Progress', [['Scheme', 'Dealer', 'Basis', 'Achieved', 'Earned', 'Next slab', 'Gap', 'Ended', 'Claim', 'Claim status'], ...prog.map(p => [p.code, p.dealer, p.basis, p.achieved, p.earned, p.next?.from ?? '', p.next?.gap ?? '', p.ended ? 'Yes' : 'No', p.claim?.number ?? '', p.claim?.status ?? ''])]);
  const S = (i: number, kk: string, v: string) => setF({ ...f, slabs: f.slabs.map((s: any, j: number) => j === i ? { ...s, [kk]: v } : s) });
  return <>
    <div className="ph"><div><h1>Scheme Claims</h1><p>Target schemes for distributors and dealers: a payout by slab on what we bill them in the scheme period, by value (% of sales) or by quantity (₹ a unit). Dealers see their progress on their link and claim once the scheme ends. Approved claims are settled by a financial credit note to the dealer's account.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!prog}>Export</button><button className="btn p" onClick={() => { setMsg(''); setK(null); setF({ code: '', name: '', valid_from: today(), valid_to: plus(90), basis: 'value', item_ids: [], tiers: ['dealer', 'distributor'], slabs: [{ from: '', pct: '', per_unit: '' }, { from: '', pct: '', per_unit: '' }] }); }}>New Scheme</button></div></div>
    <Tabs t="SCL1" go={go} /><Summary />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="3">Claims</h2><div className="tw"><table className="rp"><thead><tr><th>Claim</th><th>Dealer</th><th>Scheme</th><th className="num">Earned</th><th className="num">Claimed</th><th className="num">Approved</th><th>Status</th></tr></thead>
        <tbody>{claims?.length ? claims.map(c => <tr key={c.id} className="click" onClick={() => { setMsg(''); setF(null); setK(c); setX({ amount: '', note: '', date: today() }); }}><td className="mono">{c.number}<small>{ddmmyyyy(c.claimed_on)}</small></td><td>{c.dealer}</td><td>{c.scheme_code}<small>{c.scheme}</small></td>
          <td className="num">{amt(c.earned)}</td><td className="num">{amt(c.claimed)}</td><td className="num">{amt(c.approved)}</td><td><Pill s={c.status} />{c.voucher ? <small>{c.voucher}</small> : null}</td></tr>)
          : <tr><td colSpan={7} className="empty">{claims ? 'No claims yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="4">Progress</h2><div className="tw"><table className="rp"><thead><tr><th>Scheme</th><th>Dealer</th><th className="num">Achieved</th><th className="num">Earned</th><th>Next Slab</th><th>Claim</th></tr></thead>
        <tbody>{prog?.length ? prog.map(p => <tr key={p.scheme_id + p.dealer_id}><td>{p.code}<small>{p.ended ? 'ended ' : 'till '}{ddmmyyyy(p.valid_to)}</small></td><td>{p.dealer}</td><td className="num">{p.basis === 'value' ? amt(p.achieved) : p.achieved}</td><td className="num">{amt(p.earned)}</td>
          <td>{p.next ? <small>{p.basis === 'value' ? rs(p.next.gap) : p.next.gap + ' units'} more to reach {p.basis === 'value' ? rs(p.next.from) : p.next.from}</small> : p.slab ? <small>top slab</small> : null}</td>
          <td>{p.claim ? <><span className="mono">{p.claim.number}</span> <Pill s={p.claim.status} /></> : p.ended && p.earned > 0 ? <button className="btn" onClick={() => run(() => send('POST', '/api/dealer-claims', { dealer_id: p.dealer_id, scheme_id: p.scheme_id }), r => `${r.number} entered`)}>Enter Claim</button> : null}</td></tr>)
          : <tr><td colSpan={6} className="empty">{prog ? 'No schemes running. Start one with New Scheme.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {list?.length ? <div className="cd"><h2 data-sn="5">Schemes</h2><div className="tw"><table className="rp"><tbody>{list.map(s => <tr key={s.id}><td className="mono">{s.code}</td><td>{s.name}<small>{s.slabs.map((x: any) => s.basis === 'value' ? `${rs(x.from)}: ${x.pct}%` : `${x.from} units: ₹${x.per_unit}/unit`).join(' · ')}</small></td><td>{ddmmyyyy(s.valid_from)} to {ddmmyyyy(s.valid_to)}</td>
        <td>{s.status === 'active' ? <button className="btn" onClick={() => run(() => send('POST', `/api/dealer-schemes/${s.id}/close`), () => 'Scheme stopped')}>Stop</button> : <span className="pill mute">Stopped</span>}</td></tr>)}</tbody></table></div></div> : null}
    </div>
      {k && <div className="col view"><div className="cd"><h2 data-sn="6">{k.number} · {k.dealer}</h2>
        <p className="note">Scheme {k.scheme_code} {k.scheme}: achieved {amt(k.achieved)}, the slab gives {rs(k.earned)}; claimed {rs(k.claimed)}{k.approved != null ? `, approved ${rs(k.approved)}` : ''}.{k.note ? ` ${k.note}` : ''}</p>
        {k.status === 'claimed' && <div className="fg"><label className="fld"><span>Amount to Approve ₹</span><input className="in" placeholder={String(Math.min(k.claimed, k.earned))} value={x.amount} onChange={e => setX({ ...x, amount: e.target.value })} /></label>
          <label className="fld wide"><span>Note (needed to reject, or to approve above the slab)</span><input className="in" value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label></div>}
        {k.status === 'approved' && <div className="fg"><label className="fld"><span>Credit Note Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{k.status === 'claimed' && <button className="btn" onClick={() => run(() => send('POST', `/api/dealer-claims/${k.id}/reject`, x), () => 'Claim rejected')}>Reject</button>}
          <span className="r"></span><button className="btn" onClick={() => setK(null)}>Close</button>
          {k.status === 'claimed' && <button className="btn p" onClick={() => run(() => send('POST', `/api/dealer-claims/${k.id}/approve`, x), r => `Approved ${rs(r.approved)}`)}>Approve</button>}
          {k.status === 'approved' && <button className="btn p" onClick={() => run(() => send('POST', `/api/dealer-claims/${k.id}/settle`, x), r => `Credit note ${r.voucher} posted`)}>Settle by Credit Note</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="7">New Scheme</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} placeholder="DIWALI26" onChange={e => setF({ ...f, code: e.target.value })} /></label>
        <label className="fld wide"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></label>
        <label className="fld"><span>Target On</span><select className="in" value={f.basis} onChange={e => setF({ ...f, basis: e.target.value })}><option value="value">Value billed (₹)</option><option value="qty">Quantity billed</option></select></label>
        <label className="fld"><span>For</span><select className="in" value={f.tiers.join(',')} onChange={e => setF({ ...f, tiers: e.target.value.split(',') })}><option value="dealer,distributor">Distributors and dealers</option><option value="distributor">Distributors only</option><option value="dealer">Dealers only</option><option value="dealer,distributor,retailer">Everyone</option></select></label>
        <label className="fld wide"><span>Items (blank = all items)</span><select className="in" multiple size={4} value={f.item_ids} onChange={e => setF({ ...f, item_ids: [...e.target.selectedOptions].map(o => o.value) })}>{(items ?? []).filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th className="num">From {f.basis === 'value' ? '₹' : 'Qty'}</th><th className="num">{f.basis === 'value' ? 'Payout % of Value' : 'Payout ₹ a Unit'}</th></tr></thead><tbody>{f.slabs.map((s: any, i: number) => <tr key={i}>
          <td><input className="in num" aria-label={'slab from ' + (i + 1)} value={s.from} onChange={e => S(i, 'from', e.target.value)} /></td>
          <td><input className="in num" aria-label={'slab payout ' + (i + 1)} value={f.basis === 'value' ? s.pct : s.per_unit} onChange={e => S(i, f.basis === 'value' ? 'pct' : 'per_unit', e.target.value)} /></td></tr>)}</tbody></table></div>
        <button className="btn" onClick={() => setF({ ...f, slabs: [...f.slabs, { from: '', pct: '', per_unit: '' }] })}>Add Slab</button>
        <p className="note">The payout is on the whole amount once a slab is reached, worked out on GST-exclusive billing less returns in the period.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/dealer-schemes', f), () => 'Scheme started')}>Start Scheme</button></div></div></div>}
    </div></>;
}

// ---------- FV01 ----------
function Visits({ go, toast }: Ctx) {
  const [date, setDate] = useState(today()); const { data: beat, reload } = useLoad<any>('/api/field/beat?date=' + date); const { data: sum, reload: reloadSum } = useLoad<any>('/api/field/summary');
  const { data: men } = useLoad<any[]>('/api/salesmen'); const { data: dealers } = useLoad<any[]>('/api/dealers'); const { data: items } = useLoad<any[]>('/api/items');
  const [f, setF] = useState<any>(null); const [o, setO] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setO(null); reload(); reloadSum(); } catch (e: any) { setMsg(e.message); } };
  const where = () => new Promise<any>(res => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res({}), { timeout: 5000 }) : res({}));
  const rows = [...(beat?.plan ?? []).map((p: any) => ({ ...p, planned: true })), ...(beat?.extra ?? []).map((v: any) => ({ salesman_id: v.salesman_id, salesman: v.salesman, beat: '', dealer_id: v.dealer_id, dealer: v.dealer, visit: v, planned: false }))];
  return <>
    <div className="ph"><div><h1>Field Visits</h1><p>Salesmen check in at a dealer (with location from the phone when allowed) and check out with what happened: an order, a payment collected, no order and why. The beat plan shows who should be visited today from each salesman's beats; compliance is visits done against the plan.</p></div>
      <div className="tools rp-bar"><DateInput className="in" aria-label="date" value={date} onChange={e => setDate(e.target.value)} /><button className="btn p" onClick={() => { setMsg(''); setO(null); setF({ salesman_id: '', dealer_id: '' }); }}>Check In</button></div></div>
    <Tabs t="FV01" go={go} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Beat Plan · {ddmmyyyy(date)}</h2><div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th>Dealer</th><th>In</th><th>Out</th><th>Outcome</th><th className="num">Order</th><th className="num">Collected</th></tr></thead>
        <tbody>{rows.length ? rows.map((r: any, i: number) => <tr key={i} className={r.visit && !r.visit.out_at ? 'click' : ''} onClick={() => r.visit && !r.visit.out_at && (setMsg(''), setF(null), setO({ v: r.visit, outcome: 'order', lines: [{ item_id: '', qty: '' }], collected: '', note: '' }))}>
          <td>{r.salesman}<small>{r.planned ? r.beat : 'not on beat'}</small></td><td>{r.dealer}</td><td>{r.visit?.in_at ?? <span className="pill warn">Not visited</span>}</td><td>{r.visit ? r.visit.out_at ?? <span className="pill warn">At dealer</span> : ''}</td>
          <td>{r.visit?.outcome ? OUT[r.visit.outcome] : ''}{r.visit?.note ? <small>{r.visit.note}</small> : null}</td><td className="num">{r.visit?.order_no ? <>{amt(r.visit.order_value)}<small>{r.visit.order_no}</small></> : ''}</td><td className="num">{amt(r.visit?.collected) || ''}</td></tr>)
          : <tr><td colSpan={7} className="empty">{beat ? 'No beats run on this day and no visits yet. Set up beats on Salesmen and Beats.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Last 7 Days</h2><div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th className="num">Planned</th><th className="num">Visited</th><th className="num">Compliance</th><th className="num">Visits</th><th className="num">Productive</th><th className="num">Orders ₹</th><th className="num">Collected ₹</th></tr></thead>
        <tbody>{sum?.salesmen?.length ? sum.salesmen.map((s: any) => <tr key={s.salesman_id}><td>{s.salesman}</td><td className="num">{s.planned}</td><td className="num">{s.planned_done}</td><td className={'num' + (s.compliance != null && s.compliance < 80 ? ' neg-t' : '')}>{s.compliance != null ? s.compliance + '%' : ''}</td>
          <td className="num">{s.visits}</td><td className="num">{s.productive_pct != null ? s.productive_pct + '%' : ''}</td><td className="num">{amt(s.orders)}</td><td className="num">{amt(s.collected)}</td></tr>)
          : <tr><td colSpan={8} className="empty">{sum ? 'No visits in the last 7 days.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">Check In</h2><div className="fg">
        <label className="fld"><span>Salesman</span><select className="in" autoFocus value={f.salesman_id} onChange={e => setF({ ...f, salesman_id: e.target.value })}><option value="">Choose…</option>{(men ?? []).filter(m => m.is_active !== false).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="fld"><span>Dealer</span><select className="in" value={f.dealer_id} onChange={e => setF({ ...f, dealer_id: e.target.value })}><option value="">Choose…</option>{(dealers ?? []).filter(d => d.status !== 'closed').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(async () => send('POST', '/api/field/visits', { ...f, ...(await where()) }), r => `Checked in at ${r.in_at}`)}>Check In</button></div></div></div>}
      {o && <div className="col view"><div className="cd"><h2 data-sn="4">Check Out · {o.v.dealer}</h2><p className="note">{o.v.salesman} checked in at {o.v.in_at}.</p><div className="fg">
        <label className="fld"><span>Outcome</span><select className="in" autoFocus value={o.outcome} onChange={e => setO({ ...o, outcome: e.target.value })}>{Object.entries(OUT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Collected ₹</span><input className="in" inputMode="decimal" value={o.collected} onChange={e => setO({ ...o, collected: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={o.note} onChange={e => setO({ ...o, note: e.target.value })} /></label></div>
        {o.outcome === 'order' && <Lines items={items ?? []} lines={o.lines} set={l => setO({ ...o, lines: l })} />}<Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setO(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', `/api/field/visits/${o.v.id}/out`, o), r => r.order ? `Checked out: ${r.order} placed${r.credit_ok ? '' : ' (credit check failed)'}` : 'Checked out')}>Check Out</button></div></div></div>}
    </div></>;
}

// ---------- the dealer's own page ----------
const pget = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const ppost = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };

export function DealerPortal({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [q, setQ] = useState<Record<string, string>>({}); const [s, setS] = useState<any>({ retailer: '', q: {}, v: {} }); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = () => pget('/api/portal/dealer/' + token).then(setD, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const act = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); setDone(''); try { const r = await fn(); setDone(m(r)); load(); } catch (x: any) { setMsg(x.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const total = d.items.reduce((a: number, i: any) => a + (+q[i.id] || 0) * i.rate * (1 - (i.discount_pct || 0) / 100), 0);
  return <div className="pt-wrap">
    <div className="pt-head"><div><span>Dealer ordering</span><h1>{d.dealer}</h1><p>with {d.company}{d.min_order ? ` · minimum order ₹${amt(d.min_order)} before GST` : ''}</p></div></div>
    <div className="cd"><h2 data-sn="1">Your Account</h2><p className="note">Balance ₹{amt(d.credit.balance) || '0'}{d.credit.limit != null ? ` · credit limit ₹${amt(d.credit.limit)} · free ₹${amt(d.credit.available) || '0'}` : ''}{d.credit.overdue > 0 ? ` · ₹${amt(d.credit.overdue)} overdue: please pay to keep orders moving` : ''}</p></div>
    <div className="cd"><h2 data-sn="2">Place an Order (rates before GST)</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Rate</th><th className="num">Qty</th></tr></thead>
      <tbody>{d.items.map((i: any) => <tr key={i.id}><td>{i.name}</td><td className="num">{amt(i.rate)}{i.discount_pct ? <small>less {i.discount_pct}%</small> : null}</td><td><input className="in num" aria-label={'qty ' + i.name} inputMode="decimal" value={q[i.id] ?? ''} onChange={e => setQ({ ...q, [i.id]: e.target.value })} /></td></tr>)}</tbody></table></div>
      <p className="note">Order value ₹{amt(total) || '0'} before GST.</p>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={() => act(() => ppost('/api/portal/dealer/' + token, { lines: Object.entries(q).map(([item_id, qty]) => ({ item_id, qty })) }), r => { setQ({}); return `Order ${r.number} for ₹${amt(r.total)} has reached us.${r.held ? ' It needs a credit check before it is approved.' : ''}`; })}>Send Order</button></div></div>
    {done && <div className="cd"><p className="note">{done}</p></div>}<Err msg={msg} />
    {d.schemes.length ? <div className="cd"><h2 data-sn="3">Your Schemes</h2><div className="tw"><table className="rp"><tbody>{d.schemes.map((x: any) => <tr key={x.id}><td>{x.name}<small>till {ddmmyyyy(x.valid_to)}</small></td><td className="num">{x.basis === 'value' ? '₹' + amt(x.achieved) : x.achieved} done</td>
      <td className="num">₹{amt(x.earned) || '0'} earned</td><td>{x.next ? <small>{x.basis === 'value' ? '₹' + amt(x.next.gap) : x.next.gap} more for the next slab</small> : null}</td>
      <td>{x.claim ? <Pill s={x.claim.status} /> : x.valid_to < today() && x.earned > 0 ? <button className="btn" onClick={() => act(() => ppost(`/api/portal/dealer/${token}/claim`, { scheme_id: x.id }), r => `Claim ${r.number} for ₹${amt(r.claimed)} sent`)}>Claim</button> : null}</td></tr>)}</tbody></table></div></div> : null}
    {d.tier !== 'retailer' && <div className="cd"><h2 data-sn="4">Report Your Sales</h2><div className="fg"><label className="fld wide"><span>Sold To</span><input className="in" value={s.retailer} placeholder="Shop or customer name" onChange={e => setS({ ...s, retailer: e.target.value })} /></label></div>
      <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty Sold</th><th className="num">Value ₹</th></tr></thead><tbody>{d.items.map((i: any) => <tr key={i.id}><td>{i.name}</td>
        <td><input className="in num" aria-label={'sold ' + i.name} value={s.q[i.id] ?? ''} onChange={e => setS({ ...s, q: { ...s.q, [i.id]: e.target.value } })} /></td><td><input className="in num" aria-label={'value ' + i.name} value={s.v[i.id] ?? ''} onChange={e => setS({ ...s, v: { ...s.v, [i.id]: e.target.value } })} /></td></tr>)}</tbody></table></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => ppost(`/api/portal/dealer/${token}/sale`, { retailer: s.retailer, lines: Object.entries(s.q).map(([item_id, qty]) => ({ item_id, qty, value: s.v[item_id] })) }), () => { setS({ retailer: '', q: {}, v: {} }); return 'Sales noted. Thank you.'; })}>Send Sales</button></div></div>}
    <DealerAccount token={token} items={d.items} />
    <div className="cd"><h2 data-sn="5">Your Recent Orders</h2><div className="tw"><table className="rp"><tbody>{d.orders.length ? d.orders.map((o: any) => <tr key={o.number}><td className="mono">{o.number}</td><td>{ddmmyyyy(o.date)}</td><td className="num">{amt(o.total)}</td><td><Pill s={o.status} />{o.reason ? <small>{o.reason}</small> : null}</td></tr>)
      : <tr><td className="empty">No orders yet.</td></tr>}</tbody></table></div></div>
  </div>;
}

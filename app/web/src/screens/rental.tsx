// Rental menu (equipment rental, RNT-xx). RBK1 Quotes and Bookings, RAV1 Availability Calendar (RNT-02); RDL1 Deliveries to Site (RNT-03); RRN1 Returns and Inspection (RNT-04); RDP1 Security Deposits (RNT-05); RBL1 Rent Bills (RNT-06); RIT1 Rental Items
// and Rates, RUN1 Units Board, RST1 Rental Settings (RNT-01); RDB1 Rental Dashboard, ROR1 On-Rent Register, RUT1 Utilisation and ROI (RNT-07); RRQ1 Hire Requests (RNT-08, public page and portal in rentpublic.tsx). Server: server/src/rent/ (API /api/rent/*).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { RBK1: ['Quotes and Bookings', 'Bookings'], RAV1: ['Availability Calendar', 'Bookings'], RRQ1: ['Hire Requests', 'Bookings'], RDL1: ['Deliveries to Site', 'Operations'], RRN1: ['Returns and Inspection', 'Operations'], RBL1: ['Rent Bills', 'Billing'], RDP1: ['Security Deposits', 'Billing'], RIT1: ['Rental Items and Rates', 'Assets'], RUN1: ['Units Board', 'Assets'], RST1: ['Rental Settings', 'Assets'], RDB1: ['Rental Dashboard', 'Reports'], ROR1: ['On-Rent Register', 'Reports'], RUT1: ['Utilisation and ROI', 'Reports'] };
const GROUP_TABS: Record<string, string[]> = { Bookings: ['RBK1', 'RAV1', 'RRQ1'], Operations: ['RDL1', 'RRN1'], Billing: ['RBL1', 'RDP1'], Assets: ['RIT1', 'RUN1', 'RST1'], Reports: ['RDB1', 'ROR1', 'RUT1'] };
const STATE: Record<string, [string, string]> = { quote: ['Quote', 'mute'], hold: ['On Hold', 'warn'], confirmed: ['Confirmed', 'ok'], active: ['On Hire', 'ok'], returned: ['Returned', 'mute'], closed: ['Closed', 'mute'], cancelled: ['Cancelled', 'bad'] };
const USTATE: Record<string, [string, string]> = { available: ['Available', 'ok'], on_rent: ['On Hire', 'warn'], repair: ['In Repair', 'bad'], retired: ['Retired', 'mute'] };
const PER: Record<string, string> = { hour: 'Hour', day: 'Day', week: 'Week', month: 'Month' };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s, map = STATE }: { s: string; map?: Record<string, [string, string]> }) => { const [n, k] = map[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const rs = (n: number) => '₹' + (n ? amt(n) : '0');

export function RentalScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'RBK1'; const [name, grp] = TABS[t];
  return <div>
    <div className="path">Rental › {grp} › <b>{name}</b></div>
    {t === 'RBK1' && <RentBookings {...c} />}{t === 'RAV1' && <RentAvailability {...c} />}{t === 'RDL1' && <RentDeliveries {...c} />}{t === 'RRN1' && <RentReturns {...c} />}{t === 'RBL1' && <RentBills {...c} />}{t === 'RDP1' && <RentDeposits {...c} />}{t === 'RIT1' && <RentItems {...c} />}{t === 'RUN1' && <RentUnits {...c} />}{t === 'RST1' && <RentSettings {...c} />}{t === 'RDB1' && <RentDashboard {...c} />}{t === 'ROR1' && <RentOnRent {...c} />}{t === 'RUT1' && <RentUtilisation {...c} />}{t === 'RRQ1' && <RentRequests {...c} />}
  </div>;
}
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => { const g = TABS[t][1];
  return <div className="cd"><div className="tabs">{GROUP_TABS[g].map((k, i) => <button key={k} data-sn={'T' + (i + 1)} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{TABS[k][0]}</button>)}</div></div>; };

// ---------- RBK1 ----------
const blankLine = () => ({ rent_item_id: '', qty: '1', period: 'day', rate: '' });
function RentBookings({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/rent/bookings'); const { data: lk } = useLoad<any>('/api/rent/lookups'); const { data: st } = useLoad<any>('/api/rent/settings');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [q, setQ] = useState(''); const [show, setShow] = useState('open'); const [price, setPrice] = useState<Record<number, any>>({});
  const [x, setX] = useState<any>({ end_on: '', reason: '', override: false, why: '' });
  const open = async (id: string) => { setMsg(''); setF(null); try { const b = await send('GET', `/api/rent/bookings/${id}`); setSel(b); setX({ end_on: b.end_on, reason: '', override: false, why: '' }); } catch (e: any) { toast(e.message); } };
  const fresh = () => { setSel(null); setMsg(''); setPrice({}); setF({ ledger_id: '', site: '', site_address: '', contact: '', start_on: addDays(today(), 1), end_on: addDays(today(), 30), billing: 'monthly', transport: '', deposit_due: '', notes: '', lines: [blankLine()] }); };
  const edit = () => { setF({ ...sel, transport: String(sel.transport || ''), deposit_due: String(sel.deposit_due), lines: sel.lines.map((l: any) => ({ rent_item_id: l.rent_item_id, qty: String(l.qty), period: l.period, rate: String(l.rate) })) }); setPrice({}); };
  const setLine = (i: number, k: string, v: string) => setF({ ...f, lines: f.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l) });
  const best = async (i: number) => { const l = f.lines[i]; if (!l.rent_item_id) return;
    try { const p = await send('GET', `/api/rent/price?item=${l.rent_item_id}&from=${f.start_on}&to=${f.end_on}&qty=${l.qty || 1}${f.ledger_id ? `&customer=${f.ledger_id}` : ''}`); setPrice({ ...price, [i]: p });
      setF((o: any) => ({ ...o, lines: o.lines.map((m: any, j: number) => j === i && !m.rate && p.suggest ? { ...m, period: p.suggest.period, rate: String(p.suggest.rate) } : m) })); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { const body = { ...f, lines: f.lines.filter((l: any) => l.rent_item_id) }; const b = f.id ? await send('PUT', `/api/rent/bookings/${f.id}`, body) : await send('POST', '/api/rent/bookings', body);
    toast(f.id ? `${b.number} saved` : `Quote ${b.number} made`); setF(null); reload(); open(b.id); } catch (e: any) { setMsg(e.message); } };
  const act = async (what: string, body: any = {}) => { setMsg(''); try { await send('POST', `/api/rent/bookings/${sel.id}/${what}`, body);
    toast({ hold: 'Stock held', confirm: 'Booking confirmed', extend: 'Hire dates changed', cancel: 'Booking cancelled' }[what] || 'Done'); reload(); if (what === 'cancel') setSel(null); else open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const agreement = () => { const w = window.open('', '_blank'); if (!w) return; const b = sel;
    w.document.write(`<html><head><title>Rental agreement ${b.number}</title><style>body{font:13px system-ui;margin:32px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;text-align:left}h1{font-size:18px}</style></head><body>
      <h1>Rental Agreement ${b.number}</h1><p><b>Hirer:</b> ${b.customer}${b.gstin ? ` (GSTIN ${b.gstin})` : ''}<br><b>Site:</b> ${b.site ?? ''} ${b.site_address ?? ''}<br><b>Hire period:</b> ${ddmmyyyy(b.start_on)} to ${ddmmyyyy(b.end_on)} (${b.days} days), billed ${b.billing === 'end' ? 'at the end of hire' : b.billing}</p>
      <table><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Estimate</th></tr>${b.lines.map((l: any) => `<tr><td>${l.item}</td><td>${l.qty} ${l.uqc}</td><td>₹${l.rate} a ${l.period}</td><td>₹${amt(l.estimate)}</td></tr>`).join('')}</table>
      <p>Transport: ₹${amt(b.transport) || 0}. Security deposit: ₹${amt(b.deposit_due) || 0} (refundable after return, less any charges). Estimated hire: ₹${amt(b.estimate)} plus GST.</p>
      <p style="white-space:pre-wrap">${(st?.terms ?? '').replace(/</g, '&lt;')}</p><p style="margin-top:60px">For the owner ______________________ &nbsp;&nbsp;&nbsp; Hirer ______________________</p></body></html>`); w.document.close(); w.print(); };
  const rows = (data?.bookings ?? []).filter((b: any) => (show === 'all' || (show === 'open' ? ['quote', 'hold', 'confirmed', 'active'].includes(b.status) : b.status === show)) && (!q || `${b.number} ${b.customer} ${b.site ?? ''} ${b.items ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => data && csv('Rental Bookings', [['Number', 'Status', 'Customer', 'Site', 'From', 'To', 'Items', 'Billing', 'Deposit', 'Estimate'], ...data.bookings.map((b: any) => [b.number, STATE[b.status][0], b.customer, b.site ?? '', b.start_on, b.end_on, b.items, b.billing, b.deposit_due, b.estimate])]);
  const s = data?.summary;
  return <>
    <Head title="Quotes and Bookings" text="A quote holds nothing. A hold keeps the stock for a few days; a confirmed booking keeps it for the hire dates plus the days kept back after return. Numera checks free stock day by day (kit parts too), the customer's GSTIN or PAN, and the credit limit before confirming."
      tools={<><input className="in" placeholder="Find number, customer, site, item" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="open">Open</option><option value="quote">Quotes</option><option value="confirmed">Confirmed</option><option value="active">On hire</option><option value="cancelled">Cancelled</option><option value="all">All</option></select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => go('RAV1')}>Availability</button><button className="btn p" onClick={fresh}>New Quote</button></>} />
    <Tabs t="RBK1" go={go} />
    {s && <section className="kp">{[['Quotes', s.quotes], ['On Hold', s.holds], ['Confirmed', s.confirmed], ['Starting in 7 Days', s.starting_7], ['On Hire', s.active], ['Overdue Returns', s.overdue]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent">{!f && <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer and Site</th><th>Hire</th><th>Items</th><th className="num">Estimate</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map((b: any) => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b.id)} onClick={() => open(b.id)}><td className="mono">{b.number}</td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td>{ddmmyyyy(b.start_on)} to {ddmmyyyy(b.end_on)}<small>billed {b.billing === 'end' ? 'at end' : b.billing}</small></td><td className="wr">{b.items}</td><td className="num">{amt(b.estimate)}</td>
        <td><Pill s={b.status} />{b.lapsed ? <small>hold lapsed</small> : b.overdue ? <small className="bad">{b.overdue} days overdue</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (data.bookings.length ? 'Nothing here. Change the filter.' : 'No quotes yet. Press New Quote.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? `Change ${f.number}` : 'New Quote'}</h2>
        <div className="fg">
          <label className="fld wide"><span>Customer</span><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Choose…</option>{(lk?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld"><span>Site</span><input className="in" value={f.site ?? ''} onChange={e => setF({ ...f, site: e.target.value })} /></label>
          <label className="fld"><span>Site Contact</span><input className="in" value={f.contact ?? ''} onChange={e => setF({ ...f, contact: e.target.value })} /></label>
          <label className="fld wide"><span>Site Address</span><input className="in" value={f.site_address ?? ''} onChange={e => setF({ ...f, site_address: e.target.value })} /></label>
          <label className="fld"><span>From</span><DateInput className="in" value={f.start_on} onChange={e => setF({ ...f, start_on: e.target.value })} /></label>
          <label className="fld"><span>To</span><DateInput className="in" value={f.end_on} onChange={e => setF({ ...f, end_on: e.target.value })} /></label>
          <label className="fld"><span>Billing</span><select className="in" value={f.billing} onChange={e => setF({ ...f, billing: e.target.value })}><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="end">At end of hire</option></select></label>
          <label className="fld"><span>Transport ₹</span><input className="in num" value={f.transport} onChange={e => setF({ ...f, transport: e.target.value })} /></label>
          <label className="fld"><span>Deposit ₹ (blank = by item)</span><input className="in num" value={f.deposit_due} onChange={e => setF({ ...f, deposit_due: e.target.value })} /></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th>Per</th><th className="num">Rate (blank = rate card)</th><th></th></tr></thead><tbody>
          {f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" aria-label={`item ${i + 1}`} value={l.rent_item_id} onChange={e => setLine(i, 'rent_item_id', e.target.value)}><option value="">Choose…</option>{(lk?.items ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              {price[i] && <small>{price[i].days} days: best {price[i].plan} = {rs(price[i].amount)}{price[i].contract ? ' (contract rate)' : ''}</small>}</td>
            <td><input className="in num" aria-label={`qty ${i + 1}`} value={l.qty} onChange={e => setLine(i, 'qty', e.target.value)} /></td>
            <td><select className="in" aria-label={`per ${i + 1}`} value={l.period} onChange={e => setLine(i, 'period', e.target.value)}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></td>
            <td><input className="in num" aria-label={`rate ${i + 1}`} value={l.rate} onChange={e => setLine(i, 'rate', e.target.value)} /></td>
            <td><button className="btn" onClick={() => best(i)} disabled={!l.rent_item_id}>Best Price</button><button className="btn" aria-label={`remove ${i + 1}`} onClick={() => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) })}>×</button></td></tr>)}
        </tbody></table></div>
        <div className="fg"><label className="fld wide"><span>Notes</span><input className="in" value={f.notes ?? ''} onChange={e => setF({ ...f, notes: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => setF({ ...f, lines: [...f.lines, blankLine()] })}>Add Line</button><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {sel && !f && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number} · {sel.customer}</h2>
        <div className="tw"><table className="rp"><tbody>
          <tr><td>Status</td><td><Pill s={sel.status} />{sel.lapsed ? ' hold lapsed' : sel.hold_until ? ` till ${ddmmyyyy(sel.hold_until)}` : ''}{sel.overdue ? ` · ${sel.overdue} days overdue` : ''}{sel.reason ? ` · ${sel.reason}` : ''}</td></tr>
          <tr><td>Site</td><td className="wr">{[sel.site, sel.site_address, sel.contact].filter(Boolean).join(' · ') || '—'}</td></tr>
          <tr><td>Hire</td><td>{ddmmyyyy(sel.start_on)} to {ddmmyyyy(sel.end_on)} · {sel.days} days · billed {sel.billing === 'end' ? 'at end' : sel.billing}</td></tr>
          <tr><td>Money</td><td>Estimate {rs(sel.estimate)} + GST · Transport {rs(sel.transport)} · Deposit {rs(sel.deposit_due)}</td></tr></tbody></table></div>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Out</th><th className="num">Back</th><th className="num">Estimate</th></tr></thead>
          <tbody>{sel.lines.map((l: any) => <tr key={l.id}><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{amt(l.rate)} / {PER[l.period]}</td><td className="num">{l.delivered || ''}</td><td className="num">{l.returned || ''}</td><td className="num">{amt(l.estimate)}</td></tr>)}</tbody></table></div>
        <h2 data-sn="3">Checks</h2><div className="tw"><table className="rp"><tbody>
          {sel.short.map((s: any) => <tr key={s.item}><td><span className="pill bad">Short</span></td><td className="wr">{s.name}: need {s.need}, free {s.free} on {ddmmyyyy(s.date)}{s.by.length ? ` (held by ${s.by.join(', ')})` : ''}</td></tr>)}
          {sel.checks.map((x: any) => <tr key={x.key}><td>{x.ok ? <span className="pill ok">OK</span> : <span className="pill bad">See</span>}</td><td className="wr">{x.text}</td></tr>)}</tbody></table></div>
        {['quote', 'hold'].includes(sel.status) && sel.checks.some((x: any) => !x.ok) && <div className="fg"><label className="fld chkl"><input type="checkbox" checked={x.override} onChange={e => setX({ ...x, override: e.target.checked })} /> <span>Confirm despite the checks</span></label>
          <label className="fld wide"><span>Why</span><input className="in" value={x.why} onChange={e => setX({ ...x, why: e.target.value })} /></label></div>}
        {['hold', 'confirmed', 'active'].includes(sel.status) && <div className="fg"><label className="fld"><span>New End Date</span><DateInput className="in" value={x.end_on} onChange={e => setX({ ...x, end_on: e.target.value })} /></label></div>}
        {['quote', 'hold', 'confirmed'].includes(sel.status) && <div className="fg"><label className="fld wide"><span>Reason to Cancel</span><input className="in" value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{['quote', 'hold', 'confirmed'].includes(sel.status) && <><button className="btn" onClick={() => act('cancel', { reason: x.reason })}>Cancel Booking</button><button className="btn" onClick={edit}>Change</button></>}
          {['hold', 'confirmed', 'active'].includes(sel.status) && x.end_on !== sel.end_on && <button className="btn" onClick={() => act('extend', { end_on: x.end_on })}>Change End Date</button>}
          <button className="btn" onClick={agreement}>Print Agreement</button>{sel.status === 'quote' && <button className="btn" onClick={() => act('hold')}>Hold Stock</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {['quote', 'hold'].includes(sel.status) && <button className="btn p" onClick={() => act('confirm', { override: x.override, reason: x.why })}>Confirm Booking</button>}</div></div></div>}
    </div>
  </>;
}

// ---------- RAV1 ----------
function RentAvailability({ go }: Ctx) {
  const [from, setFrom] = useState(today()); const [days, setDays] = useState('28'); const [cat, setCat] = useState('');
  const to = addDays(from || today(), Math.max(1, Math.min(92, +days || 28)) - 1);
  const { data, err: error } = useLoad<any>(`/api/rent/availability?from=${from}&to=${to}${cat ? `&category=${encodeURIComponent(cat)}` : ''}`); const { data: lk } = useLoad<any>('/api/rent/lookups');
  return <>
    <Head title="Availability Calendar" text="Free quantity of each rental item for each day: what you own (units in repair and retired left out), less confirmed bookings, live holds and goods still out, plus the days kept back after a return. Red means none free."
      tools={<><DateInput className="in" aria-label="from" value={from} onChange={e => setFrom(e.target.value || today())} />
        <select className="in" aria-label="days" value={days} onChange={e => setDays(e.target.value)}><option value="14">2 weeks</option><option value="28">4 weeks</option><option value="62">2 months</option><option value="92">3 months</option></select>
        <select className="in" aria-label="category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{(lk?.categories ?? []).map((x: string) => <option key={x}>{x}</option>)}</select>
        <button className="btn" onClick={() => go('RBK1')}>Bookings</button></>} />
    <Tabs t="RAV1" go={go} />
    {error && <Err msg={String(error)} />}
    <div className="cd"><h2 data-sn="1">Free Each Day{data ? ` · ${ddmmyyyy(data.from)} to ${ddmmyyyy(data.to)}` : ''}</h2><div className="tw"><table className="rp">
      <thead><tr><th>Item</th><th className="num">Own</th>{(data?.items?.[0]?.days ?? []).map((d: any) => <th key={d.d} className="num">{d.d.slice(8)}<small>{new Date(d.d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'narrow', timeZone: 'UTC' })}</small></th>)}</tr></thead>
      <tbody>{(data?.items ?? []).length ? data.items.map((it: any) => <tr key={it.id}><td>{it.name}<small>{it.bookings.map((b: any) => b.number).join(', ')}</small></td><td className="num">{it.owned}</td>
        {it.days.map((d: any) => <td key={d.d} className="num" title={`${ddmmyyyy(d.d)}: ${d.held} booked`}>{d.free <= 0 ? <span className="pill bad">{d.free}</span> : d.free < it.owned ? <span className="pill warn">{d.free}</span> : d.free}</td>)}</tr>)
        : <tr><td colSpan={3} className="empty">{data ? 'No rental items yet. Add them in Rental Items and Rates.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- RIT1 ----------
function RentItems({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/rent/items'); const { data: lk } = useLoad<any>('/api/rent/lookups');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [ct, setCt] = useState<any>({ ledger_id: '', day: '', week: '', month: '' }); const [q, setQ] = useState('');
  const open = async (id: string) => { setMsg(''); try { const i = await send('GET', `/api/rent/items/${id}`); const r: any = {}; for (const x of i.rates.filter((x: any) => !x.ledger_id)) r[x.period] = String(x.rate);
    setF({ ...i, rates: r, qty_owned: String(i.qty_owned), deposit_each: String(i.deposit_each), replacement_value: i.replacement_value ?? '', hours_per_day: i.hours_per_day ?? '', kit_of: i.kit_of ?? [] }); } catch (e: any) { toast(e.message); } };
  const fresh = () => { setMsg(''); setF({ code: '', name: '', category: '', track: 'unit', uqc: 'NOS', qty_owned: '', sac: '997319', gst_rate: '18', deposit_each: '', min_days: '1', hours_per_day: '', replacement_value: '', notes: '', rates: { day: '', week: '', month: '', hour: '' }, kit_of: [], is_active: true }); };
  const save = async () => { setMsg(''); try { const r = f.id ? await send('PUT', `/api/rent/items/${f.id}`, f) : await send('POST', '/api/rent/items', f); toast(`${r.name} saved`); reload(); open(r.id); } catch (e: any) { setMsg(e.message); } };
  const saveCt = async () => { setMsg(''); try { await send('PUT', `/api/rent/items/${f.id}/contract`, { ledger_id: ct.ledger_id, rates: { day: ct.day, week: ct.week, month: ct.month } }); toast('Customer rate saved'); setCt({ ledger_id: '', day: '', week: '', month: '' }); open(f.id); } catch (e: any) { setMsg(e.message); } };
  const rows = (list ?? []).filter(i => !q || `${i.code} ${i.name} ${i.category ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const exp = () => list && csv('Rental Items', [['Code', 'Name', 'Category', 'Counted As', 'Own', 'On Hire', 'Utilisation %', 'Day', 'Week', 'Month', 'Deposit Each', 'SAC', 'GST %'], ...list.map(i => [i.code, i.name, i.category ?? '', i.track === 'bulk' ? 'Quantity' : 'Numbered units', i.owned, i.on_rent, i.utilisation, i.rates.day ?? '', i.rates.week ?? '', i.rates.month ?? '', i.deposit_each, i.sac, i.gst_rate])]);
  return <>
    <Head title="Rental Items and Rates" text="What you hire out. Numbered units (gensets, cranes, laptops) are tracked one by one in the Units Board; counted stock (props, plates, pipes) by quantity. Rates by hour, day, week and month: Numera picks the cheapest mix for a hire. Hire of goods is billed as a service (SAC 9973) at the GST rate of the goods."
      tools={<><input className="in" placeholder="Find item" aria-label="find" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={() => go('RUN1')}>Units Board</button><button className="btn p" onClick={fresh}>New Item</button></>} />
    <Tabs t="RIT1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Rates</th><th className="num">Own</th><th className="num">On Hire</th><th className="num">Use %</th><th className="num">Deposit</th></tr></thead>
      <tbody>{rows.length ? rows.map(i => <tr key={i.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(i.id)} onClick={() => open(i.id)}><td>{i.name}<small className="mono">{i.code}{i.category ? ` · ${i.category}` : ''}{i.track === 'bulk' ? ' · counted' : ''}{i.is_active ? '' : ' · inactive'}</small></td>
        <td className="wr">{['day', 'week', 'month'].filter(p => i.rates[p] != null).map(p => `${amt(i.rates[p])}/${p}`).join(' · ')}{i.contracts ? <small>{i.contracts} customer rates</small> : null}</td>
        <td className="num">{i.owned}{i.units?.repair ? <small>{i.units.repair} in repair</small> : null}</td><td className="num">{i.on_rent || ''}</td><td className="num">{i.utilisation}</td><td className="num">{amt(i.deposit_each)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No rental items yet. Press New Item.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Rental Item'}</h2>
        <div className="fg">
          <label className="fld wide"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
          <label className="fld"><span>Code</span><input className="in" value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>
          <label className="fld"><span>Category</span><input className="in" list="rent-cats" value={f.category ?? ''} onChange={e => setF({ ...f, category: e.target.value })} /><datalist id="rent-cats">{(lk?.categories ?? []).map((x: string) => <option key={x} value={x} />)}</datalist></label>
          <label className="fld"><span>Tracked As</span><select className="in" value={f.track} onChange={e => setF({ ...f, track: e.target.value })}><option value="unit">Numbered units</option><option value="bulk">Counted quantity</option></select></label>
          {f.track === 'bulk' && <label className="fld"><span>Quantity Owned</span><input className="in num" value={f.qty_owned} onChange={e => setF({ ...f, qty_owned: e.target.value })} /></label>}
          <label className="fld"><span>Unit</span><input className="in" value={f.uqc} onChange={e => setF({ ...f, uqc: e.target.value })} /></label>
          {(['day', 'week', 'month', 'hour'] as const).map(p => <label key={p} className="fld"><span>{p === 'hour' ? 'Extra Hour ₹' : `${PER[p]} Rate ₹`}</span><input className="in num" value={f.rates[p] ?? ''} onChange={e => setF({ ...f, rates: { ...f.rates, [p]: e.target.value } })} /></label>)}
          <label className="fld"><span>Hours a Day Included</span><input className="in num" value={f.hours_per_day} onChange={e => setF({ ...f, hours_per_day: e.target.value })} /></label>
          <label className="fld"><span>Minimum Days</span><input className="in num" value={f.min_days} onChange={e => setF({ ...f, min_days: e.target.value })} /></label>
          <label className="fld"><span>Deposit Each ₹</span><input className="in num" value={f.deposit_each} onChange={e => setF({ ...f, deposit_each: e.target.value })} /></label>
          <label className="fld"><span>Replacement Value ₹</span><input className="in num" value={f.replacement_value} onChange={e => setF({ ...f, replacement_value: e.target.value })} /></label>
          <label className="fld"><span>SAC</span><input className="in" value={f.sac} onChange={e => setF({ ...f, sac: e.target.value })} /></label>
          <label className="fld"><span>GST %</span><input className="in num" value={f.gst_rate} onChange={e => setF({ ...f, gst_rate: e.target.value })} /></label>
          <label className="fld wide"><span>Goes Out With (kit)</span><select className="in" value="" onChange={e => e.target.value && setF({ ...f, kit_of: [...f.kit_of, { rent_item_id: e.target.value, qty: 1 }] })}><option value="">Add a part…</option>{(lk?.items ?? []).filter((x: any) => x.id !== f.id).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <small>{f.kit_of.map((k: any, i: number) => <span key={i}>{(lk?.items ?? []).find((x: any) => x.id === k.rent_item_id)?.name} × <input className="in num" style={{ width: '4em' }} aria-label={`kit qty ${i + 1}`} value={k.qty} onChange={e => setF({ ...f, kit_of: f.kit_of.map((m: any, j: number) => j === i ? { ...m, qty: e.target.value } : m) })} /> <button className="btn" onClick={() => setF({ ...f, kit_of: f.kit_of.filter((_: any, j: number) => j !== i) })}>×</button> </span>)}</small></label>
          <label className="fld wide"><span>Notes</span><input className="in" value={f.notes ?? ''} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
          {f.id && <label className="fld chkl"><input type="checkbox" checked={f.is_active} onChange={e => setF({ ...f, is_active: e.target.checked })} /> <span>Offered for hire</span></label>}</div>
        {f.id && <><h2 data-sn="2">Customer Rates</h2><RentContractRates id={f.id} />
          <div className="fg"><label className="fld wide"><span>Customer</span><select className="in" value={ct.ledger_id} onChange={e => setCt({ ...ct, ledger_id: e.target.value })}><option value="">Choose…</option>{(lk?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            {(['day', 'week', 'month'] as const).map(p => <label key={p} className="fld"><span>{PER[p]} ₹</span><input className="in num" value={ct[p]} onChange={e => setCt({ ...ct, [p]: e.target.value })} /></label>)}
            <button className="btn" onClick={saveCt} disabled={!ct.ledger_id}>Save Customer Rate</button></div></>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}
function RentContractRates({ id }: { id: string }) {
  const { data } = useLoad<any>(`/api/rent/items/${id}`); const rows = (data?.rates ?? []).filter((r: any) => r.ledger_id);
  return rows.length ? <div className="tw"><table className="rp"><tbody>{rows.map((r: any) => <tr key={r.id}><td>{r.customer}</td><td>{PER[r.period]}</td><td className="num">{amt(r.rate)}</td></tr>)}</tbody></table></div> : <p className="note">No customer rates: everyone pays the rates above.</p>;
}

// ---------- RUN1 ----------
function RentUnits({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/rent/units'); const { data: lk } = useLoad<any>('/api/rent/lookups');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [q, setQ] = useState(''); const [show, setShow] = useState('');
  const fresh = () => { setMsg(''); setF({ rent_item_id: '', unit_no: '', serial_no: '', godown_id: '', cost: '', bought_on: '', asset_ref: '', meter: '', hired_from: '', hire_cost: '', hired_until: '', notes: '' }); };
  const save = async () => { setMsg(''); try { const r = f.id ? await send('PUT', `/api/rent/units/${f.id}`, f) : await send('POST', '/api/rent/units', f); toast(`Unit ${r.unit_no} saved`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const status = async (s: string) => { setMsg(''); try { await send('POST', `/api/rent/units/${f.id}/status`, { status: s, note: f.status_note }); toast(`Unit ${f.unit_no}: ${USTATE[s][0]}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (list ?? []).filter(u => (!show || u.status === show) && (!q || `${u.unit_no} ${u.serial_no ?? ''} ${u.item} ${u.hire?.customer ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const n = (s: string) => (list ?? []).filter(u => u.status === s).length;
  const exp = () => list && csv('Rental Units', [['Unit', 'Serial', 'Item', 'Status', 'Depot', 'Hour Meter', 'Customer', 'Booking', 'Due Back', 'Hired In From', 'Hired Till'], ...list.map(u => [u.unit_no, u.serial_no ?? '', u.item, USTATE[u.status][0], u.depot ?? '', u.meter, u.hire?.customer ?? '', u.hire?.booking ?? '', u.hire?.due ?? '', u.hired_from_name ?? '', u.hired_until ?? ''])]);
  return <>
    <Head title="Units Board" text="Every numbered unit and where it is: available at a depot, on hire with a customer, in repair or retired. Units hired in from another rental firm (cross-hire) show who they belong to and when they go back."
      tools={<><input className="in" placeholder="Find unit, serial, customer" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="status" value={show} onChange={e => setShow(e.target.value)}><option value="">All</option>{Object.entries(USTATE).map(([k, [v]]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={() => go('RIT1')}>Items</button><button className="btn p" onClick={fresh}>New Unit</button></>} />
    <Tabs t="RUN1" go={go} />
    <section className="kp">{[['Available', n('available')], ['On Hire', n('on_rent')], ['In Repair', n('repair')], ['Hired In', (list ?? []).filter(u => u.hired_from).length]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Unit</th><th>Item</th><th>Where</th><th className="num">Hours</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(u => <tr key={u.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && (setMsg(''), setF({ ...u, cost: u.cost ?? '', bought_on: u.bought_on ?? '', hired_from: u.hired_from ?? '', hire_cost: u.hire_cost ?? '', hired_until: u.hired_until ?? '', godown_id: u.godown_id ?? '' }))}
        onClick={() => { setMsg(''); setF({ ...u, cost: u.cost ?? '', bought_on: u.bought_on ?? '', hired_from: u.hired_from ?? '', hire_cost: u.hire_cost ?? '', hired_until: u.hired_until ?? '', godown_id: u.godown_id ?? '' }); }}>
        <td className="mono">{u.unit_no}<small>{u.serial_no ?? ''}</small></td><td>{u.item}{u.hired_from_name ? <small>hired in from {u.hired_from_name} till {ddmmyyyy(u.hired_until)}</small> : null}</td>
        <td>{u.hire ? <>{u.hire.customer}<small>{u.hire.booking} · {u.hire.site ?? ''} · due {ddmmyyyy(u.hire.due)}</small></> : u.depot ?? '—'}</td><td className="num">{u.meter || ''}</td><td><Pill s={u.status} map={USTATE} /></td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No units yet. Add numbered items first, then their units.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? `Unit ${f.unit_no}` : 'New Unit'}</h2>
        <div className="fg">
          <label className="fld wide"><span>Rental Item</span><select className="in" value={f.rent_item_id} onChange={e => setF({ ...f, rent_item_id: e.target.value })}><option value="">Choose…</option>{(lk?.items ?? []).filter((x: any) => x.track === 'unit').map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld"><span>Unit Number</span><input className="in" value={f.unit_no} onChange={e => setF({ ...f, unit_no: e.target.value })} /></label>
          <label className="fld"><span>Serial / Engine No.</span><input className="in" value={f.serial_no ?? ''} onChange={e => setF({ ...f, serial_no: e.target.value })} /></label>
          <label className="fld"><span>Depot</span><select className="in" value={f.godown_id} onChange={e => setF({ ...f, godown_id: e.target.value })}><option value="">—</option>{(lk?.depots ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld"><span>Hour Meter</span><input className="in num" value={f.meter ?? ''} onChange={e => setF({ ...f, meter: e.target.value })} /></label>
          <label className="fld"><span>Cost ₹</span><input className="in num" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
          <label className="fld"><span>Bought On</span><DateInput className="in" value={f.bought_on} onChange={e => setF({ ...f, bought_on: e.target.value })} /></label>
          <label className="fld"><span>Asset Code</span><input className="in" value={f.asset_ref ?? ''} onChange={e => setF({ ...f, asset_ref: e.target.value })} /></label>
          <label className="fld wide"><span>Hired In From (cross-hire)</span><select className="in" value={f.hired_from} onChange={e => setF({ ...f, hired_from: e.target.value })}><option value="">Our own unit</option>{(lk?.suppliers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          {f.hired_from && <><label className="fld"><span>Hire Cost a Month ₹</span><input className="in num" value={f.hire_cost} onChange={e => setF({ ...f, hire_cost: e.target.value })} /></label>
            <label className="fld"><span>Goes Back On</span><DateInput className="in" value={f.hired_until} onChange={e => setF({ ...f, hired_until: e.target.value })} /></label></>}
          <label className="fld wide"><span>Notes</span><input className="in" value={f.notes ?? ''} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
          {f.id && f.status !== 'on_rent' && <label className="fld wide"><span>Status Note (repair reason)</span><input className="in" value={f.status_note ?? ''} onChange={e => setF({ ...f, status_note: e.target.value })} /></label>}</div>
        <Err msg={msg} /><div className="foot">{f.id && f.status !== 'on_rent' && <>{f.status !== 'repair' && <button className="btn" onClick={() => status('repair')}>To Repair</button>}{f.status !== 'available' && <button className="btn" onClick={() => status('available')}>Available</button>}{f.status !== 'retired' && <button className="btn" onClick={() => status('retired')}>Retire</button>}</>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- RST1 ----------
function RentSettings({ go, toast }: Ctx) {
  const { data } = useLoad<any>('/api/rent/settings'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setF({ ...data, terms: data.terms ?? '' }); }, [data]);
  const save = async () => { setMsg(''); try { setF(await send('PUT', '/api/rent/settings', f)); toast('Rental settings saved'); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Rental Settings" text="How hire is counted and charged across all bookings." />
    <Tabs t='RST1' go={go} />
    {f && <div className="cd"><h2 data-sn="1">Hire Rules</h2><div className="fg">
      <label className="fld"><span>Days Kept Back After Return</span><input className="in num" value={f.buffer_days} onChange={e => setF({ ...f, buffer_days: e.target.value })} /></label>
      <label className="fld"><span>Month Rate Shared Over</span><select className="in" value={f.month_basis} onChange={e => setF({ ...f, month_basis: e.target.value })}><option value="calendar">Days of each calendar month</option><option value="30day">30 days</option></select></label>
      <label className="fld"><span>Hold Lasts (days)</span><input className="in num" value={f.hold_days} onChange={e => setF({ ...f, hold_days: e.target.value })} /></label>
      <label className="fld"><span>Late Fee (% of day rate a day)</span><input className="in num" value={f.late_fee_pct} onChange={e => setF({ ...f, late_fee_pct: e.target.value })} /></label>
      <label className="fld chkl"><input type="checkbox" checked={f.count_return_day} onChange={e => setF({ ...f, count_return_day: e.target.checked })} /> <span>Charge the day of return too</span></label>
      <label className="fld chkl"><input type="checkbox" checked={f.sunday_free} onChange={e => setF({ ...f, sunday_free: e.target.checked })} /> <span>Sundays free</span></label>
      <label className="fld wide"><span>Terms on the Rental Agreement</span><textarea className="in" rows={6} value={f.terms} onChange={e => setF({ ...f, terms: e.target.value })} /></label></div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div>}
  </>;
}

// ---------- printable challan / return note ----------
const COND: Record<string, string> = { ok: 'OK', clean: 'Needs cleaning', damaged: 'Damaged', missing: 'Missing' };
export async function printMove(id: string) {
  const m = await send('GET', `/api/rent/moves/${id}`); const w = window.open('', '_blank'); if (!w) return; const out = m.kind === 'out'; const esc = (x: any) => String(x ?? '').replace(/</g, '&lt;');
  w.document.write(`<html><head><title>${m.number}</title><style>body{font:13px system-ui;margin:32px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;text-align:left}h1{font-size:18px}.r{text-align:right}</style></head><body>
    <h1>${out ? 'Delivery Challan (goods sent on hire, not a sale)' : 'Return Note'} ${m.number}</h1>
    <p><b>${esc(m.company)}</b>${m.company_gstin ? ` · GSTIN ${m.company_gstin}` : ''}<br>Date ${ddmmyyyy(m.date)} · Booking ${m.booking}${m.swap ? ' · unit swap' : ''}</p>
    <p><b>Hirer:</b> ${esc(m.customer)}${m.gstin ? ` (GSTIN ${m.gstin})` : ''}<br><b>Site:</b> ${esc(m.site)} ${esc(m.site_address)} ${esc(m.site_state_name)}<br>
    ${[m.vehicle && `Vehicle ${esc(m.vehicle)}`, m.driver && `Driver ${esc(m.driver)}`, m.ewb_no && `e-Way Bill ${m.ewb_no}`].filter(Boolean).join(' · ')}</p>
    <table><tr><th>Item</th><th>Unit / Serial</th><th class="r">Qty</th><th class="r">Hour Meter</th>${out ? '<th class="r">Value ₹</th>' : '<th>Condition</th><th class="r">Charge ₹</th>'}</tr>
    ${m.lines.map((l: any) => `<tr><td>${esc(l.item)}<br><small>SAC ${l.sac}</small></td><td>${esc(l.unit_no ?? '')} ${esc(l.serial_no ?? '')}</td><td class="r">${l.qty} ${l.uqc}</td><td class="r">${l.meter ?? ''}${l.hours != null ? ` (${l.hours} h used)` : ''}</td>${out ? `<td class="r">${amt(l.value)}</td>` : `<td>${COND[l.condition] ?? ''} ${esc(l.note ?? '')}</td><td class="r">${amt(l.charge)}</td>`}</tr>`).join('')}</table>
    ${out ? `<p>Value of goods ₹${amt(m.value)}. Goods remain our property and are sent on hire till ${ddmmyyyy(m.end_on)}. ${m.ewb_needed ? '<b>An e-way bill is needed (value over ₹50,000).</b>' : ''}</p>` : ''}
    ${m.notes ? `<p>${esc(m.notes)}</p>` : ''}<p style="margin-top:60px">${out ? 'Sent by' : 'Checked by'} ______________________ &nbsp;&nbsp;&nbsp; ${out ? 'Received by' : 'Returned by'} ${esc(m.received_by ?? '')} ______________________</p></body></html>`);
  w.document.close(); w.print();
}
function MoveList({ kind, stamp }: { kind: 'out' | 'in'; stamp: number }) {
  const { data, reload } = useLoad<any[]>(`/api/rent/moves?kind=${kind}`); useEffect(() => { reload(); }, [stamp]);
  const exp = () => data && csv(kind === 'out' ? 'Rental Delivery Challans' : 'Rental Return Notes', [['Number', 'Date', 'Booking', 'Customer', 'Site', 'Items', 'Vehicle', 'e-Way Bill', 'Transport', 'Charges'], ...data.map(m => [m.number, m.date, m.booking, m.customer, m.site ?? '', m.items, m.vehicle ?? '', m.ewb_no ?? '', m.charge, m.damage])]);
  return <div className="cd"><h2 data-sn="3">{kind === 'out' ? 'Delivery Challans' : 'Return Notes'}</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Booking</th><th>Items</th><th>{kind === 'out' ? 'Vehicle' : 'Issues'}</th><th className="num">{kind === 'out' ? 'Transport' : 'Charges'}</th><th><button className="btn" onClick={exp} disabled={!data}>Export</button></th></tr></thead>
    <tbody>{(data ?? []).length ? data!.map(m => <tr key={m.id}><td className="mono">{m.number}<small>{ddmmyyyy(m.date)}{m.swap ? ' · swap' : ''}</small></td><td>{m.customer}<small>{m.booking} · {m.site ?? ''}</small></td><td className="wr">{m.items}</td>
      <td>{kind === 'out' ? <>{m.vehicle ?? ''}<small>{m.ewb_no ? `EWB ${m.ewb_no}` : ''}</small></> : m.issues ? m.issues.split(',').map((x: string) => <span key={x} className="pill bad">{COND[x]}</span>) : ''}</td>
      <td className="num">{amt(kind === 'out' ? m.charge : m.damage)}</td><td><button className="btn" onClick={() => printMove(m.id)}>Print</button></td></tr>)
      : <tr><td colSpan={6} className="empty">{data ? 'None yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>;
}

// ---------- RDL1 ----------
function RentDeliveries({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/rent/to-deliver'); const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [stamp, setStamp] = useState(0);
  const open = async (id: string) => { setMsg(''); try { const b = await send('GET', `/api/rent/bookings/${id}/on-hire`); setSel(b);
    setF({ date: today() < b.start_on ? b.start_on : today(), vehicle: '', driver: '', ewb_no: '', charge: '', received_by: '', notes: '', lines: Object.fromEntries(b.lines.map((l: any) => [l.id, { qty: l.track === 'bulk' ? String(Math.max(0, l.qty - l.delivered)) : '', unit_ids: [] as string[] }])) }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', `/api/rent/bookings/${sel.id}/deliver`, { ...f, lines: Object.entries(f.lines).map(([line_id, v]: any) => ({ line_id, ...v })) });
    toast(`Challan ${r.number} made`); setSel(null); setF(null); reload(); setStamp(stamp + 1); printMove(r.id); } catch (e: any) { setMsg(e.message); } };
  const rows = (data ?? []).filter(b => b.pending.length);
  return <>
    <Head title="Deliveries to Site" text="Send goods to the site on a rental delivery challan: goods go on hire, not sold, so no invoice and no stock sold. Pick numbered units one by one (their hour meter is noted); counted stock by quantity, in one go or in parts. Over ₹50,000 of goods needs an e-way bill." tools={<button className="btn" onClick={() => go('RRN1')}>Returns</button>} />
    <Tabs t="RDL1" go={go} />
    <div className="ent">{!(sel && f) && <div className="col view"><div className="cd"><h2 data-sn="1">To Send</h2><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer and Site</th><th>Starts</th><th>Still to Send</th></tr></thead>
      <tbody>{rows.length ? rows.map(b => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b.id)} onClick={() => open(b.id)}><td className="mono">{b.number}</td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td>{ddmmyyyy(b.start_on)}{b.due ? <small className="bad">due</small> : null}</td><td className="wr">{b.pending.map((p: any) => `${p.item} × ${p.qty}`).join(', ')}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'Nothing to send. Confirm a booking first.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <MoveList kind="out" stamp={stamp} /></div>}
      {sel && f && <div className="col view"><div className="cd"><h2 data-sn="2">Send {sel.number} · {sel.customer}</h2>
        <div className="fg"><label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld"><span>Vehicle</span><input className="in" value={f.vehicle} onChange={e => setF({ ...f, vehicle: e.target.value })} /></label>
          <label className="fld"><span>Driver</span><input className="in" value={f.driver} onChange={e => setF({ ...f, driver: e.target.value })} /></label>
          <label className="fld"><span>e-Way Bill No.</span><input className="in" value={f.ewb_no} onChange={e => setF({ ...f, ewb_no: e.target.value })} /></label>
          <label className="fld"><span>Transport ₹</span><input className="in num" value={f.charge} onChange={e => setF({ ...f, charge: e.target.value })} /></label>
          <label className="fld"><span>Received By</span><input className="in" value={f.received_by} onChange={e => setF({ ...f, received_by: e.target.value })} /></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Booked</th><th className="num">Sent</th><th>Send Now</th></tr></thead><tbody>
          {sel.lines.map((l: any) => <tr key={l.id}><td>{l.item}</td><td className="num">{l.qty}</td><td className="num">{l.delivered || ''}</td><td>{l.track === 'bulk'
            ? <input className="in num" aria-label={`send ${l.item}`} value={f.lines[l.id].qty} onChange={e => setF({ ...f, lines: { ...f.lines, [l.id]: { ...f.lines[l.id], qty: e.target.value } } })} />
            : sel.free_units.filter((u: any) => u.rent_item_id === l.rent_item_id).map((u: any) => <label key={u.id} className="chkl"><input type="checkbox" checked={f.lines[l.id].unit_ids.includes(u.id)}
                onChange={e => setF({ ...f, lines: { ...f.lines, [l.id]: { ...f.lines[l.id], unit_ids: e.target.checked ? [...f.lines[l.id].unit_ids, u.id] : f.lines[l.id].unit_ids.filter((x: string) => x !== u.id) } } })} /> {u.unit_no}{u.depot ? ` (${u.depot})` : ''} </label>)}</td></tr>)}</tbody></table></div>
        <div className="fg"><label className="fld wide"><span>Notes</span><input className="in" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setSel(null); setF(null); }}>Close</button><button className="btn p" onClick={save}>Make Challan</button></div></div></div>}
    </div>
  </>;
}

// ---------- RRN1 ----------
function RentReturns({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/rent/to-deliver'); const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [sw, setSw] = useState<any>(null); const [msg, setMsg] = useState(''); const [stamp, setStamp] = useState(0);
  const open = async (id: string) => { setMsg(''); setSw(null); try { const b = await send('GET', `/api/rent/bookings/${id}/on-hire`); setSel(b); const L: any = {};
    for (const l of b.lines) { if (l.track === 'bulk') L[l.id] = [{ qty: '', condition: 'ok', charge: '', note: '' }]; else for (const u of l.units) L[l.id + ':' + u.id] = { back: false, meter: '', condition: 'ok', charge: '', note: '' }; }
    setF({ date: today(), received_by: '', notes: '', L }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); const lines: any[] = [];
    for (const l of sel.lines) { if (l.track === 'bulk') for (const r of f.L[l.id]) { if (+r.qty > 0) lines.push({ line_id: l.id, ...r }); } else for (const u of l.units) { const r = f.L[l.id + ':' + u.id]; if (r.back) lines.push({ line_id: l.id, unit_id: u.id, ...r }); } }
    try { const r = await send('POST', `/api/rent/bookings/${sel.id}/return`, { date: f.date, received_by: f.received_by, notes: f.notes, lines });
      toast(`${r.number}: ${r.all_back ? 'all back' : 'part back'}${r.late_days ? `, ${r.late_days} days late` : ''}${r.charges ? `, charges ₹${amt(r.charges)}` : ''}`); setSel(null); setF(null); reload(); setStamp(stamp + 1); } catch (e: any) { setMsg(e.message); } };
  const swap = async () => { setMsg(''); try { const r = await send('POST', `/api/rent/bookings/${sel.id}/swap`, sw); toast(`Swapped: ${r.back} back, ${r.out} out`); setStamp(stamp + 1); open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const setB = (k: string, i: number, p: any) => setF({ ...f, L: { ...f.L, [k]: f.L[k].map((r: any, j: number) => j === i ? { ...r, ...p } : r) } });
  const setU = (k: string, p: any) => setF({ ...f, L: { ...f.L, [k]: { ...f.L[k], ...p } } });
  const rows = (data ?? []).filter(b => b.on_hire > 0);
  const Cond = ({ v, on }: { v: string; on: (x: string) => void }) => <select className="in" aria-label="condition" value={v} onChange={e => on(e.target.value)}>{Object.entries(COND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>;
  return <>
    <Head title="Returns and Inspection" text="Take goods back in part or in full. Check each unit: hour meter and condition. Damaged units go to repair; missing ones are written off and charged at the replacement value unless you give another charge. A unit that breaks on site can be swapped for another the same day; that day is charged once." tools={<button className="btn" onClick={() => go('RDL1')}>Deliveries</button>} />
    <Tabs t="RRN1" go={go} />
    <div className="ent">{!(sel && f) && <div className="col view"><div className="cd"><h2 data-sn="1">On Hire</h2><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer and Site</th><th>Due Back</th><th className="num">Out</th></tr></thead>
      <tbody>{rows.length ? rows.map(b => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b.id)} onClick={() => open(b.id)}><td className="mono">{b.number}</td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td>{ddmmyyyy(b.end_on)}{b.overdue_days ? <small className="bad">{b.overdue_days} days late</small> : null}</td><td className="num">{b.on_hire}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'Nothing is out on hire.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <MoveList kind="in" stamp={stamp} /></div>}
      {sel && f && <div className="col view"><div className="cd"><h2 data-sn="2">Back from {sel.number} · {sel.customer}</h2>
        <div className="fg"><label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld"><span>Returned By</span><input className="in" value={f.received_by} onChange={e => setF({ ...f, received_by: e.target.value })} /></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Item / Unit</th><th className="num">Out</th><th>Back</th><th>Condition</th><th className="num">Charge ₹</th><th>What Is Wrong</th></tr></thead><tbody>
          {sel.lines.filter((l: any) => l.on_hire > 0).map((l: any) => l.track === 'bulk'
            ? f.L[l.id].map((r: any, i: number) => <tr key={l.id + i}><td>{i ? '' : l.item}</td><td className="num">{i ? '' : l.on_hire}</td><td><input className="in num" aria-label={`back ${l.item} ${i + 1}`} value={r.qty} onChange={e => setB(l.id, i, { qty: e.target.value })} /></td>
                <td><Cond v={r.condition} on={x => setB(l.id, i, { condition: x })} /></td><td><input className="in num" aria-label="charge" placeholder={r.condition === 'missing' ? `${amt(l.replacement_value) || 0} each` : ''} value={r.charge} onChange={e => setB(l.id, i, { charge: e.target.value })} /></td>
                <td><input className="in" aria-label="note" value={r.note} onChange={e => setB(l.id, i, { note: e.target.value })} /></td></tr>).concat(<tr key={l.id + 'split'}><td colSpan={6}><button className="btn" onClick={() => setF({ ...f, L: { ...f.L, [l.id]: [...f.L[l.id], { qty: '', condition: 'missing', charge: '', note: '' }] } })}>Split {l.item} (part missing or damaged)</button></td></tr>)
            : l.units.map((u: any) => { const k = l.id + ':' + u.id, r = f.L[k]; return <tr key={k}><td>{l.item}<small>{u.unit_no} · out {ddmmyyyy(u.since)}{u.meter_out != null ? ` · meter ${u.meter_out}` : ''}</small></td><td className="num">1</td>
                <td><label className="chkl"><input type="checkbox" checked={r.back} onChange={e => setU(k, { back: e.target.checked })} /> back</label><input className="in num" aria-label={`meter ${u.unit_no}`} placeholder="meter" value={r.meter} onChange={e => setU(k, { meter: e.target.value })} /></td>
                <td><Cond v={r.condition} on={x => setU(k, { condition: x })} /></td><td><input className="in num" aria-label="charge" value={r.charge} onChange={e => setU(k, { charge: e.target.value })} /></td><td><input className="in" aria-label="note" value={r.note} onChange={e => setU(k, { note: e.target.value })} /></td></tr>; }))}
        </tbody></table></div>
        <div className="fg"><label className="fld wide"><span>Notes</span><input className="in" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label></div>
        {sw && <><h2 data-sn="4">Swap a Unit</h2><div className="fg">
          <label className="fld"><span>Unit Coming Back</span><select className="in" value={sw.out_unit_id} onChange={e => setSw({ ...sw, out_unit_id: e.target.value })}><option value="">Choose…</option>{sel.lines.flatMap((l: any) => l.units.map((u: any) => <option key={u.id} value={u.id}>{u.unit_no}</option>))}</select></label>
          <label className="fld"><span>Unit Going Out</span><select className="in" value={sw.in_unit_id} onChange={e => setSw({ ...sw, in_unit_id: e.target.value })}><option value="">Choose…</option>{sel.free_units.map((u: any) => <option key={u.id} value={u.id}>{u.unit_no}</option>)}</select></label>
          <label className="fld"><span>Meter of Unit Back</span><input className="in num" value={sw.meter} onChange={e => setSw({ ...sw, meter: e.target.value })} /></label>
          <label className="fld"><span>Condition</span><Cond v={sw.condition} on={x => setSw({ ...sw, condition: x })} /></label>
          <label className="fld wide"><span>Why</span><input className="in" value={sw.reason} onChange={e => setSw({ ...sw, reason: e.target.value })} /></label></div></>}
        <Err msg={msg} />
        <div className="foot">{sw ? <button className="btn" onClick={swap}>Swap Now</button> : sel.lines.some((l: any) => l.units.length) && <button className="btn" onClick={() => setSw({ date: today(), out_unit_id: '', in_unit_id: '', meter: '', condition: 'damaged', reason: '' })}>Swap a Unit</button>}
          <span className="r"></span><button className="btn" onClick={() => { setSel(null); setF(null); }}>Close</button><button className="btn p" onClick={save}>Take Back</button></div></div></div>}
    </div>
  </>;
}

// ---------- RBL1 ----------
const KIND: Record<string, string> = { rent: 'Rent', hours: 'Extra hours', late: 'Late fee', minimum: 'Minimum hire', damage: 'Damage / shortage' };
function RentBills({ go, toast }: Ctx) {
  const [upto, setUpto] = useState(today()); const [date, setDate] = useState(today()); const [msg, setMsg] = useState(''); const [pv, setPv] = useState<any>(null); const [busy, setBusy] = useState(false);
  const { data, reload } = useLoad<any>(`/api/rent/to-bill?upto=${upto}`); const { data: bills, reload: rb } = useLoad<any[]>('/api/rent/bills');
  const preview = async (id: string) => { setMsg(''); try { setPv({ id, ...(await send('GET', `/api/rent/bookings/${id}/bill-preview?upto=${upto}`)) }); } catch (e: any) { setMsg(e.message); } };
  const bill = async (id?: string) => { setMsg(''); setBusy(true); try { const r = id ? await send('POST', `/api/rent/bookings/${id}/bill`, { upto, date }) : await send('POST', '/api/rent/bill-run', { upto, date });
    toast(`${r.bills.length} rent invoice${r.bills.length === 1 ? '' : 's'} made${r.failed?.length ? `, ${r.failed.length} could not be made` : ''}`); if (r.failed?.length) setMsg(r.failed.map((f: any) => `${f.booking}: ${f.error}`).join('; ')); setPv(null); reload(); rb(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const exp = () => bills && csv('Rent Bills', [['Invoice', 'Date', 'Booking', 'Customer', 'Site', 'From', 'To', 'Rent and Charges', 'Invoice Total', 'Final'], ...bills.map(b => [b.invoice ?? '', b.date ?? '', b.booking, b.customer, b.site ?? '', b.from_on, b.to_on, b.amount, b.total, b.is_final ? 'Yes' : ''])]);
  return <>
    <Head title="Rent Bills" text="Rent runs day by day from the challans and return notes: each delivery and return changes the quantity on hire from that day. Monthly hires are billed by calendar month, weekly ones by week, and others once when everything is back. A running hire is billed only for whole periods. Each bill is a GST invoice for the hire service (SAC 9973) at the rate of the goods, with extra hours, late fee, damage and transport."
      tools={<><label className="fld"><span>Bill Up To</span><DateInput className="in" aria-label="bill up to" value={upto} onChange={e => setUpto(e.target.value || today())} /></label><label className="fld"><span>Invoice Date</span><DateInput className="in" aria-label="invoice date" value={date} onChange={e => setDate(e.target.value || today())} /></label>
        <button className="btn" onClick={exp} disabled={!bills}>Export</button><button className="btn p" disabled={busy || !data?.bookings.length} onClick={() => bill()}>Make All Bills</button></>} />
    <Tabs t="RBL1" go={go} /><Err msg={msg} />
    {data && <section className="kp">{[['Bookings to Bill', data.bookings.length], ['Rent and Charges Due', rs(data.total)], ['Bills Made', (bills ?? []).length]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Due to Bill up to {ddmmyyyy(upto)}</h2><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer and Site</th><th>Period</th><th className="num">Before GST</th><th></th></tr></thead>
      <tbody>{(data?.bookings ?? []).length ? data.bookings.map((b: any) => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && preview(b.id)} onClick={() => preview(b.id)}><td className="mono">{b.number}<small>{b.billing === 'end' ? 'at end' : b.billing}{b.final ? ' · last bill' : ''}</small></td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td>{ddmmyyyy(b.from)} to {ddmmyyyy(b.to)}<small>{b.bills} bill{b.bills > 1 ? 's' : ''}</small></td><td className="num">{amt(b.amount)}</td><td><button className="btn" disabled={busy} onClick={e => { e.stopPropagation(); bill(b.id); }}>Bill</button></td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'Nothing due to bill up to this date.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Bills Made</h2><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Booking</th><th>Period</th><th className="num">Before GST</th><th className="num">Invoice Total</th></tr></thead>
        <tbody>{(bills ?? []).length ? bills!.map(b => <tr key={b.id}><td className="mono">{b.invoice ?? ''}<small>{ddmmyyyy(b.date)}</small></td><td>{b.customer}<small>{b.booking} · {b.site ?? ''}</small></td><td>{ddmmyyyy(b.from_on)} to {ddmmyyyy(b.to_on)}{b.is_final ? <small>last bill</small> : null}</td><td className="num">{amt(b.amount)}</td><td className="num">{amt(b.total)}</td></tr>)
          : <tr><td colSpan={5} className="empty">{bills ? 'No rent bills yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {pv && <div className="col view"><div className="cd"><h2 data-sn="3">{pv.number}: What Will Be Billed</h2>
        {pv.windows.map((w: any, i: number) => <div key={i} className="tw"><table className="rp"><thead><tr><th colSpan={2}>{ddmmyyyy(w.from)} to {ddmmyyyy(w.to)}{w.final ? ' (last bill)' : ''}</th><th className="num">{amt(w.amount)}</th></tr></thead><tbody>
          {w.lines.map((l: any, j: number) => <tr key={j}><td>{KIND[l.kind]}</td><td className="wr">{l.text}</td><td className="num">{amt(l.amount)}</td></tr>)}{w.transport ? <tr><td>Transport</td><td></td><td className="num">{amt(w.transport)}</td></tr> : null}</tbody></table></div>)}
        <p className="note">GST is added on the invoice at the rate of each item.</p>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPv(null)}>Close</button><button className="btn p" disabled={busy} onClick={() => bill(pv.id)}>Make Bill</button></div></div></div>}
    </div>
  </>;
}

// ---------- RDP1 ----------
function RentDeposits({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/rent/deposits'); const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [show, setShow] = useState('open');
  const open = async (b: any) => { setMsg(''); try { const d = await send('GET', `/api/rent/bookings/${b.id}/deposit`); setSel({ ...b, ...d });
    setF({ kind: d.received < b.due ? 'received' : d.open_bills.length ? 'adjusted' : 'refunded', date: today(), amount: String(d.received < b.due ? b.due - d.received : d.held || ''), bank_ledger_id: d.banks[0]?.id ?? '', mode: 'neft', note: '' }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', `/api/rent/bookings/${sel.id}/deposit`, f); toast(`${r.voucher} saved. Held now ₹${amt(r.held) || 0}`); setSel(null); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (data?.bookings ?? []).filter((b: any) => show === 'all' || (show === 'open' ? b.held > 0 || b.short > 0 : show === 'refund' ? ['returned', 'closed'].includes(b.status) && b.held > 0 : b.short > 0));
  const exp = () => data && csv('Rental Deposits', [['Booking', 'Customer', 'Status', 'Due', 'Received', 'Set Off', 'Refunded', 'Held'], ...data.bookings.map((b: any) => [b.number, b.customer, STATE[b.status][0], b.due, b.received, b.adjusted, b.refunded, b.held])]);
  const s = data?.summary;
  return <>
    <Head title="Security Deposits" text="A deposit is owed back to the hirer, so it is kept in Rental Security Deposits under Current Liabilities, not income. Receive it into the bank, set it off against the hirer's unpaid rent invoices of that booking, and refund the rest. A booking closes when it is all back, billed to the end and no deposit is held."
      tools={<><select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="open">Held or short</option><option value="short">Not fully received</option><option value="refund">To refund (goods back)</option><option value="all">All</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="RDP1" go={go} />
    {s && <section className="kp">{[['Deposits Held', rs(s.held)], ['Still to Receive', rs(s.short)], ['To Refund or Set Off', rs(s.to_refund)]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer</th><th className="num">Due</th><th className="num">Received</th><th className="num">Set Off</th><th className="num">Refunded</th><th className="num">Held</th></tr></thead>
      <tbody>{rows.length ? rows.map((b: any) => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b)} onClick={() => open(b)}><td className="mono">{b.number}<small><Pill s={b.status} /></small></td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td className="num">{amt(b.due)}</td><td className="num">{amt(b.received)}{b.short ? <small className="bad">{amt(b.short)} short</small> : null}</td><td className="num">{amt(b.adjusted)}</td><td className="num">{amt(b.refunded)}</td><td className="num">{amt(b.held)}</td></tr>)
        : <tr><td colSpan={7} className="empty">{data ? 'Nothing here. Change the filter.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && f && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.customer}</h2>
        <p className="note">Due {rs(sel.due)} · received {rs(sel.received)} · set off {rs(sel.adjusted)} · refunded {rs(sel.refunded)} · <b>held {rs(sel.held)}</b>{sel.open_bills.length ? ` · unpaid rent invoices: ${sel.open_bills.map((b: any) => `${b.bill_name} ₹${amt(b.pending)}`).join(', ')}` : ''}</p>
        <div className="fg"><label className="fld"><span>What</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="received">Deposit received</option><option value="adjusted">Set off against rent</option><option value="refunded">Deposit refunded</option></select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld"><span>Amount ₹</span><input className="in num" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
          {f.kind !== 'adjusted' && <><label className="fld"><span>Bank or Cash</span><select className="in" value={f.bank_ledger_id} onChange={e => setF({ ...f, bank_ledger_id: e.target.value })}><option value="">Choose…</option>{sel.banks.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            <label className="fld"><span>Mode</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="neft">NEFT</option><option value="rtgs">RTGS</option><option value="imps">IMPS</option><option value="upi">UPI</option><option value="cheque">Cheque</option><option value="cash">Cash</option></select></label></>}
          <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => { setSel(null); setF(null); }}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- RDB1 (RNT-07) ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function RentDashboard({ go }: Ctx) {
  const { data: d, err } = useLoad<any>('/api/rent/dashboard'); const max = Math.max(1, ...(d?.months ?? []).map((m: any) => m.amount));
  const open = (code: string) => go(code);
  const list = (head: any, rows: any[], cols: string[], cells: (r: any) => any[], empty: string, code: string) => <div className="cd">{head}<div className="tw"><table className="rp"><thead><tr>{cols.map((x, i) => <th key={i} className={x.startsWith('#') ? 'num' : ''}>{x.replace('#', '')}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((r, i) => <tr key={i} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(code)} onClick={() => open(code)}>{cells(r).map((x, j) => <td key={j} className={cols[j].startsWith('#') ? 'num' : ''}>{x}</td>)}</tr>) : <tr><td colSpan={cols.length} className="empty">{empty}</td></tr>}</tbody></table></div></div>;
  return <>
    <Head title="Rental Dashboard" text="Today's position of the rental fleet: what is out, what is late, what goes out or comes back this week, hired-in units to send back, rent waiting to be billed and deposits held. Press Enter on a row to open the screen that deals with it." />
    <Tabs t="RDB1" go={go} /><Err msg={err ? String(err) : ''} />
    {d && <><section className="kp">{[['Units on Hire', `${d.units.on_rent} of ${d.units.fleet}`, `${d.units.pct_now}% now · ${d.units.pct_30}% over 30 days`], ['Bookings on Hire', d.bookings.active, `${d.bookings.upcoming} confirmed or on hold`],
      ['Late Returns', d.overdue.length, d.overdue.length ? 'goods past the agreed end date' : 'none'], ['Rent to Bill', rs(d.money.unbilled), `${d.money.to_bill} booking${d.money.to_bill === 1 ? '' : 's'} up to today`],
      ['Billed This Month', rs(d.money.billed_month), 'rent and charges before GST'], ['Deposits Held', rs(d.money.deposits_held), 'owed back to hirers']].map(([l, v, s]) => <div key={l as string}><small>{l}</small><b className={l === 'Late Returns' && d.overdue.length ? 'bad' : ''}>{v}</b><small>{s}</small></div>)}</section>
      <div className="ent"><div className="col view">
        {list(<h2 data-sn="1">Late Returns <small>{d.overdue.length}</small></h2>, d.overdue, ['Booking', 'Customer and Site', 'Agreed End', '#Days Late'], r => [<span className="mono">{r.number}</span>, <>{r.customer}<small>{r.site ?? ''}</small></>, ddmmyyyy(r.end_on), r.late], 'Nothing is late.', 'RRN1')}
        {list(<h2 data-sn="2">Due Back in 7 Days <small>{d.due_back.length}</small></h2>, d.due_back, ['Booking', 'Customer and Site', 'Agreed End'], r => [<span className="mono">{r.number}</span>, <>{r.customer}<small>{r.site ?? ''}</small></>, ddmmyyyy(r.end_on)], 'Nothing due back this week.', 'RRN1')}
        {list(<h2 data-sn="3">To Send Out in 7 Days <small>{d.to_send.length}</small></h2>, d.to_send, ['Booking', 'Customer and Site', 'Start', 'Status'], r => [<span className="mono">{r.number}</span>, <>{r.customer}<small>{r.site ?? ''}</small></>, ddmmyyyy(r.start_on), <Pill s={r.status} />], 'Nothing to send this week.', 'RDL1')}
      </div><div className="col view">
        <div className="cd"><h2 data-sn="4">Rent Billed by Month</h2><div className="bars">{d.months.map((m: any, i: number, a: any[]) => <div key={m.month} className={'br' + (i === a.length - 1 ? ' cur' : '')} title={`${m.month}: ₹${amt(m.amount)}, ${m.bills} bills`}><small>{MON[+m.month.slice(5) - 1]}</small><div><span style={{ width: `${(m.amount / max) * 100}%` }} /></div><em>{amt(m.amount) || '0'}</em></div>)}</div></div>
        {list(<h2 data-sn="5">Hired-in Units to Send Back <small>{d.hired_in.length}</small></h2>, d.hired_in, ['Unit', 'From', 'Return By'], r => [<>{r.unit_no}<small>{r.item}</small></>, r.supplier ?? '', <span className={r.late ? 'bad' : ''}>{ddmmyyyy(r.hired_until)}{r.late ? ' (past)' : ''}</span>], 'No hired-in unit due back this week.', 'RUN1')}
        {list(<h2 data-sn="6">Units in Repair <small>{d.repair.length}</small></h2>, d.repair, ['Unit', 'What Is Wrong'], r => [<>{r.unit_no}<small>{r.item}</small></>, <span className="wr">{r.notes ?? ''}</span>], 'No unit is in repair.', 'RUN1')}
        {d.bulk.length ? list(<h2 data-sn="7">Counted Stock on Hire <small>{d.bulk.length}</small></h2>, d.bulk, ['Item', '#On Hire', '#Owned', 'Used'], r => [r.name, `${r.on} ${r.uqc}`, r.owned, <><div className="meter"><span style={{ width: `${Math.min(100, r.pct)}%` }} /></div><small>{r.pct}%</small></>], '', 'RIT1') : null}
      </div></div></>}
  </>;
}

// ---------- ROR1 (RNT-07) ----------
function RentOnRent({ go }: Ctx) {
  const [date, setDate] = useState(today()); const [who, setWho] = useState(''); const [late, setLate] = useState(false);
  const { data, err } = useLoad<any>(`/api/rent/on-rent?date=${date}`);
  const rows = (data?.rows ?? []).filter((r: any) => (!who || r.ledger_id === who) && (!late || r.late > 0));
  const customers = [...new Map((data?.rows ?? []).map((r: any) => [r.ledger_id, r.customer])).entries()] as [string, string][];
  const groups: [string, any[]][] = []; for (const r of rows) { const k = `${r.customer} · ${r.site ?? 'no site'}`; const g = groups.find(x => x[0] === k); g ? g[1].push(r) : groups.push([k, [r]]); }
  const exp = () => csv(`On-Rent Register ${date}`, [['Customer', 'Site', 'Booking', 'Item', 'Quantity', 'Unit', 'Unit Numbers', 'Out Since', 'Days', 'Agreed End', 'Days Late', 'Rate', 'Per', 'Replacement Value'], ...rows.map((r: any) => [r.customer, r.site ?? '', r.booking, r.item, r.qty, r.uqc, r.units.join(' '), r.since, r.days, r.end_on, r.late, r.rate, r.period, r.value ?? ''])]);
  const s = data?.summary;
  return <>
    <Head title="On-Rent Register" text="Material at each customer's site on a date, from the challans and return notes: quantity and unit numbers out, since when, the agreed end and days late, and the replacement value at risk. Goods returned on the date are counted as back."
      tools={<><label className="fld"><span>As On</span><DateInput className="in" aria-label="as on" value={date} onChange={e => setDate(e.target.value || today())} /></label>
        <label className="fld"><span>Customer</span><select className="in" aria-label="customer" value={who} onChange={e => setWho(e.target.value)}><option value="">All customers</option>{customers.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Show</span><select className="in" aria-label="show" value={late ? "late" : "all"} onChange={e => setLate(e.target.value === "late")}><option value="all">Everything out</option><option value="late">Late only</option></select></label><button className="btn" onClick={exp} disabled={!rows.length}>Export</button></>} />
    <Tabs t="ROR1" go={go} /><Err msg={err ? String(err) : ''} />
    {s && <section className="kp">{[['Customers', s.customers], ['Sites', s.sites], ['Bookings Out', s.bookings], ['Late Bookings', s.late], ['Replacement Value Out', rs(s.value)]].map(([l, v]) => <div key={l as string}><small>{l}</small><b className={l === 'Late Bookings' && s.late ? 'bad' : ''}>{v}</b></div>)}</section>}
    <div className="cd"><h2 data-sn="1">Material at Site on {ddmmyyyy(date)}</h2><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Item</th><th className="num">Quantity</th><th>Unit Numbers</th><th>Out Since</th><th>Agreed End</th><th className="num">Replacement Value</th></tr></thead>
      <tbody>{groups.length ? groups.map(([k, g]) => [<tr key={k} className="grp"><td colSpan={7}><b>{k}</b></td></tr>, ...g.map((r: any, i: number) => <tr key={k + i} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && go('RRN1')} onClick={() => go('RRN1')}>
        <td className="mono">{r.booking}</td><td>{r.item}<small>{r.code}</small></td><td className="num">{r.qty} {r.uqc}</td><td className="wr">{r.units.join(', ')}</td><td>{ddmmyyyy(r.since)}<small>{r.days} days</small></td>
        <td className={r.late ? 'bad' : ''}>{ddmmyyyy(r.end_on)}{r.late ? <small>{r.late} day{r.late === 1 ? '' : 's'} late</small> : null}</td><td className="num">{r.value != null ? amt(r.value) : ''}</td></tr>)])
        : <tr><td colSpan={7} className="empty">{data ? 'Nothing on hire on this date.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- RUT1 (RNT-07) ----------
function RentUtilisation({ go }: Ctx) {
  const [to, setTo] = useState(today()); const [from, setFrom] = useState(addDays(today(), -89)); const [idle, setIdle] = useState('30'); const [view, setView] = useState('items');
  const { data, err } = useLoad<any>(`/api/rent/utilisation?from=${from}&to=${to}&idle=${Number(idle) || 30}`); const s = data?.summary;
  const P = (n: number | null) => n == null ? '–' : `${n}%`;
  const exp = () => data && (view === 'items' ? csv(`Rental Utilisation ${from} to ${to}`, [['Code', 'Item', 'Tracked', 'Units or Qty', 'Capacity Days', 'Days on Hire', 'Utilisation %', 'Rent Billed', 'Per Day on Hire'], ...data.items.map((i: any) => [i.code, i.name, i.track, i.track === 'bulk' ? i.owned : i.units, i.capacity, i.on_days, i.pct, i.revenue, i.per_day])])
    : csv(`Rental Units ROI ${from} to ${to}`, [['Unit', 'Item', 'Status', 'Hired In From', 'Days Available', 'Days on Hire', 'Utilisation %', 'Rent Billed', 'Cost', 'Return on Cost %', 'Yearly Return %', 'Hire Cost Paid', 'Margin', 'Idle Days'], ...(view === 'idle' ? data.idle : data.units).map((u: any) => [u.unit_no, u.item, u.status, u.supplier ?? '', u.available_days, u.on_days, u.pct, u.revenue, u.cost ?? '', u.roi ?? '', u.yearly ?? '', u.hire_cost, u.margin, u.idle_days])]));
  const unitRows = view === 'idle' ? data?.idle ?? [] : data?.units ?? [];
  return <>
    <Head title="Utilisation and ROI" text="How much of the fleet was on hire and what it earned. Utilisation is days on hire over days owned in the period (counted stock: quantity-days over quantity owned). Rent billed is spread over the days of each bill. Return on cost is rent billed over the unit's cost; the yearly return scales it to 365 days. Hired-in units show the hire paid and the margin."
      tools={<><label className="fld"><span>From</span><DateInput className="in" aria-label="from" value={from} onChange={e => setFrom(e.target.value || from)} /></label><label className="fld"><span>To</span><DateInput className="in" aria-label="to" value={to} onChange={e => setTo(e.target.value || today())} /></label>
        <label className="fld"><span>Idle After Days</span><input className="in num" aria-label="idle after days" value={idle} onChange={e => setIdle(e.target.value)} style={{ width: 70 }} /></label><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="RUT1" go={go} /><Err msg={err ? String(err) : ''} />
    {s && <section className="kp">{[['Unit Utilisation', `${s.pct}%`], ['Rent Billed', rs(s.revenue)], ['Return on Unit Cost', s.roi == null ? 'No unit cost entered' : P(s.roi)], ['Hire Paid for Hired-in Units', rs(s.hire_cost)], ['Idle Units', s.idle]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="cd"><div className="tabs">{[['items', 'By Item'], ['units', 'By Unit'], ['idle', 'Idle Units']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 4)} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{n}</button>)}</div></div>
    {view === 'items' ? <div className="cd"><h2 data-sn="1">Utilisation by Item, {ddmmyyyy(from)} to {ddmmyyyy(to)}</h2><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Units or Qty</th><th className="num">Days on Hire</th><th>Utilisation</th><th className="num">Rent Billed</th><th className="num">Per Day on Hire</th></tr></thead>
      <tbody>{(data?.items ?? []).length ? data.items.map((i: any) => <tr key={i.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setView('units')} onClick={() => i.track === 'unit' && setView('units')}><td>{i.name}<small>{i.code}{i.category ? ` · ${i.category}` : ''}</small></td><td className="num">{i.track === 'bulk' ? `${i.owned} ${i.uqc}` : i.units}</td>
        <td className="num">{i.on_days}<small>of {i.capacity}</small></td><td style={{ width: '22%' }}><div className="meter"><span style={{ width: `${Math.min(100, i.pct)}%` }} /></div><small>{i.pct}%</small></td><td className="num">{amt(i.revenue)}</td><td className="num">{amt(i.per_day)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No rental items yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      : <div className="cd"><h2 data-sn="2">{view === 'idle' ? `Units Idle ${data?.idle_after ?? idle} Days or More` : 'Return on Each Unit'}</h2><div className="tw"><table className="rp"><thead><tr><th>Unit</th><th>Status</th><th className="num">Days on Hire</th><th>Utilisation</th><th className="num">Rent Billed</th><th className="num">Cost</th><th className="num">Return on Cost</th><th className="num">Yearly</th><th className="num">Idle Days</th></tr></thead>
        <tbody>{unitRows.length ? unitRows.map((u: any) => <tr key={u.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && go('RUN1')} onClick={() => go('RUN1')}><td className="mono">{u.unit_no}<small>{u.item}</small></td><td><Pill s={u.status} map={USTATE} />{u.hired_in ? <small>hired from {u.supplier}</small> : null}</td>
          <td className="num">{u.on_days}<small>of {u.available_days}</small></td><td style={{ width: '16%' }}><div className="meter"><span style={{ width: `${Math.min(100, u.pct)}%` }} /></div><small>{u.pct}%</small></td><td className="num">{amt(u.revenue)}</td>
          <td className="num">{u.hired_in ? <>{amt(u.hire_cost)}<small>hire paid · margin {amt(u.margin) || '0'}</small></> : amt(u.cost ?? 0)}</td><td className="num">{P(u.roi)}</td><td className="num">{P(u.yearly)}</td><td className={'num' + (u.idle ? ' bad' : '')}>{u.status === 'available' ? u.idle_days : ''}</td></tr>)
          : <tr><td colSpan={9} className="empty">{data ? (view === 'idle' ? 'No unit has been idle that long.' : 'No numbered units yet.') : 'Loading…'}</td></tr>}</tbody></table></div></div>}
  </>;
}

// ---------- RRQ1 (RNT-08) ----------
const RQK: Record<string, string> = { booking: 'Booking request', pickup: 'Pick up goods', extend: 'Extend the hire' };
const RQS: Record<string, [string, string]> = { new: ['New', 'warn'], done: ['Done', 'ok'], declined: ['Declined', 'bad'], withdrawn: ['Withdrawn', 'mute'] };
function RentRequests({ go, toast }: Ctx) {
  const [st, setSt] = useState('new'); const { data, reload } = useLoad<any>(`/api/rent/requests?status=${st}`); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const [f, setF] = useState<any>({ ledger_id: '', reply: '' }); const [pg, setPg] = useState<any>(null);
  useEffect(() => { if (data?.page && !pg) setPg({ ...data.page, page_intro: data.page.page_intro ?? '' }); }, [data]);
  const pick = (r: any) => { setMsg(''); setSel(r); setF({ ledger_id: r.ledger_id ?? '', reply: '', start_on: '', end_on: '' }); };
  const act = async (what: 'quote' | 'done' | 'decline', body: any) => { setMsg(''); try { const r = await send('POST', `/api/rent/requests/${sel.id}/${what}`, body);
    toast(what === 'quote' ? `Quote ${r.booking} made from ${sel.number}` : `${sel.number} ${what === 'done' ? 'marked done' : 'declined'}`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const savePage = async (x: any) => { try { const r = await send('POST', '/api/rent/page', x); setPg({ ...r, page_intro: r.page_intro ?? '' }); toast(r.page_on ? 'Booking page is open' : 'Booking page is closed'); } catch (e: any) { toast(e.message); } };
  const link = pg?.page_key ? `${location.origin}/#/rent-book/${pg.page_key}` : '';
  const c = data?.counts ?? {};
  return <>
    <Head title="Hire Requests" text="Requests from the public booking page and from customers' portal links: new hires, pickups and extensions. Turn a booking request into a quote (for a customer you choose, or a new customer made from the request); act on a pickup or extension from the booking and mark it done. The customer sees your reply on their portal."
      tools={<select className="in" aria-label="show" value={st} onChange={e => { setSt(e.target.value); setSel(null); }}><option value="new">New</option><option value="done">Done</option><option value="declined">Declined</option><option value="withdrawn">Withdrawn</option><option value="all">All</option></select>} />
    <Tabs t="RRQ1" go={go} />
    <section className="kp">{[['New Booking Requests', c.booking ?? 0], ['Pickups Asked', c.pickup ?? 0], ['Extensions Asked', c.extend ?? 0]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Request</th><th>From</th><th>What</th><th>Dates</th><th>Status</th></tr></thead>
      <tbody>{(data?.requests ?? []).length ? data.requests.map((r: any) => <tr key={r.id} className={'click' + (sel?.id === r.id ? ' on' : '')} tabIndex={0} onKeyDown={e => e.key === 'Enter' && pick(r)} onClick={() => pick(r)}>
        <td className="mono">{r.number}<small>{r.asked_at} · {r.source === 'page' ? 'booking page' : 'portal'}</small></td><td>{r.customer ?? r.name}<small>{[r.contact_name, r.phone].filter(Boolean).join(' · ')}</small></td>
        <td>{RQK[r.kind]}{r.booking ? ` · ${r.booking}` : ''}<small className="wr">{r.lines.map((l: any) => `${l.qty} ${l.uqc} ${l.item}`).join(', ')}</small></td>
        <td>{r.start_on ? ddmmyyyy(r.start_on) : ''}{r.end_on ? ` to ${ddmmyyyy(r.end_on)}` : ''}</td><td><Pill s={r.status} map={RQS} />{r.result ? <small>{r.result}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No requests here.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {pg && <div className="cd"><h2 data-sn="1">Public Booking Page</h2>
        <p className="note">Anyone with this link sees your rental items with list rates, checks what is free for their dates and sends a request. It shows nothing while closed or when the rental module is off.</p>
        <div className="fg"><label className="fld wide"><span>Link</span><input className="in" readOnly value={link || 'Open the page once to make its link'} onFocus={e => e.target.select()} /></label>
          <label className="fld wide"><span>Welcome Text</span><input className="in" value={pg.page_intro} onChange={e => setPg({ ...pg, page_intro: e.target.value })} /></label></div>
        <div className="foot"><span className="r"></span>{link && <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied'); }}>Copy Link</button>}
          {pg.page_key && <button className="btn" onClick={() => savePage({ ...pg, new_key: true })}>New Link (Old Stops)</button>}
          <button className="btn" onClick={() => savePage(pg)}>Save Text</button><button className="btn p" onClick={() => savePage({ ...pg, page_on: !pg.page_on })}>{pg.page_on ? 'Close Page' : 'Open Page'}</button></div></div>}
    </div>
    {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number}: {RQK[sel.kind]}</h2>
      <p className="note">{sel.customer ?? sel.name}{sel.gstin ? ` · GSTIN ${sel.gstin}` : ''}{sel.phone ? ` · ${sel.phone}` : ''}{sel.email ? ` · ${sel.email}` : ''}<br />
        {sel.site || sel.site_address ? <>Site: {[sel.site, sel.site_address].filter(Boolean).join(', ')}<br /></> : null}
        {sel.lines.length ? <>Items: {sel.lines.map((l: any) => `${l.qty} ${l.uqc} ${l.item}`).join(', ')}<br /></> : null}
        {sel.kind === 'pickup' && <>Pick up on {ddmmyyyy(sel.start_on)} from {sel.booking}<br /></>}{sel.kind === 'extend' && <>Extend {sel.booking} from {ddmmyyyy(sel.booking_end)} to {ddmmyyyy(sel.end_on)}<br /></>}
        {sel.note ? <>Note: {sel.note}</> : null}{sel.reply ? <><br />Reply: {sel.reply}</> : null}</p>
      {sel.status === 'new' && <>
        {sel.kind === 'booking' && <div className="fg">{!sel.ledger_id && <label className="fld wide"><span>Customer</span><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Make a new customer from the request</option>{(data?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
          <label className="fld"><span>Quote From</span><DateInput className="in" value={f.start_on || (sel.start_on < today() ? today() : sel.start_on)} onChange={e => setF({ ...f, start_on: e.target.value })} /></label>
          <label className="fld"><span>Quote To</span><DateInput className="in" value={f.end_on || sel.end_on} onChange={e => setF({ ...f, end_on: e.target.value })} /></label></div>}
        <div className="fg one"><label className="fld"><span>Reply to the Customer</span><input className="in" value={f.reply} onChange={e => setF({ ...f, reply: e.target.value })} placeholder={sel.kind === 'booking' ? 'Optional for a quote' : sel.kind === 'pickup' ? 'e.g. Truck on 12-12 morning' : 'e.g. Extended to 31-01'} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn" onClick={() => act('decline', { reply: f.reply })}>Decline</button>
          {sel.kind === 'booking' ? <button className="btn p" onClick={() => act('quote', { ledger_id: f.ledger_id || null, new_customer: !f.ledger_id && !sel.ledger_id, reply: f.reply, start_on: f.start_on || undefined, end_on: f.end_on || undefined })}>Make Quote</button>
            : <><button className="btn" onClick={() => go(sel.kind === 'pickup' ? 'RRN1' : 'RBK1')}>{sel.kind === 'pickup' ? 'Returns' : 'Bookings'}</button><button className="btn p" onClick={() => act('done', { reply: f.reply })}>Mark Done</button></>}</div></>}
      {sel.status !== 'new' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div>}</div></div>}
    </div>
  </>;
}

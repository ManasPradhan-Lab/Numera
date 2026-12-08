// Rental menu (equipment rental, RNT-xx). RBK1 Quotes and Bookings, RAV1 Availability Calendar (RNT-02); RIT1 Rental Items
// and Rates, RUN1 Units Board, RST1 Rental Settings (RNT-01). Server: server/src/rent/ (API /api/rent/*).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { RBK1: ['Quotes and Bookings', 'Bookings'], RAV1: ['Availability Calendar', 'Bookings'], RIT1: ['Rental Items and Rates', 'Assets'], RUN1: ['Units Board', 'Assets'], RST1: ['Rental Settings', 'Assets'] };
const GROUP_TABS: Record<string, string[]> = { Bookings: ['RBK1', 'RAV1'], Assets: ['RIT1', 'RUN1', 'RST1'] };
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
    {t === 'RBK1' && <RentBookings {...c} />}{t === 'RAV1' && <RentAvailability {...c} />}{t === 'RIT1' && <RentItems {...c} />}{t === 'RUN1' && <RentUnits {...c} />}{t === 'RST1' && <RentSettings {...c} />}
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
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Booking</th><th>Customer and Site</th><th>Hire</th><th>Items</th><th className="num">Estimate</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map((b: any) => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b.id)} onClick={() => open(b.id)}><td className="mono">{b.number}</td><td>{b.customer}<small>{b.site ?? ''}</small></td>
        <td>{ddmmyyyy(b.start_on)} to {ddmmyyyy(b.end_on)}<small>billed {b.billing === 'end' ? 'at end' : b.billing}</small></td><td className="wr">{b.items}</td><td className="num">{amt(b.estimate)}</td>
        <td><Pill s={b.status} />{b.lapsed ? <small>hold lapsed</small> : b.overdue ? <small className="bad">{b.overdue} days overdue</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (data.bookings.length ? 'Nothing here. Change the filter.' : 'No quotes yet. Press New Quote.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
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

// APT-01..06 Appointments (Sales menu): ADB1 today at the desk, ACA1 calendar by staff, ABK1 bookings, ATY1 appointment
// types, AAV1 staff hours and time off, ARS1 rooms and resources, ARP1 reports, ASE1 booking page and settings.
// One screen key 'apt'; each menu code is a tab. Rows open with Enter as well as a click (keyboard-first).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { ADB1: 'Appointments Today', ACA1: 'Appointment Calendar', ABK1: 'Bookings', ATY1: 'Appointment Types', AAV1: 'Staff Hours and Time Off', ARS1: 'Rooms and Resources', ARP1: 'Appointment Reports', ASE1: 'Booking Page and Settings' };
const STATUS: Record<string, [string, string]> = { booked: ['Booked', 'warn'], checked_in: ['Checked In', 'ok'], done: ['Done', 'ok'], no_show: ['No-show', 'bad'], cancelled: ['Cancelled', 'mute'],
  none: ['', 'mute'], due: ['Payment Due', 'warn'], paid: ['Paid', 'ok'], posted: ['Paid, Receipt Posted', 'ok'], failed: ['Payment Failed', 'bad'], sent: ['Sent', 'ok'], skipped: ['Not Sent', 'mute'] };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PAY: Record<string, string> = { none: 'No online payment', optional: 'Customer may pay while booking', required: 'Must pay while booking' };
const LOC: Record<string, string> = { office: 'At our office', online: 'Online (video call)', customer: "At the customer's place" };
const ASSIGN: Record<string, string> = { pick: 'Customer picks the person', round_robin: 'Round-robin (turn by turn)', least_busy: 'Least busy that day' };
const KIND: Record<string, string> = { room: 'Room', equipment: 'Equipment', vehicle: 'Vehicle', other: 'Other' };
const GST = [0, 5, 12, 18, 28, 40];
const Pill = ({ s }: { s: string }) => { const [n, k] = STATUS[s] ?? [s, 'mute']; return n ? <span className={'pill ' + k}>{n}</span> : null; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const monday = (d: string) => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
const dm = (d: string) => `${DOW[new Date(d + 'T12:00:00Z').getUTCDay()]} ${d.slice(8, 10)}-${d.slice(5, 7)}`;
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const pick = (k: string) => { try { return sessionStorage.getItem('apt.' + k) || ''; } catch { return ''; } };
const keep = (k: string, v: string) => { try { sessionStorage.setItem('apt.' + k, v); } catch { /* private mode */ } };
const useLists = () => useLoad<any>('/api/apt/lists');

export function AptScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'ADB1';
  return <div><div className="path">Sales › Appointments › <b>{TITLES[t]}</b></div>
    {t === 'ADB1' && <AptToday {...c} />}{t === 'ACA1' && <AptCalendar {...c} />}{t === 'ABK1' && <AptBookings {...c} />}{t === 'ATY1' && <AptTypes {...c} />}
    {t === 'AAV1' && <AptHours {...c} />}{t === 'ARS1' && <AptResources {...c} />}{t === 'ARP1' && <AptReports {...c} />}{t === 'ASE1' && <AptSettings {...c} />}</div>;
}

// ---------- one booking: details and actions (used by ADB1, ACA1, ABK1) ----------
function AptBooking({ id, toast, onChange, onClose }: { id: string; toast: (s: string) => void; onChange: () => void; onClose: () => void }) {
  const { data: b, reload } = useLoad<any>('/api/apt/bookings/' + id); const [msg, setMsg] = useState(''); const [mv, setMv] = useState<any>(null); const [why, setWhy] = useState('');
  const { data: slots } = useLoad<any[]>(mv?.date && b ? `/api/apt/slots?type=${b.type_id}&date=${mv.date}&skip=${b.id}&seats=${b.seats}` : null);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); onChange(); return r; } catch (e: any) { setMsg(e.message); } };
  const status = (s: string, extra: any = {}) => run(() => send('POST', `/api/apt/bookings/${id}/status`, { status: s, ...extra }), 'Marked ' + (STATUS[s]?.[0] ?? s));
  if (!b) return <div className="cd"><p className="empty">Loading…</p></div>;
  const slot = slots?.find((s: any) => s.time === mv?.time);
  return <div className="cd"><h2 data-sn="9">{b.number} · {b.name}</h2>
    <p className="note"><Pill s={b.status} /> <Pill s={b.pay_status} /> {b.type_name} · {ddmmyyyy(b.date)} {b.time}–{b.end_time}{b.staff ? ` · ${b.staff}` : ''}{b.resource ? ` · ${b.resource}` : ''}{b.seats > 1 ? ` · ${b.seats} seats` : ''}</p>
    <p className="note">{[b.phone, b.email, b.ledger ? `Customer: ${b.ledger}` : null, b.price ? `${rs(b.price)} + GST ${b.gst_rate}%` : 'No charge', b.source === 'page' ? 'Booked online' : 'Booked at the desk'].filter(Boolean).join(' · ')}</p>
    {Object.keys(b.answers || {}).length > 0 && <div className="tw"><table className="rp"><tbody>{Object.entries(b.answers).map(([q, a]) => <tr key={q}><td>{q}</td><td>{String(a)}</td></tr>)}</tbody></table></div>}
    {b.notes && <p className="note">{b.notes}</p>}{b.cancel_reason && <p className="note">Cancelled: {b.cancel_reason}</p>}
    {b.receipt_no && <p className="note">Receipt {b.receipt_no}</p>}{b.invoice_no && <p className="note">Invoice {b.invoice_no}</p>}{b.pay_error && <p className="note neg-t">{b.pay_error}</p>}
    <p className="note mkt-link">Customer link: <a href={b.link} target="_blank" rel="noreferrer">{b.link}</a></p>
    <div className="tools rp-bar">
      {b.status === 'booked' && <button className="btn p" onClick={() => status('checked_in')}>Check In</button>}
      {['booked', 'checked_in'].includes(b.status) && <button className="btn" onClick={() => status('done')}>Done</button>}
      {b.status === 'booked' && <button className="btn" onClick={() => status('no_show')}>No-show</button>}
      {b.status === 'booked' && <button className="btn" onClick={() => { setMsg(''); setMv({ date: b.date, time: '', employee_id: '' }); }}>Move</button>}
      {['done', 'checked_in'].includes(b.status) && b.price > 0 && !b.invoice_id && <button className="btn" onClick={() => run(() => send('POST', `/api/apt/bookings/${id}/invoice`, {}), (r: any) => `Invoice ${r.number} made`)}>Make GST Invoice</button>}
      {b.pay_status === 'paid' && <button className="btn" onClick={() => run(() => send('POST', `/api/apt/bookings/${id}/post-receipt`, {}), 'Receipt posted')}>Post Receipt</button>}
      <button className="btn" onClick={() => run(() => send('POST', `/api/apt/bookings/${id}/notify`, { kind: b.status === 'cancelled' ? 'cancelled' : 'confirm' }), (r: any) => r.sent.map((x: any) => `${x.channel}: ${x.status}`).join(', '))}>Send Again</button>
      {['no_show', 'checked_in'].includes(b.status) && <button className="btn" onClick={() => status('booked')}>Back to Booked</button>}
      <button className="btn" onClick={onClose}>Close</button></div>
    {b.status === 'booked' && <div className="fg"><label className="fld wide"><span>Reason to cancel</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} placeholder="Customer called, staff on leave…" /></label>
      <div className="fld"><span>&nbsp;</span><button className="btn" disabled={!why.trim()} onClick={() => status('cancelled', { reason: why })}>Cancel Booking</button></div></div>}
    {mv && <><h3 className="sub">Move to</h3><div className="fg">
      <label className="fld"><span>Date</span><DateInput className="in" value={mv.date} onChange={({ target: { value: v } }) => setMv({ ...mv, date: v, time: '' })} /></label>
      <label className="fld"><span>Time</span><select className="in" value={mv.time} onChange={e => setMv({ ...mv, time: e.target.value, employee_id: '' })}><option value="">{slots ? (slots.length ? 'Choose' : 'Nothing free that day') : 'Loading…'}</option>{(slots ?? []).map((s: any) => <option key={s.time} value={s.time}>{s.time}</option>)}</select></label>
      <label className="fld"><span>With</span><select className="in" value={mv.employee_id} onChange={e => setMv({ ...mv, employee_id: e.target.value })}><option value="">Anyone free</option>{(slot?.staff ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <div className="fld"><span>&nbsp;</span><div><button className="btn p" disabled={!mv.time} onClick={async () => { const r = await run(() => send('POST', `/api/apt/bookings/${id}/move`, mv), 'Moved; customer told'); if (r) setMv(null); }}>Move</button> <button className="btn" onClick={() => setMv(null)}>Keep</button></div></div></div></>}
    <Err msg={msg} />
    {b.notices.length > 0 && <><h3 className="sub">Messages</h3><div className="tw"><table className="rp"><tbody>{b.notices.map((n: any, i: number) => <tr key={i}><td>{n.at.slice(8, 10)}-{n.at.slice(5, 7)} {n.at.slice(11)}</td><td>{n.kind}{n.hours ? ` (${n.hours} h)` : ''}</td><td>{n.channel}</td><td><Pill s={n.status} />{n.error ? <small>{n.error}</small> : null}</td></tr>)}</tbody></table></div></>}
  </div>;
}

// ---------- new booking at the desk ----------
function AptNew({ toast, onDone, onClose, date: d0 }: { toast: (s: string) => void; onDone: (id: string) => void; onClose: () => void; date?: string }) {
  const { data: L } = useLists();
  const [f, setF] = useState<any>({ type_id: pick('type'), date: d0 || today(), time: '', employee_id: '', seats: 1, name: '', phone: '', email: '', ledger_id: '', notes: '', answers: {}, notify: true }); const [msg, setMsg] = useState('');
  const { data: types } = useLoad<any[]>('/api/apt/types'); const t = types?.find(x => x.id === f.type_id);
  const { data: slots } = useLoad<any[]>(f.type_id && f.date ? `/api/apt/slots?type=${f.type_id}&date=${f.date}&seats=${f.seats || 1}` : null);
  const slot = slots?.find(s => s.time === f.time);
  useEffect(() => { if (f.type_id) keep('type', f.type_id); }, [f.type_id]);
  const cust = (id: string) => { const x = L?.customers.find((c: any) => c.id === id); setF({ ...f, ledger_id: id, name: x?.name ?? f.name, phone: x?.phone ?? f.phone, email: x?.email ?? f.email }); };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/apt/bookings', f); toast(`${r.number} booked`); onDone(r.id); } catch (e: any) { setMsg(e.message); } };
  return <div className="cd"><h2 data-sn="8">New Booking</h2><div className="fg">
    <label className="fld"><span>Appointment</span><select className="in" autoFocus value={f.type_id} onChange={e => setF({ ...f, type_id: e.target.value, time: '', employee_id: '' })}><option value="">Choose</option>{(types ?? []).filter(x => x.active).map(x => <option key={x.id} value={x.id}>{x.name} ({x.duration_min} min)</option>)}</select></label>
    <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={({ target: { value: v } }) => setF({ ...f, date: v, time: '' })} /></label>
    <label className="fld"><span>Time</span><select className="in" value={f.time} onChange={e => setF({ ...f, time: e.target.value, employee_id: '' })}><option value="">{!f.type_id ? 'Choose the appointment' : slots ? (slots.length ? `Choose (${slots.length} free)` : 'Nothing free that day') : 'Loading…'}</option>{(slots ?? []).map(s => <option key={s.time} value={s.time}>{s.time} · {s.staff.length} free</option>)}</select></label>
    <label className="fld"><span>With</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">{t ? ASSIGN[t.assign === 'pick' ? 'least_busy' : t.assign] : 'Anyone free'}</option>{(slot?.staff ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}{t?.seats > 1 ? ` (${s.seats_left} seats left)` : ''}</option>)}</select></label>
    {t?.seats > 1 && <label className="fld"><span>Seats</span><input className="in" value={f.seats} onChange={e => setF({ ...f, seats: e.target.value })} /></label>}
    <label className="fld"><span>Existing Customer</span><select className="in" value={f.ledger_id} onChange={e => cust(e.target.value)}><option value="">— New or walk-in —</option>{(L?.customers ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
    <label className="fld"><span>Mobile</span><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
    <label className="fld"><span>E-mail</span><input className="in" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
    {(t?.questions ?? []).map((q: any) => <label key={q.id} className="fld wide"><span>{q.label}{q.required ? ' *' : ''}</span>{q.kind === 'choice'
      ? <select className="in" value={f.answers[q.id] ?? ''} onChange={e => setF({ ...f, answers: { ...f.answers, [q.id]: e.target.value } })}><option value="">Choose</option>{q.options.map((o: string) => <option key={o}>{o}</option>)}</select>
      : <input className="in" value={f.answers[q.id] ?? ''} onChange={e => setF({ ...f, answers: { ...f.answers, [q.id]: e.target.value } })} />}</label>)}
    <label className="fld wide"><span>Note for the staff</span><input className="in" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
    <label className="chkl"><input type="checkbox" checked={f.notify} onChange={e => setF({ ...f, notify: e.target.checked })} /><span>Send confirmation (WhatsApp, e-mail)</span></label></div>
    <Err msg={msg} /><div className="foot"><span className="r">{t?.price ? `${rs(t.price * (Number(f.seats) || 1))} + GST ${t.gst_rate}%` : ''}</span><button className="btn" onClick={onClose}>Close</button><button className="btn p" disabled={!f.time} onClick={save}>Book</button></div></div>;
}

// ---------- ADB1 ----------
function AptToday({ toast, go }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/apt/dashboard'); const [sel, setSel] = useState<string | null>(null); const [nw, setNw] = useState(false);
  if (!d) return <p className="empty">Loading…</p>;
  const link = `${location.origin}${location.pathname}#/book/${d.page_key}`;
  const tiles: [string, any, string, string?][] = [['Today', d.today, 'ACA1'], ['Waiting (Checked In)', d.waiting, 'ADB1', d.waiting ? 'neg-t' : ''], ['Next 7 Days', d.week, 'ACA1'], ['Booked Online (7 Days)', d.online_7d, 'ABK1'],
    ['Payment Due', d.pay_due, 'ABK1'], ['Paid, Receipt to Post', d.to_post, 'ABK1', d.to_post ? 'neg-t' : ''], ['Done, Not Invoiced', d.to_bill, 'ABK1', d.to_bill ? 'neg-t' : ''], ['Appointment Types', d.types, 'ATY1']];
  return <>
    <Head title="Appointments Today" text="Who is coming today, check them in, finish and bill. New bookings from the phone or the counter go here too.">
      <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); toast('Booking page link copied'); }} disabled={!d.page_on}>Copy Booking Page Link</button>
      <button className="btn p" onClick={() => { setSel(null); setNw(true); }}>New Booking</button></Head>
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => go(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent plm"><div className="col view"><div className="cd"><h2 data-sn="1">Today's Appointments</h2><div className="tw"><table className="rp"><thead><tr><th>Time</th><th>Customer</th><th>Appointment</th><th>With</th><th>Status</th></tr></thead>
      <tbody>{d.today_list.length ? d.today_list.map((b: any) => <tr key={b.id} {...row(() => { setNw(false); setSel(b.id); })}><td className="mono">{b.time}</td><td>{b.name}<small>{b.phone ?? ''}</small></td>
        <td><span className="apt-dot" style={{ background: b.color }} />{b.type_name}</td><td>{b.staff ?? ''}{b.resource ? <small>{b.resource}</small> : null}</td><td><Pill s={b.status} /> <Pill s={b.pay_status} /></td></tr>)
        : <tr><td colSpan={5} className="empty">Nobody booked for today.</td></tr>}</tbody></table></div></div></div>
      <div className="col view">{nw && <AptNew toast={toast} onDone={id => { setNw(false); setSel(id); reload(); }} onClose={() => setNw(false)} />}
        {sel && !nw && <AptBooking id={sel} toast={toast} onChange={reload} onClose={() => setSel(null)} />}
        {!sel && !nw && <div className="cd"><h2 data-sn="2">Booking Page</h2><p className="note">{d.page_on ? 'Customers book themselves at this link. Share it on WhatsApp, your website or a visiting card QR code.' : 'The booking page is switched off (ASE1).'}</p>
          {d.page_on && <p className="note mkt-link"><a href={link} target="_blank" rel="noreferrer">{link}</a></p>}</div>}</div></div>
  </>;
}

// ---------- ACA1 ----------
function AptCalendar({ toast }: Ctx) {
  const [from, setFrom] = useState(monday(today())); const [days, setDays] = useState(7); const [staff, setStaff] = useState(''); const [sel, setSel] = useState<string | null>(null); const [nw, setNw] = useState<string | null>(null);
  const { data: L } = useLists(); const { data: d, reload } = useLoad<any>(`/api/apt/calendar?from=${from}&days=${days}&staff=${staff}`);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const people = (L?.staff ?? []).filter((s: any) => (L?.types ?? []).some((t: any) => t.staff.includes(s.id)) && (!staff || s.id === staff));
  const step = (n: number) => setFrom(addDays(from, n * days));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!e.altKey) return; if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  return <>
    <Head title="Appointment Calendar" text="Bookings by staff and day, with time off, leave and holidays. Alt+← and Alt+→ move by a week (or a day). Click a booking to act on it, or an empty day to book.">
      <button className="btn" onClick={() => step(-1)}>‹ Earlier</button><button className="btn" onClick={() => setFrom(days === 7 ? monday(today()) : today())}>Today</button><button className="btn" onClick={() => step(1)}>Later ›</button></Head>
    <div className="fg"><label className="fld"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="fld"><span>View</span><select className="in" value={days} onChange={e => setDays(Number(e.target.value))}><option value={7}>Week</option><option value={1}>Day</option></select></label>
      <label className="fld"><span>Staff</span><select className="in" value={staff} onChange={e => setStaff(e.target.value)}><option value="">Everyone</option>{people.length || !staff ? null : null}{(L?.staff ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
    <div className={'ent' + (sel || nw ? ' plm' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">{ddmmyyyy(from)}{days > 1 ? ` to ${ddmmyyyy(addDays(from, days - 1))}` : ''}</h2><div className="tw"><table className="rp apt-cal">
      <thead><tr><th>Staff</th>{dates.map(x => <th key={x} className={x === today() ? 'today' : ''}>{dm(x)}{d?.holidays.find((h: any) => h.date === x) ? <small>{d.holidays.find((h: any) => h.date === x).name}</small> : null}</th>)}</tr></thead>
      <tbody>{people.map((p: any) => <tr key={p.id}><td>{p.name}<small>{p.designation ?? ''}</small></td>{dates.map(x => {
        const bs = (d?.bookings ?? []).filter((b: any) => b.employee_id === p.id && b.date === x); const off = (d?.leave ?? []).some((l: any) => l.employee_id === p.id && l.f <= x && l.t >= x);
        const bl = (d?.blocks ?? []).filter((b: any) => b.employee_id === p.id && b.starts.slice(0, 10) <= x && b.ends.slice(0, 10) >= x);
        return <td key={x} className={off ? 'apt-off' : ''}>{off && <small>On leave</small>}{bl.map((b: any) => <small key={b.id}>Off {b.starts.slice(0, 10) === x ? b.starts.slice(11) : ''}–{b.ends.slice(0, 10) === x ? b.ends.slice(11) : ''} {b.reason ?? ''}</small>)}
          {bs.map((b: any) => <div key={b.id} {...row(() => { setNw(null); setSel(b.id); })} className={'click apt-chip ' + b.status} style={{ borderInlineStartColor: b.color }}><b>{b.time}</b> {b.name}<small>{b.type_name}</small></div>)}
          {!off && <button className="btn apt-add" title={`Book on ${dm(x)}`} onClick={() => { setSel(null); setNw(x); }}>+</button>}</td>; })}</tr>)}
        {!people.length && <tr><td colSpan={dates.length + 1} className="empty">No staff give appointments yet. Add appointment types (ATY1) and choose who gives them.</td></tr>}</tbody></table></div></div></div>
      {(sel || nw) && <div className="col view">{nw && <AptNew date={nw} toast={toast} onDone={id => { setNw(null); setSel(id); reload(); }} onClose={() => setNw(null)} />}
        {sel && <AptBooking id={sel} toast={toast} onChange={reload} onClose={() => setSel(null)} />}</div>}</div>
  </>;
}

// ---------- ABK1 ----------
function AptBookings({ toast }: Ctx) {
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [pay, setPay] = useState(''); const [from, setFrom] = useState(addDays(today(), -30)); const [to, setTo] = useState(addDays(today(), 60));
  const { data: list, reload } = useLoad<any[]>(`/api/apt/bookings?q=${encodeURIComponent(q)}&status=${st}&pay=${pay}&from=${from}&to=${to}`); const [sel, setSel] = useState<string | null>(null); const [nw, setNw] = useState(false);
  const exp = () => list && csv('Appointment bookings', [['Number', 'Date', 'Time', 'Customer', 'Mobile', 'E-mail', 'Appointment', 'With', 'Resource', 'Seats', 'Price', 'Status', 'Payment', 'Source', 'Invoiced'],
    ...list.map(b => [b.number, b.date, b.time, b.name, b.phone ?? '', b.email ?? '', b.type_name, b.staff ?? '', b.resource ?? '', b.seats, b.price, STATUS[b.status][0], STATUS[b.pay_status]?.[0] ?? '', b.source === 'page' ? 'Online' : 'Desk', b.invoiced ? 'Yes' : ''])]);
  return <>
    <Head title="Bookings" text="Every booking with its status and payment. Search by number, name, mobile or e-mail."><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setSel(null); setNw(true); }}>New Booking</button></Head>
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="APT/0001, name, mobile" /></label>
      <label className="fld"><span>Status</span><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{['booked', 'checked_in', 'done', 'no_show', 'cancelled'].map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}</select></label>
      <label className="fld"><span>Payment</span><select className="in" value={pay} onChange={e => setPay(e.target.value)}><option value="">All</option>{['due', 'paid', 'posted', 'failed'].map(k => <option key={k} value={k}>{STATUS[k][0]}</option>)}</select></label>
      <label className="fld"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div>
    <div className={'ent' + (sel || nw ? ' plm' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Bookings</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>When</th><th>Customer</th><th>Appointment</th><th>With</th><th className="num">Price</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(b => <tr key={b.id} {...row(() => { setNw(false); setSel(b.id); })}><td className="mono">{b.number}<small>{b.source === 'page' ? 'Online' : 'Desk'}</small></td><td>{ddmmyyyy(b.date)} {b.time}</td><td>{b.name}<small>{b.phone ?? b.email ?? ''}</small></td>
        <td><span className="apt-dot" style={{ background: b.color }} />{b.type_name}{b.seats > 1 ? <small>{b.seats} seats</small> : null}</td><td>{b.staff ?? ''}<small>{b.resource ?? ''}</small></td><td className="num">{b.price ? rs(b.price) : ''}</td><td><Pill s={b.status} /> <Pill s={b.pay_status} />{b.invoiced ? <span className="pill ok">Invoiced</span> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No bookings in these dates.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {(sel || nw) && <div className="col view">{nw && <AptNew toast={toast} onDone={id => { setNw(false); setSel(id); reload(); }} onClose={() => setNw(false)} />}{sel && <AptBooking id={sel} toast={toast} onChange={reload} onClose={() => setSel(null)} />}</div>}</div>
  </>;
}

// ---------- ATY1 ----------
const blankType = () => ({ code: '', name: '', description: '', duration_min: 30, buffer_before: 0, buffer_after: 0, price: 0, gst_rate: 18, sac: '998599', pay_mode: 'none', location: 'office', location_note: '', seats: 1, assign: 'pick', notice_hours: 2, ahead_days: 30, questions: [] as any[], color: '#2F5D8A', on_page: true, active: true, staff: [] as string[], resources: [] as string[] });
function AptTypes({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/apt/types'); const { data: L } = useLists(); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const tog = (k: 'staff' | 'resources', v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x: string) => x !== v) : [...f[k], v] });
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', '/api/apt/types/' + f.id, f); else await send('POST', '/api/apt/types', f); toast('Appointment type saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const setQ = (i: number, k: string, v: any) => setF({ ...f, questions: f.questions.map((q: any, j: number) => j === i ? { ...q, [k]: v } : q) });
  return <>
    <Head title="Appointment Types" text="What customers can book: how long, buffers, price with GST, payment, place, seats, who gives it and which room, and the questions to ask."><button className="btn p" onClick={() => { setMsg(''); setF(blankType()); }}>New Appointment Type</button></Head>
    <div className={'ent' + (f ? ' plm' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Appointment Types</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Name</th><th className="num">Minutes</th><th className="num">Price</th><th>Payment</th><th>Staff</th><th className="num">Coming</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(t => <tr key={t.id} {...row(() => { setMsg(''); setF({ ...blankType(), ...t, questions: (t.questions ?? []).map((q: any) => ({ ...q, options: (q.options ?? []).join(', ') })) }); })}><td className="mono"><span className="apt-dot" style={{ background: t.color }} />{t.code}</td><td>{t.name}<small>{LOC[t.location]}{t.seats > 1 ? ` · ${t.seats} seats` : ''}</small></td>
        <td className="num">{t.duration_min}</td><td className="num">{t.price ? rs(t.price) : 'Free'}</td><td>{PAY[t.pay_mode]}</td><td>{t.staff.length}<small>{ASSIGN[t.assign]}</small></td><td className="num">{t.coming}</td>
        <td>{t.active ? <span className="pill ok">Active</span> : <span className="pill mute">Off</span>}{t.on_page ? null : <span className="pill mute">Desk only</span>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No appointment types yet. Add one: Consultation, Demo, Site Visit, Service Visit…' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? `${f.code} · ${f.name}` : 'New Appointment Type'}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in mono" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>
        <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Minutes</span><input className="in" value={f.duration_min} onChange={e => setF({ ...f, duration_min: e.target.value })} /></label>
        <label className="fld"><span>Buffer Before (min)</span><input className="in" value={f.buffer_before} onChange={e => setF({ ...f, buffer_before: e.target.value })} /></label>
        <label className="fld"><span>Buffer After (min)</span><input className="in" value={f.buffer_after} onChange={e => setF({ ...f, buffer_after: e.target.value })} /></label>
        <label className="fld"><span>Price per Seat (₹, before GST)</span><input className="in" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} /></label>
        <label className="fld"><span>GST Rate</span><select className="in" value={f.gst_rate} onChange={e => setF({ ...f, gst_rate: Number(e.target.value) })}>{GST.map(g => <option key={g} value={g}>{g}%</option>)}</select></label>
        <label className="fld"><span>SAC</span><input className="in mono" value={f.sac} onChange={e => setF({ ...f, sac: e.target.value })} /></label>
        <label className="fld"><span>Online Payment</span><select className="in" value={f.pay_mode} onChange={e => setF({ ...f, pay_mode: e.target.value })}>{Object.entries(PAY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>Where</span><select className="in" value={f.location} onChange={e => setF({ ...f, location: e.target.value })}>{Object.entries(LOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>Address or Meeting Link</span><input className="in" value={f.location_note ?? ''} onChange={e => setF({ ...f, location_note: e.target.value })} /></label>
        <label className="fld"><span>Seats per Slot (group)</span><input className="in" value={f.seats} onChange={e => setF({ ...f, seats: e.target.value })} /></label>
        <label className="fld"><span>Who Gets It</span><select className="in" value={f.assign} onChange={e => setF({ ...f, assign: e.target.value })}>{Object.entries(ASSIGN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>Minimum Notice (hours)</span><input className="in" value={f.notice_hours} onChange={e => setF({ ...f, notice_hours: e.target.value })} /></label>
        <label className="fld"><span>Book up to (days ahead)</span><input className="in" value={f.ahead_days} onChange={e => setF({ ...f, ahead_days: e.target.value })} /></label>
        <label className="fld"><span>Colour</span><input className="in" type="color" value={f.color} onChange={e => setF({ ...f, color: e.target.value })} /></label>
        <label className="fld wide"><span>Description (shown on the booking page)</span><input className="in" value={f.description ?? ''} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <div className="fld wide"><span>Staff Who Give It</span><div>{(L?.staff ?? []).map((s: any) => <label key={s.id} className="chkl"><input type="checkbox" checked={f.staff.includes(s.id)} onChange={() => tog('staff', s.id)} /><span>{s.name}</span></label>)}{!(L?.staff ?? []).length && <small>Add staff in AAV1 first.</small>}</div></div>
        <div className="fld wide"><span>Rooms or Resources (one free one is booked)</span><div>{(L?.resources ?? []).filter((r: any) => r.active).map((r: any) => <label key={r.id} className="chkl"><input type="checkbox" checked={f.resources.includes(r.id)} onChange={() => tog('resources', r.id)} /><span>{r.name}</span></label>)}{!(L?.resources ?? []).length && <small>None needed, or add them in ARS1.</small>}</div></div>
        <label className="chkl"><input type="checkbox" checked={f.on_page} onChange={e => setF({ ...f, on_page: e.target.checked })} /><span>On the booking page</span></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>Active</span></label></div>
        <h3 className="sub">Questions to Ask</h3><div className="tw"><table className="rp"><thead><tr><th>Question</th><th>Kind</th><th>Options (comma separated)</th><th>Required</th><th></th></tr></thead><tbody>
          {f.questions.map((q: any, i: number) => <tr key={i}><td><input className="in" value={q.label} onChange={e => setQ(i, 'label', e.target.value)} /></td>
            <td><select className="in" value={q.kind} onChange={e => setQ(i, 'kind', e.target.value)}><option value="text">Short answer</option><option value="long">Long answer</option><option value="choice">Choose one</option></select></td>
            <td><input className="in" disabled={q.kind !== 'choice'} value={q.options ?? ''} onChange={e => setQ(i, 'options', e.target.value)} /></td><td><input type="checkbox" checked={!!q.required} onChange={e => setQ(i, 'required', e.target.checked)} /></td>
            <td><button className="btn" onClick={() => setF({ ...f, questions: f.questions.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}
          <tr><td colSpan={5}><button className="btn" onClick={() => setF({ ...f, questions: [...f.questions, { id: 'q' + Date.now().toString(36), label: '', kind: 'text', required: false, options: '' }] })}>Add Question</button></td></tr></tbody></table></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- AAV1 ----------
function AptHours({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/apt/hours'); const { data: blocks, reload: rb } = useLoad<any[]>('/api/apt/blocks'); const { data: L } = useLists();
  const [ed, setEd] = useState<any>(null); const [bl, setBl] = useState<any>(null); const [nw, setNw] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string), done: () => void) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); done(); reload(); rb(); } catch (e: any) { setMsg(e.message); } };
  const days = (h: any[]) => [1, 2, 3, 4, 5, 6, 0].map(d => ({ d, t: h.filter(x => x.dow === d).map(x => `${x.starts}–${x.ends}`).join(', ') }));
  const startEdit = (p: any) => { setMsg(''); setBl(null); setNw(null); setEd({ id: p.id, name: p.name, rows: [1, 2, 3, 4, 5, 6, 0].map(d => ({ d, v: p.hours.filter((x: any) => x.dow === d).map((x: any) => `${x.starts}-${x.ends}`).join(', ') })) }); };
  const saveHours = () => { const hours = ed.rows.flatMap((r: any) => String(r.v).split(',').map((s: string) => s.trim()).filter(Boolean).map((s: string) => { const [a, b] = s.split('-').map(x => x.trim()); return { dow: r.d, starts: a, ends: b }; }));
    run(() => send('PUT', `/api/apt/hours/${ed.id}`, { hours }), 'Hours saved', () => setEd(null)); };
  return <>
    <Head title="Staff Hours and Time Off" text="When each person takes appointments. With no hours set, Numera uses their HR shift (or the usual day in ASE1) on working days. Approved leave, holidays and planned shifts elsewhere close slots on their own.">
      <button className="btn" onClick={() => { setMsg(''); setEd(null); setBl(null); setNw({ code: '', name: '', phone: '', email: '', designation: '', doj: today() }); }}>Add Staff Member</button>
      <button className="btn p" onClick={() => { setMsg(''); setEd(null); setNw(null); setBl({ employee_id: '', resource_id: '', date: today(), to_date: today(), from: '', to: '', reason: '' }); }}>Add Time Off</button></Head>
    <div className="ent plm"><div className="col view"><div className="cd"><h2 data-sn="1">Weekly Hours</h2><div className="tw"><table className="rp"><thead><tr><th>Staff</th>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <th key={d}>{d}</th>)}</tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} {...row(() => startEdit(p))}><td>{p.name}<small>{p.gives ? 'Gives appointments' : 'Not on any type'}</small></td>
        {p.hours.length ? days(p.hours).map(x => <td key={x.d}>{x.t || <small>Off</small>}</td>) : [1, 2, 3, 4, 5, 6, 0].map(d => <td key={d}>{(p.weekly_off ?? [0]).includes(d) ? <small>Weekly off</small> : <small>{p.shift ? `Shift ${p.shift} ${p.s_from}–${p.s_to}` : 'Usual day'}</small>}</td>)}</tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No staff yet. Add a staff member.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Time Off and Blocked Times</h2><div className="tw"><table className="rp"><thead><tr><th>Who</th><th>From</th><th>To</th><th>Reason</th><th></th></tr></thead>
        <tbody>{blocks?.length ? blocks.map(b => <tr key={b.id}><td>{b.staff ?? b.resource}</td><td>{ddmmyyyy(b.starts.slice(0, 10))} {b.starts.slice(11)}</td><td>{ddmmyyyy(b.ends.slice(0, 10))} {b.ends.slice(11)}</td><td>{b.reason ?? ''}</td>
          <td><button className="btn" onClick={() => run(() => send('DELETE', '/api/apt/blocks/' + b.id), 'Removed', () => null)}>Remove</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No time off entered here. HR leave is read on its own.</td></tr>}</tbody></table></div></div></div>
      <div className="col view">
        {ed && <div className="cd"><h2 data-sn="3">Hours of {ed.name}</h2><p className="note">Times like 10:00-13:00, 14:00-18:00. Leave a day blank for no appointments that day. Clear all days to go back to the HR shift.</p><div className="fg">
          {ed.rows.map((r: any, i: number) => <label key={r.d} className="fld"><span>{DOW[r.d]}</span><input className="in mono" autoFocus={i === 0} value={r.v} onChange={e => setEd({ ...ed, rows: ed.rows.map((x: any, j: number) => j === i ? { ...x, v: e.target.value } : x) })} /></label>)}</div>
          <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setEd({ ...ed, rows: ed.rows.map((x: any) => ({ ...x, v: x.d >= 1 && x.d <= 5 ? '10:00-13:00, 14:00-18:00' : '' })) })}>Weekdays 10–6</button><button className="btn" onClick={() => setEd(null)}>Close</button><button className="btn p" onClick={saveHours}>Save</button></div></div>}
        {bl && <div className="cd"><h2 data-sn="4">Add Time Off</h2><div className="fg">
          <label className="fld"><span>Staff</span><select className="in" autoFocus value={bl.employee_id} onChange={e => setBl({ ...bl, employee_id: e.target.value, resource_id: '' })}><option value="">—</option>{(L?.staff ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="fld"><span>or Resource</span><select className="in" value={bl.resource_id} onChange={e => setBl({ ...bl, resource_id: e.target.value, employee_id: '' })}><option value="">—</option>{(L?.resources ?? []).map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="fld"><span>From Date</span><DateInput className="in" value={bl.date} onChange={({ target: { value: v } }) => setBl({ ...bl, date: v, to_date: bl.to_date < v ? v : bl.to_date })} /></label>
          <label className="fld"><span>From Time (blank = all day)</span><input className="in mono" value={bl.from} onChange={e => setBl({ ...bl, from: e.target.value })} placeholder="10:00" /></label>
          <label className="fld"><span>To Date</span><DateInput className="in" value={bl.to_date} onChange={({ target: { value: v } }) => setBl({ ...bl, to_date: v })} /></label>
          <label className="fld"><span>To Time</span><input className="in mono" value={bl.to} onChange={e => setBl({ ...bl, to: e.target.value })} placeholder="13:00" /></label>
          <label className="fld wide"><span>Reason</span><input className="in" value={bl.reason} onChange={e => setBl({ ...bl, reason: e.target.value })} /></label></div>
          <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setBl(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/apt/blocks', bl), (r: any) => r.clashes ? `Saved. ${r.clashes} booking(s) fall in this time: move them in the calendar` : 'Time off saved', () => setBl(null))}>Save</button></div></div>}
        {nw && <div className="cd"><h2 data-sn="5">Add Staff Member</h2><p className="note">For businesses without HRMS: a simple staff record (it is an employee in the books).</p><div className="fg">
          <label className="fld"><span>Code</span><input className="in mono" autoFocus value={nw.code} onChange={e => setNw({ ...nw, code: e.target.value })} /></label>
          <label className="fld"><span>Name</span><input className="in" value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} /></label>
          <label className="fld"><span>Designation</span><input className="in" value={nw.designation} onChange={e => setNw({ ...nw, designation: e.target.value })} /></label>
          <label className="fld"><span>Mobile (for booking alerts)</span><input className="in" value={nw.phone} onChange={e => setNw({ ...nw, phone: e.target.value })} /></label>
          <label className="fld"><span>E-mail</span><input className="in" value={nw.email} onChange={e => setNw({ ...nw, email: e.target.value })} /></label>
          <label className="fld"><span>Joined</span><DateInput className="in" value={nw.doj} onChange={({ target: { value: v } }) => setNw({ ...nw, doj: v })} /></label></div>
          <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setNw(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/hr/employees', { ...nw, weekly_off: [0] }), 'Staff member added', () => setNw(null))}>Save</button></div></div>}
        {!ed && !bl && !nw && <div className="cd"><h2 data-sn="6">How Slots Are Worked Out</h2><p className="note">Free times = the person's hours (or HR shift or the usual day), less approved leave, holidays, time off, other bookings with their buffers, and planned shifts on other work (HRMS › Staff Planning). A planned shift on the appointment desk adds time, even on a weekly off.</p></div>}
      </div></div>
  </>;
}

// ---------- ARS1 ----------
function AptResources({ toast }: Ctx) {
  const { data: L, reload } = useLists(); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', '/api/apt/resources/' + f.id, f); else await send('POST', '/api/apt/resources', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Rooms and Resources" text="Consulting rooms, demo machines, vehicles: an appointment that needs one books a free one. Capacity is how many bookings it takes at the same time."><button className="btn p" onClick={() => { setMsg(''); setF({ name: '', kind: 'room', capacity: 1, active: true }); }}>New Resource</button></Head>
    <div className={'ent' + (f ? '' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Rooms and Resources</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Kind</th><th className="num">Capacity</th><th>Status</th></tr></thead>
      <tbody>{L?.resources.length ? L.resources.map((r: any) => <tr key={r.id} {...row(() => { setMsg(''); setF({ ...r }); })}><td>{r.name}</td><td>{KIND[r.kind]}</td><td className="num">{r.capacity}</td><td>{r.active ? <span className="pill ok">Active</span> : <span className="pill mute">Off</span>}</td></tr>)
        : <tr><td colSpan={4} className="empty">{L ? 'No rooms or resources. Most businesses need none.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Resource'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>Capacity</span><input className="in" value={f.capacity} onChange={e => setF({ ...f, capacity: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>Active</span></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- ARP1 ----------
function AptReports(_: Ctx) {
  const [from, setFrom] = useState(addDays(today(), -30)); const [to, setTo] = useState(today()); const { data: r } = useLoad<any>(`/api/apt/reports?from=${from}&to=${to}`);
  const T = ({ rows, title, sn }: { rows: any[]; title: string; sn: string }) => <div className="cd"><h2 data-sn="1" data-sn={sn}>{title}</h2><div className="tw"><table className="rp"><thead><tr><th></th><th className="num">Bookings</th><th className="num">Done</th><th className="num">No-show</th><th className="num">Cancelled</th><th className="num">Online</th><th className="num">Hours</th><th className="num">Value</th></tr></thead>
    <tbody>{rows.length ? rows.map((x: any) => <tr key={x.name}><td>{x.name}</td><td className="num">{x.bookings}</td><td className="num">{x.done}</td><td className="num">{x.no_show}</td><td className="num">{x.cancelled}</td><td className="num">{x.online}</td><td className="num">{Math.round(x.hours * 10) / 10}</td><td className="num">{rs(x.value)}</td></tr>)
      : <tr><td colSpan={8} className="empty">No bookings in these dates.</td></tr>}</tbody></table></div></div>;
  const exp = () => r && csv('Appointments by type', [['Appointment', 'Bookings', 'Done', 'No-show', 'Cancelled', 'Online', 'Hours', 'Value'], ...r.byType.map((x: any) => [x.name, x.bookings, x.done, x.no_show, x.cancelled, x.online, x.hours, x.value])]);
  return <>
    <Head title="Appointment Reports" text="Bookings, no-shows, online share, hours and value by appointment and by person."><button className="btn" onClick={exp} disabled={!r}>Export</button></Head>
    <div className="fg"><label className="fld"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div>
    {r && <><section className="kp"><div><small>Bookings</small><b>{r.total.bookings}</b></div><div><small>No-show Rate</small><b className={r.total.no_show_pct > 10 ? 'neg-t' : ''}>{r.total.no_show_pct ?? '—'}%</b></div>
      <div><small>Booked Online</small><b>{r.total.online_pct ?? '—'}%</b></div><div><small>Value (Done) / Paid Online</small><b>{rs(r.total.value)} / {rs(r.total.paid_online)}</b></div></section>
      <div className="ent"><div className="col view"><T rows={r.byType} title="By Appointment" sn="1" /><T rows={r.byStaff} title="By Staff" sn="2" /></div>
        <div className="col view"><div className="cd"><h2 data-sn="3">By Day</h2><div className="tw"><table className="rp"><tbody>{r.byDay.map((x: any) => <tr key={x.day}><td>{dm(x.day)}</td><td className="num">{x.n}</td><td><span className="apt-bar" style={{ width: Math.min(100, x.n * 8) + '%' }} /></td></tr>)}</tbody></table></div></div></div></div></>}
  </>;
}

// ---------- ASE1 ----------
function AptSettings({ toast }: Ctx) {
  const { data: s, reload } = useLoad<any>('/api/apt/settings'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { if (s) setF({ ...s, remind_hours: (s.remind_hours ?? []).join(', '), site_url: s.site_url ?? '', title: s.title ?? '', intro: s.intro ?? '' }); }, [s]);
  if (!f) return <p className="empty">Loading…</p>;
  const link = `${f.site_url || location.origin + location.pathname}#/book/${s.page_key}`;
  const save = async () => { setMsg(''); try { await send('PUT', '/api/apt/settings', f); toast('Settings saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Booking Page and Settings" text="Your public booking page, slot step, reminders, the cut-off for changes online, and how customers are told.">
      <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied'); }}>Copy Link</button>
      <button className="btn" onClick={async () => { if (!confirm('Make a new link? The old link stops working.')) return; await send('POST', '/api/apt/settings/new-link', {}); reload(); toast('New link made'); }}>New Link</button></Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Booking Page</h2><p className="note mkt-link"><a href={link} target="_blank" rel="noreferrer">{link}</a></p><div className="fg">
      <label className="chkl"><input type="checkbox" checked={f.page_on} onChange={e => setF({ ...f, page_on: e.target.checked })} autoFocus /><span>Booking page is open</span></label>
      <label className="fld wide"><span>Heading</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder={`Book an appointment with us`} /></label>
      <label className="fld wide"><span>Welcome Text</span><input className="in" value={f.intro} onChange={e => setF({ ...f, intro: e.target.value })} /></label>
      <label className="fld"><span>Slot Step (minutes)</span><select className="in" value={f.slot_step} onChange={e => setF({ ...f, slot_step: Number(e.target.value) })}>{[5, 10, 15, 20, 30, 60].map(x => <option key={x} value={x}>{x}</option>)}</select></label>
      <label className="fld"><span>Usual Day From</span><input className="in mono" value={f.day_from} onChange={e => setF({ ...f, day_from: e.target.value })} /></label>
      <label className="fld"><span>Usual Day To</span><input className="in mono" value={f.day_to} onChange={e => setF({ ...f, day_to: e.target.value })} /></label>
      <label className="fld"><span>Changes Online Close (hours before)</span><input className="in" value={f.cancel_hours} onChange={e => setF({ ...f, cancel_hours: e.target.value })} /></label>
      <label className="fld wide"><span>Site Address for Links (blank = this server)</span><input className="in" value={f.site_url} onChange={e => setF({ ...f, site_url: e.target.value })} placeholder="https://app.yourfirm.in" /></label></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Confirmations and Reminders</h2><div className="fg">
        <label className="fld"><span>Reminders (hours before)</span><input className="in" value={f.remind_hours} onChange={e => setF({ ...f, remind_hours: e.target.value })} placeholder="24, 2" /></label>
        <label className="chkl"><input type="checkbox" checked={f.wa_on} onChange={e => setF({ ...f, wa_on: e.target.checked })} /><span>WhatsApp</span></label>
        <label className="chkl"><input type="checkbox" checked={f.mail_on} onChange={e => setF({ ...f, mail_on: e.target.checked })} /><span>E-mail</span></label>
        <label className="chkl"><input type="checkbox" checked={f.tell_staff} onChange={e => setF({ ...f, tell_staff: e.target.checked })} /><span>Tell the staff member on WhatsApp</span></label></div>
        <p className="note">{s.wa_template ? 'WhatsApp template for appointments is chosen.' : 'Choose a WhatsApp template for "Appointment booked, reminder or change" in WhatsApp Setup (WAS1); without it only customers who wrote in the last 24 hours get WhatsApp.'}</p>
        <p className="note">{s.mail_ready ? 'E-mail goes through your mail server.' : 'Set up your mail server in Settings › Email Settings to send e-mails.'}</p>
        <p className="note">Online payment uses the customer portal gateway: {s.gateway === 'test' ? 'TEST mode (no money moves). Set Razorpay in Customer Portal settings.' : s.gateway}.</p></div></div></div>
    <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div>
  </>;
}

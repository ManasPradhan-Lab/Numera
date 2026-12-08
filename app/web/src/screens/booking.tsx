// APT-03 public booking pages, outside sign-in. BookPage (ABP1, #/book/<key>): pick the appointment, the person (when the
// type lets the customer pick), the day and a free time, answer the questions, book and pay when asked (APT-05).
// MyBooking (AMB1, #/my-booking/<token>): the customer's own link from the confirmation, to see, pay, move or cancel within
// the cut-off. Both call only /api/apt-pub/*, which answers 404 when the page or the Appointments module is off.
import { useEffect, useState } from 'react';
import { ddmmyyyy } from '../lib/ui';

const get = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const post = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const rs = (n: number) => '₹' + (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const day = (d: string) => `${DOW[new Date(d + 'T12:00:00Z').getUTCDay()]} ${d.slice(8, 10)}-${d.slice(5, 7)}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const plus = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const ST: Record<string, [string, string]> = { booked: ['Booked', 'ok'], checked_in: ['Checked In', 'ok'], done: ['Done', 'ok'], no_show: ['Missed', 'bad'], cancelled: ['Cancelled', 'mute'],
  due: ['Payment Due', 'warn'], paid: ['Paid', 'ok'], posted: ['Paid', 'ok'], failed: ['Payment Failed', 'bad'] };
const Pill = ({ s }: { s: string }) => ST[s] ? <span className={'pill ' + ST[s][1]}>{ST[s][0]}</span> : null;

/** Payment step: a test gateway shows Pay (test) / Fail (test); a live gateway opens its checkout page. */
function PayBox({ token, checkout, onDone }: { token: string; checkout: any; onDone: (b: any) => void }) {
  const [msg, setMsg] = useState('');
  const test = async (result: string) => { setMsg(''); try { onDone(await post(`/api/apt-pub/b/${token}/pay/test`, { result })); } catch (e: any) { setMsg(e.message); } };
  return <div className="cd"><h2 data-sn="5">Pay {rs(checkout.amount)}</h2>
    {checkout.test ? <><p className="note">Test payment: no money moves. Choose what the bank answers.</p>
      <div className="tools rp-bar"><button className="btn p" onClick={() => test('success')}>Pay (Test)</button><button className="btn" onClick={() => test('failed')}>Fail (Test)</button></div></>
      : checkout.url ? <p><a className="btn p" href={checkout.url}>Pay Now</a></p> : <p className="note">The payment page did not open. Please pay at the visit.</p>}
    {msg && <ul className="errs"><li>{msg}</li></ul>}</div>;
}

export function BookPage({ pageKey }: { pageKey: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [type, setType] = useState<any>(null); const [staff, setStaff] = useState(''); const [from, setFrom] = useState(today());
  const [days, setDays] = useState<any[]>([]); const [date, setDate] = useState(''); const [slots, setSlots] = useState<any[] | null>(null); const [time, setTime] = useState('');
  const [f, setF] = useState<any>({ name: '', phone: '', email: '', seats: '1', pay: true, website: '' }); const [ans, setAns] = useState<Record<string, string>>({});
  const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { get(`/api/apt-pub/p/${pageKey}`).then(x => { setD(x); if (x.types.length === 1) setType(x.types[0]); }, e => setErr(e.message)); }, [pageKey]);
  useEffect(() => { setDays([]); setDate(''); if (!type) return; get(`/api/apt-pub/p/${pageKey}/days?type=${type.id}&from=${from}&n=14${staff ? '&staff=' + staff : ''}`).then(setDays, e => setMsg(e.message)); }, [type?.id, staff, from]);
  useEffect(() => { setSlots(null); setTime(''); if (!type || !date) return; get(`/api/apt-pub/p/${pageKey}/slots?type=${type.id}&date=${date}&seats=${f.seats || 1}${staff ? '&staff=' + staff : ''}`).then(setSlots, e => setMsg(e.message)); }, [date, f.seats]);
  const book = async () => { setMsg(''); setBusy(true);
    try { const r = await post(`/api/apt-pub/p/${pageKey}/book`, { type_id: type.id, employee_id: staff || null, date, time, seats: Number(f.seats) || 1, name: f.name, phone: f.phone, email: f.email, answers: ans, pay: f.pay, website: f.website });
      setDone({ ...r, booking: await get(`/api/apt-pub/b/${r.token}`) }); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const st = { '--sn': '"ABP1"' } as React.CSSProperties;
  if (err) return <div className="pt-wrap" style={st}><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  if (done) { const b = done.booking; const paid = ['paid', 'posted'].includes(b.pay_status);
    return <div className="pt-wrap" style={st}><div className="pt-head"><div><span>{d.company}</span><h1>{done.must_pay && !paid ? 'Almost Done: Please Pay' : 'You Are Booked'}</h1></div></div>
      <div className="cd"><h2 data-sn="6">Booking {b.number}</h2><p className="note"><Pill s={b.status} /> <Pill s={b.pay_status} /> {b.type} · {day(b.date)} {b.time}–{b.end_time}{b.staff ? ` with ${b.staff}` : ''}</p>
        <p className="note">{b.place}{b.price ? ` · ${rs(b.price)} plus GST ${b.gst_rate}%` : ''}</p>
        <p className="note">Keep this link to see, move or cancel: <a href={`#/my-booking/${done.token}`}>open my booking</a>. We have also sent it to you.</p>
        {done.must_pay && !paid && <p className="note">Unpaid bookings are let go after 30 minutes.</p>}</div>
      {done.checkout && !paid && <PayBox token={done.token} checkout={done.checkout} onDone={x => setDone({ ...done, booking: x })} />}</div>; }
  const free = days.filter(x => x.free > 0);
  return <div className="pt-wrap" style={st}>
    <div className="pt-head"><div><span>{d.company}</span><h1>{d.title}</h1>{d.intro && <p>{d.intro}</p>}</div></div>
    <div className="cd"><h2 data-sn="1">What For</h2>{!d.types.length ? <p className="empty">Nothing can be booked online just now. Please call us.</p> :
      <div className="apt-pick">{d.types.map((t: any) => <button key={t.id} className={'apt-opt' + (type?.id === t.id ? ' on' : '')} aria-pressed={type?.id === t.id} onClick={() => { setType(t); setStaff(''); setAns({}); }}>
        <b><i className="apt-dot" style={{ background: t.color }} /> {t.name}</b><small>{t.minutes} minutes · {t.place}</small>
        <small>{t.price ? `${rs(t.with_gst)} incl. GST${t.pay_mode === 'required' ? ' · pay while booking' : t.pay_mode === 'optional' ? ' · pay now or at the visit' : ' · pay at the visit'}` : 'Free'}</small>
        {t.description && <small>{t.description}</small>}</button>)}</div>}</div>
    {type && <div className="cd"><h2 data-sn="2">When</h2>
      {type.staff.length > 0 && <div className="fg"><label className="fld"><span>With</span><select className="in" value={staff} onChange={e => setStaff(e.target.value)}><option value="">Anyone free</option>{type.staff.map((s: any) => <option key={s.id} value={s.id}>{s.name}{s.designation ? ` (${s.designation})` : ''}</option>)}</select></label>
        {type.seats > 1 && <label className="fld"><span>Seats (up to {type.seats})</span><input className="in num" inputMode="numeric" value={f.seats} onChange={set('seats')} /></label>}</div>}
      {type.staff.length === 0 && type.seats > 1 && <div className="fg"><label className="fld"><span>Seats (up to {type.seats})</span><input className="in num" inputMode="numeric" value={f.seats} onChange={set('seats')} /></label></div>}
      <div className="apt-days">{days.map(x => <button key={x.date} className={'apt-opt' + (date === x.date ? ' on' : '')} disabled={!x.free} aria-pressed={date === x.date} onClick={() => setDate(x.date)}><b>{day(x.date)}</b><small>{x.free ? `${x.free} free` : 'Full'}</small></button>)}</div>
      <div className="tools rp-bar">{from > today() && <button className="btn" onClick={() => setFrom(plus(from, -14))}>Earlier Days</button>}{days.length === 14 && <button className="btn" onClick={() => setFrom(plus(from, 14))}>Later Days</button>}</div>
      {days.length > 0 && !free.length && <p className="note">No free times in these days. Try later days.</p>}
      {date && <>{slots == null ? <p className="note">Looking for free times…</p> : !slots.length ? <p className="note">That day just filled up. Choose another.</p> :
        <div className="apt-times">{slots.map(s => <button key={s.time} className={'apt-opt' + (time === s.time ? ' on' : '')} aria-pressed={time === s.time} onClick={() => setTime(s.time)}>{s.time}{type.seats > 1 ? <small>{s.seats_left} left</small> : null}</button>)}</div>}</>}</div>}
    {type && time && <div className="cd"><h2 data-sn="3">Your Details</h2><div className="fg">
      <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={set('name')} autoComplete="name" /></label>
      <label className="fld"><span>Mobile (WhatsApp)</span><input className="in" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
      <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
      {(type.questions || []).map((q: any) => <label key={q.id} className="fld"><span>{q.label}{q.required ? ' *' : ''}</span>
        {q.kind === 'choice' ? <select className="in" value={ans[q.id] ?? ''} onChange={e => setAns({ ...ans, [q.id]: e.target.value })}><option value="">Choose…</option>{(q.options || []).map((o: string) => <option key={o}>{o}</option>)}</select>
          : q.kind === 'long' ? <textarea className="in" rows={3} value={ans[q.id] ?? ''} onChange={e => setAns({ ...ans, [q.id]: e.target.value })} />
          : <input className="in" value={ans[q.id] ?? ''} onChange={e => setAns({ ...ans, [q.id]: e.target.value })} />}</label>)}
      <label className="apt-hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label></div>
      {type.price > 0 && type.pay_mode === 'optional' && <label className="chkl"><input type="checkbox" checked={f.pay} onChange={e => setF({ ...f, pay: e.target.checked })} /> Pay {rs(type.with_gst * (Number(f.seats) || 1))} online now</label>}
      <p className="note">{type.name} · {day(date)} at {time}. You can move or cancel up to {d.cancel_hours} hours before.</p>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="tools rp-bar"><button className="btn p" disabled={busy} onClick={book}>{type.price > 0 && (type.pay_mode === 'required' || (type.pay_mode === 'optional' && f.pay)) ? 'Book and Pay' : 'Book'}</button></div></div>}
    {!time && msg && <ul className="errs"><li>{msg}</li></ul>}
  </div>;
}

export function MyBooking({ token }: { token: string }) {
  const [b, setB] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [checkout, setCheckout] = useState<any>(null);
  const [mv, setMv] = useState<any>(null); const [slots, setSlots] = useState<any[] | null>(null); const [why, setWhy] = useState(''); const [ask, setAsk] = useState(false);
  useEffect(() => { get(`/api/apt-pub/b/${token}`).then(setB, e => setErr(e.message)); }, [token]);
  useEffect(() => { setSlots(null); if (!mv?.date) return; get(`/api/apt-pub/b/${token}/slots?date=${mv.date}`).then(setSlots, e => setMsg(e.message)); }, [mv?.date]);
  const run = async (fn: () => Promise<any>) => { setMsg(''); try { setB(await fn()); setMv(null); setAsk(false); } catch (e: any) { setMsg(e.message); } };
  const st = { '--sn': '"AMB1"' } as React.CSSProperties;
  if (err) return <div className="pt-wrap" style={st}><div className="cd empty">{err}</div></div>;
  if (!b) return null;
  const paid = ['paid', 'posted'].includes(b.pay_status); const canPay = b.status === 'booked' && b.price > 0 && b.pay_mode !== 'none' && !paid;
  return <div className="pt-wrap" style={st}>
    <div className="pt-head"><div><span>{b.company}</span><h1>My Booking {b.number}</h1></div></div>
    <div className="cd"><h2 data-sn="1">{b.type}</h2>
      <p className="note"><Pill s={b.status} /> <Pill s={b.pay_status} /> {day(b.date)} ({ddmmyyyy(b.date)}) {b.time}–{b.end_time}{b.staff ? ` with ${b.staff}` : ''}{b.seats > 1 ? ` · ${b.seats} seats` : ''}</p>
      <p className="note">{b.name} · {b.place}{b.price ? ` · ${rs(b.price)} plus GST ${b.gst_rate}%` : ''}</p>
      {b.status === 'booked' && !b.can_change && <p className="note">{b.why_not}. Please call us to change it.</p>}
      <div className="tools rp-bar">
        {canPay && !checkout && <button className="btn p" onClick={async () => { setMsg(''); try { setCheckout(await post(`/api/apt-pub/b/${token}/pay`, {})); } catch (e: any) { setMsg(e.message); } }}>Pay Online</button>}
        {b.can_change && <button className="btn" onClick={() => { setMv({ date: b.date }); setAsk(false); }}>Move</button>}
        {b.can_change && <button className="btn" onClick={() => { setAsk(true); setMv(null); }}>Cancel</button>}
        {b.status === 'cancelled' && b.page_key && <a className="btn" href={`#/book/${b.page_key}`}>Book Again</a>}</div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}</div>
    {checkout && canPay && <PayBox token={token} checkout={checkout} onDone={x => { setB(x); setCheckout(null); }} />}
    {mv && <div className="cd"><h2 data-sn="2">Move To</h2>
      <div className="apt-days">{Array.from({ length: 14 }, (_, i) => plus(today(), i)).map(x => <button key={x} className={'apt-opt' + (mv.date === x ? ' on' : '')} aria-pressed={mv.date === x} onClick={() => setMv({ date: x })}><b>{day(x)}</b></button>)}</div>
      {slots == null ? <p className="note">Looking for free times…</p> : !slots.length ? <p className="note">No free times that day.</p> :
        <div className="apt-times">{slots.map(s => <button key={s.time} className="apt-opt" onClick={() => run(() => post(`/api/apt-pub/b/${token}/move`, { date: mv.date, time: s.time }))}>{s.time}{s.with_same ? null : <small>other person</small>}</button>)}</div>}
      <div className="tools rp-bar"><button className="btn" onClick={() => setMv(null)}>Keep As It Is</button></div></div>}
    {ask && <div className="cd"><h2 data-sn="3">Cancel This Booking?</h2><div className="fg"><label className="fld"><span>Reason (Optional)</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div>
      {paid && <p className="note">You paid online: the refund is handled by our team.</p>}
      <div className="tools rp-bar"><button className="btn p" onClick={() => run(() => post(`/api/apt-pub/b/${token}/cancel`, { reason: why }))}>Yes, Cancel</button><button className="btn" onClick={() => setAsk(false)}>No, Keep It</button></div></div>}
  </div>;
}

// RNT-08 rental self-service, outside sign-in. RentBookPage (RBP1, #/rent-book/<key>): the company's rental catalogue with
// list rates, live availability for the dates asked and a booking request. PortalRentals (inside the customer portal CPT1):
// the customer's hires, what is on site, deposits held, rent bills, and requests to pick up, extend or hire more.
// Both call only /api/rent-pub/*, which answers 404 when the rental module is off for the company: then nothing shows.
import { useEffect, useState } from 'react';
import { ddmmyyyy, DateInput } from '../lib/ui';
import { STATES } from './login';

const get = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const post = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const plus = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const rates = (r: any) => [['day', 'day'], ['week', 'week'], ['month', 'month']].filter(([k]) => r[k] != null).map(([k, n]) => `₹${f2(r[k])} a ${n}`).join(' · ');
const REQ: Record<string, string> = { booking: 'Hire more', pickup: 'Pick up goods', extend: 'Extend the hire' };
const RST: Record<string, [string, string]> = { new: ['With the team', 'info'], done: ['Done', 'ok'], declined: ['Not possible', 'bad'], withdrawn: ['Withdrawn', 'mute'] };

export function RentBookPage({ pageKey }: { pageKey: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(''); const [chk, setChk] = useState<any>(null);
  const [qty, setQty] = useState<Record<string, string>>({}); const [dt, setDt] = useState({ start_on: plus(today(), 1), end_on: plus(today(), 30) });
  const [f, setF] = useState<any>({ name: '', contact_name: '', phone: '', email: '', gstin: '', state_code: '', site: '', site_address: '', note: '', agree: false, website: '' });
  useEffect(() => { get(`/api/rent-pub/p/${pageKey}`).then(setD, e => setErr(e.message)); }, [pageKey]);
  const lines = Object.entries(qty).filter(([, q]) => Number(q) > 0).map(([rent_item_id, q]) => ({ rent_item_id, qty: Number(q) }));
  useEffect(() => { setChk(null); if (!lines.length) return; const t = setTimeout(() => post(`/api/rent-pub/p/${pageKey}/check`, { ...dt, lines }).then(setChk, e => setChk({ error: e.message })), 350); return () => clearTimeout(t); }, [JSON.stringify(lines), dt.start_on, dt.end_on]);
  const send = async () => { setMsg(''); try { setDone((await post(`/api/rent-pub/p/${pageKey}/request`, { ...f, ...dt, lines })).message); } catch (e: any) { setMsg(e.message); } };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const st = { '--sn': '"RBP1"' } as React.CSSProperties;
  if (err) return <div className="pt-wrap" style={st}><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const line = (id: string) => chk?.lines?.find((l: any) => l.rent_item_id === id);
  return <div className="pt-wrap" style={st}>
    <div className="pt-head"><div><span>{d.company}</span><h1>Hire Equipment</h1>{d.intro && <p>{d.intro}</p>}</div></div>
    {done ? <div className="cd note ok">{done}</div> : <>
      <div className="cd"><h2 data-sn="1">When</h2><div className="fg">
        <label className="fld"><span>From</span><DateInput className="in" value={dt.start_on} onChange={e => setDt({ ...dt, start_on: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={dt.end_on} onChange={e => setDt({ ...dt, end_on: e.target.value })} /></label></div></div>
      <div className="cd"><h2 data-sn="2">What You Need</h2><div className="tw"><table className="rp"><thead><tr><th>Item and Rates (before GST)</th><th className="num">Quantity</th><th>Free for Your Dates</th><th className="num">Estimate</th></tr></thead>
        <tbody>{d.items.map((i: any) => { const l = line(i.id); return <tr key={i.id}><td><b>{i.name}</b>{i.category || i.about ? <small>{[i.category, i.about].filter(Boolean).join(' · ')}</small> : null}<small>{rates(i.rates)}</small><small>GST {i.gst_rate}%{i.min_days > 1 ? ` · at least ${i.min_days} days` : ''}{i.deposit_each ? ` · deposit ₹${f2(i.deposit_each)} each` : ''}</small></td>
          <td className="num"><input className="in num" aria-label={`quantity of ${i.name}`} inputMode="numeric" style={{ width: 80 }} value={qty[i.id] ?? ''} onChange={e => setQty({ ...qty, [i.id]: e.target.value })} /> <small>{i.uqc}</small></td>
          <td>{l ? (l.ok ? <span className="pill ok">Available</span> : <span className="pill bad">{l.free ? `Only ${l.free} free` : 'Not free'}{l.from_date ? ` on ${ddmmyyyy(l.from_date)}` : ''}</span>) : ''}{l?.too_short ? <small className="bad">at least {l.min_days} days</small> : null}</td>
          <td className="num">{l?.amount != null ? f2(l.amount) : ''}{l?.plan ? <small>{l.plan}</small> : null}</td></tr>; })}</tbody></table></div>
        {chk?.error && <ul className="errs"><li>{chk.error}</li></ul>}
        {chk?.lines && <p className="note">{chk.days} days · estimate ₹{f2(chk.amount)} plus GST{chk.deposit ? ` · refundable deposit ₹${f2(chk.deposit)}` : ''}. {chk.all_free ? 'Everything is free for these dates.' : 'Some items are short: send the request and the team will offer other dates or items.'} Transport is quoted separately.</p>}</div>
      <div className="cd"><h2 data-sn="3">Your Details and Site</h2><div className="fg">
        <label className="fld"><span>Business or Your Name</span><input className="in" value={f.name} onChange={set('name')} autoComplete="organization" /></label>
        <label className="fld"><span>Contact Person</span><input className="in" value={f.contact_name} onChange={set('contact_name')} autoComplete="name" /></label>
        <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="fld"><span>GSTIN (If Registered)</span><input className="in" maxLength={15} value={f.gstin} onChange={e => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></label>
        {!f.gstin && <label className="fld"><span>State of the Site</span><select className="in" value={f.state_code} onChange={set('state_code')}><option value="">Choose…</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>}
        <label className="fld"><span>Site Name</span><input className="in" value={f.site} onChange={set('site')} /></label></div>
        <div className="fg one"><label className="fld"><span>Site Address (Where the Goods Go)</span><input className="in" value={f.site_address} onChange={set('site_address')} autoComplete="street-address" /></label>
          <label className="fld"><span>Anything Else</span><input className="in" value={f.note} onChange={set('note')} /></label></div>
        <input type="text" tabIndex={-1} aria-hidden="true" autoComplete="off" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: '-5000px' }} />
        {d.terms && <><p className="note">{d.terms}</p><label className="chkl"><input type="checkbox" checked={f.agree} onChange={e => setF({ ...f, agree: e.target.checked })} />I accept the hire terms</label></>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn p" onClick={send} disabled={!lines.length}>Send Request</button></div></div></>}
    <p className="note pt-foot">Powered by Numera.</p>
  </div>;
}

/** On the private-link page (token) or inside the signed-in customer portal (base = /api/cp/via/..., CPT-07). */
export function PortalRentals({ token, base }: { token?: string; base?: string }) {
  const B = base ?? `/api/rent-pub/v/${token}`;
  const [d, setD] = useState<any>(null); const [ask, setAsk] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = () => get(B).then(setD, () => setD(null));
  useEffect(() => { load(); }, [B]);
  if (!d || (!d.bookings.length && !d.requests.length)) return null;
  const start = (kind: string, b?: any) => { setMsg(''); setDone(''); setAsk({ kind, booking_id: b?.id ?? '', number: b?.number ?? '', date: today(), end_on: b ? plus(b.end_on, 30) : '', start_on: plus(today(), 1), qty: {} as Record<string, string>, site: b?.site ?? '', site_address: '', note: '' }); };
  const sendIt = async () => { setMsg(''); try { const lines = Object.entries(ask.qty).filter(([, q]) => Number(q) > 0).map(([rent_item_id, q]) => ({ rent_item_id, qty: Number(q) }));
    const r = await post(`${B}/request`, { ...ask, end_on: ask.kind === 'booking' ? ask.end_on || plus(ask.start_on, 29) : ask.end_on, lines }); setDone(r.message); setAsk(null); load(); } catch (e: any) { setMsg(e.message); } };
  const withdraw = async (id: string) => { try { setDone((await post(`${B}/request/${id}/withdraw`, {})).message); load(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="cd"><h2 data-sn="8">Equipment on Hire</h2>{done && <p className="note ok">{done}</p>}
      <div className="tw"><table className="rp"><thead><tr><th>Hire</th><th>Items (on site now)</th><th>Dates</th><th className="num">Deposit Held</th><th></th></tr></thead>
        <tbody>{d.bookings.length ? d.bookings.map((b: any) => <tr key={b.id}><td><b>{b.number}</b><small>{b.site ?? ''}</small></td>
          <td className="wr">{b.lines.map((l: any) => `${l.item}: ${l.on_site} of ${l.qty} ${l.uqc}${l.units.length ? ` (${l.units.join(', ')})` : ''}`).join('; ')}</td>
          <td>{ddmmyyyy(b.start_on)} to {ddmmyyyy(b.end_on)}{b.late ? <small className="neg">{b.late} day{b.late === 1 ? '' : 's'} past the end</small> : b.status === 'confirmed' ? <small>to be delivered</small> : ['returned', 'closed'].includes(b.status) ? <small>all back</small> : null}</td>
          <td className="num">{b.deposit ? f2(b.deposit) : ''}</td>
          <td className="row-act">{['confirmed', 'active'].includes(b.status) && <><button className="btn t" onClick={() => start('extend', b)}>Extend</button>{b.on_site && <button className="btn t" onClick={() => start('pickup', b)}>Pick Up</button>}</>}</td></tr>)
          : <tr><td colSpan={5} className="empty">No hires yet.</td></tr>}</tbody></table></div>
      {d.bookings.some((b: any) => b.bills.length) && <p className="note">Rent bills: {d.bookings.flatMap((b: any) => b.bills.map((x: any) => `${x.invoice} (${b.number}, ${ddmmyyyy(x.from_on)} to ${ddmmyyyy(x.to_on)}, ₹${f2(x.amount)} before GST)`)).join('; ')}. They are in Bills Due until paid.</p>}
      {ask ? <><div className="fg">
        {ask.kind === 'pickup' && <label className="fld"><span>Pick Up {ask.number} On</span><DateInput className="in" value={ask.date} onChange={e => setAsk({ ...ask, date: e.target.value })} /></label>}
        {ask.kind === 'extend' && <label className="fld"><span>New End Date for {ask.number}</span><DateInput className="in" value={ask.end_on} onChange={e => setAsk({ ...ask, end_on: e.target.value })} /></label>}
        {ask.kind === 'booking' && <><label className="fld"><span>From</span><DateInput className="in" value={ask.start_on} onChange={e => setAsk({ ...ask, start_on: e.target.value })} /></label>
          <label className="fld"><span>To</span><DateInput className="in" value={ask.end_on} onChange={e => setAsk({ ...ask, end_on: e.target.value })} /></label>
          <label className="fld"><span>Site</span><input className="in" value={ask.site} onChange={e => setAsk({ ...ask, site: e.target.value })} /></label>
          {d.items.map((i: any) => <label key={i.id} className="fld"><span>{i.name} ({i.uqc})</span><input className="in num" inputMode="numeric" value={ask.qty[i.id] ?? ''} onChange={e => setAsk({ ...ask, qty: { ...ask.qty, [i.id]: e.target.value } })} /></label>)}</>}
        <label className="fld wide"><span>Note</span><input className="in" value={ask.note} onChange={e => setAsk({ ...ask, note: e.target.value })} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setAsk(null)}>Back</button><button className="btn p" onClick={sendIt}>Send: {REQ[ask.kind]}</button></div></>
        : <div className="foot"><span className="r"></span><button className="btn" onClick={() => start('booking')}>Hire More</button></div>}
      {msg && !ask && <ul className="errs"><li>{msg}</li></ul>}</div>
    {d.requests.length > 0 && <div className="cd"><h2 data-sn="9">Your Hire Requests</h2><div className="tw"><table className="rp"><tbody>{d.requests.map((r: any) => <tr key={r.id}><td><b>{r.number}</b><small>{ddmmyyyy(r.asked_on)}</small></td>
      <td>{REQ[r.kind]}{r.booking ? ` · ${r.booking}` : ''}<small>{r.reply ?? r.note ?? ''}</small></td><td><span className={'pill ' + RST[r.status][1]}>{RST[r.status][0]}</span></td>
      <td className="row-act">{r.status === 'new' && <button className="btn t" onClick={() => withdraw(r.id)}>Withdraw</button>}</td></tr>)}</tbody></table></div></div>}
  </>;
}

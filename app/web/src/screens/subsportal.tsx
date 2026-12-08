// SUB-09 customer self-service. PortalSubscriptions sits on the customer's portal page (CPT1): their subscriptions, next bill,
// usage, and requests to change plan or quantity, pause, resume or cancel. SubscribePage (SSP1, #/subscribe/<key>) is the
// public sign-up page. Both call only /api/subs-portal/*, which answers 404 when the module is off: then nothing shows.
import { useEffect, useState } from 'react';
import { ddmmyyyy } from '../lib/ui';
import { STATES } from './login';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const get = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const post = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const ST: Record<string, [string, string]> = { trial: ['Free trial', 'info'], active: ['Active', 'ok'], paused: ['Paused', 'warn'], cancelled: ['Ended', 'bad'] };
const RQ: Record<string, [string, string]> = { pending: ['With us', 'info'], applied: ['Done', 'ok'], rejected: ['Not done', 'bad'], withdrawn: ['Withdrawn', ''] };
const price = (p: any) => p.pricing === 'metered' ? 'charged on usage' : p.pricing === 'flat' ? `₹${f2(p.price)} ${p.period.toLowerCase()}` : p.pricing === 'per_unit' ? `₹${f2(p.price)} each (${p.unit_name || 'units'}), ${p.period.toLowerCase()}` : `by bands, ${p.period.toLowerCase()}`;

/** On the private-link page (token) or inside the signed-in customer portal (base = /api/cp/via/..., CPT-07). */
export function PortalSubscriptions({ token, base }: { token?: string; base?: string }) {
  const B = base ?? `/api/subs-portal/v/${token}`;
  const [d, setD] = useState<any>(null); const [ask, setAsk] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = () => get(B).then(setD, () => setD(null));
  useEffect(() => { load(); }, [B]);
  if (!d || !d.subscriptions.length) return null;
  const start = (s: any, kind: string) => { setMsg(''); setDone(''); setAsk({ s, kind, when: kind === 'cancel' ? 'period_end' : 'next_period', reason: '', lines: s.lines.map((l: any) => ({ plan_id: l.plan_id, qty: l.qty })) }); };
  const sendIt = async () => { setMsg(''); try { const r = await post(`${B}/request`, { subscription_id: ask.s.id, kind: ask.kind, when: ask.when, reason: ask.reason, lines: ask.lines }); setDone(r.message); setAsk(null); load(); } catch (e: any) { setMsg(e.message); } };
  const withdraw = async (id: string) => { try { await post(`${B}/request/${id}/withdraw`, {}); load(); } catch (e: any) { setMsg(e.message); } };
  const choices = (s: any) => d.plans.filter((p: any) => p.period_months === s.period_months);
  return <>
    {done && <div className="cd note ok">{done}</div>}
    <div className="cd"><h2 data-sn="6">Your Subscriptions</h2>
      {d.subscriptions.map((s: any) => { const [n, k] = ST[s.status] ?? [s.status, '']; const busy = d.requests.some((r: any) => r.number === s.number && r.status === 'pending');
        return <div key={s.id} className="pt-inv"><p><b>{s.number}</b> <span className={'pill ' + k}>{n}</span> {s.period} billing{s.per_period ? `, ₹${f2(s.per_period)} a period before GST` : ''}</p>
          <p className="note">{s.trial_end && s.status === 'trial' ? `Free till ${ddmmyyyy(s.trial_end)}. ` : ''}{s.next_bill ? `Next bill on ${ddmmyyyy(s.next_bill)}. ` : ''}{s.term_end ? `Term till ${ddmmyyyy(s.term_end)}${s.auto_renew ? ', renews on its own' : ''}. ` : ''}{s.pause_from ? `Paused from ${ddmmyyyy(s.pause_from)}. ` : ''}{s.cancel_at ? `Ends on ${ddmmyyyy(s.cancel_at)}.` : ''}</p>
          <div className="tw"><table className="rp"><tbody>{s.lines.map((l: any) => <tr key={l.plan_id}><td>{l.name}{l.kind === 'addon' ? <small>add-on</small> : null}</td><td className="num">{l.pricing === 'metered' ? `on usage${l.included_units ? `, ${l.included_units} included` : ''}` : `${l.qty !== 1 ? l.qty + ' × ' : ''}`}</td><td className="num">{l.amount != null ? `₹${f2(l.amount)}` : ''}</td></tr>)}</tbody></table></div>
          {s.usage.length > 0 && <p className="note">Recent usage: {s.usage.slice(0, 5).map((u: any) => `${u.name} ${u.reading != null ? 'reading ' + u.reading : u.qty} on ${ddmmyyyy(u.on_date)}`).join('; ')}</p>}
          {!busy && !['cancelled', 'expired'].includes(s.status) && <div className="foot"><span className="r"></span>
            {!s.cancel_at && s.status !== 'paused' && <button className="btn" onClick={() => start(s, 'change')}>Change Plan</button>}
            {['active', 'trial'].includes(s.status) && !s.pause_from && !s.cancel_at && <button className="btn" onClick={() => start(s, 'pause')}>Pause</button>}
            {s.pause_from && <button className="btn" onClick={() => start(s, 'resume')}>Resume</button>}
            {!s.cancel_at && <button className="btn" onClick={() => start(s, 'cancel')}>Cancel</button>}</div>}
          {ask?.s.id === s.id && <div className="pt-inv">
            {ask.kind === 'change' && <><div className="tw"><table className="rp"><tbody>{choices(s).map((p: any) => { const l = ask.lines.find((x: any) => x.plan_id === p.id);
              return <tr key={p.id}><td><label className="chkl"><input type="checkbox" checked={!!l} onChange={e => setAsk({ ...ask, lines: e.target.checked ? [...ask.lines, { plan_id: p.id, qty: 1 }] : ask.lines.filter((x: any) => x.plan_id !== p.id) })} />{p.name}{p.kind === 'addon' ? ' (add-on)' : ''}</label><small>{price(p)}</small></td>
                <td className="num">{l && ['per_unit', 'tiered', 'volume'].includes(p.pricing) ? <input className="in num" aria-label={`${p.name} quantity`} inputMode="decimal" value={l.qty} onChange={e => setAsk({ ...ask, lines: ask.lines.map((x: any) => x.plan_id === p.id ? { ...x, qty: e.target.value } : x) })} /> : null}</td></tr>; })}</tbody></table></div>
              <div className="fg"><label className="fld"><span>From</span><select className="in" value={ask.when} onChange={e => setAsk({ ...ask, when: e.target.value })}><option value="next_period">The next billing period</option>{s.term_end && <option value="renewal">Renewal ({ddmmyyyy(s.term_end)})</option>}</select></label></div></>}
            {ask.kind === 'cancel' && <div className="fg"><label className="fld"><span>End</span><select className="in" value={ask.when} onChange={e => setAsk({ ...ask, when: e.target.value })}><option value="period_end">At the end of the billing period</option>{s.term_end && <option value="term_end">At the end of the term ({ddmmyyyy(s.term_end)})</option>}</select></label></div>}
            <div className="fg one"><label className="fld"><span>{ask.kind === 'cancel' ? 'Why Are You Leaving?' : 'Note (Optional)'}</span><input className="in" value={ask.reason} onChange={e => setAsk({ ...ask, reason: e.target.value })} /></label></div>
            {msg && <ul className="errs"><li>{msg}</li></ul>}
            <div className="foot"><span className="r"></span><button className="btn" onClick={() => setAsk(null)}>Back</button><button className="btn p" onClick={sendIt}>Send Request</button></div></div>}
        </div>; })}</div>
    {d.requests.length > 0 && <div className="cd"><h2 data-sn="7">Your Requests</h2><div className="tw"><table className="rp"><tbody>{d.requests.map((r: any) => { const [n, k] = RQ[r.status] ?? [r.status, ''];
      return <tr key={r.id}><td>{ddmmyyyy(r.asked_on)}</td><td>{r.number}<small>{r.what}</small></td><td><span className={'pill ' + k}>{n}</span>{r.reply ? <small>{r.reply}</small> : null}</td><td className="row-act">{r.status === 'pending' && <button className="btn t" onClick={() => withdraw(r.id)}>Withdraw</button>}</td></tr>; })}</tbody></table></div></div>}
  </>;
}

export function SubscribePage({ pageKey }: { pageKey: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const [f, setF] = useState<any>({ plan_id: '', qty: 1, name: '', contact_name: '', gstin: '', state_code: '', email: '', phone: '', address: '', pin: '', agree: false, website: '' });
  useEffect(() => { get(`/api/subs-portal/s/${pageKey}`).then(x => { setD(x); if (x.plans.length === 1) setF((o: any) => ({ ...o, plan_id: x.plans[0].id })); }, e => setErr(e.message)); }, [pageKey]);
  const go = async () => { setMsg(''); try { const r = await post(`/api/subs-portal/s/${pageKey}`, f); setDone(r.message); } catch (e: any) { setMsg(e.message); } };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const st = { '--sn': '"SSP1"' } as React.CSSProperties;
  if (err) return <div className="pt-wrap" style={st}><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const plan = d.plans.find((p: any) => p.id === f.plan_id);
  return <div className="pt-wrap" style={st}>
    <div className="pt-head"><div><span>{d.company}</span><h1>{d.title}</h1>{d.intro && <p>{d.intro}</p>}</div></div>
    {done ? <div className="cd note ok">{done}</div> : <>
      <div className="cd"><h2 data-sn="1">Choose a Plan</h2><div className="tw"><table className="rp"><tbody>{d.plans.map((p: any) => <tr key={p.id} className="click" onClick={() => setF({ ...f, plan_id: p.id, qty: 1 })}>
        <td><label className="chkl"><input type="radio" name="plan" checked={f.plan_id === p.id} onChange={() => setF({ ...f, plan_id: p.id, qty: 1 })} /><b>{p.name}</b></label>{p.description ? <small>{p.description}</small> : null}</td>
        <td>{price(p)}{p.gst != null ? <small>plus GST {p.gst}%</small> : null}</td><td>{p.trial_days ? <span className="pill ok">{p.trial_days} days free</span> : null}{p.setup_fee ? <small>one-time setup ₹{f2(p.setup_fee)}</small> : null}</td></tr>)}</tbody></table></div>
        {plan && ['per_unit', 'tiered', 'volume'].includes(plan.pricing) && <div className="fg"><label className="fld"><span>How Many {plan.unit_name || 'Units'}</span><input className="in num" inputMode="decimal" value={f.qty} onChange={set('qty')} /></label></div>}</div>
      <div className="cd"><h2 data-sn="2">Your Business</h2><div className="fg">
        <label className="fld"><span>Business Name</span><input className="in" value={f.name} onChange={set('name')} autoComplete="organization" /></label>
        <label className="fld"><span>Your Name</span><input className="in" value={f.contact_name} onChange={set('contact_name')} autoComplete="name" /></label>
        <label className="fld"><span>GSTIN (If Registered)</span><input className="in" value={f.gstin} onChange={e => setF({ ...f, gstin: e.target.value.toUpperCase() })} maxLength={15} /></label>
        {!f.gstin && <label className="fld"><span>State</span><select className="in" value={f.state_code} onChange={set('state_code')}><option value="">Choose…</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>}
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
        <label className="fld"><span>PIN Code</span><input className="in" inputMode="numeric" maxLength={6} value={f.pin} onChange={set('pin')} /></label></div>
        <div className="fg one"><label className="fld"><span>Address</span><input className="in" value={f.address} onChange={set('address')} autoComplete="street-address" /></label></div>
        <input type="text" tabIndex={-1} aria-hidden="true" autoComplete="off" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: '-5000px' }} />
        {d.terms && <><p className="note">{d.terms}</p><label className="chkl"><input type="checkbox" checked={f.agree} onChange={e => setF({ ...f, agree: e.target.checked })} />I accept these terms</label></>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn p" onClick={go} disabled={!f.plan_id}>Subscribe</button></div></div></>}
    <p className="note pt-foot">Powered by Numera.</p>
  </div>;
}

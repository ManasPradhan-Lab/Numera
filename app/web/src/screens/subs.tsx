// Sales › Subscriptions (SUB-xx): SUB1 Subscriptions (new, detail, change, pause, resume, cancel), SBR1 Billing Run (preview, run,
// settings), SBI1 Subscription Invoices, SPP1 Plans and Add-ons, SCU1 Coupons. Calls only /api/subs/* (a module on its own).
import { Fragment, useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';
import { openVoucher } from './voucher';

const TABS: Record<string, string> = { SUB1: 'Subscriptions', SBR1: 'Billing Run', SBI1: 'Subscription Invoices', SUS1: 'Usage', SRN1: 'Renewals', SCL2: 'Collections and Dunning', SMD1: 'Mandates', SRV1: 'Revenue Recognition', SSR1: 'Self-service Requests', SSG1: 'Sign-up Pages', SAN1: 'Subscription Analytics', SPP1: 'Plans and Add-ons', SCU1: 'Coupons' };
const ST: Record<string, [string, string]> = { trial: ['Trial', 'warn'], active: ['Active', 'ok'], paused: ['Paused', 'mute'], cancelled: ['Cancelled', 'bad'], expired: ['Expired', 'mute'] };
const PER: Record<number, string> = { 1: 'Monthly', 3: 'Quarterly', 6: 'Half-yearly', 12: 'Yearly', 24: 'Every 2 years', 36: 'Every 3 years' };
const PRICING: Record<string, string> = { flat: 'Flat price', per_unit: 'Per unit', tiered: 'Tiered (each band)', volume: 'Volume (one band)', metered: 'On usage (metered)' };
const MANDATES: Record<string, string> = { upi_autopay: 'UPI Autopay', enach: 'e-NACH', card: 'Card (tokenised)', pdc: 'Post-dated cheques', standing_instruction: 'Bank standing instruction' };
const STAGE: Record<string, [string, string]> = { renews: ['Renews on its own', 'ok'], locked_in: ['Notice date passed', 'ok'], quoted: ['Quoted', 'warn'], not_renewing: ['Not renewing', 'bad'], lapsed: ['Lapsed', 'mute'] };
const EV: Record<string, string> = { renewal_note: 'Renewal note', renewal_quote: 'Renewal quotation', created: 'Started', billed: 'Billed', changed: 'Changed', paused: 'Pause set', resumed: 'Resumed', cancelled: 'Cancelled', reactivated: 'Cancellation withdrawn', renewed: 'Renewed', trial_converted: 'Trial converted', edited: 'Terms edited' };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = ST[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.keys(TABS).map(k => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{TABS[k]}</button>)}</div></div>;

export function SubsScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'SUB1';
  return <div>
    <div className="path">Sales › Subscriptions › <b>{TABS[t]}</b></div>
    {t === 'SUB1' && <Subscriptions {...c} />}{t === 'SBR1' && <BillingRun {...c} />}{t === 'SBI1' && <Bills {...c} />}{t === 'SUS1' && <Usage {...c} />}{t === 'SRN1' && <Renewals {...c} />}{t === 'SCL2' && <SubCollections {...c} />}{t === 'SMD1' && <Mandates {...c} />}{t === 'SRV1' && <RevRec {...c} />}{t === 'SSR1' && <SelfService {...c} />}{t === 'SSG1' && <SignupPages {...c} />}{t === 'SAN1' && <Analytics {...c} />}{t === 'SPP1' && <Plans {...c} />}{t === 'SCU1' && <Coupons {...c} />}
  </div>;
}

// ---------- SUB1 ----------
function Lines({ lines, plans, set }: { lines: any[]; plans: any[]; set: (l: any[]) => void }) {
  const upd = (i: number, k: string, v: any) => set(lines.map((l, j) => j === i ? { ...l, [k]: v } : l));
  return <div className="tw"><table className="rp grid"><thead><tr><th>Plan or Add-on</th><th className="num">Quantity</th><th className="num">Agreed Price ₹ (Optional)</th><th></th></tr></thead>
    <tbody>{lines.map((l, i) => { const p = plans.find(p => p.id === l.plan_id); return <tr key={i}>
      <td><select className="in" aria-label={`plan ${i + 1}`} value={l.plan_id} onChange={e => upd(i, 'plan_id', e.target.value)}><option value="">Choose…</option>
        {plans.filter(p => p.active || p.id === l.plan_id).map(p => <option key={p.id} value={p.id}>{p.name} ({p.code}{p.kind === 'addon' ? ', add-on' : ''}, {PER[p.period_months].toLowerCase()})</option>)}</select></td>
      <td className="num"><input className="in num" aria-label={`quantity ${i + 1}`} inputMode="decimal" value={l.qty} disabled={p?.pricing === 'flat'} onChange={e => upd(i, 'qty', e.target.value)} />{p?.unit_name ? <small>{p.unit_name}</small> : null}</td>
      <td className="num"><input className="in num" aria-label={`price ${i + 1}`} inputMode="decimal" placeholder={p ? (['tiered', 'volume'].includes(p.pricing) ? 'by bands' : amt(p.price)) : ''} disabled={!p || ['tiered', 'volume'].includes(p.pricing)} value={l.price ?? ''} onChange={e => upd(i, 'price', e.target.value)} /></td>
      <td><button className="btn" onClick={() => set(lines.filter((_, j) => j !== i))} disabled={lines.length < 2}>Remove</button></td></tr>; })}</tbody></table>
    <div className="foot"><button className="btn" onClick={() => set([...lines, { plan_id: '', qty: '1', price: '' }])}>Add Line</button></div></div>;
}

function Subscriptions({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/subs'); const { data: plans } = useLoad<any[]>('/api/subs/plans'); const { data: lk } = useLoad<any>('/api/subs/lookups');
  const [q, setQ] = useState(''); const [show, setShow] = useState('live'); const [sel, setSel] = useState<any>(null); const [form, setForm] = useState<any>(null); const [msg, setMsg] = useState(''); const [act, setAct] = useState<any>(null);
  const blank = () => ({ customer_id: '', start_date: today(), lines: [{ plan_id: '', qty: '1', price: '' }], align: 'anniversary', bill_timing: 'advance', term_months: '12', auto_renew: true, notice_days: '30', escalation_pct: '', coupon_code: '', trial: true, ref_no: '', note: '', contract_id: '' });
  const open = async (id: string) => { setMsg(''); setForm(null); setAct(null); try { setSel(await send('GET', `/api/subs/${id}`)); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/subs', { ...form, lines: form.lines.filter((l: any) => l.plan_id) }); toast(`${r.number} started${r.trial_end ? `, trial till ${ddmmyyyy(r.trial_end)}` : ''}`); setForm(null); reload(); await open(r.id); } catch (e: any) { setMsg(e.message); } };
  const doAct = async () => { setMsg(''); try { const r = await send('POST', `/api/subs/${sel.id}/${act.kind}`, act.body);
    const notes = [r.invoice ? `invoice ${r.invoice.number}` : '', r.credits?.length ? `credit note ${r.credits.map((x: any) => x.number).join(', ')}` : ''].filter(Boolean).join(', ');
    toast(({ change: 'Changed', pause: 'Pause set', resume: 'Resumed', cancel: 'Cancellation set', reactivate: 'Cancellation withdrawn', convert: 'Trial converted' } as any)[act.kind] + (notes ? `: ${notes}` : '')); reload(); await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const list = (data?.list ?? []).filter((s: any) => (show === 'all' || (show === 'live' ? ['active', 'trial', 'paused'].includes(s.status) : s.status === show)) && (!q || `${s.number} ${s.customer} ${s.plans ?? ''} ${s.ref_no ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => data && csv('Subscriptions', [['Number', 'Customer', 'Plans', 'Status', 'Start', 'Billing', 'Term End', 'Auto-renew', 'Billed Until', 'Monthly Value', 'Billed to Date'], ...data.list.map((s: any) => [s.number, s.customer, s.plans ?? '', ST[s.status][0], s.start_date, PER[s.period_months], s.term_end ?? '', s.auto_renew ? 'Yes' : 'No', s.billed_until, s.mrr, s.billed])]);
  const sm = data?.summary;
  return <>
    <Head title="Subscriptions" text="Recurring billing for software, AMC, rentals of service, retainers and memberships. Each subscription has plans and add-ons, a billing period, billing in advance or in arrears, a term that renews with an optional price rise, a trial and a coupon. Changes in the middle of a period are charged or credited for the days left."
      tools={<><input className="in" placeholder="Find customer, plan, number" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="live">Running</option><option value="trial">Trial</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option><option value="expired">Expired</option><option value="all">All</option></select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn p" onClick={() => { setSel(null); setMsg(''); setForm(blank()); }}>New Subscription</button></>} />
    <Tabs t="SUB1" go={go} />
    {sm && <section className="kp">{[['Active', sm.active], ['On Trial', sm.trial], ['Paused', sm.paused], ['Monthly Recurring ₹', amt(sm.mrr) || '0'], ['Terms Ending in 30 Days', sm.renewing_30], ['Due to Bill Now', sm.due_now]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Subscription</th><th>Customer</th><th>Plans</th><th>Billing</th><th className="num">Monthly ₹</th><th>Status</th></tr></thead>
      <tbody>{list.length ? list.map((s: any) => <tr key={s.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(s.id)} onClick={() => open(s.id)}>
        <td className="mono">{s.number}<small>from {ddmmyyyy(s.start_date)}</small></td><td>{s.customer}{s.ref_no ? <small>PO {s.ref_no}</small> : null}</td><td className="wr">{s.plans}</td>
        <td>{PER[s.period_months]}<small>{s.bill_timing === 'advance' ? 'in advance' : 'in arrears'} · billed to {ddmmyyyy(s.billed_until)}</small></td><td className="num">{amt(s.mrr)}</td>
        <td><Pill s={s.status} />{s.term_end ? <small>term to {ddmmyyyy(s.term_end)}{s.auto_renew ? ', renews' : ''}</small> : null}{s.cancel_at && s.status !== 'cancelled' ? <small>cancels {ddmmyyyy(s.cancel_at)}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (data.list.length ? 'Nothing here. Change the filter.' : 'No subscriptions yet. Make your plans first (Plans and Add-ons), then a new subscription.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>

      {form && <div className="col view"><div className="cd"><h2 data-sn="1">New Subscription</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={form.customer_id} onChange={e => setForm({ ...form, customer_id: e.target.value })}><option value="">Choose…</option>{(lk?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Starts On</span><DateInput className="in" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} /></label>
        <label className="fld"><span>Bill</span><select className="in" value={form.bill_timing} onChange={e => setForm({ ...form, bill_timing: e.target.value })}><option value="advance">In advance (on the first day)</option><option value="arrears">In arrears (after the period)</option></select></label>
        <label className="fld"><span>Periods</span><select className="in" value={form.align} onChange={e => setForm({ ...form, align: e.target.value })}><option value="anniversary">From the start date</option><option value="calendar">Calendar (month, quarter, year from April)</option></select></label>
        <label className="fld"><span>Term in Months (Empty = Till Cancelled)</span><input className="in num" inputMode="numeric" value={form.term_months} onChange={e => setForm({ ...form, term_months: e.target.value })} /></label>
        <label className="fld"><span>Renews on Its Own</span><select className="in" value={form.auto_renew ? 'y' : 'n'} onChange={e => setForm({ ...form, auto_renew: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No</option></select></label>
        <label className="fld"><span>Price Rise at Renewal %</span><input className="in num" inputMode="decimal" value={form.escalation_pct} onChange={e => setForm({ ...form, escalation_pct: e.target.value })} /></label>
        <label className="fld"><span>Notice Days</span><input className="in num" inputMode="numeric" value={form.notice_days} onChange={e => setForm({ ...form, notice_days: e.target.value })} /></label>
        <label className="fld"><span>Coupon</span><input className="in" value={form.coupon_code} onChange={e => setForm({ ...form, coupon_code: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Trial (From the Plan)</span><select className="in" value={form.trial ? 'y' : 'n'} onChange={e => setForm({ ...form, trial: e.target.value === 'y' })}><option value="y">Yes, if the plan has one</option><option value="n">No trial</option></select></label>
        <label className="fld"><span>Customer PO / Work Order</span><input className="in" value={form.ref_no} onChange={e => setForm({ ...form, ref_no: e.target.value })} /></label>
        <label className="fld"><span>AMC Contract (Optional)</span><select className="in" value={form.contract_id} onChange={e => setForm({ ...form, contract_id: e.target.value })}><option value="">None</option>{(lk?.contracts ?? []).filter((k: any) => !form.customer_id || k.customer_id === form.customer_id).map((k: any) => <option key={k.id} value={k.id}>{k.number}</option>)}</select></label>
      </div>
        <Lines lines={form.lines} plans={plans ?? []} set={l => setForm({ ...form, lines: l })} />
        <label className="fld w"><span>Note</span><input className="in" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label><Err msg={msg} />
        <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setForm(null)}>Close</button><button className="btn p" onClick={save}>Start Subscription</button></div></div></div>}

      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number} · {sel.customer}</h2>
        <div className="tw"><table className="rp"><tbody>
          <tr><td>Status</td><td><Pill s={sel.status} />{sel.trial_end ? <small>trial till {ddmmyyyy(sel.trial_end)}</small> : null}{sel.pause_from ? <small>paused from {ddmmyyyy(sel.pause_from)}</small> : null}{sel.cancel_at ? <small>ends {ddmmyyyy(sel.cancel_at)}: {sel.cancel_reason}</small> : null}</td></tr>
          <tr><td>Billing</td><td>{PER[sel.period_months]}, {sel.bill_timing === 'advance' ? 'in advance' : 'in arrears'}, {sel.align === 'calendar' ? 'calendar periods' : 'from ' + ddmmyyyy(sel.anchor_date)}<small>billed until {ddmmyyyy(sel.billed_until)} (not included)</small></td></tr>
          <tr><td>Term</td><td>{sel.term_end ? <>to {ddmmyyyy(sel.term_end)} · {sel.auto_renew ? `renews${sel.escalation_pct ? ` with ${sel.escalation_pct}% rise` : ''}` : 'does not renew'}<small>notice by {ddmmyyyy(sel.notice_by)} ({sel.notice_days} days)</small></> : 'Till cancelled'}</td></tr>
          {sel.coupon_code ? <tr><td>Coupon</td><td>{sel.coupon_code}<small>{sel.coupon_left == null ? 'every bill' : `${sel.coupon_left} bills left`}</small></td></tr> : null}
          {sel.ref_no ? <tr><td>Customer PO</td><td>{sel.ref_no}</td></tr> : null}
        </tbody></table></div>
        <h2 data-sn="3">Plans</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Plan</th><th className="num">Quantity</th><th className="num">Price ₹</th><th>From</th><th>To</th></tr></thead>
          <tbody>{sel.lines.map((l: any) => <tr key={l.id} className={l.to_date && l.to_date < today() ? 'mute' : ''}><td>{l.name}<small>{PRICING[l.pricing]} · {PER[l.period_months].toLowerCase()}</small></td><td className="num">{l.qty}</td><td className="num">{['tiered', 'volume'].includes(l.pricing) ? 'bands' : amt(l.price ?? l.plan_price) || '0.00'}</td><td>{ddmmyyyy(l.from_date)}</td><td>{ddmmyyyy(l.to_date)}</td></tr>)}</tbody></table></div>
        {act && <div className="cd"><h2 data-sn="4">{({ change: 'Change Plans', pause: 'Pause', resume: 'Resume', cancel: 'Cancel Subscription' } as any)[act.kind] ?? 'Confirm'}</h2>
          {act.kind === 'change' && <><Lines lines={act.body.lines} plans={plans ?? []} set={l => setAct({ ...act, body: { ...act.body, lines: l } })} />
            <div className="fg"><label className="fld"><span>From</span><select className="in" value={act.body.when} onChange={e => setAct({ ...act, body: { ...act.body, when: e.target.value } })}><option value="now">Today: charge or credit the days left</option><option value="next_period">The next period: no part-period charge</option>{sel.term_end ? <option value="renewal">The renewal ({ddmmyyyy(sel.term_end)})</option> : null}</select></label></div></>}
          {act.kind === 'pause' && <div className="fg"><label className="fld"><span>Pause From</span><DateInput className="in" value={act.body.from} onChange={e => setAct({ ...act, body: { ...act.body, from: e.target.value } })} /></label><label className="fld"><span>Reason</span><input className="in" value={act.body.reason} onChange={e => setAct({ ...act, body: { ...act.body, reason: e.target.value } })} /></label></div>}
          {act.kind === 'resume' && <div className="fg"><label className="fld"><span>Resume On</span><DateInput className="in" value={act.body.on} onChange={e => setAct({ ...act, body: { ...act.body, on: e.target.value } })} /></label></div>}
          {act.kind === 'cancel' && <div className="fg"><label className="fld"><span>Ends</span><select className="in" value={act.body.when} onChange={e => setAct({ ...act, body: { ...act.body, when: e.target.value } })}><option value="now">Today</option><option value="period_end">At the end of the billed period</option>{sel.term_end ? <option value="term_end">At the end of the term ({ddmmyyyy(sel.term_end)})</option> : null}</select></label>
            <label className="fld"><span>Credit Note for Days Billed After That</span><select className="in" value={act.body.credit ? 'y' : 'n'} onChange={e => setAct({ ...act, body: { ...act.body, credit: e.target.value === 'y' } })}><option value="y">Yes</option><option value="n">No</option></select></label>
            <label className="fld w"><span>Reason</span><input className="in" value={act.body.reason} onChange={e => setAct({ ...act, body: { ...act.body, reason: e.target.value } })} /></label></div>}
          <Err msg={msg} /><div className="foot esc"><span className="r"></span><button className="btn" onClick={() => { setAct(null); setMsg(''); }}>Back</button><button className="btn p" onClick={doAct}>Confirm</button></div></div>}
        {!act && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {['active', 'trial', 'paused'].includes(sel.status) && !sel.cancel_at && <button className="btn" onClick={() => setAct({ kind: 'change', body: { when: 'now', lines: sel.lines.filter((l: any) => !l.to_date || l.to_date >= today()).map((l: any) => ({ plan_id: l.plan_id, qty: String(l.qty), price: l.price ?? '' })) } })}>Change Plans</button>}
          {sel.status === 'trial' && <button className="btn" onClick={() => setAct({ kind: 'convert', body: {} })}>Convert Trial Now</button>}
          {['active', 'trial'].includes(sel.status) && !sel.pause_from && !sel.cancel_at && <button className="btn" onClick={() => setAct({ kind: 'pause', body: { from: sel.billed_until > today() ? sel.billed_until : today(), reason: '' } })}>Pause</button>}
          {sel.pause_from && <button className="btn" onClick={() => setAct({ kind: 'resume', body: { on: sel.pause_from > today() ? sel.pause_from : today() } })}>Resume</button>}
          {sel.cancel_at && sel.cancel_at > today() && <button className="btn" onClick={() => setAct({ kind: 'reactivate', body: {} })}>Withdraw Cancellation</button>}
          {!['cancelled', 'expired'].includes(sel.status) && !sel.cancel_at && <button className="btn" onClick={() => setAct({ kind: 'cancel', body: { when: 'period_end', credit: true, reason: '' } })}>Cancel…</button>}</div>}
        <h2 data-sn="5">Invoices and Credit Notes</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Date</th><th>For</th><th className="num">Value ₹</th><th className="num">Total ₹</th></tr></thead>
          <tbody>{sel.bills.length ? sel.bills.map((b: any) => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && b.voucher_id && openVoucher(b.voucher_id, b.kind === 'credit' ? 'creditnote' : 'sales', go)} onClick={() => b.voucher_id && openVoucher(b.voucher_id, b.kind === 'credit' ? 'creditnote' : 'sales', go)}>
            <td className="mono">{b.number}<small>{b.kind === 'credit' ? 'credit note' : 'invoice'}</small></td><td>{ddmmyyyy(b.date)}</td><td className="wr">{b.lines.map((l: any) => l.what === 'setup' ? 'setup fee' : `${ddmmyyyy(l.from)} to ${ddmmyyyy(l.to)}${l.what === 'proration' ? ' (change)' : l.what === 'credit' ? ' (credit)' : ''}`).filter((x: string, i: number, a: string[]) => a.indexOf(x) === i).join(', ')}</td>
            <td className="num">{amt(b.amount)}</td><td className="num">{amt(b.total)}</td></tr>) : <tr><td colSpan={5} className="empty">Nothing billed yet. Billing Run raises the invoices due.</td></tr>}</tbody></table></div>
        <h2 data-sn="6">History</h2>
        <div className="tw"><table className="rp"><tbody>{sel.events.map((e: any, i: number) => <tr key={i}><td>{new Date(e.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}<small>{e.by ?? 'automatic'}</small></td><td>{EV[e.kind] ?? e.kind}</td>
          <td className="wr"><small>{e.kind === 'billed' ? `${ddmmyyyy(e.detail.from)} to ${ddmmyyyy(e.detail.to)} · ${e.detail.invoice ?? ''} · ₹${amt(e.detail.amount)}` : e.kind === 'renewed' ? `to ${ddmmyyyy(e.detail.to)}${e.detail.prices?.length ? ` · prices up ${e.detail.escalation_pct}%` : ''}` : e.kind === 'changed' ? `from ${ddmmyyyy(e.detail.from)}: ${e.detail.changes.map((x: any) => `${x.plan} ${x.from} → ${x.to}`).join(', ')}` : e.detail.reason ?? ''}</small></td></tr>)}</tbody></table></div>
      </div></div>}
    </div>
  </>;
}

// ---------- SBR1 ----------
function BillingRun({ go, toast }: Ctx) {
  const [upto, setUpto] = useState(today()); const { data: pv, reload: rePv } = useLoad<any>(`/api/subs/billing/preview?upto=${upto}`); const { data: runs, reload } = useLoad<any[]>('/api/subs/billing/runs');
  const { data: set, reload: reSet } = useLoad<any>('/api/subs/settings'); const [s, setS] = useState<any>(null); const [msg, setMsg] = useState(''); const [res, setRes] = useState<any>(null); const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { if (set) setS(set); }, [set]);
  const run = async () => { setMsg(''); try { const r = await send('POST', '/api/subs/billing/run', { upto }); setRes(r); toast(`${r.invoices.length} invoices raised${r.errors.length ? `, ${r.errors.length} could not be made` : ''}`); reload(); rePv(); } catch (e: any) { setMsg(e.message); } };
  const saveSet = async () => { try { setS(await send('PUT', '/api/subs/settings', s)); toast('Saved'); reSet(); rePv(); } catch (e: any) { toast(e.message); } };
  const exp = () => pv && csv('Subscription Billing Preview', [['Date', 'Customer', 'Subscriptions', 'Line', 'Qty', 'Rate', 'Discount %', 'Value'], ...pv.invoices.flatMap((i: any) => i.lines.map((l: any) => [i.date, i.customer, i.subscriptions.join(' '), l.description, l.qty, l.rate, l.disc || '', l.amount]))]);
  return <>
    <Head title="Billing Run" text="Every period due up to the date you choose becomes a GST sales invoice: in advance on the first day of the period, in arrears the day after it ends. Setup fees go on the first bill and coupons as a discount. Terms that renew are extended and their prices raised. Look at the preview first, then raise the invoices. When switched on, this also runs every hour on its own."
      tools={<><button className="btn" onClick={exp} disabled={!pv?.invoices.length}>Export</button><button className="btn" onClick={() => go('SBI1')}>Subscription Invoices</button></>} />
    <Tabs t="SBR1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Preview</h2><div className="fg">
      <label className="fld"><span>Bill Everything Due Up To</span><DateInput className="in" autoFocus value={upto} onChange={e => e.target.value && setUpto(e.target.value)} /></label></div><Err msg={msg} />
      {pv && <section className="kp">{[['Invoices', pv.invoices.length], ['Value Before GST ₹', amt(pv.total) || '0'], ['Renewals', pv.invoices.reduce((a: number, i: any) => a + i.renewals.length, 0)], ['One Invoice per Customer', pv.consolidate ? 'Yes' : 'No']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Customer</th><th>Subscriptions</th><th className="num">Value ₹</th></tr></thead>
        <tbody>{pv?.invoices.length ? pv.invoices.map((i: any, k: number) => <Fragment key={k}><tr className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setOpen(open === k ? null : k)} onClick={() => setOpen(open === k ? null : k)}><td>{ddmmyyyy(i.date)}</td><td>{i.customer}</td><td>{i.subscriptions.join(', ')}{i.renewals.length ? <small>renews: {i.renewals.map((r: any) => `${r.number} to ${ddmmyyyy(r.to)}`).join(', ')}</small> : null}</td><td className="num">{amt(i.amount)}</td></tr>
          {open === k && i.lines.map((l: any, j: number) => <tr key={k + '-' + j} className="mute"><td></td><td colSpan={2} className="wr"><small>{l.description}{l.disc ? ` · less ${l.disc}%` : ''}</small></td><td className="num"><small>{amt(l.amount)}</small></td></tr>)}</Fragment>)
          : <tr><td colSpan={4} className="empty">{pv ? 'Nothing due up to this date.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={run} disabled={!pv?.invoices.length}>Raise Invoices</button></div></div>
      {res && <div className="cd"><h2 data-sn="2">Raised</h2><div className="tw"><table className="rp"><tbody>{res.invoices.map((i: any) => <tr key={i.id}><td className="mono">{i.number}</td><td>{ddmmyyyy(i.date)}</td><td>{i.customer}{i.approval ? <small>waits for approval</small> : null}</td><td className="num">₹{amt(i.total)}</td></tr>)}
        {res.errors.map((e: any, k: number) => <tr key={'e' + k}><td colSpan={2}>{e.subscriptions.join(', ')}</td><td colSpan={2} className="neg-t wr">{e.error}</td></tr>)}</tbody></table></div></div>}</div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Settings</h2>{s && <div className="fg">
        <label className="fld"><span>One Invoice per Customer and Date</span><select className="in" value={s.consolidate ? 'y' : 'n'} onChange={e => setS({ ...s, consolidate: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No, one per subscription</option></select></label>
        <label className="fld"><span>Run Every Hour on Its Own</span><select className="in" value={s.auto_run ? 'y' : 'n'} onChange={e => setS({ ...s, auto_run: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No, only when run here</option></select></label></div>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={saveSet}>Save Settings</button></div></div>
        <div className="cd"><h2 data-sn="4">Past Runs</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Up To</th><th className="num">Invoices</th><th className="num">Value ₹</th></tr></thead>
          <tbody>{runs?.length ? runs.map(r => <tr key={r.id}><td>{new Date(r.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}<small>{r.auto ? 'automatic' : r.by}</small></td><td>{ddmmyyyy(r.upto)}</td><td className="num">{r.invoices}{r.errors.length ? <small className="neg-t">{r.errors.length} failed</small> : null}</td><td className="num">{amt(r.amount)}</td></tr>)
            : <tr><td colSpan={4} className="empty">{runs ? 'No run yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- SBI1 ----------
function Bills({ go }: Ctx) {
  const { data } = useLoad<any[]>('/api/subs/bills'); const [q, setQ] = useState('');
  const rows = (data ?? []).filter(b => !q || `${b.number} ${b.customer} ${b.subscriptions}`.toLowerCase().includes(q.toLowerCase()));
  const exp = () => data && csv('Subscription Invoices', [['Number', 'Kind', 'Date', 'Customer', 'Subscriptions', 'Value', 'Total', 'Status'], ...data.map(b => [b.number, b.kind, b.date, b.customer, b.subscriptions, b.amount, b.total, b.status])]);
  return <>
    <Head title="Subscription Invoices" text="Every invoice, part-period charge and credit note made for subscriptions, with the subscriptions it covers. Open one to see the voucher." tools={<><input className="in" placeholder="Find number, customer" aria-label="find" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="SBI1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Date</th><th>Customer</th><th>Subscriptions</th><th className="num">Value ₹</th><th className="num">Total ₹</th></tr></thead>
      <tbody>{rows.length ? rows.map(b => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && b.voucher_id && openVoucher(b.voucher_id, b.kind === 'credit' ? 'creditnote' : 'sales', go)} onClick={() => b.voucher_id && openVoucher(b.voucher_id, b.kind === 'credit' ? 'creditnote' : 'sales', go)}>
        <td className="mono">{b.number}<small>{b.kind === 'credit' ? 'credit note' : 'invoice'}{b.status && b.status !== 'posted' ? ` · ${b.status}` : ''}</small></td><td>{ddmmyyyy(b.date)}</td><td>{b.customer}</td><td>{b.subscriptions}</td><td className="num">{amt(b.amount)}</td><td className="num">{amt(b.total)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No subscription invoices yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- SPP1 ----------
function Plans({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/subs/plans'); const { data: lk } = useLoad<any>('/api/subs/lookups'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const blank = { code: '', name: '', kind: 'plan', item_id: '', period_months: 1, pricing: 'flat', price: '', tiers: [{ upto: '', price: '' }], setup_fee: '', trial_days: '', unit_name: '', description: '', active: true };
  const save = async () => { setMsg(''); try { const body = { ...f, tiers: bands ? f.tiers : [] }; if (f.id) await send('PUT', `/api/subs/plans/${f.id}`, body); else await send('POST', '/api/subs/plans', body); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const bands = f && (['tiered', 'volume'].includes(f.pricing) || (f.pricing === 'metered' && f.useBands));
  return <>
    <Head title="Plans and Add-ons" text="What you sell on subscription: a plan or an add-on, how often it is billed, its price (flat, per unit, or by bands of units), a setup fee for the first bill and free trial days. Each one bills a service item, which gives the SAC and GST rate."
      tools={<button className="btn p" onClick={() => { setMsg(''); setF({ ...blank }); }}>New Plan</button>} />
    <Tabs t="SPP1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Name</th><th>Billed</th><th>Price</th><th className="num">Setup ₹</th><th className="num">Subscribers</th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className={'click' + (p.active ? '' : ' mute')} tabIndex={0} onKeyDown={e => e.key === 'Enter' && setF({ ...p, useBands: p.tiers.length > 0, tiers: p.tiers.length ? p.tiers : [{ upto: '', price: '' }] })} onClick={() => setF({ ...p, useBands: p.tiers.length > 0, tiers: p.tiers.length ? p.tiers : [{ upto: '', price: '' }] })}>
        <td className="mono">{p.code}</td><td>{p.name}<small>{p.kind === 'addon' ? 'add-on' : 'plan'} · {p.item}{p.sac ? ` (SAC ${p.sac})` : ''}{p.active ? '' : ' · not sold'}</small></td><td>{PER[p.period_months]}{p.trial_days ? <small>{p.trial_days} days trial</small> : null}</td>
        <td>{['tiered', 'volume'].includes(p.pricing) ? <>{PRICING[p.pricing]}<small>{p.tiers.map((t: any) => `${t.upto == null ? 'above' : 'to ' + t.upto}: ₹${amt(t.price)}`).join(', ')}</small></> : <>₹{amt(p.price) || '0.00'}{['per_unit', 'metered'].includes(p.pricing) ? ` per ${p.unit_name || 'unit'}${p.pricing === 'metered' ? ' used' : ''}` : ''}</>}</td>
        <td className="num">{amt(p.setup_fee)}</td><td className="num">{p.subscribers}</td></tr>) : <tr><td colSpan={6} className="empty">{list ? 'No plans yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? `Plan ${f.code}` : 'New Plan'}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="plan">Plan</option><option value="addon">Add-on</option></select></label>
        <label className="fld"><span>Service Item (SAC and GST)</span><select className="in" value={f.item_id} onChange={e => setF({ ...f, item_id: e.target.value })}><option value="">Choose…</option>{(lk?.items ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.name}{i.hsn ? ` (${i.hsn}, ${i.gst ?? '?'}%)` : ''}</option>)}</select></label>
        <label className="fld"><span>Billed</span><select className="in" value={f.period_months} onChange={e => setF({ ...f, period_months: +e.target.value })}>{Object.entries(PER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>Pricing</span><select className="in" value={f.pricing} onChange={e => setF({ ...f, pricing: e.target.value })}>{Object.entries(PRICING).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {!bands && <label className="fld"><span>{f.pricing === 'per_unit' || f.pricing === 'metered' ? 'Price per Unit ₹' : 'Price ₹'} (per Period)</span><input className="in num" inputMode="decimal" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} /></label>}
        {f.pricing === 'metered' && <><label className="fld"><span>Units Included per Period</span><input className="in num" inputMode="decimal" value={f.included_units || ''} onChange={e => setF({ ...f, included_units: e.target.value })} /></label>
          <label className="fld"><span>Minimum Charge ₹ per Period</span><input className="in num" inputMode="decimal" value={f.min_charge || ''} onChange={e => setF({ ...f, min_charge: e.target.value })} /></label>
          <label className="fld"><span>Recorded As</span><select className="in" value={f.meter ? 'm' : 'u'} onChange={e => setF({ ...f, meter: e.target.value === 'm' })}><option value="u">Units used</option><option value="m">Meter readings</option></select></label>
          <label className="fld"><span>Price</span><select className="in" value={f.useBands ? 'b' : 'p'} onChange={e => setF({ ...f, useBands: e.target.value === 'b' })}><option value="p">One price per unit</option><option value="b">By bands</option></select></label></>}
        <label className="fld"><span>Unit Name (Users, Machines…)</span><input className="in" value={f.unit_name ?? ''} onChange={e => setF({ ...f, unit_name: e.target.value })} /></label>
        <label className="fld"><span>Setup Fee ₹ (First Bill)</span><input className="in num" inputMode="decimal" value={f.setup_fee || ''} onChange={e => setF({ ...f, setup_fee: e.target.value })} /></label>
        <label className="fld"><span>Free Trial Days</span><input className="in num" inputMode="numeric" value={f.trial_days || ''} onChange={e => setF({ ...f, trial_days: e.target.value })} /></label>
        <label className="fld"><span>Sold</span><select className="in" value={f.active ? 'y' : 'n'} onChange={e => setF({ ...f, active: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No longer sold</option></select></label></div>
        {bands && <div className="tw"><table className="rp grid"><thead><tr><th className="num">Up To Units (Empty = Above)</th><th className="num">Price per Unit ₹</th><th></th></tr></thead>
          <tbody>{f.tiers.map((t: any, i: number) => <tr key={i}><td className="num"><input className="in num" aria-label={`band ${i + 1} up to`} value={t.upto ?? ''} onChange={e => setF({ ...f, tiers: f.tiers.map((x: any, j: number) => j === i ? { ...x, upto: e.target.value } : x) })} /></td>
            <td className="num"><input className="in num" aria-label={`band ${i + 1} price`} value={t.price} onChange={e => setF({ ...f, tiers: f.tiers.map((x: any, j: number) => j === i ? { ...x, price: e.target.value } : x) })} /></td>
            <td><button className="btn" disabled={f.tiers.length < 2} onClick={() => setF({ ...f, tiers: f.tiers.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}</tbody></table>
          <div className="foot"><button className="btn" onClick={() => setF({ ...f, tiers: [...f.tiers, { upto: '', price: '' }] })}>Add Band</button></div></div>}
        <label className="fld w"><span>Description</span><input className="in" value={f.description ?? ''} onChange={e => setF({ ...f, description: e.target.value })} /></label><Err msg={msg} />
        <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- SCU1 ----------
function Coupons({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/subs/coupons'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/subs/coupons/${f.id}`, f); else await send('POST', '/api/subs/coupons', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Coupons" text="Discount codes for new subscriptions: a percentage or an amount off each bill, for a number of bills or every bill, till a date and up to a number of uses. The discount is shown on the invoice and GST is worked out on the net value."
      tools={<button className="btn p" onClick={() => { setMsg(''); setF({ code: '', kind: 'percent', value: '', cycles: '', valid_till: '', max_uses: '', active: true }); }}>New Coupon</button>} />
    <Tabs t="SCU1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Discount</th><th>Bills</th><th>Valid Till</th><th className="num">Used</th></tr></thead>
      <tbody>{list?.length ? list.map(c => <tr key={c.id} className={'click' + (c.active ? '' : ' mute')} tabIndex={0} onKeyDown={e => e.key === 'Enter' && setF({ ...c, valid_till: c.valid_till ?? '', cycles: c.cycles ?? '', max_uses: c.max_uses ?? '' })} onClick={() => setF({ ...c, valid_till: c.valid_till ?? '', cycles: c.cycles ?? '', max_uses: c.max_uses ?? '' })}>
        <td className="mono">{c.code}</td><td>{c.kind === 'percent' ? `${c.value}%` : `₹${amt(c.value)}`}</td><td>{c.cycles ?? 'every bill'}</td><td>{ddmmyyyy(c.valid_till)}</td><td className="num">{c.used}{c.max_uses ? ` of ${c.max_uses}` : ''}</td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No coupons yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? `Coupon ${f.code}` : 'New Coupon'}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="percent">Percentage off</option><option value="amount">Amount off ₹</option></select></label>
        <label className="fld"><span>Discount</span><input className="in num" inputMode="decimal" value={f.value} onChange={e => setF({ ...f, value: e.target.value })} /></label>
        <label className="fld"><span>For How Many Bills (Empty = All)</span><input className="in num" inputMode="numeric" value={f.cycles} onChange={e => setF({ ...f, cycles: e.target.value })} /></label>
        <label className="fld"><span>Valid Till (Optional)</span><DateInput className="in" value={f.valid_till} onChange={e => setF({ ...f, valid_till: e.target.value })} /></label>
        <label className="fld"><span>Most Uses (Optional)</span><input className="in num" inputMode="numeric" value={f.max_uses} onChange={e => setF({ ...f, max_uses: e.target.value })} /></label>
        <label className="fld"><span>Active</span><select className="in" value={f.active ? 'y' : 'n'} onChange={e => setF({ ...f, active: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No</option></select></label></div><Err msg={msg} />
        <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- SUS1 ----------
function Usage({ go, toast }: Ctx) {
  const { data: meters } = useLoad<any[]>('/api/subs/usage/meters'); const { data: list, reload } = useLoad<any[]>('/api/subs/usage');
  const [f, setF] = useState<any>({ key: '', on_date: today(), qty: '', reading: '', note: '' }); const [msg, setMsg] = useState(''); const [csvText, setCsv] = useState(''); const [imp, setImp] = useState<any>(null);
  const m = meters?.find(x => `${x.subscription_id}|${x.plan_id}` === f.key);
  const save = async () => { setMsg(''); if (!m) { setMsg('Choose the subscription and plan'); return; }
    try { const r = await send('POST', '/api/subs/usage', { subscription_id: m.subscription_id, plan_id: m.plan_id, on_date: f.on_date, qty: f.qty, reading: f.reading, note: f.note }); toast(`Saved: ${r.qty} ${m.unit_name || 'units'}`); setF({ ...f, qty: '', reading: '', note: '' }); reload(); } catch (e: any) { setMsg(e.message); } };
  const doImport = async () => { setMsg(''); const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean); if (/subscription/i.test(lines[0] ?? '')) lines.shift();
    const rows = lines.map(l => { const [subscription, plan, date, value, kind] = l.split(',').map(x => x.trim()); return /read/i.test(kind ?? '') ? { subscription, plan, date, reading: value } : { subscription, plan, date, qty: value }; });
    try { setImp(await send('POST', '/api/subs/usage/import', { rows })); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', `/api/subs/usage/${id}`); toast('Removed'); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => list && csv('Subscription Usage', [['Subscription', 'Customer', 'Plan', 'Date', 'Units', 'Reading', 'Source', 'Billed'], ...list.map(u => [u.number, u.customer, u.plan, u.on_date, u.qty, u.reading ?? '', u.source, u.billed ? 'Yes' : 'No'])]);
  return <>
    <Head title="Usage" text="Units used on plans charged on usage (API calls, SMS, hours) or meter readings (copier counters, genset hours, kWh). The billing run charges the units above those included, at the plan's price, never below its minimum: after the period ends (with the next bill when billing in advance). Once billed, a period's usage is closed."
      tools={<button className="btn" onClick={exp} disabled={!list}>Export</button>} />
    <Tabs t="SUS1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Record Usage</h2><div className="fg">
      <label className="fld"><span>Subscription and Plan</span><select className="in" autoFocus value={f.key} onChange={e => setF({ ...f, key: e.target.value })}><option value="">Choose…</option>{(meters ?? []).map(x => <option key={x.subscription_id + x.plan_id} value={`${x.subscription_id}|${x.plan_id}`}>{x.number} · {x.customer} · {x.plan}</option>)}</select></label>
      <label className="fld"><span>Date</span><DateInput className="in" value={f.on_date} onChange={e => setF({ ...f, on_date: e.target.value })} /></label>
      {m?.meter ? <label className="fld"><span>Meter Reading{m.last_reading != null ? ` (last ${m.last_reading})` : ' (first sets the start)'}</span><input className="in num" inputMode="decimal" value={f.reading} onChange={e => setF({ ...f, reading: e.target.value })} /></label>
        : <label className="fld"><span>Units Used{m?.unit_name ? ` (${m.unit_name})` : ''}</span><input className="in num" inputMode="decimal" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></label>}
      <label className="fld"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div>
      <div className="cd"><h2 data-sn="2">Import from CSV</h2><p className="note">One row each: subscription number, plan code, date (dd-mm-yyyy), units used or reading, and the word "reading" for a meter reading. Example: SUB/0002, COPY, 30-11-2026, 14500, reading</p>
        <textarea className="in" rows={5} aria-label="csv rows" value={csvText} onChange={e => setCsv(e.target.value)} />
        <div className="foot"><span className="r"></span><input type="file" accept=".csv,text/csv" aria-label="csv file" onChange={async e => { const fl = e.target.files?.[0]; if (fl) setCsv(await fl.text()); }} /><button className="btn" onClick={doImport} disabled={!csvText.trim()}>Import</button></div>
        {imp && <p className="note">{imp.saved} saved{imp.errors.length ? `; not saved: ${imp.errors.map((x: any) => `row ${x.row} (${x.error})`).join('; ')}` : ''}</p>}</div></div>
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Subscription</th><th>Plan</th><th className="num">Units</th><th></th></tr></thead>
        <tbody>{list?.length ? list.map(u => <tr key={u.id}><td>{ddmmyyyy(u.on_date)}<small>{u.source}</small></td><td>{u.number}<small>{u.customer}</small></td><td>{u.plan}{u.reading != null ? <small>reading {u.reading}</small> : null}</td><td className="num">{u.qty}</td>
          <td>{u.billed ? <span className="pill ok">Billed</span> : <button className="btn" onClick={() => del(u.id)}>Remove</button>}</td></tr>) : <tr><td colSpan={5} className="empty">{list ? 'No usage recorded yet. Plans charged on usage are made in Plans and Add-ons.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- SRN1 ----------
function Renewals({ go, toast }: Ctx) {
  const [days, setDays] = useState('90'); const { data, reload } = useLoad<any>(`/api/subs/renewals?days=${days}`); const [note, setNote] = useState<any>(null); const [wa, setWa] = useState<string | null>(null);
  const act = async (fn: () => Promise<any>, done: string) => { try { const r = await fn(); toast(done.replace('{n}', r?.number ?? '')); if (r?.link) { setWa(r.link); } reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => data && csv('Renewals', [['Subscription', 'Customer', 'Plans', 'Term End', 'Days Left', 'Notice By', 'Renews', 'Rise %', 'Value of Next Term', 'Stage', 'Quote', 'Note'], ...data.list.map((r: any) => [r.number, r.customer, r.plans, r.term_end, r.days_left, r.notice_by, r.auto_renew ? 'Yes' : 'No', r.escalation_pct, r.value, STAGE[r.stage][0], r.quote ?? '', r.note ?? ''])]);
  return <>
    <Head title="Renewals" text="Terms ending soon: the last day for notice, the value of the next term after the price rise, and where each stands. Send a renewal reminder by e-mail or WhatsApp, make a renewal quotation, note what the customer said, or switch off renewal in the subscription."
      tools={<><select className="in" aria-label="days ahead" value={days} onChange={e => setDays(e.target.value)}><option value="30">Next 30 days</option><option value="60">Next 60 days</option><option value="90">Next 90 days</option><option value="180">Next 180 days</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="SRN1" go={go} />
    {data && <section className="kp">{[['Terms Ending', data.summary.count], ['Value of Next Terms ₹', amt(data.summary.value) || '0'], ['Not Renewing ₹', amt(data.summary.at_risk) || '0'], ['Lapsed in 30 Days', data.summary.lapsed]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    {wa && <div className="cd"><p className="note">WhatsApp message ready: <a href={wa} target="_blank" rel="noreferrer">open WhatsApp</a></p></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Subscription</th><th>Customer</th><th>Term Ends</th><th>Notice By</th><th className="num">Next Term ₹</th><th>Stage</th><th></th></tr></thead>
      <tbody>{data?.list.length ? data.list.map((r: any) => <tr key={r.id}><td className="mono">{r.number}<small>{r.plans}</small></td><td>{r.customer}{r.note ? <small>{r.note}</small> : null}</td>
        <td>{ddmmyyyy(r.term_end)}<small>{r.days_left >= 0 ? `${r.days_left} days` : 'ended'}</small></td><td className={r.notice_passed ? 'mute' : ''}>{ddmmyyyy(r.notice_by)}</td><td className="num">{amt(r.value)}{r.escalation_pct ? <small>+{r.escalation_pct}%</small> : null}</td>
        <td><span className={'pill ' + STAGE[r.stage][1]}>{STAGE[r.stage][0]}</span>{r.quote ? <small>{r.quote}</small> : null}{r.last_reminder ? <small>reminded {new Date(r.last_reminder.at).toLocaleDateString('en-IN')} by {r.last_reminder.channel}</small> : null}</td>
        <td className="wr">{r.stage !== 'lapsed' && <><button className="btn" onClick={() => act(() => send('POST', `/api/subs/${r.id}/remind`, { channel: 'email' }), 'Reminder e-mailed')}>E-mail</button>
          <button className="btn" onClick={() => act(() => send('POST', `/api/subs/${r.id}/remind`, { channel: 'whatsapp' }), 'WhatsApp message ready')}>WhatsApp</button>
          <button className="btn" onClick={() => act(() => send('POST', `/api/subs/${r.id}/renewal-quote`, {}), 'Quotation {n} made')}>Quote</button></>}
          <button className="btn" onClick={() => setNote({ id: r.id, number: r.number, note: r.note ?? '' })}>Note</button></td></tr>)
        : <tr><td colSpan={7} className="empty">{data ? 'No terms end in this time.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
    {note && <div className="cd"><h2 data-sn="1">Note for {note.number}</h2><label className="fld w"><span>What the Customer Said</span><input className="in" autoFocus value={note.note} onChange={e => setNote({ ...note, note: e.target.value })} /></label>
      <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setNote(null)}>Close</button><button className="btn p" onClick={() => act(() => send('POST', `/api/subs/${note.id}/renewal-note`, { note: note.note }), 'Saved').then(() => setNote(null))}>Save</button></div></div>}
  </>;
}

// ---------- SCL2 ----------
function SubCollections({ go, toast }: Ctx) {
  const [on, setOn] = useState(today()); const { data, reload } = useLoad<any>(`/api/subs/collections?on=${on}`); const { data: dun, reload: reDun } = useLoad<any>('/api/subs/dunning'); const { data: banks } = useLoad<any[]>('/api/bank/ledgers');
  const [tick, setTick] = useState<Record<string, boolean>>({}); const [r, setR] = useState<any>({ bank_ledger_id: '', mode: 'nach', reference: '' }); const [msg, setMsg] = useState(''); const [acts, setActs] = useState<any[] | null>(null); const [ds, setDs] = useState<any>(null);
  useEffect(() => { if (banks?.length && !r.bank_ledger_id) setR((x: any) => ({ ...x, bank_ledger_id: banks[0].id })); }, [banks]);
  useEffect(() => { if (dun) setDs({ ...dun.settings, dunning: dun.settings.dunning.map((x: any) => ({ ...x, days: String(x.days) })), renewal_days: dun.settings.renewal_days.join(', ') }); }, [dun]);
  const picked = (data?.list ?? []).filter((x: any) => tick[x.voucher_id]);
  const receive = async () => { setMsg(''); try { const x = await send('POST', '/api/subs/collections/receipts', { date: on, ...r, items: picked.map((p: any) => ({ voucher_id: p.voucher_id, amount: p.pending })) }); toast(`Receipts ${x.receipts.map((y: any) => y.number).join(', ')} made`); setTick({}); reload(); } catch (e: any) { setMsg(e.message); } };
  const dunRun = async (channel: string) => { try { const x = await send('POST', '/api/subs/dunning/run', { on, channel }); setActs(x.actions); toast(`${x.actions.length} steps taken`); reload(); reDun(); } catch (e: any) { toast(e.message); } };
  const saveDun = async () => { try { await send('PUT', '/api/subs/dunning', { ...ds, dunning: ds.dunning.filter((x: any) => x.days !== ''), renewal_days: String(ds.renewal_days).split(',').map((x: string) => x.trim()).filter(Boolean) }); toast('Saved'); reDun(); } catch (e: any) { toast(e.message); } };
  const presentation = () => csv('Mandate Debits', [['Customer', 'Mandate', 'Reference (UMRN / UPI)', 'Bank', 'Invoice', 'Amount', 'Debit Date'], ...picked.filter((p: any) => p.mandate).map((p: any) => [p.customer, MANDATES[p.mandate.kind], p.mandate.reference, p.mandate.bank ?? '', p.number, p.pending, on])]);
  return <>
    <Head title="Collections and Dunning" text="Subscription invoices still unpaid, with the mandate to debit. Export the debits for the bank or gateway (e-NACH, UPI Autopay), then record what came in as receipts. Dunning takes the next step for each overdue invoice: a reminder, then a pause of the service."
      tools={<><DateInput className="in" aria-label="as on" value={on} onChange={e => e.target.value && setOn(e.target.value)} /><button className="btn" onClick={presentation} disabled={!picked.some((p: any) => p.mandate)}>Export Mandate Debits</button></>} />
    <Tabs t="SCL2" go={go} />
    {data && <section className="kp">{[['Invoices Open', data.summary.count], ['Open ₹', amt(data.summary.open) || '0'], ['Overdue ₹', amt(data.summary.overdue) || '0'], ['With a Mandate ₹', amt(data.summary.with_mandate) || '0']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th></th><th>Invoice</th><th>Customer</th><th>Due</th><th className="num">Owed ₹</th><th>Mandate</th></tr></thead>
      <tbody>{data?.list.length ? data.list.map((x: any) => <tr key={x.voucher_id}><td><input type="checkbox" aria-label={`collect ${x.number}`} checked={!!tick[x.voucher_id]} onChange={e => setTick({ ...tick, [x.voucher_id]: e.target.checked })} /></td>
        <td className="mono">{x.number}<small>{ddmmyyyy(x.date)} · {x.subscriptions}</small></td><td>{x.customer}</td><td>{ddmmyyyy(x.due_date)}{x.overdue_days ? <small className="neg-t">{x.overdue_days} days late{x.dunning_step ? `, step ${x.dunning_step}` : ''}</small> : null}</td>
        <td className="num">{amt(x.pending)}</td><td>{x.mandate ? <>{MANDATES[x.mandate.kind]}<small>{x.mandate.reference}</small></> : <small>none</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'Nothing owed on subscription invoices.' : 'Loading…'}</td></tr>}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Into</span><select className="in" value={r.bank_ledger_id} onChange={e => setR({ ...r, bank_ledger_id: e.target.value })}>{(banks ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>Received By</span><select className="in" value={r.mode} onChange={e => setR({ ...r, mode: e.target.value })}><option value="nach">e-NACH debit</option><option value="upi">UPI Autopay</option><option value="neft">NEFT / RTGS</option><option value="cheque">Cheque</option><option value="card">Card</option></select></label>
          <label className="fld"><span>Reference</span><input className="in" value={r.reference} onChange={e => setR({ ...r, reference: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r">{picked.length ? `${picked.length} ticked: ₹${amt(picked.reduce((a: number, p: any) => a + p.pending, 0))}` : ''}</span><button className="btn p" onClick={receive} disabled={!picked.length}>Record Receipts</button></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="1">Dunning Steps</h2>{ds && <><div className="tw"><table className="rp grid"><thead><tr><th className="num">Days After Due</th><th>Step</th><th></th></tr></thead>
        <tbody>{ds.dunning.map((x: any, i: number) => <tr key={i}><td className="num"><input className="in num" aria-label={`step ${i + 1} days`} value={x.days} onChange={e => setDs({ ...ds, dunning: ds.dunning.map((y: any, j: number) => j === i ? { ...y, days: e.target.value } : y) })} /></td>
          <td><select className="in" aria-label={`step ${i + 1} action`} value={x.action} onChange={e => setDs({ ...ds, dunning: ds.dunning.map((y: any, j: number) => j === i ? { ...y, action: e.target.value } : y) })}><option value="remind">Reminder</option><option value="pause">Pause the service</option></select></td>
          <td><button className="btn" onClick={() => setDs({ ...ds, dunning: ds.dunning.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Renewal Reminders, Days Before</span><input className="in" value={ds.renewal_days} onChange={e => setDs({ ...ds, renewal_days: e.target.value })} /></label>
          <label className="fld"><span>Send by E-mail on Their Own</span><select className="in" value={ds.auto_remind ? 'y' : 'n'} onChange={e => setDs({ ...ds, auto_remind: e.target.value === 'y' })}><option value="n">No</option><option value="y">Yes (needs Email Settings)</option></select></label></div>
        <div className="foot"><button className="btn" onClick={() => setDs({ ...ds, dunning: [...ds.dunning, { days: '', action: 'remind' }] })}>Add Step</button><span className="r"></span><button className="btn" onClick={saveDun}>Save Steps</button></div></>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => dunRun('logged')}>Run Dunning (Log and WhatsApp)</button><button className="btn p" onClick={() => dunRun('email')}>Run Dunning by E-mail</button></div>
        {acts && <div className="tw"><table className="rp"><tbody>{acts.length ? acts.map((a, i) => <tr key={i}><td>{a.invoice}<small>{a.customer}</small></td><td>step {a.step}: {a.action}{a.error ? <small className="neg-t">{a.error}</small> : null}</td><td>{a.whatsapp ? <a href={a.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a> : null}</td></tr>) : <tr><td className="empty">No step due.</td></tr>}</tbody></table></div>}</div>
        <div className="cd"><h2 data-sn="2">Reminders Sent</h2><div className="tw"><table className="rp"><tbody>{dun?.log.length ? dun.log.slice(0, 30).map((l: any, i: number) => <tr key={i}><td>{new Date(l.at).toLocaleDateString('en-IN')}<small>{l.by ?? 'automatic'}</small></td><td>{l.kind === 'dunning' ? `Dunning step ${l.step}` : 'Renewal'} · {l.number}<small>{l.invoice ?? ''} {l.customer}</small></td><td>{l.channel}{l.error ? <small className="neg-t">{l.error}</small> : l.sent_to ? <small>{l.sent_to}</small> : null}</td></tr>) : <tr><td className="empty">None yet.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- SMD1 ----------
function Mandates({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/subs/mandates'); const { data: lk } = useLoad<any>('/api/subs/lookups'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/subs/mandates/${f.id}`, f); else await send('POST', '/api/subs/mandates', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const MS: Record<string, string> = { pending: 'warn', active: 'ok', paused: 'mute', revoked: 'bad' };
  return <>
    <Head title="Mandates" text="Standing authorities to debit customers for their subscriptions: UPI Autopay, e-NACH (UMRN), card on file, post-dated cheques. Numera keeps the register and lists what to debit; the bank or payment gateway collects, and the money is recorded in Collections."
      tools={<button className="btn p" onClick={() => { setMsg(''); setF({ customer_id: '', kind: 'enach', reference: '', bank: '', max_amount: '', start_date: today(), end_date: '', status: 'active', note: '' }); }}>New Mandate</button>} />
    <Tabs t="SMD1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Kind</th><th>Reference</th><th className="num">Most per Debit ₹</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(m => <tr key={m.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setF({ ...m, end_date: m.end_date ?? '', max_amount: m.max_amount ?? '' })} onClick={() => setF({ ...m, end_date: m.end_date ?? '', max_amount: m.max_amount ?? '' })}>
        <td>{m.customer}<small>{m.subscriptions ?? ''}</small></td><td>{MANDATES[m.kind]}{m.bank ? <small>{m.bank}</small> : null}</td><td className="mono">{m.reference}</td><td className="num">{amt(m.max_amount)}</td><td><span className={'pill ' + MS[m.status]}>{m.status}</span><small>{ddmmyyyy(m.start_date)}{m.end_date ? ` to ${ddmmyyyy(m.end_date)}` : ''}</small></td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No mandates yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? 'Mandate' : 'New Mandate'}</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Choose…</option>{(lk?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(MANDATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fld"><span>{f.kind === 'enach' ? 'UMRN' : f.kind === 'upi_autopay' ? 'UPI Mandate Reference' : 'Reference'}</span><input className="in" value={f.reference} onChange={e => setF({ ...f, reference: e.target.value })} /></label>
        <label className="fld"><span>Bank</span><input className="in" value={f.bank ?? ''} onChange={e => setF({ ...f, bank: e.target.value })} /></label>
        <label className="fld"><span>Most per Debit ₹</span><input className="in num" inputMode="decimal" value={f.max_amount} onChange={e => setF({ ...f, max_amount: e.target.value })} /></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} /></label>
        <label className="fld"><span>Till (Optional)</span><DateInput className="in" value={f.end_date} onChange={e => setF({ ...f, end_date: e.target.value })} /></label>
        <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="pending">Waiting for the customer</option><option value="active">Active</option><option value="paused">Paused</option><option value="revoked">Revoked</option></select></label>
        <label className="fld w"><span>Note</span><input className="in" value={f.note ?? ''} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </>;
}

// ---------- SRV1 ----------
function RevRec({ go, toast }: Ctx) {
  const [on, setOn] = useState(today()); const { data, reload } = useLoad<any>(`/api/subs/revrec?on=${on}`); const [msg, setMsg] = useState('');
  const switchOn = async (v: boolean) => { try { await send('PUT', '/api/subs/revrec/settings', { revrec: v }); toast(v ? 'Switched on' : 'Switched off'); reload(); } catch (e: any) { toast(e.message); } };
  const post = async () => { setMsg(''); try { const r = await send('POST', '/api/subs/revrec/post', { month_end: on }); toast(r.voucher ? `Journal ${r.voucher.number} posted` : 'Nothing changed: recorded'); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => data && csv('Subscription Revenue', [['Subscription', 'Customer', 'Billed', 'Recognised', 'Deferred'], ...data.list.map((x: any) => [x.number, x.customer, x.billed, x.recognised, x.deferred])]);
  return <>
    <Head title="Revenue Recognition" text="Income from subscriptions billed in advance is spread over the service period (Ind AS 115). At each month end one journal moves the part for later days to Income Received in Advance, or back to income as it is earned. GST stays as invoiced. Subscriptions billed in arrears show unbilled revenue: service given, not yet invoiced."
      tools={<><DateInput className="in" aria-label="as on" value={on} onChange={e => e.target.value && setOn(e.target.value)} /><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="SRV1" go={go} />
    {data && <section className="kp">{[['Billed ₹', amt(data.totals.billed) || '0'], ['Recognised ₹', amt(data.totals.recognised) || '0'], ['Deferred ₹', amt(data.totals.deferred) || '0'], ['Unbilled ₹', amt(data.totals.unbilled) || '0']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Subscription</th><th className="num">Billed ₹</th><th className="num">Recognised ₹</th><th className="num">Deferred ₹</th></tr></thead>
      <tbody>{data?.list.length ? data.list.map((x: any) => <tr key={x.subscription_id}><td>{x.number}<small>{x.customer}</small></td><td className="num">{amt(x.billed)}</td><td className="num">{amt(x.recognised)}</td><td className="num">{amt(x.deferred)}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'Nothing billed yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {data?.unbilled.length ? <div className="cd"><h2 data-sn="3">Unbilled Revenue (Billed in Arrears)</h2><div className="tw"><table className="rp"><tbody>{data.unbilled.map((u: any) => <tr key={u.subscription_id}><td>{u.number}<small>{u.customer}</small></td><td>{ddmmyyyy(u.from)} to {ddmmyyyy(u.to)}</td><td className="num">{amt(u.amount)}</td></tr>)}</tbody></table></div></div> : null}</div>
      <div className="col view"><div className="cd"><h2 data-sn="1">Month-end Journal</h2>
        {data && <p className="note">{data.settings.revrec ? 'On: post the journal at each month end, in order.' : 'Off: income stays as invoiced.'}</p>}<Err msg={msg} />
        <div className="foot"><span className="r"></span>{data?.settings.revrec ? <><button className="btn" onClick={() => switchOn(false)}>Switch Off</button><button className="btn p" onClick={post}>Post Journal as on {ddmmyyyy(on)}</button></> : <button className="btn p" onClick={() => switchOn(true)}>Switch On</button>}</div>
        <div className="tw"><table className="rp"><thead><tr><th>As On</th><th className="num">Deferred ₹</th><th>Journal</th></tr></thead>
          <tbody>{data?.posted.length ? data.posted.map((p: any) => <tr key={p.month_end}><td>{ddmmyyyy(p.month_end)}<small>{p.by ?? ''}</small></td><td className="num">{amt(p.total)}</td><td>{p.voucher ?? <small>no change</small>}</td></tr>) : <tr><td colSpan={3} className="empty">None posted yet.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="2">When Deferred Revenue Becomes Income</h2><div className="tw"><table className="rp"><tbody>{(data?.waterfall ?? []).filter((w: any) => w.amount).map((w: any) => <tr key={w.month}><td>{w.month.split('-').reverse().join('-')}</td><td className="num">{amt(w.amount)}</td></tr>)}
          {data?.later ? <tr><td>Later</td><td className="num">{amt(data.later)}</td></tr> : null}</tbody></table></div></div></div></div>
  </>;
}

// ---------- SSR1 ----------
function SelfService({ go, toast }: Ctx) {
  const [show, setShow] = useState('pending'); const { data, reload } = useLoad<any>(`/api/subs/requests?show=${show}`); const [rej, setRej] = useState<any>(null); const [ap, setAp] = useState<any>(null);
  const act = async (fn: () => Promise<any>, done: string) => { try { await fn(); toast(done); setRej(null); setAp(null); reload(); } catch (e: any) { toast(e.message); } };
  const saveSet = (b: any) => act(() => send('PUT', '/api/subs/self-service', { ...data.settings, ...b }), 'Saved');
  const KIND: Record<string, string> = { change: 'Change plan', pause: 'Pause', resume: 'Resume', cancel: 'Cancel' };
  return <>
    <Head title="Self-service Requests" text="What customers asked for on their portal page (the private link from Sales › Customer Portal): a change of plan or quantity, a pause, a resume or a cancellation. Apply each one (the usual rules for credits and part-period bills apply) or reply why not. Changes from the next period, at renewal or at the end of the period can be applied on their own."
      tools={<select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="pending">Waiting</option><option value="done">Done</option><option value="all">All</option></select>} />
    <Tabs t="SSR1" go={go} />
    {data && <div className="cd"><div className="fg"><label className="fld"><span>Show Subscriptions on the Customer Portal</span><select className="in" value={data.settings.self_service ? 'y' : 'n'} onChange={e => saveSet({ self_service: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No</option></select></label>
      <label className="fld"><span>Apply Safe Requests on Their Own</span><select className="in" value={data.settings.self_auto ? 'y' : 'n'} onChange={e => saveSet({ self_auto: e.target.value === 'y' })}><option value="n">No, the team applies each</option><option value="y">Yes (next period, renewal, end of period)</option></select></label></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Asked</th><th>Subscription</th><th>Request</th><th>Reason</th><th>Status</th><th></th></tr></thead>
      <tbody>{data?.list.length ? data.list.map((r: any) => <tr key={r.id}><td>{r.asked_at.slice(0, 10).split('-').reverse().join('-')}<small>{r.asked_at.slice(11)}</small></td><td className="mono">{r.number}<small>{r.customer}</small></td>
        <td><b>{KIND[r.kind]}</b><small>{r.what}</small>{r.error ? <small className="neg-t">Could not apply on its own: {r.error}</small> : null}</td><td className="wr">{r.reason ?? ''}</td>
        <td><span className={'pill ' + (r.status === 'applied' ? 'ok' : r.status === 'pending' ? 'warn' : 'mute')}>{r.status === 'pending' ? 'Waiting' : r.status[0].toUpperCase() + r.status.slice(1)}</span>{r.decided_by ? <small>{r.decided_by}</small> : null}{r.reply ? <small>{r.reply}</small> : null}</td>
        <td className="wr">{r.status === 'pending' && <><button className="btn p" onClick={() => setAp({ ...r, when: r.detail?.when ?? '', credit: false })}>Apply</button><button className="btn" onClick={() => setRej({ id: r.id, number: r.number, reply: '' })}>Reply No</button></>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (show === 'pending' ? 'No requests waiting.' : 'None.') : 'Loading…'}</td></tr>}</tbody></table></div></div>
    {ap && <div className="cd"><h2 data-sn="1">Apply: {KIND[ap.kind]} on {ap.number}</h2><p className="note">{ap.what}</p>
      {['change', 'cancel'].includes(ap.kind) && <div className="fg"><label className="fld"><span>When</span><select className="in" autoFocus value={ap.when} onChange={e => setAp({ ...ap, when: e.target.value })}>
        {(ap.kind === 'change' ? [['next_period', 'From the next period'], ['renewal', 'At renewal'], ['now', 'Now (part-period bill or credit)']] : [['period_end', 'At the end of the period'], ['term_end', 'At the end of the term'], ['now', 'Now']]).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {ap.when === 'now' && <label className="fld"><span>Credit Note for Days Billed</span><select className="in" value={ap.credit ? 'y' : 'n'} onChange={e => setAp({ ...ap, credit: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No</option></select></label>}</div>}
      <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setAp(null)}>Close</button><button className="btn p" onClick={() => act(() => send('POST', `/api/subs/requests/${ap.id}/apply`, { when: ap.when || undefined, credit: ap.credit }), 'Applied')}>Apply</button></div></div>}
    {rej && <div className="cd"><h2 data-sn="2">Reply to {rej.number}</h2><label className="fld w"><span>Why Not (the Customer Sees This)</span><input className="in" autoFocus value={rej.reply} onChange={e => setRej({ ...rej, reply: e.target.value })} /></label>
      <div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setRej(null)}>Close</button><button className="btn p" onClick={() => act(() => send('POST', `/api/subs/requests/${rej.id}/reject`, { reply: rej.reply }), 'Replied')}>Send Reply</button></div></div>}
  </>;
}

// ---------- SSG1 ----------
function SignupPages({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/subs/signup-pages'); const { data: plans } = useLoad<any[]>('/api/subs/plans'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const sale = (plans ?? []).filter(p => p.kind === 'plan' && p.active); const url = (k: string) => `${location.origin}/#/subscribe/${k}`;
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/subs/signup-pages/${f.id}`, f); else await send('POST', '/api/subs/signup-pages', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const act = async (fn: () => Promise<any>, done: (r: any) => string) => { try { const r = await fn(); toast(done(r)); reload(); } catch (e: any) { toast(e.message); } };
  const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => toast('Link copied'), () => toast('Could not copy'));
  return <>
    <Head title="Sign-up Pages" text="A public page where new customers pick a plan and give their GST details. Share the link on your website, WhatsApp or e-mail. Each sign-up waits here: make the customer and the subscription (with the plan's free trial), or reply no. Or let Numera make them straight away."
      tools={<button className="btn p" onClick={() => { setMsg(''); setF({ title: '', intro: '', terms: '', plan_ids: [], is_on: true, auto_create: false }); }}>New Page</button>} />
    <Tabs t="SSG1" go={go} />
    {f && <div className="cd"><h2 data-sn="1">{f.id ? 'Edit Page' : 'New Page'}</h2><div className="fg">
      <label className="fld"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="fld"><span>Open</span><select className="in" value={f.is_on ? 'y' : 'n'} onChange={e => setF({ ...f, is_on: e.target.value === 'y' })}><option value="y">Yes</option><option value="n">No (closed)</option></select></label>
      <label className="fld"><span>Make the Subscription</span><select className="in" value={f.auto_create ? 'y' : 'n'} onChange={e => setF({ ...f, auto_create: e.target.value === 'y' })}><option value="n">After the team checks</option><option value="y">Straight away</option></select></label></div>
      <div className="fg one"><label className="fld"><span>Introduction</span><input className="in" value={f.intro ?? ''} onChange={e => setF({ ...f, intro: e.target.value })} /></label>
        <label className="fld"><span>Terms (the Customer Ticks to Accept; Leave Empty for None)</span><textarea className="in" rows={3} value={f.terms ?? ''} onChange={e => setF({ ...f, terms: e.target.value })} /></label></div>
      <div className="fg">{sale.map(p => <label key={p.id} className="chkl"><input type="checkbox" checked={f.plan_ids.includes(p.id)} onChange={e => setF({ ...f, plan_ids: e.target.checked ? [...f.plan_ids, p.id] : f.plan_ids.filter((x: string) => x !== p.id) })} />{p.name} ({PER[p.period_months]})</label>)}</div>
      <Err msg={msg} /><div className="foot esc"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Page</th><th>Plans</th><th className="num">Sign-ups</th><th>Status</th><th></th></tr></thead>
      <tbody>{data?.pages.length ? data.pages.map((g: any) => <tr key={g.id}><td><b>{g.title}</b><small className="mono">{url(g.key)}</small></td><td>{g.plan_ids.map((id: string) => sale.find(p => p.id === id)?.name ?? '').filter(Boolean).join(', ')}</td><td className="num">{g.signups}</td>
        <td><span className={'pill ' + (g.is_on ? 'ok' : 'mute')}>{g.is_on ? 'Open' : 'Closed'}</span>{g.auto_create ? <small>makes subscriptions straight away</small> : null}</td>
        <td className="wr"><button className="btn" onClick={() => copy(url(g.key))}>Copy Link</button><button className="btn" onClick={() => { setMsg(''); setF({ ...g }); }}>Edit</button></td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No sign-up pages yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="2">Sign-ups</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Business</th><th>Contact</th><th>Plan</th><th>Status</th><th></th></tr></thead>
      <tbody>{data?.signups.length ? data.signups.map((s: any) => <tr key={s.id}><td>{s.at.slice(0, 10).split('-').reverse().join('-')}<small>{s.page}</small></td><td><b>{s.name}</b><small>{s.gstin ? 'GSTIN ' + s.gstin : `Unregistered, state ${s.state_code}`}</small></td>
        <td>{s.contact_name ?? ''}<small>{s.email} · {s.phone}</small></td><td>{s.plan}{s.qty !== 1 ? ` × ${s.qty}` : ''}</td>
        <td><span className={'pill ' + (s.status === 'created' ? 'ok' : s.status === 'pending' ? 'warn' : 'mute')}>{s.status === 'created' ? s.subscription : s.status === 'pending' ? 'Waiting' : 'Rejected'}</span>{s.error ? <small className="neg-t">{s.error}</small> : null}</td>
        <td className="wr">{s.status === 'pending' && <><button className="btn p" onClick={() => act(() => send('POST', `/api/subs/signups/${s.id}/create`, {}), r => `Subscription ${r.number} made`)}>Make Subscription</button>
          <button className="btn" onClick={() => act(() => send('POST', `/api/subs/signups/${s.id}/reject`, {}), () => 'Rejected')}>Reject</button></>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No sign-ups yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- SAN1 ----------
function Analytics({ go }: Ctx) {
  const [months, setMonths] = useState('12'); const { data } = useLoad<any>(`/api/subs/analytics?months=${months}`);
  const s = data?.summary; const p = (v: number | null) => v == null ? '–' : `${v}%`;
  const max = Math.max(1, ...(data?.trend ?? []).map((t: any) => t.mrr));
  const exp = () => data && csv('Subscription Analytics', [['Month', 'MRR', 'Customers', 'ARPU', 'New', 'Expansion', 'Contraction', 'Churn', 'Reactivation', 'Net New', 'Logo Churn %', 'Revenue Churn %'],
    ...data.trend.map((t: any) => [t.month, t.mrr, t.customers, t.arpu, t.new, t.expansion, t.contraction, t.churn, t.reactivation, t.net_new, t.logo_churn_pct ?? '', t.revenue_churn_pct ?? ''])]);
  return <>
    <Head title="Subscription Analytics" text="Monthly recurring revenue (MRR: the recurring charge of live subscriptions at the agreed price, per month, before GST; free trials and paused ones count 0), how it moved each month, churn and retention, trial conversion, plan mix and cohorts. Usage charges are shown apart."
      tools={<><select className="in" aria-label="months" value={months} onChange={e => setMonths(e.target.value)}><option value="6">6 months</option><option value="12">12 months</option><option value="24">24 months</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="SAN1" go={go} />
    {s && <section className="kp">{[['MRR ₹', amt(s.mrr) || '0'], ['ARR ₹', amt(s.arr) || '0'], ['Paying Customers', s.customers], ['ARPU ₹', amt(s.arpu) || '0'], ['Net Revenue Retention', p(s.nrr_pct)], ['Gross Revenue Retention', p(s.grr_pct)],
      ['Avg Monthly Logo Churn', p(s.avg_logo_churn_pct)], ['Trial Conversion (90 Days)', s.trials_ended_90 ? `${p(s.trial_conversion_pct)} of ${s.trials_ended_90}` : '–'], ['On Trial Now', s.in_trial], ['Renewals in 30 Days ₹', `${amt(s.renewals_30_value) || '0'} (${s.renewals_30})`]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">MRR by Month</h2>
      <div className="bars">{(data?.trend ?? []).map((t: any, i: number, a: any[]) => <div key={t.month} className={'br' + (i === a.length - 1 ? ' cur' : '')} title={`${t.month}: ₹${amt(t.mrr)}`}><small>{t.month.slice(2).split('-').reverse().join('/')}</small><div><span style={{ width: `${(t.mrr / max) * 100}%` }} /></div><em>{amt(t.mrr) || '0'}</em></div>)}</div></div>
      <div className="cd"><h2 data-sn="2">MRR Movement</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">New</th><th className="num">Expansion</th><th className="num">Contraction</th><th className="num">Churn</th><th className="num">Reactivation</th><th className="num">Net ₹</th><th className="num">Logo Churn</th></tr></thead>
        <tbody>{(data?.trend ?? []).slice().reverse().map((t: any) => <tr key={t.month}><td>{t.month.split('-').reverse().join('-')}<small>{t.customers} customers</small></td><td className="num">{amt(t.new)}{t.new_customers ? <small>{t.new_customers} new</small> : null}</td><td className="num">{amt(t.expansion)}</td>
          <td className="num">{t.contraction ? '−' + amt(t.contraction) : ''}</td><td className="num">{t.churn ? '−' + amt(t.churn) : ''}{t.lost_customers ? <small>{t.lost_customers} lost</small> : null}</td><td className="num">{amt(t.reactivation)}</td><td className={'num' + (t.net_new < 0 ? ' neg-t' : '')}>{amt(t.net_new) || '0'}</td><td className="num">{p(t.logo_churn_pct)}</td></tr>)}</tbody></table></div></div>
      {data?.cohorts.length ? <div className="cd"><h2 data-sn="5">Cohorts (Subscriptions Still Live at Each Month End)</h2><div className="tw"><table className="rp"><thead><tr><th>Started</th><th className="num">Count</th>{data.cohort_ends.map((m: string) => <th key={m} className="num">{m.slice(2).split('-').reverse().join('/')}</th>)}</tr></thead>
        <tbody>{data.cohorts.map((c: any) => <tr key={c.month}><td>{c.month.split('-').reverse().join('-')}</td><td className="num">{c.started}</td>{data.cohort_ends.map((m: string, i: number) => { const k = i - (data.cohort_ends.length - c.live.length); return <td key={m} className="num">{k >= 0 ? `${Math.round(c.live[k] * 100 / c.started)}%` : ''}</td>; })}</tr>)}</tbody></table></div></div> : null}</div>
      <div className="col view"><div className="cd"><h2 data-sn="3">MRR by Plan</h2><div className="tw"><table className="rp"><tbody>{data?.mix.length ? data.mix.map((m: any) => <tr key={m.plan}><td>{m.plan}<small>{m.subscriptions} subscriptions</small></td><td className="num">{amt(m.mrr)}</td><td className="num">{p(m.share_pct)}</td></tr>) : <tr><td className="empty">{data ? 'No live subscriptions.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="4">Largest Customers</h2><div className="tw"><table className="rp"><tbody>{(data?.top ?? []).map((t: any) => <tr key={t.customer}><td>{t.customer}</td><td className="num">{amt(t.mrr)}</td><td className="num">{p(t.share_pct)}</td></tr>)}</tbody></table></div></div>
        {data?.usage.length ? <div className="cd"><h2 data-sn="6">Usage Billed (Not in MRR)</h2><div className="tw"><table className="rp"><tbody>{data.usage.map((u: any) => <tr key={u.month}><td>{u.month.split('-').reverse().join('-')}</td><td className="num">{amt(u.amount)}</td></tr>)}</tbody></table></div></div> : null}
        {s && <div className="cd"><p className="note">Net revenue retention: what the {s.customers_year_ago} customers paying a year ago pay now, against then (upgrades count; new customers do not). Gross leaves out upgrades. Renewals in 90 days: {s.renewals_90} worth ₹{amt(s.renewals_90_value) || '0'}.</p></div>}</div></div>
  </>;
}

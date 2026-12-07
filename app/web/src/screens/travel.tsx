// TRV1 Trips and TPL1 Travel Policy (HR-31): ask for a trip before travel, approve, pay the advance, claim after it
// (daily allowance and kilometres by the policy, bills for the rest); the advance is set off on booking the claim.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { TRV1: 'Trips', TPL1: 'Travel Policy' };
const ST: Record<string, [string, string]> = { draft: ['Draft', 'mute'], submitted: ['Waiting approval', 'warn'], approved: ['Approved', 'info'], rejected: ['Rejected', 'bad'],
  claimed: ['Claimed', 'info'], settled: ['Settled', 'ok'], to_recover: ['Recover from salary', 'warn'], cancelled: ['Cancelled', 'mute'] };
const rs = (n: number) => (n ?? 0).toLocaleString('en-IN');
const today = () => new Date().toLocaleDateString('en-CA');
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const blankTrip = () => ({ employee_id: '', purpose: '', from_city: '', to_city: '', start_date: today(), end_date: today(), mode: 'train', est_cost: '', advance: '' });
const blankLine = () => ({ kind: 'bill', date: today(), ledger_id: '', amount: '', km: '', vehicle: 'two', nights: '', bill_no: '', note: '', file: null as File | null });

export function TravelScreens({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'TRV1';
  const [st, setSt] = useState(''); const trips = useLoad<any[]>(t === 'TRV1' ? `/api/trips${st ? '?status=' + st : ''}` : null);
  const pol = useLoad<any>('/api/travel/policy'); const { data: emps } = useLoad<any[]>(t === 'TRV1' ? '/api/hr/employees' : null); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const heads = (leds ?? []).filter(l => ['ie', 'de'].includes(l.group_code) && !l.system_code); const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const modes: Record<string, string> = pol.data?.modes ?? {};
  const [f, setF] = useState<any>(null); const [open, setOpen] = useState<any>(null); const [cl, setCl] = useState<any>(null); const [msg, setMsg] = useState(''); const [bank, setBank] = useState('');
  const [rows, setRows] = useState<any[] | null>(null); const prow = rows ?? pol.data?.rows ?? [];

  const show = async (id: string) => { setMsg(''); setF(null); setCl(null); try { setOpen(await send('GET', '/api/trips/' + id)); } catch (e: any) { toast(e.message); } };
  const create = async (submit: boolean) => { setMsg(''); try { const x = await send('POST', '/api/trips', { ...f, employee_id: f.employee_id || undefined, submit }); toast(`${x.number} ${submit ? 'sent for approval' : 'saved'}`); setF(null); trips.reload(); show(x.id); } catch (e: any) { setMsg(e.message); } };
  const act = async (a: string, body: any = {}) => { setMsg(''); try { const r = await send('POST', `/api/trips/${open.id}/${a}`, body); setOpen(r); trips.reload(); } catch (e: any) { setMsg(e.message); } };
  const claim = async () => { setMsg('');
    try { const r = await send('POST', `/api/trips/${open.id}/claim`, { pay_mode: cl.pay_mode, daily_allowance: cl.da, lines: cl.lines.map(({ file, ...l }: any) => l.kind === 'km' ? { date: l.date, km: l.km, vehicle: l.vehicle, note: l.note } : { ...l, km: undefined }) });
      const lines = cl.lines; const off = r.claim.lines.length - lines.length;   // the allowance line comes first
      for (const [i, l] of lines.entries()) if (l.file) await send('POST', `/api/claims/${r.claim.id}/receipts`, { line_no: i + 1 + off, name: l.file.name, mime: l.file.type, data: await b64(l.file) });
      toast(`${r.claim.number} made for ${r.trip.number}: open it in Expense Claims (EC01) to send for approval`); setCl(null); setOpen(r.trip); trips.reload(); } catch (e: any) { setMsg(e.message); } };
  const L = (i: number, k: string, v: any) => setCl({ ...cl, lines: cl.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
  const P = (i: number, k: string, v: any) => setRows(prow.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x));
  const savePolicy = async () => { try { await send('PUT', '/api/travel/policy', { rows: prow }); toast('Travel policy saved'); setRows(null); pol.reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => trips.data && csv('Trips', [['Trip', 'Employee', 'Purpose', 'From', 'To', 'Start', 'End', 'Mode', 'Status', 'Advance paid', 'To recover'], ...trips.data.map(r => [r.number, r.employee, r.purpose, r.from_city, r.to_city, ddmmyyyy(r.start_date), ddmmyyyy(r.end_date), r.mode_name, ST[r.status][0], r.advance_paid, r.recover_amount])]);
  const est = cl ? cl.lines.reduce((a: number, l: any) => a + (l.kind === 'km' ? 0 : Number(l.amount) || 0), 0) + (cl.da && open?.policy?.da ? open.policy.da * open.days : 0) : 0;

  return <div>
    <div className="path">HRMS › Claims › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'TRV1' ? 'Staff ask for a trip before they travel (from the phone too); the manager or the office approves it and accounts pay any advance. After the trip, one claim: the daily allowance and kilometres come from the travel policy, the rest from bills. Booking the claim sets the advance off; an advance larger than the claim is taken back from the next salary.'
      : 'What each grade may spend on a trip: the daily allowance, the hotel limit a night, the rate a kilometre for an own two-wheeler or car, and how they may travel. Give employees a travel grade on the employee page; the row "all" covers everyone else.'}</p></div>
      <div className="tools rp-bar">{t === 'TRV1' && <><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!trips.data}>Export</button><button className="btn p" onClick={() => { setMsg(''); setOpen(null); setCl(null); setF(blankTrip()); }}>New Trip</button></>}
        {t === 'TPL1' && <><button className="btn" onClick={() => setRows([...prow, { grade: '', da_per_day: 0, hotel_per_night: 0, rate_two: 0, rate_four: 0, modes: Object.keys(modes) }])}>Add Grade</button><button className="btn p" onClick={savePolicy}>Save Policy</button></>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'TPL1' && <div className="cd"><h2 data-sn="1">Allowances and Limits by Grade</h2><div className="tw"><table className="rp"><thead><tr><th>Grade</th><th className="num">Daily allowance ₹</th><th className="num">Hotel a night ₹</th><th className="num">Two-wheeler ₹/km</th><th className="num">Car ₹/km</th><th>May travel by</th><th></th></tr></thead>
      <tbody>{prow.length ? prow.map((r: any, i: number) => <tr key={i}><td><input className="in" list="grades" value={r.grade} placeholder="all" onChange={e => P(i, 'grade', e.target.value)} /></td>
        {['da_per_day', 'hotel_per_night', 'rate_two', 'rate_four'].map(k => <td key={k}><input className="in num" inputMode="decimal" value={r[k]} onChange={e => P(i, k, e.target.value)} /></td>)}
        <td>{Object.entries(modes).map(([m, n]) => <label key={m} className="chk"><input type="checkbox" checked={r.modes.includes(m)} onChange={e => P(i, 'modes', e.target.checked ? [...r.modes, m] : r.modes.filter((x: string) => x !== m))} /> {n} </label>)}</td>
        <td className="row-act"><button className="btn t" onClick={() => setRows(prow.filter((_: any, j: number) => j !== i))}>Remove</button></td></tr>)
        : <tr><td colSpan={7} className="empty">{pol.data ? 'No travel policy yet: trips are allowed by any mode and claims have no allowance. Add a grade "all" to start.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <datalist id="grades">{(pol.data?.grades ?? []).map((g: string) => <option key={g} value={g} />)}</datalist></div>}

    {t === 'TRV1' && <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Trip</th><th>Employee</th><th>Dates</th><th>Mode</th><th className="num">Advance</th><th>Status</th></tr></thead>
      <tbody>{trips.data?.length ? trips.data.map(r => <tr key={r.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && show(r.id)} onClick={() => show(r.id)}><td><b>{r.number}</b><small>{r.from_city} to {r.to_city} · {r.purpose}</small></td><td>{r.employee}</td>
        <td>{ddmmyyyy(r.start_date)}{r.end_date !== r.start_date ? ' to ' + ddmmyyyy(r.end_date) : ''}</td><td>{r.mode_name}</td><td className="num">{r.advance_paid ? rs(r.advance_paid) : r.advance ? <small>asked {rs(r.advance)}</small> : ''}</td>
        <td><span className={'pill ' + ST[r.status][1]}>{ST[r.status][0]}</span>{r.mine_to_approve && r.status === 'submitted' && <small>for you</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{trips.data ? 'No trips here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>

      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Trip</h2><div className="fg">
        <label className="fld"><span>Employee (blank = me)</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">Me</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Purpose</span><input className="in" autoFocus placeholder="Dealer meet, Delhi" value={f.purpose} onChange={e => setF({ ...f, purpose: e.target.value })} /></label>
        <label className="fld"><span>From</span><input className="in" value={f.from_city} onChange={e => setF({ ...f, from_city: e.target.value })} /></label>
        <label className="fld"><span>To</span><input className="in" value={f.to_city} onChange={e => setF({ ...f, to_city: e.target.value })} /></label>
        <label className="fld"><span>Leaving</span><DateInput className="in" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} /></label>
        <label className="fld"><span>Back</span><DateInput className="in" value={f.end_date} onChange={e => setF({ ...f, end_date: e.target.value })} /></label>
        <label className="fld"><span>Travel by</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{Object.entries(modes).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Estimated cost ₹</span><input className="in num" inputMode="decimal" value={f.est_cost} onChange={e => setF({ ...f, est_cost: e.target.value })} /></label>
        <label className="fld"><span>Advance wanted ₹</span><input className="in num" inputMode="decimal" value={f.advance} onChange={e => setF({ ...f, advance: e.target.value })} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn" onClick={() => create(false)}>Save Draft</button><button className="btn p" onClick={() => create(true)}>Send for Approval</button></div></div></div>}

      {open && !cl && <div className="col view"><div className="cd"><h2 data-sn="3">{open.number} · {open.from_city} to {open.to_city}</h2>
        <dl className="kv"><dt>Employee</dt><dd>{open.employee}</dd><dt>Purpose</dt><dd>{open.purpose}</dd><dt>Dates</dt><dd>{ddmmyyyy(open.start_date)} to {ddmmyyyy(open.end_date)} ({open.days} day{open.days > 1 ? 's' : ''})</dd>
          <dt>Travel by</dt><dd>{open.mode_name}</dd><dt>Status</dt><dd><span className={'pill ' + ST[open.status][1]}>{ST[open.status][0]}</span></dd>
          {open.est_cost > 0 && <><dt>Estimated</dt><dd>₹{rs(open.est_cost)}</dd></>}{open.advance > 0 && <><dt>Advance asked</dt><dd>₹{rs(open.advance)}</dd></>}
          {open.advance_paid > 0 && <><dt>Advance paid</dt><dd>₹{rs(open.advance_paid)} ({open.advance_voucher})</dd></>}{open.recover_amount > 0 && <><dt>From salary</dt><dd>₹{rs(open.recover_amount)}</dd></>}
          {open.decided_name && <><dt>Decided by</dt><dd>{open.decided_name}{open.reason ? `: ${open.reason}` : ''}</dd></>}
          {open.policy && <><dt>Policy ({open.policy.grade})</dt><dd>Allowance ₹{rs(open.policy.da)} a day · hotel ₹{rs(open.policy.hotel)} a night · ₹{open.policy.two}/₹{open.policy.four} a km</dd></>}</dl>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span>
          {['draft', 'rejected'].includes(open.status) && <button className="btn p" onClick={() => act('submit')}>Send for Approval</button>}
          {open.status === 'submitted' && <><button className="btn" onClick={() => { const r = window.prompt('Why is it rejected?'); if (r) act('reject', { reason: r }); }}>Reject</button><button className="btn p" onClick={() => act('approve')}>Approve</button></>}
          {open.status === 'approved' && !open.advance_paid && open.advance > 0 && <><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Pay from…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn" disabled={!bank} onClick={() => act('advance', { bank_ledger_id: bank, date: today() })}>Pay Advance</button></>}
          {open.status === 'approved' && <button className="btn p" onClick={() => { setMsg(''); setCl({ pay_mode: 'bank', da: true, lines: [blankLine()] }); }}>Claim for Trip</button>}
          {open.claim_id && <button className="btn" onClick={() => go('EC01')}>Open Claim</button>}
          {['draft', 'submitted', 'approved', 'rejected'].includes(open.status) && <button className="btn" onClick={() => act('cancel')}>Cancel Trip</button>}
          <button className="btn" onClick={() => setOpen(null)}>Close</button></div></div></div>}

      {open && cl && <div className="col view"><div className="cd"><h2 data-sn="4">Claim for {open.number}</h2>
        <div className="fg"><label className="chk"><input type="checkbox" checked={cl.da} onChange={e => setCl({ ...cl, da: e.target.checked })} /> Daily allowance {open.policy?.da ? `₹${rs(open.policy.da)} × ${open.days} day${open.days > 1 ? 's' : ''}` : '(no allowance in the policy)'}</label>
          <label className="fld"><span>Repay</span><select className="in" value={cl.pay_mode} onChange={e => setCl({ ...cl, pay_mode: e.target.value })}><option value="bank">From the bank</option><option value="salary">With next salary</option></select></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Kind</th><th>Date</th><th>For / km</th><th className="num">Amount</th><th>Bill No</th><th>Bill</th><th></th></tr></thead>
          <tbody>{cl.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" value={l.kind} onChange={e => L(i, 'kind', e.target.value)}><option value="bill">Bill</option><option value="hotel">Hotel</option><option value="km">Own vehicle (km)</option></select></td>
            <td><DateInput className="in" value={l.date} onChange={e => L(i, 'date', e.target.value)} /></td>
            <td>{l.kind === 'km' ? <><input className="in num" inputMode="decimal" placeholder="km" value={l.km} onChange={e => L(i, 'km', e.target.value)} /><select className="in" value={l.vehicle} onChange={e => L(i, 'vehicle', e.target.value)}><option value="two">Two-wheeler</option><option value="four">Car</option></select></>
              : <select className="in" value={l.ledger_id} onChange={e => L(i, 'ledger_id', e.target.value)}><option value="">Travelling Expenses</option>{heads.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select>}
              {l.kind === 'hotel' && <input className="in num" inputMode="numeric" placeholder="nights" value={l.nights} onChange={e => L(i, 'nights', e.target.value)} />}</td>
            <td>{l.kind === 'km' ? <small>₹{rs((Number(l.km) || 0) * (l.vehicle === 'four' ? open.policy?.four ?? 0 : open.policy?.two ?? 0))}</small> : <input className="in num" inputMode="decimal" value={l.amount} onChange={e => L(i, 'amount', e.target.value)} />}</td>
            <td><input className="in" value={l.bill_no} onChange={e => L(i, 'bill_no', e.target.value)} /></td>
            <td>{l.kind !== 'km' && <input type="file" accept="image/*,application/pdf" onChange={e => L(i, 'file', e.target.files?.[0] ?? null)} />}</td>
            <td className="row-act">{cl.lines.length > 1 && <button className="btn t" onClick={() => setCl({ ...cl, lines: cl.lines.filter((_: any, j: number) => j !== i) })}>Remove</button>}</td></tr>)}</tbody></table></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><button className="btn t" onClick={() => setCl({ ...cl, lines: [...cl.lines, blankLine()] })}>Add Line</button><span className="r">About ₹{rs(est)} plus kilometres{open.advance_paid ? `, less advance ₹${rs(open.advance_paid)}` : ''}</span>
          <button className="btn" onClick={() => setCl(null)}>Back</button><button className="btn p" onClick={claim}>Make Claim</button></div></div></div>}
    </div>}
  </div>;
}

// NT01 GST Notices: every notice from the department with its reply due date, who is handling it, and what has happened since:
// replies, hearings, extensions, the order (appeal due in 3 months), payments and how it ended.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv, plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const STATUS: Record<string, string> = { open: 'Open', replied: 'Replied', hearing: 'Hearing', order: 'Order passed', appeal: 'In appeal', closed: 'Closed' };
const STEP: Record<string, string> = { reply: 'Reply filed', hearing: 'Hearing fixed', extension: 'More time given', order: 'Order received', payment: 'Paid', appeal: 'Appeal filed', note: 'Note' };
const cls = (n: any) => n.status === 'closed' ? 'info' : n.overdue ? 'bad' : n.urgent ? 'warn' : 'ok';
const blank = () => ({ form: 'ASMT-10', ref_no: '', issued_on: today(), received_on: '', section: '', period_from: '', period_to: '', subject: '', tax: '', interest: '', penalty: '', due_on: '', owner_name: '' });

export function Notices({ toast }: Ctx) {
  const { data: regs } = useLoad<any[]>('/api/gst-registrations');
  const { data: r, err, reload } = useLoad<any>('/api/gst/notices');
  const [show, setShow] = useState('live'); const [selId, setSelId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank()); const [gstin, setGstin] = useState(''); const [ferr, setFerr] = useState('');
  const [st, setSt] = useState<any>({ kind: 'reply', on_date: today(), ref_no: '', text: '', next_date: '', amount: '', tax: '', interest: '', penalty: '' });
  const [close, setClose] = useState('');
  const sel = r?.notices.find((n: any) => n.id === selId) || null;
  useEffect(() => { if (f.issued_on && f.form) send('GET', `/api/gst/notices/due?form=${f.form}&issued_on=${f.issued_on}`).then(d => setF((x: any) => ({ ...x, due_on: d.due_on || '' }))).catch(() => {}); }, [f.form, f.issued_on]);
  const rows = (r?.notices || []).filter((n: any) => show === 'all' || (show === 'live' ? n.status !== 'closed' : show === 'urgent' ? n.urgent : n.status === 'closed'));
  const form = r?.forms.find((x: any) => x.code === f.form);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const sset = (k: string) => (e: any) => setSt({ ...st, [k]: e.target.value });
  const save = async () => { try { const n = await send('POST', '/api/gst/notices', { ...f, gstin: gstin || undefined }); toast(`${n.form} ${n.ref_no} logged · ${n.state}`); setF(blank()); setFerr(''); reload(); setSelId(n.id); } catch (e: any) { setFerr(e.message); } };
  const step = async () => { try { await send('POST', `/api/gst/notices/${sel.id}/steps`, st); toast(STEP[st.kind] + ' recorded'); setSt({ ...st, ref_no: '', text: '', next_date: '', amount: '', tax: '', interest: '', penalty: '' }); reload(); } catch (e: any) { toast(e.message); } };
  const status = async (s: string) => { try { await send('PUT', `/api/gst/notices/${sel.id}`, { status: s, outcome: s === 'closed' ? close : undefined }); toast(s === 'closed' ? 'Notice closed' : 'Notice reopened'); setClose(''); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => r && csv('GST notices', [['GSTIN', 'Form', 'Reference', 'Notice date', 'Subject', 'Period from', 'Period to', 'Tax', 'Interest', 'Penalty', 'Paid', 'Due', 'Status', 'With', 'Outcome'],
    ...r.notices.map((n: any) => [n.gstin, n.form, n.ref_no, n.issued_on, n.subject, n.period_from, n.period_to, n.tax, n.interest, n.penalty, n.paid, n.due_on, n.state, n.owner_name, n.outcome])]);
  return <div>
    <div className="path">GST › Compliance › <b>GST Notices</b></div>
    <div className="ph"><div><h1>GST Notices</h1><p>Log each notice the moment it arrives. The reply due date is worked out from the form (change it to the date printed on the notice), and notices due within 7 days or overdue also show on GQ01. Replies are filed on the GST portal; record them here with the acknowledgement number.</p></div>
      <div className="tools"><button className="btn" onClick={exp} disabled={!r?.notices.length}>Excel (CSV)</button><button className="btn" onClick={() => setSelId(null)}>New Notice</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Open notices</span><b>{r.counts.open}</b></div><div className="cd"><span>Overdue</span><b className={r.counts.overdue ? 'neg-t' : ''}>{r.counts.overdue}</b></div>
        <div className="cd"><span>Due within 7 days</span><b>{r.counts.due7}</b></div><div className="cd"><span>Demand not yet paid</span><b>₹{plain(r.demand_open) || '0'}</b></div></div>
      <div className="split nt-split">
        <div className="cd"><div className="tabs">{[['live', `Open (${r.counts.open})`], ['urgent', `Due soon or overdue (${r.counts.overdue + r.counts.due7})`], ['closed', `Closed (${r.counts.closed})`], ['all', 'All']].map(([k, n]) =>
          <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{n}</button>)}</div>
          {rows.length ? <div className="tw"><table className="rp nt-list"><thead><tr><th>Notice</th><th>About</th><th>Due</th><th>Where It Stands</th><th className="num">Demand ₹</th></tr></thead>
            <tbody>{rows.map((n: any) => <tr key={n.id} className={'click' + (n.id === selId ? ' on' : '')} onClick={() => setSelId(n.id)}>
              <td className="code">{n.form}<small>{n.ref_no}</small></td><td className="wr">{n.subject}{n.owner_name && <small>With {n.owner_name}</small>}</td>
              <td>{n.status === 'closed' ? '' : ddmmyyyy(n.due_on)}<small>Dated {ddmmyyyy(n.issued_on)}</small></td><td><span className={'pill ' + cls(n)}>{n.state}</span></td>
              <td className="num">{plain(n.balance)}</td></tr>)}</tbody></table></div>
            : <p className="note cd-pad">{r.notices.length ? 'None here.' : 'No notices logged. Good.'}</p>}</div>

        {!sel ? <div className="cd"><h2>Log a Notice</h2><div className="fg">
          {regs && regs.length > 1 && <label className="fld"><span>GSTIN</span><select className="in" value={gstin} onChange={e => setGstin(e.target.value)}>{regs.map((g: any) => <option key={g.gstin} value={g.gstin}>{g.gstin}</option>)}</select></label>}
          <label className="fld"><span>Form <i>*</i></span><select className="in" value={f.form} onChange={set('form')}>{r.forms.map((x: any) => <option key={x.code} value={x.code}>{x.code === 'OTHER' ? 'Other' : x.code} · {x.name}</option>)}</select></label>
          <label className="fld"><span>Reference No. <i>*</i></span><input className="in code" maxLength={60} value={f.ref_no} onChange={set('ref_no')} /></label>
          <label className="fld"><span>Notice Date <i>*</i></span><input className="in" type="date" value={f.issued_on} onChange={set('issued_on')} /></label>
          <label className="fld"><span>Received On</span><input className="in" type="date" value={f.received_on} onChange={set('received_on')} /></label>
          <label className="fld"><span>Reply Due <i>*</i></span><input className="in" type="date" value={f.due_on} onChange={set('due_on')} /></label>
          <label className="fld"><span>Section</span><input className="in" maxLength={60} placeholder={form?.law} value={f.section} onChange={set('section')} /></label>
          <label className="fld"><span>Period From</span><input className="in" type="date" value={f.period_from} onChange={set('period_from')} /></label>
          <label className="fld"><span>Period To</span><input className="in" type="date" value={f.period_to} onChange={set('period_to')} /></label>
          <label className="fld fl w"><span>What It Is About <i>*</i></span><input className="in" maxLength={500} value={f.subject} onChange={set('subject')} /></label>
          <label className="fld"><span>Tax ₹</span><input className="in num" inputMode="decimal" value={f.tax} onChange={set('tax')} /></label>
          <label className="fld"><span>Interest ₹</span><input className="in num" inputMode="decimal" value={f.interest} onChange={set('interest')} /></label>
          <label className="fld"><span>Penalty ₹</span><input className="in num" inputMode="decimal" value={f.penalty} onChange={set('penalty')} /></label>
          <label className="fld"><span>Handled By</span><input className="in" maxLength={100} placeholder="Staff or CA" value={f.owner_name} onChange={set('owner_name')} /></label>
        </div>
          {form && <p className="note cd-pad">{form.law ? form.law + ' · ' : ''}Answer with {form.reply}{form.months ? `, within ${form.months} months of the order` : form.days ? `, within ${form.days}${form.working ? ' working' : ''} days of the notice` : ''}.{form.working ? ' Sundays are skipped; check public holidays on the notice.' : ''}</p>}
          {ferr && <ul className="errs"><li>{ferr}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn p" disabled={!f.ref_no.trim() || !f.subject.trim()} onClick={save}>Save Notice</button></div></div>

        : <div className="cd"><h2>{sel.form} {sel.ref_no} <span className={'pill ' + cls(sel)}>{STATUS[sel.status]}</span></h2>
          <div className="nt-sum"><p><b>{sel.subject}</b></p>
            <p className="note">{sel.form_name}{sel.law ? ' · ' + sel.law : ''} · {sel.gstin} · dated {ddmmyyyy(sel.issued_on)}{sel.period_from ? ` · period ${ddmmyyyy(sel.period_from)} to ${ddmmyyyy(sel.period_to)}` : ''}{sel.owner_name ? ' · with ' + sel.owner_name : ''}</p>
            <p>{sel.state}{sel.status !== 'closed' ? ` · ${sel.status === 'order' ? 'appeal' : 'reply'} due ${ddmmyyyy(sel.due_on)}` : ''}{sel.demand ? ` · demand ₹${plain(sel.demand)}, paid ₹${plain(sel.paid) || '0'}` : ''}</p>
            {sel.outcome && <p className="note">Outcome: {sel.outcome}</p>}</div>
          <ul className="nt-steps">{sel.steps.map((s: any) => <li key={s.id}><b>{ddmmyyyy(s.on_date)} · {STEP[s.kind]}</b>{s.ref_no ? <span className="code"> {s.ref_no}</span> : ''}
            {s.amount ? ` · ₹${plain(s.amount)}` : ''}{s.next_date ? ` · ${s.kind === 'hearing' ? 'hearing on' : s.kind === 'order' ? 'appeal by' : 'new due date'} ${ddmmyyyy(s.next_date)}` : ''}{s.text && <small>{s.text}</small>}</li>)}
            {!sel.steps.length && <li className="note">Nothing recorded yet.</li>}</ul>
          {sel.status !== 'closed' ? <>
            <div className="fg">
              <label className="fld"><span>What Happened</span><select className="in" value={st.kind} onChange={sset('kind')}>{Object.entries(STEP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="fld"><span>On</span><input className="in" type="date" value={st.on_date} onChange={sset('on_date')} /></label>
              {st.kind !== 'note' && <label className="fld"><span>{st.kind === 'payment' ? 'DRC-03 / CPIN' : st.kind === 'appeal' ? 'APL-01 Ack. No.' : 'Reference'}</span><input className="in code" maxLength={60} value={st.ref_no} onChange={sset('ref_no')} /></label>}
              {['hearing', 'extension'].includes(st.kind) && <label className="fld"><span>{st.kind === 'hearing' ? 'Hearing Date' : 'New Due Date'}</span><input className="in" type="date" value={st.next_date} onChange={sset('next_date')} /></label>}
              {st.kind === 'payment' && <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="decimal" value={st.amount} onChange={sset('amount')} /></label>}
              {st.kind === 'order' && ['tax', 'interest', 'penalty'].map(k => <label key={k} className="fld"><span>{k[0].toUpperCase() + k.slice(1)} Confirmed ₹</span><input className="in num" inputMode="decimal" value={st[k]} onChange={sset(k)} /></label>)}
              <label className="fld fl w"><span>Details</span><input className="in" maxLength={2000} value={st.text} onChange={sset('text')} /></label></div>
            <div className="foot"><input className="in" placeholder="How it ended, to close" value={close} onChange={e => setClose(e.target.value)} /><button className="btn" disabled={!close.trim()} onClick={() => status('closed')}>Close Notice</button><span className="r"></span><button className="btn p" onClick={step}>Record</button></div></>
            : <div className="foot"><span className="r"></span><button className="btn" onClick={() => status('open')}>Reopen</button></div>}
        </div>}
      </div></div>}
  </div>;
}

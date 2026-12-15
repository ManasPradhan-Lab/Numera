// RM01 Payment Reminders: customers with overdue bills, a reminder letter in three levels, and the follow-up log.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { WaButton } from '../lib/wa';
import { inr, plain, csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const CH: [string, string][] = [['email', 'Email'], ['whatsapp', 'WhatsApp'], ['letter', 'Letter'], ['phone', 'Phone call'], ['sms', 'SMS'], ['visit', 'Visit']];

export function Reminders({ toast }: Ctx) {
  const [to, setTo] = useState(today()); const [sel, setSel] = useState(''); const [level, setLevel] = useState(0);
  const { data, reload } = useLoad<any>('/api/reminders?to=' + to);
  const { data: L } = useLoad<any>(sel ? `/api/reminders/${sel}/letter?to=${to}${level ? '&level=' + level : ''}` : null);
  const { data: log, reload: reLog } = useLoad<any[]>(sel ? `/api/reminders/${sel}/log` : null);
  const [f, setF] = useState({ channel: 'email', next_on: addDays(today(), 7), note: '' });
  // SAL-10: send by email from Numera when the mail server is set up (ML01); the send is logged as a reminder.
  const { data: mailCfg } = useLoad<any>('/api/mail/settings'); const [busy, setBusy] = useState(false);
  const emailNow = () => { setBusy(true); send('POST', `/api/mail/reminder/${sel}`, { level: L.level, next_on: f.next_on })
    .then(() => { toast(`${L.levelName} emailed to ${L.customer.email}`); reload(); reLog(); }).catch(e => toast(e.message)).finally(() => setBusy(false)); };
  const logWa = () => { send('POST', '/api/mail/share', { kind: 'reminder', ledger_id: sel, level: L.level, to: L.customer.phone, subject: L.subject }).catch(() => {}); };
  useEffect(() => { if (data?.rows.length && !data.rows.some((r: any) => r.id === sel)) setSel(data.rows[0].id); }, [data]);
  useEffect(() => setLevel(0), [sel]);
  const copy = () => L && navigator.clipboard.writeText(L.text).then(() => toast('Reminder text copied'));
  const mark = () => send('POST', '/api/reminders', { ledger_id: sel, reminded_on: to, level: L.level, amount: L.overdue, ...f })
    .then(() => { toast(`${L.levelName} logged for ${L.customer.name}`); reload(); reLog(); setF({ ...f, note: '' }); }).catch(e => toast(e.message));
  const wa = L?.customer.phone ? `https://wa.me/${String(L.customer.phone).replace(/\D/g, '').replace(/^(?!91)(\d{10})$/, '91$1')}?text=${encodeURIComponent(L.text)}` : '';
  const mail = L ? `mailto:${L.customer.email || ''}?subject=${encodeURIComponent(L.subject)}&body=${encodeURIComponent(L.text)}` : '';
  return <>
    <div className="path">Reports › Outstanding › <b>Payment Reminders</b></div>
    <div className="ph"><div><h1>Payment Reminders</h1><p>{data ? `${data.totals.parties} customers overdue · ₹${plain(data.totals.overdue) || '0.00'} · ${data.totals.dueToday} to follow up today` : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As on</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        {data && <ExportMenu run={() => csv('Payment reminders ' + to, [['Customer', 'Overdue', 'Outstanding', 'Bills overdue', 'Oldest (days)', 'Last reminder', 'Channel', 'Next follow-up', 'Next level'],
          ...data.rows.map((r: any) => [r.name, r.overdue, r.balance, r.bills, r.oldestDays, ddmmyyyy(r.last?.reminded_on), r.last?.channel || '', ddmmyyyy(r.last?.next_on), r.level])])} />}</div></div>
    <div className="cd no-print"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th className="num">Overdue ₹</th><th className="num">Outstanding ₹</th><th className="num">Oldest</th><th>Last reminder</th><th>Follow up</th></tr></thead><tbody>
      {data?.rows.map((r: any) => <tr key={r.id} className={'click' + (r.id === sel ? ' on' : '')} onClick={() => setSel(r.id)}><td>{r.name}<small>{r.bills} bill{r.bills > 1 ? 's' : ''} overdue</small></td>
        <td className="num">{plain(r.overdue)}</td><td className="num">{plain(r.balance)}</td><td className="num">{r.oldestDays} days</td>
        <td>{r.last ? <>{ddmmyyyy(r.last.reminded_on)}<small>{CH.find(c => c[0] === r.last.channel)?.[1]} · level {r.last.level}</small></> : <span className="muted">None yet</span>}</td>
        <td>{r.followUpDue ? <span className="pill warn">Due · level {r.level}</span> : <span className="pill ok">{ddmmyyyy(r.last?.next_on)}</span>}</td></tr>)}
      {data && !data.rows.length && <tr><td colSpan={6} className="empty">No customer has an overdue bill on {ddmmyyyy(to)}.</td></tr>}</tbody></table></div></div>
    {L && <div className="cd rm-letter"><h2 data-sn="1">{L.levelName} to {L.customer.name}
        <span className="tools"><select className="in" value={level || L.level} onChange={e => setLevel(+e.target.value)} aria-label="Reminder level"><option value={1}>Friendly reminder</option><option value={2}>Second reminder</option><option value={3}>Final reminder</option></select></span></h2>
      <div className="pad">
        <div className="print-only rm-head"><b className="inv-co">{L.company}</b>{L.letterhead?.address && <div>{typeof L.letterhead.address === 'string' ? L.letterhead.address : [L.letterhead.address.line1, L.letterhead.address.line2, L.letterhead.address.city, L.letterhead.address.pin].filter(Boolean).join(', ')}</div>}
          {(L.letterhead?.phone || L.letterhead?.email) && <div>{[L.letterhead.phone, L.letterhead.email].filter(Boolean).join(' · ')}</div>}{L.letterhead?.gstin && <div>GSTIN {L.letterhead.gstin}</div>}
          <p className="rm-to">Date: {ddmmyyyy(L.to)}<br /><br />To,<br /><b>{L.customer.name}</b>{L.customer.address && <><br />{L.customer.address}</>}</p></div>
        <p><b>Subject:</b> {L.subject}</p>
        <pre className="letter">{L.text}</pre>
        <div className="rp-bar no-print"><button className="btn" onClick={copy}>Copy Text</button>
          {mailCfg?.set && L.customer.email && <button className="btn" disabled={busy} onClick={emailNow} title="Sends from Numera through the mail server (ML01) and logs it">{busy ? 'Sending…' : 'Send Email Now'}</button>}
          <a className="btn" href={mail}>Open in Email{L.customer.email ? '' : ' (no address saved)'}</a>
          {wa ? <a className="btn" href={wa} target="_blank" rel="noreferrer" onClick={logWa}>Open in WhatsApp</a> : <span className="muted">No phone saved for WhatsApp</span>}
          {L.customer.phone && <WaButton kind="reminder" id={L.customer.id} body={{ level: level || L.level }} toast={toast} label="Send on WhatsApp Now" />}
          <button className="btn" onClick={() => window.print()}>Print Letter</button></div>
        <div className="tools rp-bar no-print" style={{ marginTop: 12, alignItems: 'flex-end' }}>
          <label className="rp-d"><span>Sent by</span><select className="in" value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}>{CH.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="rp-d"><span>Next follow-up</span><DateInput className="in" value={f.next_on} onChange={e => setF({ ...f, next_on: e.target.value })} /></label>
          <label className="rp-d" style={{ flex: 1 }}><span>Note</span><input className="in" maxLength={500} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} placeholder="Promised to pay by…" /></label>
          <button className="btn p" onClick={mark}>Mark as Reminded</button></div>
        {log && log.length > 0 && <table className="rp no-print" style={{ marginTop: 12 }}><thead><tr><th>Date</th><th>Level</th><th>Sent by</th><th className="num">Amount ₹</th><th>Note</th><th>Follow up</th></tr></thead><tbody>
          {log.map(x => <tr key={x.id}><td>{ddmmyyyy(x.reminded_on)}<small>{x.by}</small></td><td>{x.level}</td><td>{CH.find(c => c[0] === x.channel)?.[1]}</td><td className="num">{plain(x.amount)}</td><td>{x.note}</td><td>{ddmmyyyy(x.next_on)}</td></tr>)}</tbody></table>}
      </div></div>}
  </>;
}

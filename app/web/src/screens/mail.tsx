// ML01 Email Settings and ML02 Sent Mail (SAL-10): the company's own mail server (SMTP) for sending invoices and payment
// reminders from Numera, automatic sending, the invoice email wording, and the log of what was sent or shared.
// WhatsApp uses share links only (the WhatsApp Business API is paid and not approved).
import { useEffect, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { ML01: 'Email Settings', ML02: 'Sent Mail' };
const PRESETS: [string, string, number, string][] = [['Gmail / Google Workspace', 'smtp.gmail.com', 587, 'starttls'], ['Outlook / Microsoft 365', 'smtp.office365.com', 587, 'starttls'],
  ['Zoho Mail (India)', 'smtp.zoho.in', 465, 'tls'], ['Yahoo Mail', 'smtp.mail.yahoo.com', 465, 'tls']];

export function MailScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'ML01';
  return <div>
    <div className="path">Settings › Setup › <b>{TABS[t]}</b></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && c.go(k)}>{n}</button>)}</div></div>
    {t === 'ML01' ? <Settings {...c} /> : <SentLog {...c} />}
  </div>;
}

function Settings({ toast }: Ctx) {
  const { data: s, reload } = useLoad<any>('/api/mail/settings');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [testTo, setTestTo] = useState('');
  useEffect(() => { if (s && !f) setF({ host: s.host || '', port: s.port || 587, security: s.security || 'starttls', username: s.username || '', password: '', from_name: s.from_name || '', from_email: s.from_email || '', reply_to: s.reply_to || '',
    bcc_self: !!s.bcc_self, attach_pdf: s.set ? s.attach_pdf : true, invoice_subject: s.invoice_subject || '', invoice_body: s.invoice_body || '', auto_invoice: !!s.auto_invoice, auto_reminder: !!s.auto_reminder, auto_receipt: !!s.auto_receipt, auto_statement: !!s.auto_statement,
    reminder_every: s.reminder_every || 7, reminder_hour: s.reminder_hour ?? 10 }); }, [s]);
  if (!s || !f) return <div className="cd empty">Loading…</div>;
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); setBusy(true); try { await send('PUT', '/api/mail/settings', f); toast('Email settings saved'); setF({ ...f, password: '' }); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const test = async () => { setMsg(''); setBusy(true); try { const r = await send('POST', '/api/mail/test', { to: testTo || undefined }); toast(`Test message sent to ${r.to_addr}`); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const remove = async () => { try { await send('DELETE', '/api/mail/settings'); toast('Mail server removed'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const preset = (name: string) => { const p = PRESETS.find(x => x[0] === name); if (p) setF({ ...f, host: p[1], port: p[2], security: p[3] }); };
  return <>
    <div className="ph"><div><h1>Email Settings</h1><p>Invoices and payment reminders are sent from your own email account through its mail server (SMTP). Nothing is paid to Numera for this. For Gmail, Outlook and Zoho, make an "app password" in the account's security settings and use it here.</p></div></div>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="4">Mail Server {s.set ? <span className="pill ok">Set up</span> : <span className="pill warn">Not set up</span>}</h2>
        <div className="fg"><label className="fld"><span>Quick fill</span><select className="in" value="" onChange={e => preset(e.target.value)}><option value="">Choose your email service…</option>{PRESETS.map(p => <option key={p[0]}>{p[0]}</option>)}</select></label>
          <label className="fld"><span>Server *</span><input className="in" value={f.host} onChange={e => set('host', e.target.value)} placeholder="smtp.gmail.com" /></label>
          <label className="fld"><span>Port *</span><input className="in num" inputMode="numeric" value={f.port} onChange={e => set('port', e.target.value)} /></label>
          <label className="fld"><span>Security</span><select className="in" value={f.security} onChange={e => set('security', e.target.value)}><option value="starttls">STARTTLS (port 587)</option><option value="tls">SSL/TLS (port 465)</option><option value="none">None (local server only)</option></select></label>
          <label className="fld"><span>User name</span><input className="in" autoComplete="off" value={f.username} onChange={e => set('username', e.target.value)} placeholder="accounts@yourfirm.in" /></label>
          <label className="fld"><span>Password{s.has_password ? ' (kept; type to change)' : ''}</span><input className="in" type="password" autoComplete="new-password" value={f.password} onChange={e => set('password', e.target.value)} placeholder={s.has_password ? '••••••••' : 'App password'} /></label>
          <label className="fld"><span>Send as (name)</span><input className="in" value={f.from_name} onChange={e => set('from_name', e.target.value)} placeholder="Sharma Traders Accounts" /></label>
          <label className="fld"><span>From address *</span><input className="in" value={f.from_email} onChange={e => set('from_email', e.target.value)} /></label>
          <label className="fld"><span>Replies go to</span><input className="in" value={f.reply_to} onChange={e => set('reply_to', e.target.value)} /></label></div>
        <div className="fg"><label className="chkl"><input type="checkbox" checked={f.attach_pdf} onChange={e => set('attach_pdf', e.target.checked)} />Attach the invoice PDF</label>
          <label className="chkl"><input type="checkbox" checked={f.bcc_self} onChange={e => set('bcc_self', e.target.checked)} />Send me a copy of every email</label></div>
      <h2 data-sn="5">Automatic Sending</h2>
        <div className="fg one"><label className="chkl"><input type="checkbox" checked={f.auto_invoice} onChange={e => set('auto_invoice', e.target.checked)} />Email each new sales invoice to the customer as soon as it is saved (only invoices made after this is turned on; customers with an email on their ledger)</label>
          <label className="chkl"><input type="checkbox" checked={f.auto_reminder} onChange={e => set('auto_reminder', e.target.checked)} />Email payment reminders every day to customers with overdue bills whose follow-up date has come (level rises from friendly to final, as on Payment Reminders RM01)</label>
          <label className="chkl"><input type="checkbox" checked={f.auto_receipt} onChange={e => set('auto_receipt', e.target.checked)} />Email each new receipt to the customer with the receipt PDF as soon as it is saved (only receipts made after this is turned on)</label>
          <label className="chkl"><input type="checkbox" checked={f.auto_statement} onChange={e => set('auto_statement', e.target.checked)} />Email a statement of account on the 1st of every month to each customer with a balance (from the start of the year to the end of last month, at the reminder hour)</label></div>
        <div className="fg"><label className="fld"><span>Remind again after (days)</span><input className="in num" inputMode="numeric" value={f.reminder_every} onChange={e => set('reminder_every', e.target.value)} /></label>
          <label className="fld"><span>Send reminders after (hour, IST)</span><select className="in" value={f.reminder_hour} onChange={e => set('reminder_hour', +e.target.value)}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{String(i).padStart(2, '0')}:00</option>)}</select></label></div>
        <p className="note cd-pad">Automatic sends use the rights of the person who turns them on. A send that fails is tried again after 5 minutes, 30 minutes and 2 hours; all of them are on Sent Mail (ML02).</p>
      <h2 data-sn="6">Invoice Email Wording</h2>
        <div className="fg one"><label className="fld"><span>Subject</span><input className="in" maxLength={250} value={f.invoice_subject} onChange={e => set('invoice_subject', e.target.value)} placeholder={s.default_subject} /></label>
          <label className="fld"><span>Message</span><textarea className="in" rows={9} maxLength={5000} value={f.invoice_body} onChange={e => set('invoice_body', e.target.value)} placeholder={s.default_body} /></label></div>
        <p className="note cd-pad ph-list">Leave blank for the standard wording. Words in braces are filled in: {Object.entries(s.placeholders).map(([k, v]) => <span key={k}><code>{'{' + k + '}'}</code> {String(v).toLowerCase()}; </span>)}</p>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="r"></span>{s.set && <button className="btn" onClick={remove}>Remove Server</button>}<button className="btn p" disabled={busy} onClick={save}>Save Settings</button></div></div>
    </div>
    <div className="col"><div className="cd"><h2 data-sn="7">Send a Test</h2><div className="fg one"><label className="fld"><span>Send to</span><input className="in" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder={s.from_email || 'you@example.com'} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" disabled={!s.set || busy} onClick={test}>Send Test Email</button></div>
      {!s.set && <p className="note cd-pad">Save the settings first.</p>}</div>
      <div className="cd"><h2 data-sn="8">WhatsApp</h2><p className="note cd-pad">Invoices and reminders go on WhatsApp through a share link: WhatsApp opens with the message ready and you press send. Automatic WhatsApp needs the paid WhatsApp Business API, which is not set up.</p></div></div></div>
  </>;
}

const KIND: Record<string, string> = { invoice: 'Invoice', reminder: 'Reminder', test: 'Test' };
function SentLog({ go, toast }: Ctx) {
  const [status, setStatus] = useState(''); const [kind, setKind] = useState('');
  const { data, reload } = useLoad<any>(`/api/mail/log?status=${status}&kind=${kind}`);
  const retry = async (id: string) => { try { await send('POST', `/api/mail/log/${id}/retry`, {}); toast('Sent'); } catch (e: any) { toast(e.message); } reload(); };
  return <>
    <div className="ph"><div><h1>Sent Mail</h1><p>{data ? `Last 30 days: ${data.totals.sent} emails sent (${data.totals.auto} automatic), ${data.totals.failed} failed, ${data.totals.shared} WhatsApp shares` : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Status</span><select className="in" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option><option value="sent">Sent</option><option value="failed">Failed</option><option value="shared">WhatsApp shared</option></select></label>
        <label className="rp-d"><span>What</span><select className="in" value={kind} onChange={e => setKind(e.target.value)}><option value="">All</option><option value="invoice">Invoices</option><option value="reminder">Reminders</option><option value="test">Tests</option></select></label></div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>When</th><th>What</th><th>Customer</th><th>To</th><th>Subject</th><th>Status</th><th></th></tr></thead><tbody>
      {data?.rows.map((r: any) => <tr key={r.id} className={r.voucher_id ? 'click' : ''} onClick={() => r.voucher_id && openInvoicePrint(r.voucher_id, go)}>
        <td>{r.sent || r.created}<small>{r.auto ? 'Automatic' : r.by}</small></td><td>{KIND[r.kind]}{r.level ? ` · level ${r.level}` : ''}<small>{r.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}{r.number ? ' · ' + r.number : ''}</small></td>
        <td>{r.party || ''}</td><td>{r.to_addr}{r.cc && <small>Copy {r.cc}</small>}</td><td>{r.subject}</td>
        <td><span className={'pill ' + (r.status === 'failed' ? 'bad' : r.status === 'queued' ? 'warn' : r.status === 'shared' ? 'info' : 'ok')}>{r.status === 'failed' ? 'Failed' : r.status === 'queued' ? 'Sending' : r.status === 'shared' ? 'Shared' : 'Sent'}</span>
          {r.error && <small>{r.error}</small>}{r.next_try && <small>Next try {r.next_try}</small>}</td>
        <td>{r.status === 'failed' && r.channel === 'email' && (r.to_addr || r.voucher_id) && <button className="btn" onClick={e => { e.stopPropagation(); retry(r.id); }}>Send Again</button>}</td></tr>)}
      {data && !data.rows.length && <tr><td colSpan={7} className="empty">Nothing sent yet. Email an invoice from its print screen (IP01), or a reminder from Payment Reminders (RM01).</td></tr>}</tbody></table></div></div>
  </>;
}

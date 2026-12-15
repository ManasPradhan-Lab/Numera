// FLW-08 / FLW-09: one panel to send a document to the party: email from Numera (PDF attached, logged in ML02), the
// email app, or a WhatsApp message (wa.me link, logged; or sent through the WhatsApp module when it is on).
import { useEffect, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { WaButton } from '../lib/wa';

export const waLink = (phone: string, text: string) => phone ? `https://wa.me/${String(phone).replace(/\D/g, '').replace(/^(?!91)(\d{10})$/, '91$1')}?text=${encodeURIComponent(text)}` : '';

type Props = { title: string; url: string; query?: string; extra?: Record<string, unknown>; kind: 'statement' | 'receipt'; share: { voucher_id?: string; ledger_id?: string };
  toast: (m: string) => void; onClose: () => void; sn?: string };

export function SendPanel({ title, url, query = '', extra = {}, kind, share, toast, onClose, sn = '9' }: Props) {
  const { data: p, reload } = useLoad<any>(url + (query ? '?' + query : ''));
  const [f, setF] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  useEffect(() => { if (p) setF({ to: p.to || '', cc: '', subject: p.subject, body: p.body }); }, [p]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  const go = async () => { setBusy(true); setMsg(''); try { await send('POST', url, { ...f, ...extra }); toast(`${title} emailed to ${f.to}`); reload(); onClose(); } catch (e: any) { setMsg(e.message); reload(); } finally { setBusy(false); } };
  const logWa = () => { send('POST', '/api/mail/share', { kind, ...share, to: p?.phone, subject: f?.subject }).then(() => reload()).catch(() => {}); };
  const wa = p && f ? waLink(p.phone, f.body) : '';
  return <div className="cd no-print mail-panel"><h2 data-sn="3" data-sn={sn}>{title}</h2>
    {!p || !f ? <p className="note cd-pad">Loading…</p> : <>
      {!p.configured && <p className="note cd-pad">The mail server is not set up yet, so Numera cannot send the email itself. The owner sets it once in Settings › Setup › Email Settings (ML01). Until then use Email App or WhatsApp.</p>}
      <div className="fg"><label className="fld"><span>To</span><input className="in" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} placeholder="party@example.com" autoFocus /></label>
        <label className="fld"><span>Copy to</span><input className="in" value={f.cc} onChange={e => setF({ ...f, cc: e.target.value })} /></label></div>
      <div className="fg one"><label className="fld"><span>Subject</span><input className="in" value={f.subject} maxLength={250} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
        <label className="fld"><span>Message (the PDF is attached to the email)</span><textarea className="in" rows={7} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      {p.log?.length > 0 && <table className="rp"><thead><tr><th>Sent</th><th>By</th><th>To</th><th>Status</th></tr></thead><tbody>{p.log.map((x: any) => <tr key={x.id}><td>{x.at}</td><td>{x.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}<small>{x.by}</small></td><td>{x.to_addr}</td><td><span className={'pill ' + (x.status === 'failed' ? 'bad' : 'ok')}>{x.status === 'failed' ? 'Failed' : x.status === 'shared' ? 'Shared' : 'Sent'}</span>{x.error && <small>{x.error}</small>}</td></tr>)}</tbody></table>}
      <div className="foot esc"><span className="r"></span><button className="btn" onClick={onClose}>Close</button>
        <a className="btn" href={`mailto:${f.to}?subject=${encodeURIComponent(f.subject)}&body=${encodeURIComponent(f.body)}`}>Email App</a>
        {wa ? <a className="btn" href={wa} target="_blank" rel="noreferrer" onClick={logWa}>Open in WhatsApp</a> : <span className="muted">No phone saved for WhatsApp</span>}
        {kind === 'receipt' && share.voucher_id && p.phone && <WaButton kind="receipt" id={share.voucher_id} toast={toast} label="Send on WhatsApp Now" onDone={() => reload()} />}
        <button className="btn p" disabled={busy || !f.to || !p.configured} onClick={go}>{busy ? 'Sending…' : 'Send Email'}</button></div></>}
  </div>;
}

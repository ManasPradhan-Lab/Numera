// DOC-01..02 Documents: DOC1 Document Vault (contracts, licences, certificates with versions, expiry and reminders),
// DOC2 Document Approvals (routes of named people who sign off in turn; each sign-off is tied to the exact file).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { DOC1: 'Document Vault', DOC2: 'Document Approvals' };
const CAT: Record<string, string> = { contract: 'Contract', agreement: 'Agreement', licence: 'Licence', certificate: 'Certificate', registration: 'Registration', insurance: 'Insurance policy', policy: 'Company policy', statutory: 'Statutory record', other: 'Other' };
const STATE: Record<string, [string, string]> = { expired: ['Expired', 'bad'], expiring: ['Renew soon', 'warn'], valid: ['Valid', 'ok'], no_expiry: ['No expiry', 'mute'], archived: ['Archived', 'mute'],
  pending: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], recalled: ['Recalled', 'mute'], superseded: ['Superseded', 'mute'] };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const asData = (f: File) => new Promise<string>((ok, bad) => { if (f.size > 10 * 1024 * 1024) { bad(new Error('The file is larger than 10 MB')); return; } const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('The file could not be read')); r.readAsDataURL(f); });
const kb = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const left = (d: any) => d.days_left == null ? '' : d.days_left < 0 ? `${-d.days_left} days ago` : d.days_left === 0 ? 'today' : `in ${d.days_left} days`;
const fileUrl = (id: string, v: number) => `/api/documents/${id}/versions/${v}/file`;
const stampTxt = (s: string | null) => s ? new Date(s).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\//g, '-').replace(',', '') : '';

export function DocumentScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'DOC1';
  return <div>
    <div className="path">Finance › Documents › <b>{TABS[t]}</b></div>
    {t === 'DOC1' ? <Vault {...c} /> : <Approvals {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/documents/summary/all'); if (!s) return null;
  return <section className="kp">{[['Documents', s.documents], ['Expired', s.expired], ['To Renew Soon', s.expiring], ['Waiting for Your Sign-off', s.my_turn]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}
function FilePick({ onFile }: { onFile: (f: { file: string; name: string } | null, e?: string) => void }) {
  return <input className="in" type="file" aria-label="File" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx" onChange={async e => { const f = e.target.files?.[0]; if (!f) return onFile(null); try { onFile({ file: await asData(f), name: f.name }); } catch (x: any) { onFile(null, x.message); } }} />;
}

// ---------- DOC1 ----------
function Vault({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [cat, setCat] = useState('');
  const { data: list, reload } = useLoad<any[]>(`/api/documents?q=${encodeURIComponent(q)}&state=${st}&category=${cat}`); const { data: users } = useLoad<any[]>('/api/documents/users');
  const [f, setF] = useState<any>(null); const [selId, setSelId] = useState<string | null>(null); const { data: sel, reload: reloadSel } = useLoad<any>(selId ? '/api/documents/' + selId : null);
  const [x, setX] = useState<any>({}); const [msg, setMsg] = useState(''); const [mode, setMode] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string, close = false) => { setMsg(''); try { const r = await fn(); toast(m(r)); setMode(''); if (close) { setF(null); setSelId(null); } reload(); reloadSel(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Documents', [['Number', 'Title', 'Category', 'Party', 'Reference', 'Issued', 'Expires', 'State', 'Version', 'Renewal Owner', 'Tags'], ...list.map(d => [d.number, d.title, CAT[d.category], d.party, d.ref_no, d.issued_on, d.expires_on, STATE[d.state]?.[0], d.version, d.renewal_owner, (d.tags || []).join(' ')])]);
  const open = (d: any) => { setMsg(''); setF(null); setMode(''); setSelId(d.id); setX({ approvers: [''], purpose: '', reason: '' }); };
  return <>
    <div className="ph"><div><h1>Document Vault</h1><p>Contracts, licences, certificates, registrations and policies in one place, with every version kept. A document turns to Renew Soon inside its reminder window and shows on Alerts until a renewed copy is added.</p></div>
      <div className="tools rp-bar"><input className="in" aria-label="Search" placeholder="Title, party, reference or tag" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{Object.entries(CAT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <select className="in" aria-label="State" value={st} onChange={e => setSt(e.target.value)}><option value="">Current</option>{['expired', 'expiring', 'valid', 'no_expiry', 'archived'].map(k => <option key={k} value={k}>{STATE[k][0]}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setSelId(null); setF({ title: '', category: 'contract', party: '', ref_no: '', issued_on: '', expires_on: '', remind_days: 30, renewal_owner: '', tags: '', confidential: false, note: '', file: null }); }}>New Document</button></div></div>
    <Tabs t="DOC1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Category</th><th>Party</th><th>Expires</th><th>Version</th><th>State</th></tr></thead>
      <tbody>{list?.length ? list.map(d => <tr key={d.id} className="click" onClick={() => open(d)}><td><span className="mono">{d.number}</span> {d.title}{d.confidential ? <small>Confidential</small> : d.tags?.length ? <small>{d.tags.join(', ')}</small> : null}</td><td>{CAT[d.category]}</td>
        <td>{d.party ?? ''}{d.ref_no ? <small className="mono">{d.ref_no}</small> : null}</td><td>{d.expires_on ? ddmmyyyy(d.expires_on) : ''}{d.days_left != null ? <small className={d.days_left < 0 ? 'neg-t' : ''}>{left(d)}</small> : null}</td>
        <td>v{d.version}{d.approval ? <small>{d.approval.number} {STATE[d.approval.status]?.[0].toLowerCase()}</small> : null}</td><td><Pill s={d.state} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? (q || st || cat ? 'Nothing matches.' : 'No documents yet. Add one with New Document.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.title}</h2>
        <p className="note">{CAT[sel.category]}{sel.party ? ` with ${sel.party}` : ''}{sel.ref_no ? `, ref. ${sel.ref_no}` : ''}. {sel.issued_on ? `Issued ${ddmmyyyy(sel.issued_on)}. ` : ''}{sel.expires_on ? `Expires ${ddmmyyyy(sel.expires_on)} (${left(sel)}), reminder ${sel.remind_days} days before.` : 'No expiry.'}{sel.renewal_owner ? ` Renewal by ${sel.renewal_owner}.` : ''}{sel.confidential ? ' Confidential: owners, accountants and the uploader only.' : ''}</p>
        {sel.note && <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{sel.note}</p>}
        <div className="tw"><table className="rp"><thead><tr><th>Version</th><th>File</th><th>Uploaded</th><th>Fingerprint</th></tr></thead><tbody>{sel.versions.map((v: any) => <tr key={v.version}><td>v{v.version}</td>
          <td className="wr"><a href={fileUrl(sel.id, v.version)} target="_blank" rel="noreferrer">{v.file_name}</a><small>{kb(v.size)}{v.note ? ` · ${v.note}` : ''}</small></td><td>{v.uploaded_at ? `${ddmmyyyy(v.uploaded_at.slice(0, 10))} ${v.uploaded_at.slice(11)}` : ''}<small>{v.uploaded_by ?? ''}</small></td><td className="mono">{v.sha256.slice(0, 12)}…</td></tr>)}</tbody></table></div>
        {sel.approvals.length ? <><h2 data-sn="2">Approvals</h2><div className="tw"><table className="rp"><thead><tr><th>Approval</th><th>Route</th><th>State</th></tr></thead><tbody>{sel.approvals.map((a: any) => <tr key={a.id}><td className="mono">{a.number}<small>v{a.version}</small></td>
          <td className="wr">{a.steps.map((s: any) => `${s.name}${s.decision ? ` (${s.decision}${s.at ? ' ' + stampTxt(s.at) : ''})` : ''}`).join(' → ')}</td><td><Pill s={a.status} /></td></tr>)}</tbody></table></div></> : null}
        {mode === 'version' && <div className="fg"><label className="fld wide"><span>New File</span><FilePick onFile={(v, e) => { setX({ ...x, file: v }); if (e) setMsg(e); }} /></label>
          <label className="fld"><span>Issued On</span><DateInput className="in" value={x.issued_on ?? sel.issued_on ?? ''} onChange={e => setX({ ...x, issued_on: e.target.value })} /></label>
          <label className="fld"><span>Expires On</span><DateInput className="in" value={x.expires_on ?? sel.expires_on ?? ''} onChange={e => setX({ ...x, expires_on: e.target.value })} /></label>
          <label className="fld wide"><span>What Changed</span><input className="in" value={x.note ?? ''} onChange={e => setX({ ...x, note: e.target.value })} /></label></div>}
        {mode === 'approve' && <><div className="fg">{x.approvers.map((u: string, i: number) => <label key={i} className="fld"><span>Approver {i + 1}</span><select className="in" value={u} onChange={e => setX({ ...x, approvers: x.approvers.map((y: string, j: number) => j === i ? e.target.value : y) })}><option value="">Choose…</option>{(users ?? []).map(z => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>)}
          <label className="fld wide"><span>Purpose</span><input className="in" value={x.purpose} onChange={e => setX({ ...x, purpose: e.target.value })} /></label></div>
          <p className="note">They sign off in this order. A new version of the file stops the approval.</p></>}
        {mode === 'archive' && <div className="fg"><label className="fld wide"><span>Reason (to archive)</span><input className="in" autoFocus value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.state === 'archived' ? <button className="btn" onClick={() => run(() => send('POST', `/api/documents/${sel.id}/archive`, { restore: true }), () => 'Restored')}>Restore</button> : <>
          {mode !== 'version' && <button className="btn" onClick={() => { setMsg(''); setMode('version'); setX({ ...x, file: null, note: '' }); }}>New Version</button>}
          {mode !== 'approve' && sel.approval?.status !== 'pending' && <button className="btn" onClick={() => { setMsg(''); setMode('approve'); }}>Send for Approval</button>}
          {mode === 'approve' && <button className="btn" onClick={() => setX({ ...x, approvers: [...x.approvers, ''] })}>Add Approver</button>}
          {mode !== 'archive' && <button className="btn" onClick={() => { setMsg(''); setMode('archive'); }}>Archive</button>}
          <button className="btn" onClick={() => { setSelId(null); setF({ ...sel, tags: (sel.tags || []).join(', '), issued_on: sel.issued_on ?? '', expires_on: sel.expires_on ?? '', party: sel.party ?? '', ref_no: sel.ref_no ?? '', renewal_owner: sel.renewal_owner ?? '', note: sel.note ?? '' }); }}>Edit Details</button></>}
          <span className="r"></span><button className="btn" onClick={() => { setSelId(null); setMode(''); }}>Close</button>
          {mode === 'version' && <button className="btn p" onClick={() => x.file ? run(() => send('POST', `/api/documents/${sel.id}/versions`, { ...x.file, issued_on: x.issued_on ?? sel.issued_on, expires_on: x.expires_on ?? sel.expires_on, note: x.note }), r => `Version ${r.version} saved${r.superseded.length ? `; ${r.superseded.join(', ')} stopped` : ''}`) : setMsg('Choose the file')}>Save Version</button>}
          {mode === 'approve' && <button className="btn p" onClick={() => run(() => send('POST', `/api/documents/${sel.id}/approvals`, { approvers: x.approvers.filter(Boolean), purpose: x.purpose }), r => `${r.number} sent to ${r.next}`)}>Send</button>}
          {mode === 'archive' && <button className="btn p" onClick={() => run(() => send('POST', `/api/documents/${sel.id}/archive`, { reason: x.reason }), () => `${sel.number} archived`, true)}>Archive</button>}
          {!mode && <a className="btn p" href={fileUrl(sel.id, sel.version)} target="_blank" rel="noreferrer">Open File</a>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? `Edit ${f.number}` : 'New Document'}</h2><div className="fg">
        <label className="fld wide"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Category</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Party or Issued By</span><input className="in" value={f.party} onChange={e => setF({ ...f, party: e.target.value })} /></label>
        <label className="fld"><span>Reference No.</span><input className="in" value={f.ref_no} onChange={e => setF({ ...f, ref_no: e.target.value })} /></label>
        <label className="fld"><span>Issued On</span><DateInput className="in" value={f.issued_on} onChange={e => setF({ ...f, issued_on: e.target.value })} /></label>
        <label className="fld"><span>Expires On</span><DateInput className="in" value={f.expires_on} onChange={e => setF({ ...f, expires_on: e.target.value })} /></label>
        <label className="fld"><span>Remind Days Before</span><input className="in" value={f.remind_days} onChange={e => setF({ ...f, remind_days: e.target.value })} /></label>
        <label className="fld"><span>Renewal Owner</span><input className="in" value={f.renewal_owner} onChange={e => setF({ ...f, renewal_owner: e.target.value })} /></label>
        <label className="fld"><span>Confidential</span><select className="in" value={f.confidential ? 'y' : 'n'} onChange={e => setF({ ...f, confidential: e.target.value === 'y' })}><option value="n">No</option><option value="y">Yes: owners and accountants only</option></select></label>
        <label className="fld wide"><span>Tags (comma between)</span><input className="in" value={f.tags} onChange={e => setF({ ...f, tags: e.target.value })} /></label>
        {!f.id && <label className="fld wide"><span>File (PDF, image, Word or Excel; up to 10 MB)</span><FilePick onFile={(v, e) => { setF({ ...f, file: v }); if (e) setMsg(e); }} /></label>}
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          <button className="btn p" onClick={() => f.id ? run(() => send('PUT', `/api/documents/${f.id}`, f), () => `${f.number} saved`, true) : f.file ? run(() => send('POST', '/api/documents', { ...f, ...f.file }), r => `${r.number} added`, true) : setMsg('Choose the file')}>Save Document</button></div></div></div>}
    </div></>;
}

// ---------- DOC2 ----------
function Approvals({ go, toast }: Ctx) {
  const [mine, setMine] = useState(true); const { data: list, reload } = useLoad<any[]>('/api/documents/approvals/list' + (mine ? '?mine=1' : ''));
  const [sel, setSel] = useState<any>(null); const [note, setNote] = useState(''); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Document Approvals', [['Approval', 'Document', 'Version', 'Purpose', 'Requested By', 'Requested', 'Route', 'State', 'Done'], ...list.map(a => [a.number, `${a.doc_number} ${a.title}`, a.version, a.purpose, a.requested_by, a.requested_at, a.steps.map((s: any) => `${s.name}${s.decision ? ' ' + s.decision : ''}`).join(' > '), STATE[a.status]?.[0], a.done_at])]);
  return <>
    <div className="ph"><div><h1>Document Approvals</h1><p>Documents sent for sign-off. Each person on the route approves in turn; the approval records the exact file approved by its fingerprint, so a later version needs a fresh approval.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Show" value={mine ? 'mine' : 'all'} onChange={e => { setMine(e.target.value === 'mine'); setSel(null); }}><option value="mine">Waiting for me</option><option value="all">All approvals</option></select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => go('DOC1')}>Document Vault</button></div></div>
    <Tabs t="DOC2" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Approval</th><th>Document</th><th>Requested</th><th>Waiting On</th><th>State</th></tr></thead>
      <tbody>{list?.length ? list.map(a => <tr key={a.id} className="click" onClick={() => { setMsg(''); setNote(''); setSel(a); }}><td className="mono">{a.number}</td><td>{a.doc_number} {a.title}<small>v{a.version}{a.purpose ? ` · ${a.purpose}` : ''}</small></td>
        <td>{a.requested_by}<small>{a.requested_at ? `${ddmmyyyy(a.requested_at.slice(0, 10))} ${a.requested_at.slice(11)}` : ''}</small></td><td>{a.waiting_on ?? ''}{a.my_turn ? <small className="neg-t">your turn</small> : null}</td><td><Pill s={a.status} /></td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? (mine ? 'Nothing is waiting for you.' : 'No approvals yet. Send one from the Document Vault.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="4">{sel.number} · {sel.title}</h2>
        <p className="note">{sel.doc_number}, version {sel.version}. Sent by {sel.requested_by}{sel.purpose ? ` for: ${sel.purpose}` : ''}.</p>
        <div className="tw"><table className="rp"><thead><tr><th>#</th><th>Approver</th><th>Decision</th><th>Note</th></tr></thead><tbody>{sel.steps.map((s: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{s.name}</td>
          <td>{s.decision ? <><Pill s={s.decision} /><small>{stampTxt(s.at)}</small></> : sel.status === 'pending' && i === sel.step ? 'Waiting' : ''}</td><td className="wr">{s.note ?? ''}</td></tr>)}</tbody></table></div>
        {sel.my_turn && <div className="fg"><label className="fld wide"><span>Note (needed to reject)</span><input className="in" autoFocus value={note} onChange={e => setNote(e.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot"><a className="btn" href={`/api/documents/${sel.document_id}/versions/${sel.version}/file`} target="_blank" rel="noreferrer">Open File</a>
          {sel.status === 'pending' && !sel.my_turn && <button className="btn" onClick={() => run(() => send('POST', `/api/documents/approvals/${sel.id}/recall`), () => `${sel.number} recalled`)}>Recall</button>}
          {sel.my_turn && <button className="btn" onClick={() => run(() => send('POST', `/api/documents/approvals/${sel.id}/decide`, { decision: 'reject', note }), () => `${sel.number} rejected`)}>Reject</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.my_turn && <button className="btn p" onClick={() => run(() => send('POST', `/api/documents/approvals/${sel.id}/decide`, { decision: 'approve', note }), r => r.status === 'approved' ? `${sel.number} approved` : `Approved; now with ${r.next}`)}>Approve</button>}</div></div></div>}
    </div></>;
}

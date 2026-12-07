// Vendors menu (vendor management, VMS-xx). Onboarding: VON1 Supplier Applications (checks, step approvals), VRL1 Registration
// Links and Settings. Public pages: SupplierRegister at #/supplier-register/<token>, SupplierApplication at #/supplier-application/<token>.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { VON1: ['Supplier Applications', 'Supplier Onboarding'], VRL1: ['Registration Links and Settings', 'Supplier Onboarding'] };
const GROUP_TABS: Record<string, string[]> = { 'Supplier Onboarding': ['VON1', 'VRL1'] };
const STATE: Record<string, [string, string]> = { submitted: ['Waiting', 'warn'], returned: ['Sent back', 'mute'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'] };
const DOCS: Record<string, string> = { gst: 'GST certificate', pan: 'PAN card', cheque: 'Cancelled cheque', msme: 'Udyam certificate', iso: 'ISO / quality', other: 'Other' };
const MSME: Record<string, string> = { micro: 'Micro', small: 'Small', medium: 'Medium' };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const linkFor = (path: string) => `${location.origin}${location.pathname}${path}`;
const pget = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const psend = async (method: string, url: string, body: any) => { const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('Could not read the file')); r.readAsDataURL(f); });

export function VmsScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'VON1'; const [name, grp] = TABS[t];
  return <div>
    <div className="path">Vendors › {grp} › <b>{name}</b></div>
    {t === 'VON1' && <Applications {...c} />}{t === 'VRL1' && <Links {...c} />}
  </div>;
}
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => { const g = TABS[t][1];
  return <div className="cd"><div className="tabs">{GROUP_TABS[g].map(k => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{TABS[k][0]}</button>)}</div></div>; };
function Summary() {
  const { data: s } = useLoad<any>('/api/vms/onboarding-summary'); if (!s) return null;
  return <section className="kp">{[['Waiting for Approval', s.waiting], ['Sent Back to Supplier', s.returned], ['Approved in 30 Days', s.approved_30], ['Average Days to Approve', s.avg_days], ['Open Registration Link', s.open_link ? `till ${ddmmyyyy(s.open_link)}` : 'none']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- VON1 ----------
function Applications({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/vms/applications');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState(''); const [q, setQ] = useState(''); const [show, setShow] = useState('open');
  const open = async (id: string) => { setMsg(''); try { const a = await send('GET', `/api/vms/applications/${id}`); setSel(a); setF({ credit_days: a.msme_type && a.msme_type !== 'medium' ? '45' : '', make_login: true, override: false, note: '', reason: '' }); } catch (e: any) { toast(e.message); } };
  const act = async (what: 'approve' | 'return' | 'reject') => { setMsg(''); try { const r = await send('POST', `/api/vms/applications/${sel.id}/${what}`, what === 'approve' ? f : { reason: f.reason });
    toast(what === 'approve' ? (r.status === 'approved' ? `${sel.firm} is now a supplier${r.login?.id ? ' with a portal login' : ''}` : `Passed to ${r.next}`) : what === 'return' ? 'Sent back to the supplier' : 'Application rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (list ?? []).filter(a => (show === 'all' || (show === 'open' ? ['submitted', 'returned'].includes(a.status) : a.status === show)) && (!q || `${a.number} ${a.firm} ${a.gstin ?? ''} ${a.phone}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => list && csv('Supplier Applications', [['Number', 'Date', 'Firm', 'Mobile', 'GSTIN', 'MSME', 'Categories', 'Status', 'Stage', 'Flags'], ...list.map(a => [a.number, a.date, a.firm, a.phone, a.gstin ?? '', a.msme_type ?? '', a.categories.join('; '), STATE[a.status][0], a.stage ?? '', a.flags])]);
  const bad = sel ? sel.checks.filter((x: any) => !x.ok && !['docs', 'coc'].includes(x.key) && !(x.key === 'gstin' && !sel.gstin) && !(x.key === 'pan' && !sel.pan)) : [];
  return <>
    <Head title="Supplier Applications" text="Suppliers register through your link: firm, GSTIN, PAN, Udyam, bank, what they supply and documents, and accept your code of conduct. Numera checks the GSTIN check character, the PAN inside it, the Udyam number, the bank details and duplicates. Each approval step is taken by a different person; the last one makes the supplier, its documents and its portal login."
      tools={<><input className="in" placeholder="Find firm, GSTIN, mobile" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="open">Open</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></select>
        <button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={() => go('VRL1')}>Registration Links</button></>} />
    <Tabs t="VON1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Application</th><th>Firm</th><th>GSTIN</th><th>Supplies</th><th>Checks</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(a => <tr key={a.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(a.id)} onClick={() => open(a.id)}><td className="mono">{a.number}<small>{ddmmyyyy(a.date)}{a.source === 'invite' ? ' · invited' : ''}</small></td>
        <td>{a.firm}<small>{a.person ?? ''} {a.phone}</small></td><td className="mono">{a.gstin ?? <small>unregistered</small>}{a.msme_type ? <small>{MSME[a.msme_type]} enterprise</small> : null}</td><td className="wr">{a.categories.join(', ')}</td>
        <td>{a.status === 'submitted' ? (a.flags ? <span className="pill bad">{a.flags} to see</span> : <span className="pill ok">Clear</span>) : ''}<small>{a.docs} documents</small></td><td><Pill s={a.status} />{a.stage ? <small>{a.stage}</small> : a.reason ? <small>{a.reason}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? (list.length ? 'Nothing here. Change the filter.' : 'No applications yet. Make a registration link and share it.') : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.firm}</h2>
        <div className="tw"><table className="rp"><tbody>
          <tr><td>Contact</td><td>{[sel.person, sel.phone, sel.email].filter(Boolean).join(' · ')}</td></tr>
          <tr><td>Address</td><td className="wr">{[sel.address, sel.city, sel.pin].filter(Boolean).join(', ')}</td></tr>
          <tr><td>GSTIN · PAN</td><td className="mono">{sel.gstin ?? 'none'} · {sel.pan ?? 'none'}</td></tr>
          <tr><td>MSME</td><td className="mono">{sel.udyam_no ? `${sel.udyam_no} · ${MSME[sel.msme_type] ?? ''}` : 'not registered'}</td></tr>
          <tr><td>Bank</td><td>{sel.bank ? `${sel.bank.holder ?? ''} · ${sel.bank.acno ?? ''} · ${sel.bank.ifsc ?? ''} ${sel.bank.bank ?? ''}` : 'not given'}</td></tr>
          <tr><td>Supplies</td><td className="wr">{sel.categories.join(', ')}{sel.products ? ` · ${sel.products}` : ''}</td></tr>
          <tr><td>Business</td><td className="wr">{[sel.turnover ? `Turnover ₹${amt(sel.turnover)}` : '', sel.years != null ? `${sel.years} years` : '', sel.capacity, sel.certifications, sel.client_refs ? `Clients: ${sel.client_refs}` : ''].filter(Boolean).join(' · ') || 'not given'}</td></tr>
          <tr><td>Documents</td><td>{sel.docs.length ? sel.docs.map((d: any) => <a key={d.id} className="btn" href={`/api/vms/applications/${sel.id}/doc/${d.id}`} target="_blank" rel="noreferrer">{DOCS[d.kind] ?? d.kind}</a>) : 'none'}</td></tr></tbody></table></div>
        <h2 data-sn="2">Checks</h2><div className="tw"><table className="rp"><tbody>{sel.checks.map((x: any) => <tr key={x.key}><td>{x.ok ? <span className="pill ok">OK</span> : <span className="pill bad">See</span>}</td><td className="wr">{x.text}</td></tr>)}</tbody></table></div>
        <h2 data-sn="3">Approval Steps</h2><div className="tw"><table className="rp"><tbody>{sel.steps.map((s: any) => <tr key={s.key}><td>{s.done ? <span className="pill ok">Done</span> : <span className="pill mute">Waiting</span>}</td><td>{s.name}</td><td>{s.by ?? ''}</td></tr>)}
          {sel.history.filter((h: any) => h.act !== 'approve').map((h: any, i: number) => <tr key={i}><td><small>{ddmmyyyy(h.at.slice(0, 10))}</small></td><td>{{ return: 'Sent back', resubmit: 'Corrected by supplier', reject: 'Rejected' }[h.act as string] ?? h.act}</td><td className="wr">{h.by}{h.note ? `: ${h.note}` : ''}</td></tr>)}</tbody></table></div>
        {sel.status === 'submitted' ? <><div className="fg">
          {sel.last_step && <><label className="fld"><span>Credit Days</span><input className="in num" value={f.credit_days} onChange={e => setF({ ...f, credit_days: e.target.value })} /></label>
            <label className="fld chkl"><input type="checkbox" checked={f.make_login} onChange={e => setF({ ...f, make_login: e.target.checked })} /> <span>Make a portal login for {sel.email}</span></label></>}
          {bad.length > 0 && <><label className="fld chkl"><input type="checkbox" checked={f.override} onChange={e => setF({ ...f, override: e.target.checked })} /> <span>Approve despite the checks</span></label>
            <label className="fld wide"><span>Why</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></>}
          <label className="fld wide"><span>What to Correct / Why Rejected</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label></div>
          {!sel.can_approve && <p className="note">{sel.why_not}</p>}<Err msg={msg} />
          <div className="foot"><button className="btn" onClick={() => act('reject')}>Reject</button><button className="btn" onClick={() => act('return')}>Send Back</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
            <button className="btn p" disabled={!sel.can_approve} onClick={() => act('approve')}>{sel.last_step ? 'Approve as Supplier' : `Approve ${sel.next}`}</button></div></>
          : <><p className="note"><Pill s={sel.status} />{sel.reason ? ` ${sel.reason}` : ''}</p>{sel.status === 'returned' && <Err msg={msg} />}
            <div className="foot">{sel.status === 'returned' && <button className="btn" onClick={() => act('reject')}>Reject</button>}{sel.ledger_id && <button className="btn" onClick={() => go('VE01')}>Open Vendors</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div></>}
      </div></div>}
    </div></>;
}

// ---------- VRL1 ----------
function Links({ go, toast }: Ctx) {
  const { data: links, reload } = useLoad<any[]>('/api/vms/reg-links'); const { data: s, reload: res } = useLoad<any>('/api/vms/settings');
  const [made, setMade] = useState<any>(null); const [inv, setInv] = useState({ firm: '', email: '' }); const [msg, setMsg] = useState(''); const [st, setSt] = useState<any>(null);
  useEffect(() => { if (s) setSt({ steps: String(s.steps), categories: s.categories.join('\n'), coc_text: s.coc_text }); }, [s]);
  const mk = async (kind: 'open' | 'invite') => { setMsg(''); try { const r = await send('POST', '/api/vms/reg-links', kind === 'open' ? { kind } : { kind, ...inv }); setMade({ ...r, kind, firm: inv.firm }); if (kind === 'invite') setInv({ firm: '', email: '' }); reload(); } catch (e: any) { setMsg(e.message); } };
  const revoke = async (id: string) => { try { await send('POST', `/api/vms/reg-links/${id}/revoke`, {}); toast('Link withdrawn'); if (made?.id === id) setMade(null); reload(); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { await send('PUT', '/api/vms/settings', { steps: +st.steps, categories: st.categories.split('\n').map((x: string) => x.trim()).filter(Boolean), coc_text: st.coc_text }); toast('Onboarding settings saved'); res(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Registration Links and Settings" text="One open link for your website or WhatsApp (any supplier can apply), or a personal invite for a supplier you already deal with (used once). Settings: how many approval steps, the categories suppliers choose from, and your code of conduct."
      tools={<><button className="btn" onClick={() => go('VON1')}>Applications</button><button className="btn p" onClick={() => mk('open')}>New Open Link</button></>} />
    <Tabs t="VRL1" go={go} />
    {made && <div className="cd"><h2 data-sn="1">{made.kind === 'open' ? 'Share This Registration Link' : `Send This Invite to ${made.firm}`}</h2><p className="note">Works till {ddmmyyyy(made.expires)}.{made.kind === 'open' ? ' A new open link stops the old one.' : ' It can be used once.'}</p>
      <div className="tw"><table className="rp"><tbody><tr><td className="mono"><small>{linkFor(made.path)}</small></td><td><button className="btn" onClick={() => navigator.clipboard?.writeText(linkFor(made.path)).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button><button className="btn" onClick={() => setMade(null)}>Hide</button></td></tr></tbody></table></div></div>}
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="2">Invite a Supplier</h2><div className="fg"><label className="fld"><span>Firm</span><input className="in" value={inv.firm} onChange={e => setInv({ ...inv, firm: e.target.value })} /></label>
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={inv.email} onChange={e => setInv({ ...inv, email: e.target.value })} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => mk('invite')}>Make Invite Link</button></div></div>
      <div className="cd"><h2 data-sn="3">Links</h2><div className="tw"><table className="rp"><thead><tr><th>Kind</th><th>For</th><th>Made</th><th>Valid Till</th><th className="num">Applications</th><th>State</th><th></th></tr></thead>
        <tbody>{links?.length ? links.map(k => <tr key={k.id}><td>{k.kind === 'open' ? 'Open' : 'Invite'}</td><td>{k.firm ?? 'Anyone'}<small>{k.email ?? ''}</small></td><td>{ddmmyyyy(k.made_on)}</td><td>{ddmmyyyy(k.expires)}</td><td className="num">{k.applications}</td>
          <td>{k.revoked ? <span className="pill mute">Withdrawn</span> : k.used ? <span className="pill ok">Used</span> : <span className="pill warn">Live</span>}</td><td>{!k.revoked && !k.used && <button className="btn" onClick={() => revoke(k.id)}>Withdraw</button>}</td></tr>)
          : <tr><td colSpan={7} className="empty">{links ? 'No links yet. Make an open link for your website, or invite a supplier.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="4">Onboarding Settings</h2>{st && <><div className="fg">
        <label className="fld wide"><span>Approval Steps</span><select className="in" value={st.steps} onChange={e => setSt({ ...st, steps: e.target.value })}><option value="1">1: one approval (owner or accountant)</option><option value="2">2: purchase check, then finance approval</option><option value="3">3: purchase, finance, then owner</option></select></label>
        <label className="fld wide"><span>Categories (one per line)</span><textarea className="in" rows={7} value={st.categories} onChange={e => setSt({ ...st, categories: e.target.value })} /></label>
        <label className="fld wide"><span>Code of Conduct</span><textarea className="in" rows={5} value={st.coc_text} onChange={e => setSt({ ...st, coc_text: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save Settings</button></div></>}</div></div>
    </div></>;
}

// ---------- public: registration and status ----------
const blank = { firm: '', constitution: 'proprietor', person: '', phone: '', email: '', gstin: '', pan: '', udyam_no: '', msme_type: '', address: '', city: '', pin: '', categories: [] as string[], products: '', turnover: '', years: '', capacity: '', certifications: '', client_refs: '',
  bank: { holder: '', acno: '', ifsc: '', bank: '', branch: '' }, related: false, related_note: '', coc: false };
function SupplierForm({ d, init, busy, msg, onSend, label }: { d: any; init: any; busy: boolean; msg: string; onSend: (f: any, docs: any[]) => void; label: string }) {
  const [f, setF] = useState<any>(init); const [files, setFiles] = useState<Record<string, File | null>>({}); const [exp, setExp] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  const fld = (k: string, lbl: string, extra: any = {}) => <label className={'fld' + (extra.wide ? ' wide' : '')}><span>{lbl}</span><input className="in" value={f[k] ?? ''} onChange={e => setF({ ...f, [k]: e.target.value })} {...(extra.attrs || {})} /></label>;
  const go = async () => { setErr(''); try { const docs = []; for (const [kind, file] of Object.entries(files)) if (file) { if (file.size > 2 * 1024 * 1024) throw new Error(`${file.name} is larger than 2 MB`); docs.push({ kind, name: file.name, file: await readFile(file), expires_on: exp[kind] || null }); }
    onSend({ ...f, gstin: f.gstin || null, pan: f.pan || null, udyam_no: f.udyam_no || null, msme_type: f.msme_type || null }, docs); } catch (e: any) { setErr(e.message); } };
  const tog = (c: string) => setF({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x: string) => x !== c) : [...f.categories, c] });
  return <>
    <div className="cd"><h2 data-sn="1">Your Firm</h2><div className="fg">{fld('firm', 'Firm Name', { wide: true, attrs: { autoFocus: true } })}
      <label className="fld"><span>Constitution</span><select className="in" value={f.constitution ?? ''} onChange={e => setF({ ...f, constitution: e.target.value })}>{Object.entries(d.constitution).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
      {fld('person', 'Contact Person')}{fld('phone', 'Mobile', { attrs: { inputMode: 'tel' } })}{fld('email', 'E-mail', { attrs: { type: 'email' } })}
      {fld('address', 'Address', { wide: true })}{fld('city', 'City')}{fld('pin', 'PIN Code', { attrs: { inputMode: 'numeric' } })}</div></div>
    <div className="cd"><h2 data-sn="2">Tax and MSME</h2><div className="fg">{fld('gstin', 'GSTIN (if registered)')}{fld('pan', 'PAN')}{fld('udyam_no', 'Udyam Number (if MSME)')}
      <label className="fld"><span>MSME Type</span><select className="in" value={f.msme_type ?? ''} onChange={e => setF({ ...f, msme_type: e.target.value })}><option value="">Not MSME</option>{Object.entries(MSME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div></div>
    <div className="cd"><h2 data-sn="3">What You Supply</h2><div className="fg">{d.categories.map((c: string) => <label key={c} className="fld chkl"><input type="checkbox" checked={f.categories.includes(c)} onChange={() => tog(c)} /> <span>{c}</span></label>)}
      {fld('products', 'Main Products / Services', { wide: true })}{fld('turnover', 'Last Year Turnover ₹', { attrs: { inputMode: 'decimal' } })}{fld('years', 'Years in Business', { attrs: { inputMode: 'numeric' } })}
      {fld('capacity', 'Capacity')}{fld('certifications', 'Certifications (ISO, BIS...)')}{fld('client_refs', 'Main Clients (references)', { wide: true })}</div></div>
    <div className="cd"><h2 data-sn="4">Bank Account for Payments</h2><div className="fg">{(['holder', 'acno', 'ifsc', 'bank', 'branch'] as const).map(k => <label key={k} className="fld"><span>{{ holder: 'Account Holder', acno: 'Account Number', ifsc: 'IFSC', bank: 'Bank', branch: 'Branch' }[k]}</span>
      <input className="in" value={f.bank?.[k] ?? ''} onChange={e => setF({ ...f, bank: { ...f.bank, [k]: e.target.value } })} /></label>)}</div></div>
    <div className="cd"><h2 data-sn="5">Documents (PDF or photo, up to 2 MB each)</h2><div className="fg">{Object.entries(d.docs).map(([k, n]) => <label key={k} className="fld"><span>{n as string}</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFiles({ ...files, [k]: e.target.files?.[0] ?? null })} /></label>)}
      {['msme', 'iso'].filter(k => files[k]).map(k => <label key={'e' + k} className="fld"><span>{DOCS[k]} valid till</span><input className="in" type="date" value={exp[k] ?? ''} onChange={e => setExp({ ...exp, [k]: e.target.value })} /></label>)}</div>
      {d.sent?.length ? <p className="note">Already sent: {d.sent.map((x: any) => DOCS[x.kind] ?? x.kind).join(', ')}</p> : null}</div>
    <div className="cd"><h2 data-sn="6">Declarations</h2><p className="note wr">{d.coc}</p><div className="fg">
      <label className="fld chkl wide"><input type="checkbox" checked={f.coc} onChange={e => setF({ ...f, coc: e.target.checked })} /> <span>I accept this code of conduct</span></label>
      <label className="fld chkl wide"><input type="checkbox" checked={f.related} onChange={e => setF({ ...f, related: e.target.checked })} /> <span>A partner, director or relative of ours works for {d.company} or is related to its owners</span></label>
      {f.related && fld('related_note', 'Who, and how related', { wide: true })}</div>
      <Err msg={err || msg} /><div className="foot"><span className="r"></span><button className="btn p" disabled={busy} onClick={go}>{busy ? 'Sending…' : label}</button></div></div>
  </>;
}
export function SupplierRegister({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { pget('/api/portal/supplier-reg/' + token).then(setD, e => setErr(e.message)); }, [token]);
  const send1 = async (f: any, docs: any[]) => { setMsg(''); setBusy(true); try { setDone(await psend('POST', '/api/portal/supplier-reg/' + token, { ...f, docs })); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  if (done) return <div className="pt-wrap"><div className="pt-head"><div><span>Supplier registration</span><h1>{d.company}</h1></div></div><div className="cd"><h2 data-sn="7">Application {done.number} Sent</h2>
    <p className="note">Thank you. Keep this link to see where your application is, or to correct it if we send it back:</p><p className="mono"><a href={linkFor(done.status_path)}>{linkFor(done.status_path)}</a></p></div></div>;
  return <div className="pt-wrap">
    <div className="pt-head"><div><span>Supplier registration</span><h1>{d.company}</h1><p>Register as a supplier. Keep your GST certificate, PAN, cancelled cheque and Udyam certificate ready.</p></div></div>
    <SupplierForm d={d} init={{ ...blank, firm: d.firm ?? '', email: d.email ?? '' }} busy={busy} msg={msg} onSend={send1} label="Send Application" />
  </div>;
}
export function SupplierApplication({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState('');
  const load = () => pget('/api/portal/supplier-app/' + token).then(setD, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const resend = async (f: any, docs: any[]) => { setMsg(''); setBusy(true); try { await psend('PUT', '/api/portal/supplier-app/' + token, { ...f, docs }); setDone('Corrections sent. Thank you.'); load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const text: Record<string, string> = { submitted: `Being checked: ${d.stage ?? ''}`, returned: 'Sent back to you for corrections', approved: 'Approved. You are now a supplier; your portal login comes by e-mail.', rejected: 'Not approved' };
  return <div className="pt-wrap">
    <div className="pt-head"><div><span>Supplier registration</span><h1>{d.company}</h1><p>Application {d.number}</p></div></div>
    <div className="cd"><h2 data-sn="7">Status</h2><p className="note"><Pill s={d.status} /> {text[d.status]}{d.reason ? `: ${d.reason}` : ''}</p>
      <div className="tw"><table className="rp"><tbody>{d.steps.map((s: any) => <tr key={s.name}><td>{s.done ? <span className="pill ok">Done</span> : <span className="pill mute">Waiting</span>}</td><td>{s.name}</td></tr>)}</tbody></table></div>
      {done && <p className="note">{done}</p>}</div>
    {d.status === 'returned' && d.form && <SupplierForm d={d} init={{ ...blank, ...d.form, turnover: d.form.turnover ?? '', years: d.form.years ?? '', bank: { ...blank.bank, ...(d.form.bank ?? {}) }, coc: false }} busy={busy} msg={msg} onSend={resend} label="Send Corrections" />}
  </div>;
}

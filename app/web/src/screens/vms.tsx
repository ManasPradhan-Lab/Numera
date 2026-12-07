// Vendors menu (vendor management, VMS-xx). Onboarding: VON1 Supplier Applications (checks, step approvals), VRL1 Registration
// Links and Settings. VCP1/VAL1 compliance (VMS-02). VIN2 Supplier Invoices (VMS-03). VMT1 Three-Way Match, VPH1 Payment Holds (VMS-04). Public pages: SupplierRegister at #/supplier-register/<token>, SupplierApplication at #/supplier-application/<token>.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { VON1: ['Supplier Applications', 'Supplier Onboarding'], VRL1: ['Registration Links and Settings', 'Supplier Onboarding'],
  VCP1: ['Supplier Compliance', 'Compliance and Risk'], VAL1: ['Approved Vendor List', 'Compliance and Risk'], VIN2: ['Supplier Invoices', 'Invoices'], VMT1: ['Three-Way Match', 'Invoices'], VPH1: ['Payment Holds', 'Invoices'] };
const GROUP_TABS: Record<string, string[]> = { 'Supplier Onboarding': ['VON1', 'VRL1'], 'Compliance and Risk': ['VCP1', 'VAL1'], Invoices: ['VIN2', 'VMT1', 'VPH1'] };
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
    {t === 'VON1' && <Applications {...c} />}{t === 'VRL1' && <Links {...c} />}{t === 'VCP1' && <Compliance {...c} />}{t === 'VAL1' && <Avl {...c} />}{t === 'VIN2' && <Invoices {...c} />}{t === 'VMT1' && <Match {...c} />}{t === 'VPH1' && <Holds {...c} />}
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

// ---------- VCP1 ----------
const RISK: Record<string, [string, string]> = { low: ['Low', 'ok'], medium: ['Medium', 'warn'], high: ['High', 'bad'] };
const Risk = ({ r }: { r: string }) => { const [n, k] = RISK[r] ?? [r, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const OUT: Record<string, string> = { ok: 'All fine', issues: 'Issues to follow up', blocked: 'Block the supplier' };
const VDOCS: Record<string, string> = { ...DOCS, agreement: 'Agreement / rate contract' };
function Compliance({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/vms/compliance'); const [sel, setSel] = useState<any>(null); const [q, setQ] = useState(''); const [show, setShow] = useState('attention'); const [msg, setMsg] = useState('');
  const [rv, setRv] = useState<any>({ outcome: 'ok', note: '' }); const [ask, setAsk] = useState<any>({ kind: 'msme', note: '' }); const [cats, setCats] = useState<any[]>([]);
  const open = async (id: string) => { setMsg(''); try { const d = await send('GET', `/api/vms/compliance/${id}`); setSel(d); setCats(d.categories); setRv({ outcome: 'ok', note: '' }); setAsk({ kind: d.expired[0] ?? d.missing[0] ?? 'msme', note: '' }); } catch (e: any) { toast(e.message); } };
  const act = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { await fn(); toast(done); reload(); await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const T = new Date().toLocaleDateString('en-CA'); const soon = new Date(Date.now() + 30 * 864e5).toLocaleDateString('en-CA');
  const all: any[] = data?.suppliers ?? [];
  const rows = all.filter(s => (show === 'all' || (show === 'attention' ? s.rating !== 'low' || s.expiring.length || s.kyc_due <= soon : show === 'kyc' ? s.kyc_due <= soon : s.rating === show)) && (!q || `${s.name} ${s.gstin ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => csv('Supplier Compliance', [['Supplier', 'GSTIN', 'Status', 'Risk', 'Points', 'Reasons', 'Expired', 'Expiring', 'Missing', 'Re-KYC due', 'GSTIN status', '12-month purchases', 'Share %'],
    ...all.map(s => [s.name, s.gstin ?? '', s.status, s.rating, s.points, s.reasons.join('; '), s.expired.join(' '), s.expiring.map((x: any) => x.kind).join(' '), s.missing.join(' '), s.kyc_due, s.gstin_status ?? '', s.spend_12m, s.share_pct ?? ''])]);
  const c = data?.counts;
  return <>
    <Head title="Supplier Compliance" text="Every supplier's documents (expired, expiring in 30 days, missing), yearly re-KYC, GSTIN status as last seen on the GST portal and a risk rating with its reasons. Ask a supplier for a renewed document: it uploads it from its portal login. A supplier blocked here cannot be paid."
      tools={<><input className="in" placeholder="Find supplier, GSTIN" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="attention">Needs attention</option><option value="high">High risk</option><option value="medium">Medium risk</option><option value="kyc">Re-KYC due in 30 days</option><option value="all">All</option></select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => go('VAL1')}>Approved Vendor List</button></>} />
    <Tabs t="VCP1" go={go} />
    {c && <section className="kp">{[['High Risk', c.high], ['Medium Risk', c.medium], ['Documents Expired', c.expired], ['Expiring in 30 Days', c.expiring], ['Re-KYC Due in 30 Days', c.kyc_due], ['Documents Asked', c.asked]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Risk</th><th>Documents</th><th>Re-KYC Due</th><th className="num">Purchases 12 m ₹</th></tr></thead>
      <tbody>{rows.length ? rows.map(s => <tr key={s.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(s.id)} onClick={() => open(s.id)}><td>{s.name}<small>{s.gstin ?? 'unregistered'}{s.status === 'blocked' ? ' · blocked' : ''}</small></td>
        <td><Risk r={s.rating} />{s.rating_override ? <small>set by hand</small> : null}<small className="wr">{s.reasons.slice(0, 2).join('; ')}</small></td>
        <td>{s.expired.length ? <span className="pill bad">{s.expired.length} expired</span> : null}{s.expiring.length ? <span className="pill warn">{s.expiring.length} expiring</span> : null}{s.missing.length ? <span className="pill mute">{s.missing.length} missing</span> : null}{!s.expired.length && !s.expiring.length && !s.missing.length ? <span className="pill ok">Complete</span> : null}{s.asked ? <small>{s.asked} asked</small> : null}</td>
        <td className={s.kyc_due < T ? 'neg-t' : ''}>{ddmmyyyy(s.kyc_due)}</td><td className="num">{amt(s.spend_12m)}{s.share_pct ? <small>{s.share_pct}% of all</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'Nothing needs attention. Choose All to see every supplier.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.name}</h2>
        <p className="note"><Risk r={sel.rating} /> {sel.points} points{sel.rating_override ? ` · set by hand: ${sel.override_note}` : ''}{sel.grade !== 'none' ? ` · GST filing score ${sel.grade}` : ''}</p>
        <div className="tw"><table className="rp"><tbody>{sel.reasons.length ? sel.reasons.map((r: string) => <tr key={r}><td className="wr">{r}</td></tr>) : <tr><td>Nothing found against this supplier.</td></tr>}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Rating by Hand</span><select className="in" value={sel.rating_override ?? ''} onChange={e => setSel({ ...sel, rating_override: e.target.value || null })}><option value="">As worked out</option>{Object.entries(RISK).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Why</span><input className="in" value={sel.override_note ?? ''} onChange={e => setSel({ ...sel, override_note: e.target.value })} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => send('POST', `/api/vms/compliance/${sel.id}/rating`, { rating: sel.rating_override, note: sel.override_note }), 'Rating saved')}>Save Rating</button></div>
        <h2 data-sn="2">GSTIN Status</h2>{sel.gstin ? <><p className="note">{sel.gstin} · {sel.gstin_status ? `${sel.gstin_status} on ${ddmmyyyy(sel.gstin_checked_on)}` : 'not checked yet'}. Search the GSTIN on the GST portal and record what it shows.</p>
          <div className="foot">{['active', 'suspended', 'cancelled'].map(x => <button key={x} className="btn" onClick={() => act(() => send('POST', `/api/vms/compliance/${sel.id}/gstin-status`, { status: x }), 'GSTIN status saved')}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div></> : <p className="note">Not registered under GST.</p>}
        <h2 data-sn="3">Documents</h2><div className="tw"><table className="rp"><tbody>{sel.docs.map((d: any) => <tr key={d.id}><td>{VDOCS[d.kind] ?? d.kind}<small>{d.file_name}</small></td><td className={d.expires_on && d.expires_on < T ? 'neg-t' : ''}>{d.expires_on ? ddmmyyyy(d.expires_on) : ''}</td>
          <td>{d.verified ? <span className="pill ok">Verified</span> : <button className="btn" onClick={() => act(() => send('POST', `/api/vms/docs/${d.id}/verify`, {}), 'Marked verified')}>Verify</button>}</td><td><a className="btn" href={`/api/vendors/docs/${d.id}/file`} target="_blank" rel="noreferrer">Open</a></td></tr>)}
          {sel.missing.map((k: string) => <tr key={'m' + k}><td>{VDOCS[k]}</td><td colSpan={3}><span className="pill mute">Missing</span></td></tr>)}</tbody></table></div>
        <div className="fg"><label className="fld"><span>Ask Supplier For</span><select className="in" value={ask.kind} onChange={e => setAsk({ ...ask, kind: e.target.value })}>{Object.entries(VDOCS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Note</span><input className="in" value={ask.note} onChange={e => setAsk({ ...ask, note: e.target.value })} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(async () => { const r = await send('POST', `/api/vms/compliance/${sel.id}/doc-request`, ask); if (!r.portal) toast('No portal login yet: make one in Portal Logins (VPL1) so the supplier can upload it'); }, 'Document asked')}>Ask for Document</button></div>
        {sel.requests.length ? <div className="tw"><table className="rp"><tbody>{sel.requests.map((r: any) => <tr key={r.id}><td>{VDOCS[r.kind]}<small>{r.note ?? ''}</small></td><td>{ddmmyyyy(r.asked_on)}</td><td>{r.status === 'open' ? <><span className="pill warn">Asked</span> <button className="btn" onClick={() => act(() => send('POST', `/api/vms/doc-requests/${r.id}/cancel`, {}), 'Request withdrawn')}>Withdraw</button></> : r.status === 'received' ? <span className="pill ok">Received {ddmmyyyy(r.done_on)}</span> : <span className="pill mute">Withdrawn</span>}</td></tr>)}</tbody></table></div> : null}
        <h2 data-sn="4">Categories</h2><div className="fg">{sel.categories_all.map((k: string) => { const x = cats.find(y => y.category === k); return <label key={k} className="fld chkl"><input type="checkbox" checked={!!x} onChange={e => setCats(e.target.checked ? [...cats, { category: k, approved: true }] : cats.filter(y => y.category !== k))} /> <span>{k}{x && !x.approved ? ' (not approved)' : ''}</span></label>; })}</div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => send('PUT', `/api/vms/compliance/${sel.id}/categories`, { categories: cats }), 'Categories saved')}>Save Categories</button></div>
        <h2 data-sn="5">Re-KYC Review</h2><p className="note">Next due {ddmmyyyy(sel.kyc_due)}{sel.kyc_overdue ? `, ${sel.kyc_overdue} days overdue` : ''}.</p>
        <div className="fg"><label className="fld"><span>Outcome</span><select className="in" value={rv.outcome} onChange={e => setRv({ ...rv, outcome: e.target.value })}>{Object.entries(OUT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld wide"><span>Note</span><input className="in" value={rv.note} onChange={e => setRv({ ...rv, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => act(() => send('POST', `/api/vms/compliance/${sel.id}/review`, rv), 'Review saved')}>Save Review</button></div>
        {sel.reviews.length ? <div className="tw"><table className="rp"><tbody>{sel.reviews.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.reviewed_on)}</td><td>{OUT[r.outcome]}</td><td className="wr">{r.by ?? ''}{r.note ? `: ${r.note}` : ''}</td></tr>)}</tbody></table></div> : null}
      </div></div>}
    </div></>;
}

// ---------- VAL1 ----------
function Avl({ go }: Ctx) {
  const [cat, setCat] = useState(''); const { data } = useLoad<any>('/api/vms/avl' + (cat ? '?category=' + encodeURIComponent(cat) : ''));
  const exp = () => data && csv('Approved Vendor List', [['Category', 'Supplier', 'GSTIN', 'MSME', 'Risk', 'GST score', 'Purchases 12 m', 'Re-KYC due'], ...data.list.flatMap((g: any) => g.suppliers.map((s: any) => [g.category, s.name, s.gstin ?? '', s.msme_type ?? '', s.rating, s.grade, s.spend_12m, s.kyc_due]))]);
  return <>
    <Head title="Approved Vendor List" text="Suppliers approved for each category, with their risk, GST filing score and purchases. Blocked suppliers drop off. Set a supplier's categories in Supplier Compliance."
      tools={<><select className="in" aria-label="category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{(data?.categories ?? []).map((k: string) => <option key={k} value={k}>{k}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => go('VCP1')}>Supplier Compliance</button></>} />
    <Tabs t="VAL1" go={go} />
    {data?.list.map((g: any) => <div className="cd" key={g.category}><h2 data-sn="1">{g.category}</h2><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>GSTIN</th><th>MSME</th><th>Risk</th><th>GST Score</th><th className="num">Purchases 12 m ₹</th><th>Re-KYC Due</th></tr></thead>
      <tbody>{g.suppliers.length ? g.suppliers.map((s: any) => <tr key={s.id}><td>{s.name}</td><td className="mono">{s.gstin ?? ''}</td><td>{s.msme_type ? MSME[s.msme_type] : ''}</td><td><Risk r={s.rating} /></td><td>{s.grade === 'none' ? '' : s.grade}</td><td className="num">{amt(s.spend_12m)}</td><td>{ddmmyyyy(s.kyc_due)}</td></tr>)
        : <tr><td colSpan={7} className="empty">No approved supplier for {g.category} yet.</td></tr>}</tbody></table></div></div>)}
  </>;
}

// ---------- VIN2 (VMS-03) ----------
const INV: Record<string, [string, string]> = { submitted: ['Waiting', 'warn'], booked: ['Booked', 'ok'], rejected: ['Rejected', 'bad'] };
const SRC: Record<string, string> = { portal_po: 'Portal, from PO', portal_einv: 'Portal e-invoice', buyer_einv: 'Imported e-invoice' };
function Invoices({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/vms/invoices'); const { data: items } = useLoad<any[]>('/api/items'); const { data: sup } = useLoad<any>('/api/vms/compliance');
  const [sel, setSel] = useState<any>(null); const [show, setShow] = useState('submitted'); const [q, setQ] = useState(''); const [msg, setMsg] = useState('');
  const [map, setMap] = useState<Record<string, string>>({}); const [why, setWhy] = useState(''); const [date, setDate] = useState(''); const [imp, setImp] = useState<any>(null);
  const open = async (id: string) => { setMsg(''); setWhy(''); setMap({}); setDate(''); setImp(null); try { setSel(await send('GET', `/api/vms/invoices/${id}`)); } catch (e: any) { toast(e.message); } };
  const act = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { const r = await fn(); toast(typeof done === 'string' && r?.bill ? `${done}: ${r.bill}` : done); reload(); await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const book = (override: boolean) => act(() => send('POST', `/api/vms/invoices/${sel.id}/book`, { override, items: map, date: date || undefined }), 'Bill made');
  const all: any[] = data?.invoices ?? [];
  const rows = all.filter(i => (show === 'all' || i.status === show) && (!q || `${i.supplier} ${i.invoice_no} ${i.number} ${i.po ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => csv('Supplier Invoices', [['Ref', 'Supplier', 'GSTIN', 'Invoice no', 'Date', 'PO', 'Source', 'IRN', 'Taxable', 'Tax', 'Total', 'Flags', 'Status', 'Bill', 'Reason'],
    ...all.map(i => [i.number, i.supplier, i.supplier_gstin ?? '', i.invoice_no, i.invoice_date, i.po ?? '', SRC[i.source], i.irn ?? '', i.taxable, i.tax, i.total, i.flags, i.status, i.bill ?? '', i.reason ?? ''])]);
  const readIt = async () => { setMsg(''); try { const r = await send('POST', '/api/vms/invoices/read', { einvoice: imp.text }); setImp({ ...imp, read: r, ledger_id: r.supplier?.id ?? imp.ledger_id }); } catch (e: any) { setMsg(e.message); } };
  const importIt = async () => { setMsg(''); try { const r = await send('POST', '/api/vms/invoices/import', { einvoice: imp.text, ledger_id: imp.ledger_id || undefined }); toast(`Imported as ${r.number}`); reload(); await open(r.id); } catch (e: any) { setMsg(e.message); } };
  const c = data?.counts; const bad = sel ? sel.checks.filter((x: any) => !x.ok && x.key !== 'dup') : [];
  return <>
    <Head title="Supplier Invoices" text="Invoices suppliers raise from their purchase orders or send as e-invoices on the vendor portal, and e-invoices you import from an e-mail. Each one is checked (our GSTIN, the supplier's GSTIN, the IRN, totals, tax split, PO lines, duplicates) before you book it into a purchase bill. Bills take the received quantity from the GRN first, then the PO."
      tools={<><input className="in" placeholder="Find supplier, invoice, PO" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}>{[['submitted', 'Waiting'], ['booked', 'Booked'], ['rejected', 'Rejected'], ['all', 'All']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn p" onClick={() => { setSel(null); setMsg(''); setImp({ text: '', ledger_id: '' }); }}>Import E-invoice</button></>} />
    <Tabs t="VIN2" go={go} />
    {c && <section className="kp">{[['Waiting to Book', c.waiting], ['Amount Waiting ₹', amt(c.amount) || '0'], ['E-invoices Waiting', c.einv]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier Invoice</th><th>Supplier</th><th>Checks</th><th className="num">Total ₹</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(i => <tr key={i.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(i.id)} onClick={() => open(i.id)}><td>{i.invoice_no}<small>{ddmmyyyy(i.invoice_date)} · {i.number}{i.po ? ` · ${i.po}` : ''}</small></td>
        <td>{i.supplier}<small>{SRC[i.source]}{i.irn ? ' · IRN' : ''}</small></td><td>{i.flags ? <span className="pill warn">{i.flags} to look at</span> : <span className="pill ok">All fine</span>}</td><td className="num">{amt(i.total)}</td>
        <td><span className={'pill ' + INV[i.status][1]}>{INV[i.status][0]}</span>{i.bill ? <small>{i.bill}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No supplier invoice here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {imp && <div className="col view"><div className="cd"><h2 data-sn="1">Import E-invoice</h2><p className="note">Paste the e-invoice JSON the supplier e-mailed (or the text of its signed QR code), or choose the JSON file. The supplier is found from the seller GSTIN.</p>
        <div className="fg"><label className="fld wide"><span>E-invoice JSON or Signed QR</span><textarea className="in" rows={5} value={imp.text} onChange={e => setImp({ ...imp, text: e.target.value, read: null })} /></label>
          <label className="fld"><span>JSON File</span><input className="in" type="file" accept=".json,application/json" onChange={async e => { const f = e.target.files?.[0]; if (f) setImp({ ...imp, text: await f.text(), read: null }); }} /></label>
          <label className="fld"><span>Supplier</span><select className="in" value={imp.ledger_id} onChange={e => setImp({ ...imp, ledger_id: e.target.value })}><option value="">From the seller GSTIN</option>{(sup?.suppliers ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
        {imp.read && <div className="tw"><table className="rp"><tbody><tr><td>Invoice</td><td>{imp.read.doc_no} of {ddmmyyyy(imp.read.doc_date)}</td></tr><tr><td>Seller</td><td className="wr">{imp.read.seller_gstin}{imp.read.supplier ? ` · ${imp.read.supplier.name}` : ' · not a supplier with us'}</td></tr>
          <tr><td>Buyer</td><td>{imp.read.buyer_gstin}</td></tr><tr><td>Total</td><td>₹{amt(imp.read.total)}</td></tr><tr><td>IRN</td><td className="mono wr">{imp.read.irn}</td></tr></tbody></table></div>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Close</button><button className="btn" onClick={readIt} disabled={!imp.text.trim()}>Read</button><button className="btn p" onClick={importIt} disabled={!imp.text.trim()}>Import</button></div></div></div>}
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.supplier}: {sel.invoice_no}</h2>
        <p className="note">{sel.number} · {SRC[sel.source]} · dated {ddmmyyyy(sel.invoice_date)} · received {ddmmyyyy(sel.received_on)}{sel.po ? ` · PO ${sel.po}` : ''} · <span className={'pill ' + INV[sel.status][1]}>{INV[sel.status][0]}</span>{sel.bill ? ` as ${sel.bill}` : ''}{sel.reason ? ` · ${sel.reason}` : ''}</p>
        {sel.irn ? <p className="note mono wr">IRN {sel.irn}{sel.ack_no ? ` · Ack ${sel.ack_no}` : ''}</p> : null}
        <h2 data-sn="3">Checks</h2><div className="tw"><table className="rp"><tbody>{sel.checks.map((x: any) => <tr key={x.key}><td>{x.ok ? <span className="pill ok">OK</span> : <span className="pill bad">Look</span>}</td><td className="wr">{x.text}</td></tr>)}</tbody></table></div>
        <h2 data-sn="4">Lines</h2><div className="tw"><table className="rp grid"><thead><tr><th>Line</th><th>Our Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Taxable</th><th className="num">GST</th></tr></thead>
          <tbody>{sel.lines.map((l: any, k: number) => <tr key={k}><td>{l.description}<small>{l.hsn}{l.po_line_no ? ` · PO line ${l.po_line_no}` : ''}</small></td>
            <td>{l.item_id ? <small>from the PO</small> : sel.status === 'submitted' ? <select className="in" aria-label={'item ' + (k + 1)} value={map[k] ?? ''} onChange={e => setMap({ ...map, [k]: e.target.value })}><option value="">Choose item</option>{(items ?? []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}</select> : null}</td>
            <td className="num">{l.qty} {l.uqc}</td><td className="num">{amt(l.rate)}</td><td className="num">{amt(l.taxable)}</td><td className="num">{amt(l.tax)}<small>{l.gst_rate}%</small></td></tr>)}
            <tr><td colSpan={4}><b>Total</b></td><td className="num">{amt(sel.taxable)}</td><td className="num"><b>₹{amt(sel.total)}</b></td></tr></tbody></table></div>
        {sel.file_name ? <p className="note"><a className="btn" href={`/api/vms/invoices/${sel.id}/file`} target="_blank" rel="noreferrer">Open {sel.file_name}</a></p> : null}
        {sel.status === 'submitted' && <><div className="fg"><label className="fld"><span>Bill Date</span><input className="in" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          <label className="fld wide"><span>Reason to Reject (the supplier sees it)</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div><Err msg={msg} />
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn" onClick={() => act(() => send('POST', `/api/vms/invoices/${sel.id}/reject`, { reason: why }), 'Rejected')}>Reject</button>
            {bad.length ? <button className="btn p" onClick={() => book(true)}>Book Anyway</button> : <button className="btn p" onClick={() => book(false)}>Book Purchase Bill</button>}</div></>}
        {sel.status !== 'submitted' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div>}
      </div></div>}
    </div></>;
}

// ---------- VMT1, VPH1 (VMS-04) ----------
const RES: Record<string, [string, string]> = { matched: ['Matched', 'ok'], exception: ['Exception', 'bad'], no_po: ['No PO', 'mute'] };
const ISSUE: Record<string, string> = { rate: 'Rate above PO', over_po: 'More than ordered', not_received: 'More than received' };
const monthStart = () => new Date().toLocaleDateString('en-CA').slice(0, 8) + '01';
function Match({ go, toast }: Ctx) {
  const [p, setP] = useState({ from: monthStart(), to: new Date().toLocaleDateString('en-CA') }); const [show, setShow] = useState('exception'); const [q, setQ] = useState('');
  const { data, reload } = useLoad<any>(`/api/vms/match?from=${p.from}&to=${p.to}`); const { data: set0 } = useLoad<any>('/api/vms/match/settings');
  const [set, setSet] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [why, setWhy] = useState(''); const [msg, setMsg] = useState('');
  useEffect(() => { if (set0) setSet(set0); }, [set0]);
  const open = async (id: string) => { setMsg(''); setWhy(''); try { setSel(await send('GET', `/api/vms/match/${id}`)); } catch (e: any) { toast(e.message); } };
  const act = async (fn: () => Promise<any>, done: string) => { setMsg(''); try { await fn(); toast(done); reload(); if (sel) await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const all: any[] = data?.bills ?? [];
  const rows = all.filter(b => (show === 'all' || (show === 'held' ? b.hold === 'held' : b.result === show)) && (!q || `${b.supplier} ${b.number} ${b.ref_no ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const exp = () => csv('Three-Way Match', [['Bill', 'Date', 'Supplier', 'Supplier invoice', 'Total', 'Result', 'Issues', 'Amount at issue', 'Payment hold'], ...all.map(b => [b.number, b.date, b.supplier, b.ref_no ?? '', b.total, b.result, b.issues.map((x: any) => x.text).join('; '), b.at_risk, b.hold ?? ''])]);
  const c = data?.counts; const held = sel?.holds.find((h: any) => h.status === 'held');
  return <>
    <Head title="Three-Way Match" text="Each purchase bill is matched line by line to its purchase order (rate, quantity ordered) and to the goods receipts (quantity received). A bill above the PO rate, or billing more than was ordered or received, is an exception and is put on payment hold until someone releases it."
      tools={<><input className="in" type="date" aria-label="from" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /><input className="in" type="date" aria-label="to" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} />
        <input className="in" placeholder="Find supplier, bill" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}>{[['exception', 'Exceptions'], ['held', 'On hold'], ['matched', 'Matched'], ['no_po', 'No PO'], ['all', 'All']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="VMT1" go={go} />
    {c && <section className="kp">{[['Matched', c.matched], ['Exceptions', c.exception], ['Without PO', c.no_po], ['On Payment Hold', c.held], ['Held Bills ₹', amt(c.at_risk) || '0']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Supplier</th><th>Match</th><th className="num">Total ₹</th><th>Payment</th></tr></thead>
      <tbody>{rows.length ? rows.map(b => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(b.id)} onClick={() => open(b.id)}><td>{b.number}<small>{ddmmyyyy(b.date)}{b.ref_no ? ` · ${b.ref_no}` : ''}</small></td><td>{b.supplier}</td>
        <td><span className={'pill ' + RES[b.result][1]}>{RES[b.result][0]}</span>{b.issues.length ? <small className="wr">{[...new Set(b.issues.map((x: any) => ISSUE[x.key]))].join(', ')}{b.at_risk ? `: ₹${amt(b.at_risk)}` : ''}</small> : null}</td>
        <td className="num">{amt(b.total)}</td><td>{b.hold === 'held' ? <span className="pill bad">On hold</span> : b.hold === 'released' ? <span className="pill ok">Released</span> : ''}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No purchase bill here for these dates.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {set && <div className="cd"><h2 data-sn="1">Match Settings</h2><div className="fg">
        <label className="fld"><span>Quantity Tolerance %</span><input className="in num" inputMode="decimal" value={set.qty_tol_pct} onChange={e => setSet({ ...set, qty_tol_pct: e.target.value })} /></label>
        <label className="fld"><span>Rate Tolerance %</span><input className="in num" inputMode="decimal" value={set.rate_tol_pct} onChange={e => setSet({ ...set, rate_tol_pct: e.target.value })} /></label>
        <label className="fld"><span>Ignore Differences up to ₹</span><input className="in num" inputMode="decimal" value={set.amount_tol} onChange={e => setSet({ ...set, amount_tol: e.target.value })} /></label>
        <label className="fld chkl"><input type="checkbox" checked={set.need_grn} onChange={e => setSet({ ...set, need_grn: e.target.checked })} /> <span>Goods receipt (GRN) needed before billing</span></label>
        <label className="fld chkl"><input type="checkbox" checked={set.auto_hold} onChange={e => setSet({ ...set, auto_hold: e.target.checked })} /> <span>Hold payment of exceptions</span></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => send('PUT', '/api/vms/match/settings', set), 'Settings saved, bills matched again')}>Save Settings</button></div></div>}</div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number}: {sel.supplier}</h2>
        <p className="note">Dated {ddmmyyyy(sel.date)}{sel.ref_no ? `, supplier invoice ${sel.ref_no}` : ''} · <span className={'pill ' + RES[sel.result][1]}>{RES[sel.result][0]}</span></p>
        <div className="tw"><table className="rp"><thead><tr><th>Line</th><th>PO</th><th className="num">Billed</th><th className="num">Rate / PO Rate</th><th className="num">Ordered</th><th className="num">Received</th><th className="num">Billed up to Here</th></tr></thead>
          <tbody>{sel.lines.map((l: any) => <tr key={l.line_no}><td>{l.item}</td><td>{l.po ? `${l.po.number} / ${l.po.line_no}` : <small>not from a PO</small>}</td><td className="num">{l.qty}</td>
            <td className="num">{amt(l.rate * (1 - l.discount_pct / 100))}{l.po ? <small>{amt(l.po.rate * (1 - l.po.discount_pct / 100))}</small> : null}</td><td className="num">{l.po?.ordered ?? ''}</td><td className="num">{l.po?.received ?? ''}</td><td className="num">{l.po?.billed ?? ''}</td></tr>)}</tbody></table></div>
        {sel.issues.length ? <div className="tw"><table className="rp"><tbody>{sel.issues.map((x: any, i: number) => <tr key={i}><td><span className="pill bad">{ISSUE[x.key]}</span></td><td className="wr">{x.text}</td><td className="num">₹{amt(x.amount)}</td></tr>)}</tbody></table></div> : null}
        <h2 data-sn="3">Payment Hold</h2>
        {sel.holds.length ? <div className="tw"><table className="rp"><tbody>{sel.holds.map((h: any) => <tr key={h.id}><td>{h.status === 'held' ? <span className="pill bad">On hold</span> : <span className="pill ok">Released</span>}<small>{h.source === 'match' ? 'by the match' : `by ${h.held_by ?? ''}`}, {h.held_at}</small></td>
          <td className="wr">{h.reason}{h.release_note ? <small>Released{h.released_by ? ` by ${h.released_by}` : ''} {h.released_at}: {h.release_note}</small> : null}</td></tr>)}</tbody></table></div> : <p className="note">Not on hold.</p>}
        <div className="fg"><label className="fld wide"><span>{held ? 'Why It Can Be Paid' : 'Reason to Hold Payment'}</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {held ? <button className="btn p" onClick={() => act(() => send('POST', `/api/vms/holds/${held.id}/release`, { note: why }), 'Released for payment')}>Release for Payment</button>
            : <button className="btn" onClick={() => act(() => send('POST', '/api/vms/holds', { voucher_id: sel.id, reason: why }), 'Put on hold')}>Hold Payment</button>}</div>
      </div></div>}
    </div></>;
}
function Holds({ go, toast }: Ctx) {
  const [st, setSt] = useState('held'); const { data, reload } = useLoad<any[]>('/api/vms/holds?status=' + st); const [note, setNote] = useState<Record<string, string>>({});
  const rel = async (h: any) => { try { await send('POST', `/api/vms/holds/${h.id}/release`, { note: note[h.id] ?? '' }); toast(`${h.bill} released for payment`); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => data && csv('Payment Holds', [['Bill', 'Bill date', 'Supplier', 'Supplier invoice', 'Total', 'Held by', 'Held on', 'Reason', 'Released by', 'Released on', 'Note'], ...data.map(h => [h.bill, h.bill_date, h.supplier, h.ref_no ?? '', h.total, h.source === 'match' ? 'Three-way match' : h.held_by ?? '', h.held_on, h.reason, h.released_by ?? '', h.released_on ?? '', h.release_note ?? ''])]);
  return <>
    <Head title="Payment Holds" text="Purchase bills that cannot be paid: three-way match exceptions and bills held by hand. A payment against a held bill is refused. The owner or an accountant releases a hold with a note; a hold put by hand is released by someone else."
      tools={<><select className="in" aria-label="show" value={st} onChange={e => setSt(e.target.value)}><option value="held">On hold</option><option value="released">Released</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => go('VMT1')}>Three-Way Match</button></>} />
    <Tabs t="VPH1" go={go} />
    <div className="cd"><div className="tw"><table className="rp grid"><thead><tr><th>Bill</th><th>Supplier</th><th className="num">Total ₹</th><th>Held</th><th>Reason</th><th>{st === 'held' ? 'Release' : 'Released'}</th></tr></thead>
      <tbody>{data?.length ? data.map(h => <tr key={h.id}><td>{h.bill}<small>{ddmmyyyy(h.bill_date)}{h.ref_no ? ` · ${h.ref_no}` : ''}</small></td><td>{h.supplier}</td><td className="num">{amt(h.total)}</td>
        <td>{ddmmyyyy(h.held_on)}<small>{h.source === 'match' ? 'three-way match' : h.held_by ?? ''}</small></td><td className="wr">{h.reason}</td>
        <td>{st === 'held' ? <><input className="in" aria-label={'note ' + h.bill} placeholder="Why it can be paid" value={note[h.id] ?? ''} onChange={e => setNote({ ...note, [h.id]: e.target.value })} onKeyDown={e => e.key === 'Enter' && rel(h)} /> <button className="btn" onClick={() => rel(h)}>Release</button></>
          : <>{ddmmyyyy(h.released_on)}<small>{h.released_by ?? 'matched later'}: {h.release_note}</small></>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (st === 'held' ? 'No bill is on hold.' : 'No hold released yet.') : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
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

// Vendors menu (vendor management, VMS-xx). Onboarding: VON1 Supplier Applications (checks, step approvals), VRL1 Registration
// Links and Settings. VCP1/VAL1 compliance (VMS-02). VIN2 Supplier Invoices (VMS-03). VMT1 Three-Way Match, VPH1 Payment Holds (VMS-04). VTN1 Tenders (VMS-05). VEA1 Reverse Auctions (VMS-06). VPR1 Payment Runs (VMS-07). VED1 Early Payment Discounts (VMS-08). VSS1 Supplier Scorecard, VSC1 Corrective Actions, VSN1 Supplier Announcements (VMS-09). VPD1 Payables Dashboard (VMS-10). Public pages: SupplierRegister at #/supplier-register/<token>, SupplierApplication at #/supplier-application/<token>.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { VON1: ['Supplier Applications', 'Supplier Onboarding'], VRL1: ['Registration Links and Settings', 'Supplier Onboarding'],
  VCP1: ['Supplier Compliance', 'Compliance and Risk'], VAL1: ['Approved Vendor List', 'Compliance and Risk'], VIN2: ['Supplier Invoices', 'Invoices'], VMT1: ['Three-Way Match', 'Invoices'], VPH1: ['Payment Holds', 'Invoices'], VTN1: ['Tenders', 'Tenders and Auctions'], VEA1: ['Reverse Auctions', 'Tenders and Auctions'], VPD1: ['Payables Dashboard', 'Payables'], VPR1: ['Payment Runs', 'Payables'], VED1: ['Early Payment Discounts', 'Payables'],
  VSS1: ['Supplier Scorecard', 'Performance'], VSC1: ['Corrective Actions', 'Performance'], VSN1: ['Supplier Announcements', 'Performance'] };
const GROUP_TABS: Record<string, string[]> = { 'Supplier Onboarding': ['VON1', 'VRL1'], 'Compliance and Risk': ['VCP1', 'VAL1'], Invoices: ['VIN2', 'VMT1', 'VPH1'], 'Tenders and Auctions': ['VTN1', 'VEA1'], Payables: ['VPD1', 'VPR1', 'VED1'], Performance: ['VSS1', 'VSC1', 'VSN1'] };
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
    {t === 'VON1' && <Applications {...c} />}{t === 'VRL1' && <Links {...c} />}{t === 'VCP1' && <Compliance {...c} />}{t === 'VAL1' && <Avl {...c} />}{t === 'VIN2' && <Invoices {...c} />}{t === 'VMT1' && <Match {...c} />}{t === 'VPH1' && <Holds {...c} />}{t === 'VTN1' && <Tenders {...c} />}{t === 'VEA1' && <Auctions {...c} />}{t === 'VPR1' && <PayRuns {...c} />}{t === 'VED1' && <EarlyPay {...c} />}{t === 'VPD1' && <PayDash {...c} />}{t === 'VSS1' && <Scorecard {...c} />}{t === 'VSC1' && <Scars {...c} />}{t === 'VSN1' && <Announcements {...c} />}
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

// ---------- VTN1 (VMS-05) ----------
const STAGE: Record<string, [string, string]> = { draft: ['Draft', 'mute'], bidding: ['Taking bids', 'warn'], closed: ['Closed, not yet due to open', 'warn'], to_open: ['Ready to open', 'warn'], tech_open: ['Technical bids opened', 'warn'],
  opened: ['Prices opened', 'ok'], awarded: ['Awarded', 'ok'], cancelled: ['Cancelled', 'mute'] };
const BID: Record<string, [string, string]> = { invited: ['Invited', 'mute'], submitted: ['Bid in', 'ok'], withdrawn: ['Withdrawn', 'mute'], declined: ['Declined', 'mute'] };
const EMD: Record<string, string> = { none: '', due: 'EMD due', exempt: 'EMD exempt (MSE)', received: 'EMD received', refunded: 'EMD refunded', forfeited: 'EMD forfeited', adjusted: 'EMD adjusted' };
const Stage = ({ s }: { s: string }) => { const [n, k] = STAGE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const inDays = (n: number, hm: string) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA') + 'T' + hm;
const newTender = () => ({ title: '', scope: '', kind: 'two_envelope', criteria: '', category: '', emd_amount: '', terms: '', bid_due: inDays(7, '15:00'), opening_at: inDays(7, '15:30'), openers: '2', lines: [{ item_id: '', qty: '', spec: '' }], bidders: [] as string[] });
function Tenders({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/vms/tenders'); const { data: items } = useLoad<any[]>('/api/items'); const { data: sup } = useLoad<any>('/api/vms/compliance'); const { data: avl } = useLoad<any>('/api/vms/avl');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [show, setShow] = useState('live');
  const [ans, setAns] = useState<Record<string, string>>({}); const [ev, setEv] = useState<Record<string, string>>({}); const [cor, setCor] = useState({ text: '', bid_due: '' }); const [aw, setAw] = useState({ bidder_id: '', note: '' }); const [why, setWhy] = useState('');
  const open = async (id: string) => { setMsg(''); setF(null); try { const d = await send('GET', `/api/vms/tenders/${id}`); setSel(d); setAw({ bidder_id: d.comparison?.best ?? '', note: '' }); } catch (e: any) { toast(e.message); } };
  const act = async (fn: () => Promise<any>, done: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof done === 'string' ? done : done(r)); reload(); if (sel) await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { const body = { ...f, criteria: f.criteria.split('\n').map((x: string) => x.trim()).filter(Boolean), lines: f.lines.filter((l: any) => l.item_id) };
    const r = await send('POST', '/api/vms/tenders', body); toast(`${r.number} saved as draft`); setF(null); reload(); await open(r.id); } catch (e: any) { setMsg(e.message); } };
  const all = data ?? []; const rows = all.filter(t => show === 'all' || (show === 'live' ? !['awarded', 'cancelled'].includes(t.status) : t.status === show));
  const S = sel; const T = (path: string, body: any = {}) => send('POST', `/api/vms/tenders/${S.id}${path}`, body);
  return <>
    <Head title="Tenders" text="Formal sealed tenders. Suppliers bid from their vendor portal login; nothing of a bid can be seen before the opening time, and opening needs the number of people set on the tender. In a two-envelope tender prices are opened only for bidders who pass the technical evaluation. Micro and small enterprises are exempt from EMD."
      tools={<><select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="live">Open</option><option value="awarded">Awarded</option><option value="cancelled">Cancelled</option><option value="all">All</option></select>
        <button className="btn p" onClick={() => { setSel(null); setMsg(''); setF(newTender()); }}>New Tender</button></>} />
    <Tabs t="VTN1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Tender</th><th>Closes</th><th>Bids</th><th>Stage</th></tr></thead>
      <tbody>{rows.length ? rows.map(t => <tr key={t.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(t.id)} onClick={() => open(t.id)}><td>{t.title}<small>{t.number} · {t.kind === 'single' ? 'single envelope' : 'two-envelope'}</small></td>
        <td>{t.bid_due}</td><td>{t.submitted} of {t.invited}{t.open_queries ? <small>{t.open_queries} question{t.open_queries > 1 ? 's' : ''} to answer</small> : null}</td><td><Stage s={t.stage} />{t.awarded_name ? <small>{t.awarded_name} · {t.order_no}</small> : null}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'No tender here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Tender</h2>
        <div className="fg"><label className="fld wide"><span>Title</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
          <label className="fld"><span>Type</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="two_envelope">Two-envelope (technical, then price)</option><option value="single">Single envelope (price only)</option></select></label>
          <label className="fld"><span>Bids Close</span><input className="in" type="datetime-local" value={f.bid_due} onChange={e => setF({ ...f, bid_due: e.target.value })} /></label>
          <label className="fld"><span>Opening From</span><input className="in" type="datetime-local" value={f.opening_at} onChange={e => setF({ ...f, opening_at: e.target.value })} /></label>
          <label className="fld"><span>People Needed to Open</span><select className="in" value={f.openers} onChange={e => setF({ ...f, openers: e.target.value })}>{['1', '2', '3'].map(x => <option key={x}>{x}</option>)}</select></label>
          <label className="fld"><span>EMD ₹</span><input className="in num" inputMode="decimal" value={f.emd_amount} onChange={e => setF({ ...f, emd_amount: e.target.value })} /></label>
          <label className="fld"><span>Invite Approved Suppliers Of</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="">No category</option>{(avl?.categories ?? []).map((k: string) => <option key={k}>{k}</option>)}</select></label>
          <label className="fld wide"><span>Scope of Supply</span><textarea className="in" rows={2} value={f.scope} onChange={e => setF({ ...f, scope: e.target.value })} /></label>
          {f.kind === 'two_envelope' && <label className="fld wide"><span>Technical Criteria (one a line)</span><textarea className="in" rows={3} value={f.criteria} onChange={e => setF({ ...f, criteria: e.target.value })} /></label>}
          <label className="fld wide"><span>Terms</span><textarea className="in" rows={2} value={f.terms} onChange={e => setF({ ...f, terms: e.target.value })} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th>Specification</th></tr></thead><tbody>{f.lines.map((l: any, i: number) => { const up = (k: string, v: string) => setF({ ...f, lines: f.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
          return <tr key={i}><td><select className="in" aria-label={'item ' + (i + 1)} value={l.item_id} onChange={e => up('item_id', e.target.value)}><option value="">Choose item</option>{(items ?? []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}</select></td>
            <td><input className="in num" aria-label={'qty ' + (i + 1)} inputMode="decimal" value={l.qty} onChange={e => up('qty', e.target.value)} /></td><td><input className="in" aria-label={'spec ' + (i + 1)} value={l.spec} onChange={e => up('spec', e.target.value)} /></td></tr>; })}</tbody></table></div>
        <div className="foot"><button className="btn" onClick={() => setF({ ...f, lines: [...f.lines, { item_id: '', qty: '', spec: '' }] })}>Add Line</button><span className="r"></span></div>
        <div className="fg">{(sup?.suppliers ?? []).filter((s: any) => s.status !== 'blocked').map((s: any) => <label key={s.id} className="fld chkl"><input type="checkbox" checked={f.bidders.includes(s.id)} onChange={e => setF({ ...f, bidders: e.target.checked ? [...f.bidders, s.id] : f.bidders.filter((x: string) => x !== s.id) })} /> <span>{s.name}</span></label>)}</div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Draft</button></div></div></div>}
      {S && <div className="col view"><div className="cd"><h2 data-sn="2">{S.number}: {S.title}</h2>
        <p className="note"><Stage s={S.stage} /> {S.kind === 'single' ? 'Single envelope' : 'Two-envelope'} · bids close {S.bid_due} · opening from {S.opening_at} by {S.openers} {S.openers > 1 ? 'people' : 'person'}{S.emd_amount ? ` · EMD ₹${amt(S.emd_amount)}` : ''}{S.category ? ` · category ${S.category}` : ''}</p>
        {S.scope ? <p className="note wr">{S.scope}</p> : null}
        <div className="tw"><table className="rp"><tbody>{S.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}<small>{l.spec ?? ''}</small></td><td className="num">{l.qty} {l.uqc}</td></tr>)}</tbody></table></div>
        {S.criteria.length ? <p className="note">Technical criteria: {S.criteria.join('; ')}</p> : null}
        <h2 data-sn="3">Bidders</h2><div className="tw"><table className="rp grid"><thead><tr><th>Supplier</th><th>Bid</th><th>EMD</th>{S.status === 'tech_open' || S.tech_open_by.length ? <th>Technical</th> : null}</tr></thead>
          <tbody>{S.bidders.map((b: any) => <tr key={b.id}><td>{b.name}{b.msme_type ? <small>{b.msme_type}</small> : null}</td><td><span className={'pill ' + (BID[b.status]?.[1] ?? 'mute')}>{BID[b.status]?.[0] ?? b.status}</span>{b.submitted_at ? <small>{b.submitted_at}</small> : null}</td>
            <td>{EMD[b.emd_status]}{b.emd_ref ? <small>{b.emd_ref}</small> : null}{['due', 'received'].includes(b.emd_status) && <div className="foot">{(b.emd_status === 'due' ? ['received'] : ['refunded', 'forfeited', 'adjusted']).map(st => <button key={st} className="btn" onClick={() => act(() => T(`/bidders/${b.id}/emd`, { status: st, ref: st === 'forfeited' ? why : b.emd_ref }), `EMD ${st}`)}>{st[0].toUpperCase() + st.slice(1)}</button>)}</div>}</td>
            {S.status === 'tech_open' || S.tech_open_by.length ? <td className="wr">{b.tech ? <>{S.criteria.map((c: string, i: number) => <small key={i}>{c}: {b.tech.answers[i]}</small>)}{b.file_name ? <a className="btn" href={`/api/vms/tenders/${S.id}/bidders/${b.id}/file`} target="_blank" rel="noreferrer">Open {b.file_name}</a> : null}</> : null}
              {b.tech_result ? <span className={'pill ' + (b.tech_result === 'qualified' ? 'ok' : 'bad')}>{b.tech_result === 'qualified' ? 'Qualified' : 'Disqualified'}</span> : null}{b.tech_note ? <small>{b.tech_note}</small> : null}
              {S.status === 'tech_open' && b.status === 'submitted' && !b.tech_result && <><input className="in" aria-label={'note ' + b.name} placeholder="Reason if disqualified" value={ev[b.id] ?? ''} onChange={e => setEv({ ...ev, [b.id]: e.target.value })} />
                <div className="foot"><button className="btn" onClick={() => act(() => T(`/bidders/${b.id}/evaluate`, { result: 'qualified', note: ev[b.id] }), `${b.name} qualified`)}>Qualify</button><button className="btn" onClick={() => act(() => T(`/bidders/${b.id}/evaluate`, { result: 'disqualified', note: ev[b.id] }), `${b.name} disqualified`)}>Disqualify</button></div></>}</td> : null}</tr>)}</tbody></table></div>
        {S.comparison && <><h2 data-sn="4">Price Comparison</h2><div className="tw"><table className="rp"><thead><tr><th>Bidder</th>{S.lines.map((l: any, i: number) => <th key={i} className="num">{l.item}</th>)}<th className="num">Landed ₹</th><th className="num">After Credit ₹</th><th>Rank</th></tr></thead>
          <tbody>{S.comparison.rows.map((r: any) => <tr key={r.id}><td>{r.name}</td>{r.lines.map((x: any, i: number) => <td key={i} className={'num' + (x != null && x === S.comparison.lowest[i] ? ' pos-t' : '')}>{x == null ? '' : amt(x)}</td>)}<td className="num">{amt(r.landed)}</td><td className="num">{amt(r.effective)}</td><td>{r.rank ? `L${r.rank}` : 'incomplete'}</td></tr>)}</tbody></table></div>
          <p className="note">After Credit: landed cost less 12% a year for the credit days offered, so bids with different payment terms compare fairly.</p></>}
        {S.status === 'opened' && <><div className="fg"><label className="fld"><span>Award To</span><select className="in" value={aw.bidder_id} onChange={e => setAw({ ...aw, bidder_id: e.target.value })}>{S.comparison.rows.filter((r: any) => r.complete).map((r: any) => <option key={r.id} value={r.id}>{r.name} (L{r.rank})</option>)}</select></label>
          <label className="fld wide"><span>Reason (needed if not L1)</span><input className="in" value={aw.note} onChange={e => setAw({ ...aw, note: e.target.value })} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn p" onClick={() => act(() => T('/award', aw), (r: any) => `Awarded: purchase order ${r.order}${r.refund_emd.length ? `. Refund EMD of ${r.refund_emd.join(', ')}` : ''}`)}>Award and Make PO</button></div></>}
        {S.awarded_name ? <p className="note">Awarded to {S.awarded_name}, purchase order {S.order_no}{S.award_note ? `: ${S.award_note}` : ''}.</p> : null}
        {(S.tech_open_by.length || S.com_open_by.length) ? <p className="note">Opened by {[...S.tech_open_by.map((x: any) => `${x.name} (technical, ${x.at})`), ...S.com_open_by.map((x: any) => `${x.name} (prices, ${x.at})`)].join('; ')}</p> : null}
        <h2 data-sn="5">Questions from Bidders</h2>{S.queries.length ? <div className="tw"><table className="rp grid"><tbody>{S.queries.map((q: any) => <tr key={q.id}><td className="wr">{q.question}<small>{q.asked_by}, {q.asked_at}</small></td>
          <td className="wr">{q.answer ?? <><input className="in" aria-label="answer" value={ans[q.id] ?? ''} onChange={e => setAns({ ...ans, [q.id]: e.target.value })} /> <button className="btn" onClick={() => act(() => T(`/queries/${q.id}/answer`, { answer: ans[q.id] }), 'Answer sent to every bidder')}>Answer All</button></>}</td></tr>)}</tbody></table></div> : <p className="note">No question yet. Answers go to every bidder, without the asker's name.</p>}
        <h2 data-sn="6">Corrigenda</h2>{S.notices.map((n: any, i: number) => <p key={i} className="note wr">{n.at}: {n.text}{n.new_due ? ` (bids now close ${n.new_due})` : ''}</p>)}
        {S.status === 'published' && <><div className="fg"><label className="fld wide"><span>Corrigendum</span><input className="in" value={cor.text} onChange={e => setCor({ ...cor, text: e.target.value })} /></label>
          <label className="fld"><span>New Closing Time</span><input className="in" type="datetime-local" value={cor.bid_due} onChange={e => setCor({ ...cor, bid_due: e.target.value })} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => T('/notice', { text: cor.text, bid_due: cor.bid_due || undefined }), 'Corrigendum sent to every bidder')}>Issue Corrigendum</button></div></>}
        <div className="fg"><label className="fld wide"><span>Reason (to cancel, or to forfeit an EMD)</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {!['awarded', 'cancelled'].includes(S.status) && <button className="btn" onClick={() => act(() => T('/cancel', { note: why }), 'Tender cancelled')}>Cancel Tender</button>}
          {S.status === 'draft' && <button className="btn p" onClick={() => act(() => T('/publish'), (r: any) => `Published to ${r.bidders} supplier${r.bidders > 1 ? 's' : ''}`)}>Publish</button>}
          {['to_open', 'tech_open'].includes(S.stage) && <button className="btn p" onClick={() => act(() => T('/open'), (r: any) => r.opened ? `The ${r.envelope} bids are open` : `Recorded: ${r.waiting_for} more to open`)}>{S.stage === 'tech_open' ? 'Open Prices' : S.kind === 'two_envelope' ? 'Open Technical Bids' : 'Open Bids'}</button>}</div>
      </div></div>}
    </div></>;
}

// ---------- VEA1 (VMS-06) ----------
const ASTAGE: Record<string, [string, string]> = { draft: ['Draft', 'mute'], scheduled: ['Scheduled', 'warn'], live: ['Live', 'bad'], ended: ['Ended: to award', 'warn'], awarded: ['Awarded', 'ok'], cancelled: ['Cancelled', 'mute'] };
const clock = (s: number) => `${Math.floor(s / 3600) ? Math.floor(s / 3600) + 'h ' : ''}${Math.floor(s % 3600 / 60)}m ${String(s % 60).padStart(2, '0')}s`;
const newAuction = () => ({ title: '', tender_id: '', lines: [{ item_id: '', qty: '' }], ceiling: '', dec_type: 'pct', dec_value: '0.5', show_l1: false, start_at: inDays(1, '11:00'), end_at: inDays(1, '12:00'), extend_mins: '5', max_ext: '10', bidders: [] as string[] });
function Auctions({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/vms/auctions'); const { data: items } = useLoad<any[]>('/api/items'); const { data: sup } = useLoad<any>('/api/vms/compliance'); const { data: tenders } = useLoad<any[]>('/api/vms/tenders');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [aw, setAw] = useState({ ledger_id: '', note: '' }); const [why, setWhy] = useState('');
  const open = async (id: string) => { try { const d = await send('GET', `/api/vms/auctions/${id}`); setSel(d); setAw(x => x.ledger_id ? x : { ledger_id: d.ranking[0]?.ledger_id ?? '', note: '' }); } catch (e: any) { toast(e.message); } };
  useEffect(() => { if (!sel || !['live', 'scheduled'].includes(sel.stage)) return; const k = setInterval(() => open(sel.id), 3000); return () => clearInterval(k); }, [sel?.id, sel?.stage]);
  const act = async (fn: () => Promise<any>, done: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof done === 'string' ? done : done(r)); reload(); if (sel) await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/vms/auctions', { ...f, tender_id: f.tender_id || undefined, lines: f.lines.filter((l: any) => l.item_id) }); toast(`${r.number} saved as draft`); setF(null); reload(); await open(r.id); } catch (e: any) { setMsg(e.message); } };
  const S = sel; const A = (path: string, body: any = {}) => send('POST', `/api/vms/auctions/${S.id}${path}`, body);
  const fromTender = (tenders ?? []).filter((t: any) => ['tech_open', 'opened'].includes(t.status));
  return <>
    <Head title="Reverse Auctions" text="Invited suppliers bid the lot down in a live window from their vendor portal login. Each new bid must be under the ceiling and lower than the bidder's own last bid by the minimum decrement. Bidders see only their rank (and the lowest price if you allow it). A bid in the last minutes extends the end, so nobody can snipe."
      tools={<button className="btn p" onClick={() => { setSel(null); setMsg(''); setF(newAuction()); }}>New Auction</button>} />
    <Tabs t="VEA1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Auction</th><th>Window</th><th className="num">Best ₹</th><th>Stage</th></tr></thead>
      <tbody>{data?.length ? data.map(a => <tr key={a.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(a.id)} onClick={() => open(a.id)}><td>{a.title}<small>{a.number} · {a.bids} bids from {a.invited} invited</small></td><td>{a.start_at}<small>to {a.end_at}</small></td>
        <td className="num">{a.best ? amt(a.best) : ''}{a.saving_pct ? <small>{a.saving_pct}% under ceiling</small> : null}</td><td><span className={'pill ' + ASTAGE[a.stage][1]}>{ASTAGE[a.stage][0]}</span>{a.awarded_name ? <small>{a.awarded_name} · {a.order_no}</small> : null}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'No auction yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Auction</h2>
        <div className="fg"><label className="fld wide"><span>Title</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
          <label className="fld wide"><span>After a Tender (its lines and qualified bidders)</span><select className="in" value={f.tender_id} onChange={e => setF({ ...f, tender_id: e.target.value })}><option value="">No tender</option>{fromTender.map((t: any) => <option key={t.id} value={t.id}>{t.number} {t.title}</option>)}</select></label>
          <label className="fld"><span>Ceiling (Lot Total) ₹</span><input className="in num" inputMode="decimal" value={f.ceiling} onChange={e => setF({ ...f, ceiling: e.target.value })} /></label>
          <label className="fld"><span>Minimum Decrement</span><input className="in num" inputMode="decimal" value={f.dec_value} onChange={e => setF({ ...f, dec_value: e.target.value })} /></label>
          <label className="fld"><span>Decrement In</span><select className="in" value={f.dec_type} onChange={e => setF({ ...f, dec_type: e.target.value })}><option value="pct">% of own last bid</option><option value="amount">₹</option></select></label>
          <label className="fld"><span>Starts</span><input className="in" type="datetime-local" value={f.start_at} onChange={e => setF({ ...f, start_at: e.target.value })} /></label>
          <label className="fld"><span>Ends</span><input className="in" type="datetime-local" value={f.end_at} onChange={e => setF({ ...f, end_at: e.target.value })} /></label>
          <label className="fld"><span>Extend by Minutes (Bid in Last Minutes)</span><input className="in num" inputMode="numeric" value={f.extend_mins} onChange={e => setF({ ...f, extend_mins: e.target.value })} /></label>
          <label className="fld"><span>Most Extensions</span><input className="in num" inputMode="numeric" value={f.max_ext} onChange={e => setF({ ...f, max_ext: e.target.value })} /></label>
          <label className="fld chkl"><input type="checkbox" checked={f.show_l1} onChange={e => setF({ ...f, show_l1: e.target.checked })} /> <span>Show bidders the lowest price (not who bid it)</span></label></div>
        {!f.tender_id && <><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th></tr></thead><tbody>{f.lines.map((l: any, i: number) => { const up = (k: string, v: string) => setF({ ...f, lines: f.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
          return <tr key={i}><td><select className="in" aria-label={'item ' + (i + 1)} value={l.item_id} onChange={e => up('item_id', e.target.value)}><option value="">Choose item</option>{(items ?? []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}</select></td>
            <td><input className="in num" aria-label={'qty ' + (i + 1)} inputMode="decimal" value={l.qty} onChange={e => up('qty', e.target.value)} /></td></tr>; })}</tbody></table></div>
          <div className="foot"><button className="btn" onClick={() => setF({ ...f, lines: [...f.lines, { item_id: '', qty: '' }] })}>Add Line</button><span className="r"></span></div></>}
        <div className="fg">{(sup?.suppliers ?? []).filter((s: any) => s.status !== 'blocked').map((s: any) => <label key={s.id} className="fld chkl"><input type="checkbox" checked={f.bidders.includes(s.id)} onChange={e => setF({ ...f, bidders: e.target.checked ? [...f.bidders, s.id] : f.bidders.filter((x: string) => x !== s.id) })} /> <span>{s.name}</span></label>)}</div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Draft</button></div></div></div>}
      {S && <div className="col view"><div className="cd"><h2 data-sn="2">{S.number}: {S.title}</h2>
        <p className="note"><span className={'pill ' + ASTAGE[S.stage][1]}>{ASTAGE[S.stage][0]}</span> {S.stage === 'live' ? `${clock(S.seconds_left)} left` : S.stage === 'scheduled' ? `starts in ${clock(S.seconds_to_start)}` : ''} · {S.start_at} to {S.end_at}{S.ext_count ? ` (extended ${S.ext_count} time${S.ext_count > 1 ? 's' : ''})` : ''}
          · ceiling ₹{amt(S.ceiling)} · decrement {S.dec_type === 'pct' ? `${S.dec_value}%` : `₹${amt(S.dec_value)}`}</p>
        <section className="kp">{[['Best Bid ₹', S.ranking[0] ? amt(S.ranking[0].total) : '-'], ['Saving ₹', S.saving ? amt(S.saving.amount) : '-'], ['Saving %', S.saving ? S.saving.pct : '-'], ['Bids', S.history.length]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
        <h2 data-sn="3">Ranking</h2><div className="tw"><table className="rp"><thead><tr><th>Rank</th><th>Bidder</th><th className="num">Lot Total ₹</th><th>Last Bid</th></tr></thead>
          <tbody>{S.ranking.length ? S.ranking.map((r: any) => <tr key={r.ledger_id}><td>L{r.rank}</td><td>{r.name}</td><td className="num">{amt(r.total)}</td><td>{r.at}</td></tr>) : <tr><td colSpan={4} className="empty">No bid yet.</td></tr>}
            {S.bidders.filter((b: any) => !b.rank).map((b: any) => <tr key={b.ledger_id}><td></td><td>{b.name}</td><td colSpan={2}><small>no bid</small></td></tr>)}</tbody></table></div>
        <h2 data-sn="4">Bid History</h2><div className="tw"><table className="rp"><tbody>{S.history.slice(0, 30).map((b: any, i: number) => <tr key={i}><td>{new Date(b.at).toLocaleTimeString('en-IN')}</td><td>{b.name}</td><td className="num">{amt(b.total)}</td><td>{b.extended_to ? <small>end moved to {b.extended_to}</small> : null}</td></tr>)}</tbody></table></div>
        {S.stage === 'ended' && <><div className="fg"><label className="fld"><span>Award To</span><select className="in" value={aw.ledger_id} onChange={e => setAw({ ...aw, ledger_id: e.target.value })}>{S.ranking.map((r: any) => <option key={r.ledger_id} value={r.ledger_id}>L{r.rank} {r.name}</option>)}</select></label>
          <label className="fld wide"><span>Reason (needed if not L1)</span><input className="in" value={aw.note} onChange={e => setAw({ ...aw, note: e.target.value })} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn p" disabled={!S.ranking.length} onClick={() => act(() => A('/award', aw), (r: any) => `Awarded: purchase order ${r.order}, saving ₹${amt(r.saving)}`)}>Award and Make PO</button></div></>}
        {S.awarded_name ? <p className="note">Awarded to {S.awarded_name}, purchase order {S.order_no}{S.award_note ? `: ${S.award_note}` : ''}.</p> : null}
        <div className="fg"><label className="fld wide"><span>Reason to Cancel</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {!['awarded', 'cancelled'].includes(S.status) && <button className="btn" onClick={() => act(() => A('/cancel', { note: why }), 'Auction cancelled')}>Cancel Auction</button>}
          {S.status === 'draft' && <button className="btn p" onClick={() => act(() => A('/publish'), (r: any) => `Published to ${r.bidders} bidders`)}>Publish</button>}</div>
      </div></div>}
    </div></>;
}

// ---------- VPR1 (VMS-07) ----------
const PRI: Record<number, [string, string]> = { 1: ['MSME', 'bad'], 2: ['Overdue', 'warn'], 3: ['Due', 'mute'] };
const RUNST: Record<string, [string, string]> = { draft: ['Waiting for approval', 'warn'], approved: ['Approved', 'ok'], cancelled: ['Cancelled', 'mute'] };
function PayRuns({ go, toast }: Ctx) {
  const today = new Date().toLocaleDateString('en-CA'); const { data: runs, reload } = useLoad<any[]>('/api/vms/pay-runs'); const { data: banks } = useLoad<any[]>('/api/bank/ledgers');
  const [o, setO] = useState<any>({ date: today, due_by: new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA'), cash_limit: '', bank_ledger_id: '', mode: 'neft', note: '' });
  const [plan, setPlan] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [res, setRes] = useState<any>(null);
  useEffect(() => { if (banks?.length && !o.bank_ledger_id) setO((x: any) => ({ ...x, bank_ledger_id: banks[0].id })); }, [banks]);
  const propose = async () => { setMsg(''); setSel(null); try { setPlan(await send('POST', '/api/vms/pay-runs/propose', o)); } catch (e: any) { setMsg(e.message); } };
  const open = async (id: string) => { setMsg(''); setPlan(null); setRes(null); try { setSel(await send('GET', `/api/vms/pay-runs/${id}`)); } catch (e: any) { toast(e.message); } };
  const make = async () => { setMsg(''); try { const r = await send('POST', '/api/vms/pay-runs', o); toast(`${r.number} made: it now needs approval by another person`); reload(); await open(r.id); } catch (e: any) { setMsg(e.message); } };
  const flip = async (l: any) => { try { setSel(await send('PUT', `/api/vms/pay-runs/${sel.id}/lines/${l.id}`, { include: !l.include })); } catch (e: any) { toast(e.message); } };
  const approve = async () => { setMsg(''); try { const r = await send('POST', `/api/vms/pay-runs/${sel.id}/approve`, {}); setRes(r); toast(`Approved: ${r.vouchers.length} payments${r.batch ? `, e-payment batch ${r.batch}` : ''}`); reload(); await open(sel.id); setRes(r); } catch (e: any) { setMsg(e.message); } };
  const L = plan?.lines ?? sel?.lines ?? []; const tot = plan?.totals ?? sel?.totals;
  const exp = () => csv('Payment Run', [['Supplier', 'Bill', 'Bill date', 'Due', 'MSME', 'Priority', 'Amount', 'Advance set off', 'Pay now', 'Included', 'Reason', 'Voucher'], ...L.map((l: any) => [l.supplier, l.bill_name, l.bill_date, l.due, l.msme ? 'Yes' : '', PRI[l.priority][0], l.amount, l.advance, l.include ? l.amount - l.advance : 0, l.include ? 'Yes' : 'No', l.reason ?? '', l.voucher ?? ''])]);
  return <>
    <Head title="Payment Runs" text="Propose which supplier bills to pay: micro and small enterprises first (never later than 45 days from the bill), then overdue, then due. Bills on payment hold and blocked suppliers stay out, advances are set off, and a cash limit can be set. Another owner or accountant approves; that makes one payment per supplier and the e-payment batch for the bank."
      tools={<><button className="btn" onClick={exp} disabled={!L.length}>Export</button><button className="btn" onClick={() => go('VPH1')}>Payment Holds</button></>} />
    <Tabs t="VPR1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">New Run</h2><div className="fg">
      <label className="fld"><span>Pay On</span><input className="in" type="date" value={o.date} onChange={e => setO({ ...o, date: e.target.value })} /></label>
      <label className="fld"><span>Bills Due By</span><input className="in" type="date" value={o.due_by} onChange={e => setO({ ...o, due_by: e.target.value })} /></label>
      <label className="fld"><span>Cash Limit ₹ (Optional)</span><input className="in num" inputMode="decimal" value={o.cash_limit} onChange={e => setO({ ...o, cash_limit: e.target.value })} /></label>
      <label className="fld"><span>Pay From</span><select className="in" value={o.bank_ledger_id} onChange={e => setO({ ...o, bank_ledger_id: e.target.value })}>{(banks ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label className="fld"><span>Mode</span><select className="in" value={o.mode} onChange={e => setO({ ...o, mode: e.target.value })}><option value="neft">NEFT</option><option value="rtgs">RTGS</option><option value="imps">IMPS</option></select></label></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn" onClick={propose}>Propose</button>{plan && <button className="btn p" onClick={make}>Make Run for Approval</button>}</div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Run</th><th>Pay On</th><th className="num">To Pay ₹</th><th>Status</th></tr></thead>
        <tbody>{runs?.length ? runs.map(r => <tr key={r.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(r.id)} onClick={() => open(r.id)}><td>{r.number}<small>{r.bills} bills · {r.bank}</small></td><td>{ddmmyyyy(r.date)}<small>due by {ddmmyyyy(r.due_by)}</small></td><td className="num">{amt(r.cash)}</td>
          <td><span className={'pill ' + RUNST[r.status][1]}>{RUNST[r.status][0]}</span>{r.batch ? <small>batch {r.batch}</small> : null}</td></tr>) : <tr><td colSpan={4} className="empty">{runs ? 'No payment run yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {(plan || sel) && <div className="col view"><div className="cd"><h2 data-sn="2">{sel ? `${sel.number}: pay on ${ddmmyyyy(sel.date)} from ${sel.bank}` : 'Proposal'}</h2>
        {sel && <p className="note"><span className={'pill ' + RUNST[sel.status][1]}>{RUNST[sel.status][0]}</span> made by {sel.created_by_name ?? ''}{sel.approved_by_name ? `, approved by ${sel.approved_by_name}` : ''}{sel.batch ? `, e-payment batch ${sel.batch}` : ''}</p>}
        {tot && <section className="kp">{[['Bills', tot.bills], ['Suppliers', tot.suppliers], ['Bills Total ₹', amt(tot.gross) || '0'], ['Advances Set Off ₹', amt(tot.advance) || '0'], ['To Pay ₹', amt(tot.cash) || '0'], ['MSME ₹', amt(tot.msme) || '0'], ['Left Out', tot.left_out]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
        <div className="tw"><table className="rp grid"><thead><tr><th>Supplier / Bill</th><th>Due</th><th>Priority</th><th className="num">Bill ₹</th><th className="num">Advance ₹</th><th className="num">Pay ₹</th><th></th></tr></thead>
          <tbody>{L.map((l: any) => <tr key={l.id ?? l.ledger_id + l.bill_name} className={l.include ? '' : 'mute'}><td>{l.supplier}<small>{l.bill_name} · {ddmmyyyy(l.bill_date)}</small></td><td>{ddmmyyyy(l.due)}</td>
            <td><span className={'pill ' + PRI[l.priority][1]}>{PRI[l.priority][0]}</span></td><td className="num">{amt(l.amount)}</td><td className="num">{l.advance ? amt(l.advance) : ''}</td><td className="num">{l.include ? amt(l.amount - l.advance) : ''}</td>
            <td>{l.include ? (l.voucher ? <small>{l.voucher}</small> : sel?.status === 'draft' ? <button className="btn" onClick={() => flip(l)}>Leave Out</button> : null) : <>{sel?.status === 'draft' && !/hold|blocked/i.test(l.reason ?? '') ? <button className="btn" onClick={() => flip(l)}>Put Back</button> : null}<small className="wr">{l.reason}</small></>}</td></tr>)}</tbody></table></div>
        {(res || sel?.result) && (() => { const r = res ?? sel.result; return <div className="tw"><table className="rp"><tbody>{r.vouchers.map((v: any) => <tr key={v.voucher}><td>{v.supplier}</td><td>{v.voucher}</td><td className="num">₹{amt(v.amount)}</td></tr>)}
          {r.failed.map((f: any) => <tr key={f.supplier}><td>{f.supplier}</td><td colSpan={2} className="neg-t wr">{f.error}</td></tr>)}
          {r.waiting_approval?.length ? <tr><td colSpan={3} className="wr">Waiting for payment approval (Approvals): {r.waiting_approval.join(', ')}</td></tr> : null}{r.batch_error ? <tr><td colSpan={3} className="neg-t wr">E-payment batch: {r.batch_error}</td></tr> : null}</tbody></table></div>; })()}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setPlan(null); setSel(null); }}>Close</button>
          {sel?.status === 'draft' && <><button className="btn" onClick={async () => { try { await send('POST', `/api/vms/pay-runs/${sel.id}/cancel`, {}); toast('Run cancelled'); reload(); await open(sel.id); } catch (e: any) { toast(e.message); } }}>Cancel Run</button>
            <button className="btn p" onClick={approve}>Approve and Make Payments</button></>}
          {sel?.batch && <a className="btn" href="#/epay/EPB1">E-payment Batches</a>}</div>
      </div></div>}
    </div></>;
}

// ---------- VED1 (VMS-08) ----------
const EPS: Record<string, [string, string]> = { requested: ['Asked', 'warn'], paid: ['Paid early', 'ok'], declined: ['Declined', 'bad'], cancelled: ['Withdrawn', 'mute'] };
function EarlyPay({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/vms/early-pay'); const { data: banks } = useLoad<any[]>('/api/bank/ledgers'); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [set, setSet] = useState<any>(null); const [why, setWhy] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [show, setShow] = useState('requested');
  useEffect(() => { if (data && !set) setSet({ ...data.settings, monthly_budget: data.settings.monthly_budget ?? '', bank_ledger_id: data.settings.bank_ledger_id ?? '', discount_ledger_id: data.settings.discount_ledger_id ?? '' }); }, [data]);
  const act = async (fn: () => Promise<any>, done: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof done === 'string' ? done : done(r)); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (data?.requests ?? []).filter((r: any) => show === 'all' || r.status === show); const s = data?.summary;
  const income = (leds ?? []).filter((l: any) => ['ii', 'di'].includes(l.group_code) || l.nature === 'I');
  const exp = () => csv('Early Payment Discounts', [['Supplier', 'Bill', 'Due', 'Amount', 'Pay on', 'Days early', 'Rate %', 'Discount', 'Status', 'Voucher', 'Reason'], ...(data?.requests ?? []).map((r: any) => [r.supplier, r.bill_name, r.due_date, r.amount, r.pay_on, r.days_early, r.apr, r.discount, r.status, r.voucher ?? '', r.reason ?? ''])]);
  return <>
    <Head title="Early Payment Discounts" text="Let suppliers ask to be paid a bill before it is due, for a discount worked out at your yearly rate for the days gained. Approving pays the bill less the discount from your bank (with the e-payment file) and books the discount as income. Bills on payment hold and blocked suppliers are never offered."
      tools={<><select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="requested">Asked</option><option value="paid">Paid early</option><option value="declined">Declined</option><option value="all">All</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="VED1" go={go} />
    {s && <section className="kp">{[['Waiting', s.waiting], ['Paid Early ₹', amt(s.paid_early) || '0'], ['Discount Earned ₹', amt(s.discount) || '0'], ['Average Days Early', s.avg_days], ...(s.budget_left != null ? [['Budget Left This Month ₹', amt(s.budget_left) || '0']] : [])].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp grid"><thead><tr><th>Supplier / Bill</th><th>Due</th><th>Pay On</th><th className="num">Bill ₹</th><th className="num">Discount ₹</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id}><td>{r.supplier}<small>{r.bill_name}{r.msme_type ? ` · ${r.msme_type}` : ''}</small></td><td>{ddmmyyyy(r.due_date)}</td><td>{ddmmyyyy(r.pay_on)}<small>{r.days_early} days early</small></td><td className="num">{amt(r.amount)}</td>
        <td className="num">{amt(r.discount)}<small>{r.apr}% a year</small></td><td><span className={'pill ' + EPS[r.status][1]}>{EPS[r.status][0]}</span>{r.voucher ? <small>{r.voucher}</small> : null}{r.reason ? <small className="wr">{r.reason}</small> : null}</td>
        <td>{r.status === 'requested' && <><button className="btn p" onClick={() => act(() => send('POST', `/api/vms/early-pay/${r.id}/approve`, {}), (x: any) => `Paid ₹${amt(x.net)} (discount ₹${amt(x.discount)}) by ${x.voucher}${x.batch ? `, batch ${x.batch}` : ''}`)}>Pay Early</button>
          <input className="in" aria-label={'reason ' + r.bill_name} placeholder="Reason to decline" value={why[r.id] ?? ''} onChange={e => setWhy({ ...why, [r.id]: e.target.value })} /><button className="btn" onClick={() => act(() => send('POST', `/api/vms/early-pay/${r.id}/decline`, { reason: why[r.id] ?? '' }), 'Declined')}>Decline</button></>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{data ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div><Err msg={msg} /></div></div>
      {set && <div className="col view"><div className="cd"><h2 data-sn="1">Offer to Suppliers</h2><div className="fg">
        <label className="fld chkl"><input type="checkbox" checked={set.active} onChange={e => setSet({ ...set, active: e.target.checked })} /> <span>Offer early payment in the vendor portal</span></label>
        <label className="fld"><span>Yearly Rate %</span><input className="in num" inputMode="decimal" value={set.apr} onChange={e => setSet({ ...set, apr: e.target.value })} /></label>
        <label className="fld"><span>At Least Days Early</span><input className="in num" inputMode="numeric" value={set.min_days} onChange={e => setSet({ ...set, min_days: e.target.value })} /></label>
        <label className="fld"><span>Monthly Budget ₹ (Optional)</span><input className="in num" inputMode="decimal" value={set.monthly_budget} onChange={e => setSet({ ...set, monthly_budget: e.target.value })} /></label>
        <label className="fld"><span>Pay From</span><select className="in" value={set.bank_ledger_id} onChange={e => setSet({ ...set, bank_ledger_id: e.target.value })}><option value="">Choose bank</option>{(banks ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label className="fld"><span>Mode</span><select className="in" value={set.mode} onChange={e => setSet({ ...set, mode: e.target.value })}><option value="neft">NEFT</option><option value="rtgs">RTGS</option><option value="imps">IMPS</option></select></label>
        <label className="fld"><span>Book Discount To</span><select className="in" value={set.discount_ledger_id} onChange={e => setSet({ ...set, discount_ledger_id: e.target.value })}><option value="">Early Payment Discount (made when first used)</option>{income.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
        <p className="note">Example: a ₹1,00,000 bill paid 40 days early at 18% a year gives a discount of ₹1,973. GST on the bill is not reduced unless the supplier issues a GST credit note.</p>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={() => act(() => send('PUT', '/api/vms/early-pay/settings', set), 'Saved')}>Save</button></div></div></div>}
    </div></>;
}

// ---------- VPD1 (VMS-10) ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const Bar = ({ v, max }: { v: number; max: number }) => <div className="meter"><span style={{ width: `${max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0}%` }} /></div>;
function PayDash({ go }: Ctx) {
  const [to, setTo] = useState(''); const { data: d } = useLoad<any>('/api/vms/dashboard' + (to ? '?to=' + to : ''));
  if (!d) return <><Head title="Payables Dashboard" text="Loading…" /><Tabs t="VPD1" go={go} /></>;
  const w = d.waiting; const maxAge = Math.max(...d.owed.ageing.map((a: any) => a.amount), 0); const maxM = Math.max(...d.months.flatMap((m: any) => [m.purchases, m.paid]), 0);
  const todo: [number, string, string][] = [[w.applications, 'supplier applications to approve', '#/vms/VON1'], [w.invoices, 'supplier invoices to book', '#/vms/VIN2'], [d.holds.count, `bills on payment hold (₹${amt(d.holds.amount) || 0})`, '#/vms/VPH1'],
    [w.pay_runs, 'payment runs to approve', '#/vms/VPR1'], [w.early_pay, 'early-payment requests', '#/vms/VED1'], [w.scars_to_check, 'corrective actions answered, to check', '#/vms/VSC1'], [w.scars_overdue, 'corrective actions overdue from suppliers', '#/vms/VSC1']];
  const exp = () => csv('Payables Dashboard', [['Section', 'Name', 'Detail', 'Amount'], ...d.owed.ageing.map((a: any) => ['Ageing', a.label, '', a.amount]), ...d.owed.weeks.map((x: any) => ['Due', `${x.from} to ${x.to}`, '', x.amount]),
    ...d.top.map((s: any) => ['Spend', s.name, `${s.share}%`, s.amount]), ...d.categories.map((x: any) => ['Category', x.category, '', x.amount]), ...d.msme.bills.map((b: any) => ['MSME', b.supplier, `${b.bill} due ${b.due}`, b.amount]),
    ...d.grni.lines.map((x: any) => ['Received not billed', x.supplier, `${x.po} ${x.item} ${x.qty}`, x.value]), ...d.ahead.lines.map((x: any) => ['Billed not received', x.supplier, `${x.po} ${x.item} ${x.qty}`, x.value])]);
  return <>
    <Head title="Payables Dashboard" text="What we owe suppliers and when, MSME bills at risk of the 45-day rule, bills on hold, goods received but not billed (and billed before receipt), and where the money goes. Figures from the books as on the date chosen."
      tools={<><input className="in" type="date" aria-label="as on" value={to || d.asOn} onChange={e => setTo(e.target.value)} /><button className="btn" onClick={exp}>Export</button></>} />
    <Tabs t="VPD1" go={go} />
    <section className="kp">{[['We Owe ₹', amt(d.owed.total) || '0'], ['Overdue ₹', amt(d.owed.overdue) || '0'], ['Due in 7 Days ₹', amt(d.owed.weeks[0].amount) || '0'], ['DPO (Days)', d.dpo ?? '—'], ['MSME Past Due ₹', amt(d.msme.over) || '0'], ['Received, Not Billed ₹', amt(d.grni.total) || '0']].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Ageing by Due Date</h2><div className="tw"><table className="rp"><tbody>{d.owed.ageing.map((a: any) => <tr key={a.key}><td>{a.label}</td><td><Bar v={a.amount} max={maxAge} /></td><td className="num">{amt(a.amount)}</td></tr>)}</tbody></table></div>
        <p className="note">{d.owed.suppliers} suppliers are owed money.{d.owed.advances ? ` Advances paid to suppliers: ₹${amt(d.owed.advances)}.` : ''}</p></div>
      <div className="cd"><h2 data-sn="2">Cash Needed</h2><div className="tw"><table className="rp"><thead><tr><th>Due</th><th className="num">₹</th></tr></thead><tbody>
        <tr><td>Already overdue</td><td className="num">{amt(d.owed.overdue)}</td></tr>{d.owed.weeks.map((x: any, k: number) => <tr key={k}><td>{k ? `${ddmmyyyy(x.from)} to ${ddmmyyyy(x.to)}` : `Today to ${ddmmyyyy(x.to)}`}</td><td className="num">{amt(x.amount)}</td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('VPR1')}>Make a Payment Run</button></div></div>
      <div className="cd"><h2 data-sn="3">Purchases and Payments by Month</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Purchases</th><th className="num">₹</th><th>Paid</th><th className="num">₹</th></tr></thead><tbody>
        {d.months.map((m: any) => <tr key={m.month}><td>{MON[+m.month.slice(5) - 1]} {m.month.slice(0, 4)}</td><td><Bar v={m.purchases} max={maxM} /></td><td className="num">{amt(m.purchases)}</td><td><Bar v={m.paid} max={maxM} /></td><td className="num">{amt(m.paid)}</td></tr>)}</tbody></table></div>
        <p className="note">Last 12 months: purchases ₹{amt(d.purchases) || 0}, paid ₹{amt(d.paid) || 0}. DPO = what we owe ÷ purchases of the last 365 days × 365.</p></div>
      <div className="cd"><h2 data-sn="4">Top Suppliers by Spend (12 Months)</h2><div className="tw"><table className="rp grid"><thead><tr><th>Supplier</th><th className="num">Spend ₹</th><th className="num">Share</th><th className="num">We Owe ₹</th><th className="num">Overdue ₹</th></tr></thead>
        <tbody>{d.top.length ? d.top.map((s: any) => <tr key={s.ledger_id}><td>{s.name}{s.msme_type ? <small>{MSME[s.msme_type] ?? s.msme_type}</small> : null}</td><td className="num">{amt(s.amount)}</td><td className="num">{s.share}%</td><td className="num">{amt(s.owed)}</td><td className="num">{amt(s.overdue)}</td></tr>)
          : <tr><td colSpan={5} className="empty">No purchases in the last 12 months.</td></tr>}</tbody></table></div></div>
    </div><div className="col view">
      <div className="cd"><h2 data-sn="5">Waiting for You</h2><div className="tw"><table className="rp"><tbody>{todo.some(([n]) => n > 0) ? todo.filter(([n]) => n > 0).map(([n, text, href]) => <tr key={text}><td><a href={href}>{n} {text}</a></td></tr>)
        : <tr><td className="empty">Nothing waiting.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="6">MSME Bills (45-Day Rule)</h2><p className="note">Past due: ₹{amt(d.msme.over) || 0} on {d.msme.over_count} bill(s). Due in 7 days: ₹{amt(d.msme.soon) || 0} on {d.msme.soon_count}. Unpaid past due is not an allowed expense until paid, and interest runs.</p>
        {d.msme.bills.length ? <div className="tw"><table className="rp"><tbody>{d.msme.bills.map((b: any) => <tr key={b.supplier + b.bill}><td>{b.supplier}<small>{b.bill} · {ddmmyyyy(b.date)}</small></td><td>{b.left < 0 ? <span className="pill bad">{-b.left} days late</span> : <span className="pill warn">{b.left} days left</span>}</td><td className="num">{amt(b.amount)}</td></tr>)}</tbody></table></div> : null}
        <div className="foot"><span className="r"></span><a className="btn" href="#/msme/MSM1">MSME Tracker</a></div></div>
      <div className="cd"><h2 data-sn="7">Received, Not Yet Billed</h2>{d.grni.lines.length ? <div className="tw"><table className="rp"><tbody>{d.grni.lines.slice(0, 10).map((x: any, k: number) => <tr key={k}><td>{x.supplier}<small>{x.po} · {x.item}</small></td><td className="num">{x.qty}<small>GRN {ddmmyyyy(x.last_grn)}</small></td><td className="num">{amt(x.value)}</td></tr>)}</tbody></table></div> : <p className="note">None: every receipt is billed.</p>}
        <p className="note">At the PO rate, before GST. A provision for these at month end keeps the books complete.</p></div>
      <div className="cd"><h2 data-sn="8">Billed Before Receipt</h2>{d.ahead.lines.length ? <div className="tw"><table className="rp"><tbody>{d.ahead.lines.slice(0, 10).map((x: any, k: number) => <tr key={k}><td>{x.supplier}<small>{x.po} · {x.item}</small></td><td className="num">{x.qty}<small>bill {ddmmyyyy(x.last_bill)}</small></td><td className="num">{amt(x.value)}</td></tr>)}</tbody></table></div> : <p className="note">None.</p>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('VMT1')}>Three-Way Match</button></div></div>
      <div className="cd"><h2 data-sn="9">Spend by Category</h2>{d.categories.length ? <div className="tw"><table className="rp"><tbody>{d.categories.map((x: any) => <tr key={x.category}><td>{x.category}</td><td><Bar v={x.amount} max={d.categories[0].amount} /></td><td className="num">{amt(x.amount)}</td></tr>)}</tbody></table></div> : <p className="note">No purchases yet.</p>}
        <p className="note">A supplier approved in more than one category is split equally between them.</p></div>
    </div></div></>;
}

// ---------- VSS1, VSC1, VSN1 (VMS-09) ----------
const GRADE: Record<string, string> = { A: 'ok', B: 'ok', C: 'warn', D: 'bad' };
const Grade = ({ g }: { g: string | null }) => g ? <span className={'pill ' + GRADE[g]}>{g}</span> : <span className="pill mute">No data</span>;
const pc = (v: number | null) => v == null ? '' : v + '%';
const SCS: Record<string, [string, string]> = { open: ['Waiting for supplier', 'warn'], responded: ['Answered', 'ok'], closed: ['Closed', 'mute'] };
const yearAgo = () => new Date(Date.now() - 365 * 864e5).toLocaleDateString('en-CA');
function Scorecard({ go, toast }: Ctx) {
  const [p, setP] = useState({ from: yearAgo(), to: new Date().toLocaleDateString('en-CA') }); const { data } = useLoad<any>(`/api/vms/performance?from=${p.from}&to=${p.to}`);
  const [sel, setSel] = useState(''); const { data: d, reload } = useLoad<any>(sel ? `/api/vms/performance/${sel}?from=${p.from}&to=${p.to}` : null);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const raise = async () => { setMsg(''); try { const r = await send('POST', '/api/vms/scars', { ...f, ledger_id: sel }); toast(`${r.number} sent to the supplier`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows: any[] = data?.suppliers ?? []; const c = data?.counts;
  const exp = () => csv('Supplier Scorecard', [['Supplier', 'MSME', 'Grade', 'Score', 'On time %', 'In full %', 'Quality %', 'Price %', 'Response %', 'Deliveries', 'Open corrective actions'], ...rows.map(r => [r.name, r.msme_type ?? '', r.grade ?? '', r.score ?? '', r.on_time ?? '', r.in_full ?? '', r.quality ?? '', r.price ?? '', r.response ?? '', r.deliveries.total, r.open_scars])]);
  return <>
    <Head title="Supplier Scorecard" text="Each supplier scored from your own records: deliveries on time against the PO date (30), PO lines received in full by that date (20), quantity accepted at receipt inspection (30), bills at the PO rate (10) and tenders or RFQs answered (10). A measure with no data is left out. Grade A 85+, B 70+, C 50+, else D. Suppliers see their own score in the vendor portal."
      tools={<><input className="in" type="date" aria-label="from" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /><input className="in" type="date" aria-label="to" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="VSS1" go={go} />
    {c && <section className="kp">{[['Grade A', c.A], ['Grade B', c.B], ['Grade C', c.C], ['Grade D', c.D], ['Open Corrective Actions', c.open_scars]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp grid"><thead><tr><th>Supplier</th><th>Grade</th><th className="num">Score</th><th className="num">On Time</th><th className="num">In Full</th><th className="num">Quality</th><th className="num">Price</th><th className="num">Response</th></tr></thead>
      <tbody>{rows.length ? rows.map(r => <tr key={r.ledger_id} className={r.ledger_id === sel ? 'sel' : ''} tabIndex={0} onClick={() => setSel(r.ledger_id)} onKeyDown={e => e.key === 'Enter' && setSel(r.ledger_id)}>
        <td>{r.name}<small>{r.deliveries.total} deliveries{r.msme_type ? ` · ${r.msme_type}` : ''}{r.open_scars ? ` · ${r.open_scars} open corrective action` : ''}</small></td><td><Grade g={r.grade} /></td><td className="num">{r.score ?? ''}</td>
        <td className="num">{pc(r.on_time)}</td><td className="num">{pc(r.in_full)}</td><td className="num">{pc(r.quality)}</td><td className="num">{pc(r.price)}</td><td className="num">{pc(r.response)}</td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'No purchase orders, receipts, inspections, bills or tenders in this period.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {d && <div className="col view"><div className="cd"><h2 data-sn="1">{d.name}</h2>
        <p><Grade g={d.grade} /> {d.score != null ? `Score ${d.score} from ${d.measured.length} measures` : 'Nothing to score yet'}</p>
        <h3>Late Deliveries</h3>{d.late.length ? <table className="rp"><tbody>{d.late.map((l: any) => <tr key={l.grn + l.po}><td>{l.grn}<small>{ddmmyyyy(l.date)}</small></td><td>{l.po}<small>due {ddmmyyyy(l.due)}</small></td><td className="num">{l.days_late} days late</td></tr>)}</tbody></table> : <p className="note">None.</p>}
        <h3>Rejected at Inspection</h3>{d.rejects.length ? <table className="rp"><tbody>{d.rejects.map((q: any) => <tr key={q.number}><td>{q.number}<small>{ddmmyyyy(q.date)}</small></td><td>{q.item}<small>{q.reason ?? ''}</small></td><td className="num">{q.rejected} of {q.inspected}</td></tr>)}</tbody></table> : <p className="note">None.</p>}
        <h3>Corrective Actions</h3>{d.scars.length ? <table className="rp"><tbody>{d.scars.map((s: any) => <tr key={s.id}><td>{s.number}<small>{s.title}</small></td><td><span className={'pill ' + SCS[s.status][1]}>{SCS[s.status][0]}</span></td></tr>)}</tbody></table> : <p className="note">None.</p>}
        {f ? <><div className="fg">
          <label className="fld"><span>Title</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} autoFocus /></label>
          <label className="fld"><span>About</span><select className="in" value={f.source} onChange={e => setF({ ...f, source: e.target.value })}><option value="quality">Quality</option><option value="delivery">Delivery</option><option value="price">Price</option><option value="manual">Other</option></select></label>
          <label className="fld"><span>Reference</span><input className="in" placeholder="GRN, inspection or PO number" value={f.ref} onChange={e => setF({ ...f, ref: e.target.value })} /></label>
          <label className="fld"><span>Reply By</span><input className="in" type="date" value={f.due_on} onChange={e => setF({ ...f, due_on: e.target.value })} /></label>
          <label className="fld wide"><span>What Went Wrong</span><textarea className="in" rows={3} value={f.issue} onChange={e => setF({ ...f, issue: e.target.value })} /></label></div><Err msg={msg} />
          <div className="foot"><button className="btn" onClick={() => setF(null)}>Cancel</button><span className="r"></span><button className="btn p" onClick={raise}>Send to Supplier</button></div></>
          : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => setF({ title: '', source: d.rejects.length ? 'quality' : d.late.length ? 'delivery' : 'manual', ref: d.rejects[0]?.number ?? d.late[0]?.grn ?? '', due_on: new Date(Date.now() + 14 * 864e5).toLocaleDateString('en-CA'), issue: '' })}>Ask for Corrective Action</button></div>}
      </div></div>}
    </div></>;
}
function Scars({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/vms/scars'); const [show, setShow] = useState('responded'); const [note, setNote] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const act = async (s: any, what: 'close' | 'reopen') => { setMsg(''); try { await send('POST', `/api/vms/scars/${s.id}/${what}`, { note: note[s.id] ?? '' }); toast(what === 'close' ? `${s.number} closed` : `${s.number} sent back to the supplier`); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = (data ?? []).filter(s => show === 'all' || s.status === show);
  const exp = () => data && csv('Corrective Actions', [['Number', 'Supplier', 'Title', 'About', 'Reference', 'Raised', 'Reply by', 'Status', 'Root cause', 'Action', 'Action by', 'Rounds', 'Note'], ...data.map(s => [s.number, s.supplier, s.title, s.source, s.ref ?? '', s.raised_on, s.due_on, s.status, s.root_cause ?? '', s.action ?? '', s.action_by ?? '', s.rounds, s.close_note ?? ''])]);
  return <>
    <Head title="Corrective Actions" text="Corrective action requests (SCAR) sent to suppliers for late, short or rejected supplies. The supplier answers from the vendor portal with the root cause and the action. Close it once you have checked the fix, or send it back with what is still missing. Raise one from the Supplier Scorecard."
      tools={<><select className="in" aria-label="show" value={show} onChange={e => setShow(e.target.value)}><option value="responded">Answered</option><option value="open">Waiting for supplier</option><option value="closed">Closed</option><option value="all">All</option></select><button className="btn" onClick={exp} disabled={!data}>Export</button></>} />
    <Tabs t="VSC1" go={go} />
    <div className="cd"><div className="tw"><table className="rp grid"><thead><tr><th>Request</th><th>Supplier</th><th>Problem</th><th>Supplier's Answer</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows.length ? rows.map(s => <tr key={s.id}><td>{s.number}<small>{ddmmyyyy(s.raised_on)}{s.ref ? ` · ${s.ref}` : ''}</small></td><td>{s.supplier}</td><td className="wr">{s.title}<small>{s.issue}</small></td>
        <td className="wr">{s.root_cause ? <>{s.root_cause}<small>{s.action}{s.action_by ? ` · by ${ddmmyyyy(s.action_by)}` : ''}</small></> : ''}</td>
        <td><span className={'pill ' + SCS[s.status][1]}>{SCS[s.status][0]}</span><small>{s.status === 'open' ? `reply by ${ddmmyyyy(s.due_on)}${s.overdue ? ' · overdue' : ''}` : ''}{s.rounds ? ` · sent back ${s.rounds}×` : ''}</small>{s.status === 'closed' && s.close_note ? <small className="wr">{s.close_note}</small> : null}</td>
        <td>{s.status === 'responded' && <><input className="in" aria-label={'note ' + s.number} placeholder="How it was checked, or what is missing" value={note[s.id] ?? ''} onChange={e => setNote({ ...note, [s.id]: e.target.value })} onKeyDown={e => e.key === 'Enter' && act(s, 'close')} />
          <button className="btn p" onClick={() => act(s, 'close')}>Close</button><button className="btn" onClick={() => act(s, 'reopen')}>Send Back</button></>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div><Err msg={msg} /></div>
  </>;
}
function Announcements({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/vms/announcements'); const { data: set } = useLoad<any>('/api/vms/settings');
  const blankA = () => ({ title: '', body: '', category: '', from_on: new Date().toLocaleDateString('en-CA'), to_on: new Date(Date.now() + 30 * 864e5).toLocaleDateString('en-CA') });
  const [f, setF] = useState<any>(blankA); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('POST', '/api/vms/announcements', f); toast('Shown to suppliers in the vendor portal'); setF(blankA()); reload(); } catch (e: any) { setMsg(e.message); } };
  const end = async (a: any) => { try { await send('POST', `/api/vms/announcements/${a.id}/end`, {}); toast('Taken down'); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Supplier Announcements" text="Notices shown on the vendor portal home page: shutdowns, new drawings or specifications, policy changes. Send to all suppliers or only to those approved in one category. You see how many suppliers have read each one." />
    <Tabs t="VSN1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp grid"><thead><tr><th>Announcement</th><th>For</th><th>Shown</th><th className="num">Read By</th><th></th></tr></thead>
      <tbody>{data?.length ? data.map(a => <tr key={a.id}><td className="wr">{a.title}<small>{a.body}</small></td><td>{a.category ?? 'All suppliers'}</td><td>{ddmmyyyy(a.from_on)} to {ddmmyyyy(a.to_on)}<small>{a.live ? 'showing now' : ''}</small></td><td className="num">{a.reads}</td>
        <td>{a.live && <button className="btn" onClick={() => end(a)}>Take Down</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No announcement yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="1">New Announcement</h2><div className="fg">
        <label className="fld wide"><span>Title</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld wide"><span>Message</span><textarea className="in" rows={4} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label>
        <label className="fld"><span>For</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="">All suppliers</option>{(set?.categories ?? []).map((c: string) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="fld"><span>From</span><input className="in" type="date" value={f.from_on} onChange={e => setF({ ...f, from_on: e.target.value })} /></label>
        <label className="fld"><span>To</span><input className="in" type="date" value={f.to_on} onChange={e => setF({ ...f, to_on: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Publish</button></div></div></div>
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

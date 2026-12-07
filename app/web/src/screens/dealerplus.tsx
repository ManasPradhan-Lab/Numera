// DMS-05..08 Dealer management, deeper (Sales › Dealers): DAP1 Dealer Applications (KYC checks, approve into a dealer),
// TGT1 Territories and Targets, DRT1 Dealer Returns (credit notes against the dealer's invoices), DPN1 Dealer Payments
// (payment notes booked as receipts). Public: DealerApply at #/dealer-apply/<token>; DealerAccount sits inside the dealer's link page.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { DAP1: 'Dealer Applications', TGT1: 'Territories and Targets', DRT1: 'Dealer Returns', DPN1: 'Dealer Payments' };
const STATE: Record<string, [string, string]> = { submitted: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], requested: ['Asked', 'warn'], credited: ['Credited', 'ok'], reported: ['To check', 'warn'], booked: ['Booked', 'ok'] };
const TIER: Record<string, string> = { distributor: 'Distributor', dealer: 'Dealer', retailer: 'Retailer' };
const LEVEL: Record<string, string> = { zone: 'Zone', region: 'Region', area: 'Area' };
const WHY: Record<string, string> = { damaged: 'Damaged', expired: 'Expired', excess: 'Excess stock', wrong: 'Wrong item sent', quality: 'Quality complaint' };
const MODE: Record<string, string> = { neft: 'NEFT', rtgs: 'RTGS', imps: 'IMPS', upi: 'UPI', cheque: 'Cheque', cash: 'Cash' };
const DOCS: Record<string, string> = { gst: 'GST certificate', pan: 'PAN card', cheque: 'Cancelled cheque', shop: 'Shop photo', other: 'Other' };
const today = () => new Date().toLocaleDateString('en-CA');
const rs = (n: number | null | undefined) => '₹' + (amt(n ?? 0) || '0');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const linkFor = (path: string) => `${location.origin}${location.pathname}${path}`;
const pct = (n: number | null) => n == null ? '' : <span className={n >= 100 ? 'pos-t' : n < 50 ? 'neg-t' : ''}>{n}%</span>;
const pget = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const ppost = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('Could not read the file')); r.readAsDataURL(f); });

export function DealerMoreScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'DAP1';
  return <div>
    <div className="path">Sales › Dealers › <b>{TABS[t]}</b></div>
    {t === 'DAP1' && <Applications {...c} />}{t === 'TGT1' && <Targets {...c} />}{t === 'DRT1' && <Returns {...c} />}{t === 'DPN1' && <Payments {...c} />}
  </div>;
}
// UX-48: the tiles reload whenever the screen's own list reloads (after Approve, Book Receipt, Make Credit Notes...).
function Summary({ tick }: { tick?: unknown }) {
  const { data: s, reload } = useLoad<any>('/api/dms/more-summary'); const [first, setFirst] = useState(true);
  useEffect(() => { if (first) setFirst(false); else reload(); }, [tick]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  return <section className="kp">{[['Applications Waiting', s.apps], ['Returns Open', s.returns], ['Payments to Book', `${s.pays} · ${rs(s.pay_amt)}`], ['This Month vs Target', s.pct == null ? rs(s.primary) : `${rs(s.primary)} · ${s.pct}%`]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// ---------- DAP1 ----------
function Applications({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/dealer-applications'); const { data: link, reload: relink } = useLoad<any>('/api/dealer-apply-link');
  const { data: terr } = useLoad<any[]>('/api/dms/territories'); const { data: men } = useLoad<any[]>('/api/salesmen'); const { data: dealers } = useLoad<any[]>('/api/dealers');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState(''); const [made, setMade] = useState<any>(null);
  const open = async (id: string) => { setMsg(''); try { const a = await send('GET', `/api/dealer-applications/${id}`); setSel(a); setF({ tier: a.tier, territory_id: a.territory_id ?? '', credit_limit: '', credit_days: '30', salesman_id: '', parent_id: '', min_order: '', override: false, note: '', reason: '' }); } catch (e: any) { toast(e.message); } };
  const act = async (what: 'approve' | 'reject') => { setMsg(''); try { await send('POST', `/api/dealer-applications/${sel.id}/${what}`, what === 'reject' ? { reason: f.reason } : f); toast(what === 'approve' ? `${sel.firm} is now a dealer` : 'Application rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const mk = async () => { try { setMade(await send('POST', '/api/dealer-apply-link', {})); relink(); } catch (e: any) { toast(e.message); } };
  const exp = () => list && csv('Dealer Applications', [['Number', 'Date', 'Firm', 'Mobile', 'GSTIN', 'Tier', 'Territory', 'Status', 'Flags'], ...list.map(a => [a.number, a.date, a.firm, a.phone, a.gstin ?? '', TIER[a.tier], a.territory ?? '', STATE[a.status][0], a.flags])]);
  const bad = sel ? sel.checks.filter((x: any) => !x.ok && x.key !== 'docs' && !(x.key === 'gstin' && !sel.gstin)) : [];
  return <>
    <Head title="Dealer Applications" text="New dealers apply through one link you share (WhatsApp, website, field staff): firm, GSTIN, PAN, bank and documents. Numera checks the GSTIN check character, the PAN inside it, the state, duplicates and the documents. Approving makes the customer ledger and the dealer in one step."
      tools={<><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={mk}>{link?.live ? 'New Application Link' : 'Make Application Link'}</button></>} />
    <Tabs t="DAP1" go={go} /><Summary tick={list} />
    {made && <div className="cd"><h2 data-sn="1">Share This Application Link</h2><p className="note">Anyone with it can apply until {ddmmyyyy(made.expires)}. Making a new link stops the old one.</p>
      <div className="tw"><table className="rp"><tbody><tr><td className="mono"><small>{linkFor(made.path)}</small></td><td><button className="btn" onClick={() => navigator.clipboard?.writeText(linkFor(made.path)).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button>
        <button className="btn" onClick={() => send('DELETE', '/api/dealer-apply-link').then(() => { setMade(null); relink(); toast('Link withdrawn'); })}>Withdraw</button><button className="btn" onClick={() => setMade(null)}>Hide</button></td></tr></tbody></table></div></div>}
    {!made && link && <p className="note">{link.live ? `An application link is live till ${ddmmyyyy(link.expires)}.` : 'No application link is live.'}</p>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Application</th><th>Firm</th><th>GSTIN</th><th>Tier · Territory</th><th className="num">Monthly ₹</th><th>Checks</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(a => <tr key={a.id} className="click" onClick={() => open(a.id)}><td className="mono">{a.number}<small>{ddmmyyyy(a.date)}</small></td><td>{a.firm}<small>{a.person ?? ''} {a.phone}</small></td><td className="mono">{a.gstin ?? <small>unregistered</small>}</td>
        <td>{TIER[a.tier]}<small>{a.territory ?? ''}</small></td><td className="num">{amt(a.monthly)}</td><td>{a.status === 'submitted' ? (a.flags ? <span className="pill bad">{a.flags} to see</span> : <span className="pill ok">Clear</span>) : ''}<small>{a.docs} documents</small></td><td><Pill s={a.status} />{a.reason ? <small>{a.reason}</small> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No applications yet. Make the application link and share it.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number} · {sel.firm}</h2>
        <div className="tw"><table className="rp"><tbody>
          <tr><td>Contact</td><td>{[sel.person, sel.phone, sel.email].filter(Boolean).join(' · ')}</td></tr>
          <tr><td>Address</td><td className="wr">{[sel.address, sel.city, sel.pin].filter(Boolean).join(', ')}</td></tr>
          <tr><td>GSTIN · PAN</td><td className="mono">{sel.gstin ?? 'none'} · {sel.pan ?? 'none'}</td></tr>
          <tr><td>Bank</td><td>{sel.bank ? `${sel.bank.holder ?? ''} · ${sel.bank.acno ?? ''} · ${sel.bank.ifsc ?? ''} ${sel.bank.bank ?? ''}` : 'not given'}</td></tr>
          <tr><td>Business</td><td className="wr">{sel.monthly ? `About ${rs(sel.monthly)} a month. ` : ''}{sel.shop ?? ''}</td></tr>
          <tr><td>Documents</td><td>{sel.docs.length ? sel.docs.map((d: any) => <a key={d.id} className="btn" href={`/api/dealer-applications/${sel.id}/doc/${d.id}`} target="_blank" rel="noreferrer">{DOCS[d.kind] ?? d.kind}</a>) : 'none'}</td></tr></tbody></table></div>
        <h2 data-sn="3">KYC Checks</h2><div className="tw"><table className="rp"><tbody>{sel.checks.map((x: any) => <tr key={x.key}><td>{x.ok ? <span className="pill ok">OK</span> : <span className="pill bad">See</span>}</td><td className="wr">{x.text}</td></tr>)}</tbody></table></div>
        {sel.status === 'submitted' ? <><div className="fg">
          <label className="fld"><span>Tier</span><select className="in" value={f.tier} onChange={e => setF({ ...f, tier: e.target.value })}>{Object.entries(TIER).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Territory</span><select className="in" value={f.territory_id} onChange={e => setF({ ...f, territory_id: e.target.value })}><option value="">None</option>{(terr ?? []).map(t => <option key={t.id} value={t.id}>{t.name} ({LEVEL[t.level]})</option>)}</select></label>
          <label className="fld"><span>Credit Limit ₹</span><input className="in num" value={f.credit_limit} onChange={e => setF({ ...f, credit_limit: e.target.value })} /></label>
          <label className="fld"><span>Credit Days</span><input className="in num" value={f.credit_days} onChange={e => setF({ ...f, credit_days: e.target.value })} /></label>
          <label className="fld"><span>Salesman</span><select className="in" value={f.salesman_id} onChange={e => setF({ ...f, salesman_id: e.target.value })}><option value="">None</option>{(men ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          {f.tier !== 'distributor' && <label className="fld"><span>Buys Through</span><select className="in" value={f.parent_id} onChange={e => setF({ ...f, parent_id: e.target.value })}><option value="">Direct from us</option>{(dealers ?? []).filter(d => d.tier === 'distributor').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
          <label className="fld"><span>Minimum Order ₹</span><input className="in num" value={f.min_order} onChange={e => setF({ ...f, min_order: e.target.value })} /></label>
          {bad.length > 0 && <><label className="fld chkl"><input type="checkbox" checked={f.override} onChange={e => setF({ ...f, override: e.target.checked })} /> <span>Approve despite the checks</span></label>
            <label className="fld wide"><span>Why</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></>}
          <label className="fld wide"><span>Reason if Rejected</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label></div><Err msg={msg} />
          <div className="foot"><button className="btn" onClick={() => act('reject')}>Reject</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => act('approve')}>Approve as Dealer</button></div></>
          : <><p className="note"><Pill s={sel.status} /> {sel.decided_by ? `by ${sel.decided_by}` : ''}{sel.reason ? `: ${sel.reason}` : ''}</p>
            <div className="foot">{sel.dealer_id && <button className="btn" onClick={() => go('DLR1')}>Open Dealers</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div></>}
      </div></div>}
    </div></>;
}

// ---------- TGT1 ----------
function Targets({ go, toast }: Ctx) {
  const [month, setMonth] = useState(today().slice(0, 7)); const { data: t, reload } = useLoad<any>('/api/dms/targets?month=' + month); const { data: men } = useLoad<any[]>('/api/salesmen');
  const [edit, setEdit] = useState<Record<string, { p: string; s: string }>>({}); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { setEdit({}); }, [month]);
  const all: any[] = t?.territories ?? [];
  const terr: any[] = []; const walk = (pid: string | null) => { for (const x of all.filter(y => (y.parent_id ?? null) === pid)) { terr.push(x); walk(x.id); } }; walk(null);
  for (const x of all) if (!terr.includes(x)) terr.push(x);
  const key = (k: string, v: any) => edit[k] ?? { p: v.t_primary ? String(v.t_primary) : '', s: v.t_secondary ? String(v.t_secondary) : '' };
  const save = async () => { setMsg(''); try { const rows = Object.entries(edit).map(([k, v]) => ({ [k.startsWith('t:') ? 'territory_id' : 'dealer_id']: k.slice(2), primary_value: +v.p || 0, secondary_value: +v.s || 0 }));
    const r = await send('PUT', '/api/dms/targets', { month, rows }); toast(`${r.rows} targets saved`); setEdit({}); reload(); } catch (e: any) { setMsg(e.message); } };
  const copy = async () => { setMsg(''); try { const r = await send('POST', '/api/dms/targets/copy', { month, growth_pct: 0 }); toast(`${r.rows} targets copied from last month`); reload(); } catch (e: any) { setMsg(e.message); } };
  const place = async (dealer_id: string, territory_id: string) => { try { await send('PUT', '/api/dms/dealer-area', { dealer_id, territory_id }); reload(); } catch (e: any) { toast(e.message); } };
  const saveT = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/dms/territories/${f.id}`, f); else await send('POST', '/api/dms/territories', f); toast('Territory saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const delT = async () => { setMsg(''); try { await send('DELETE', `/api/dms/territories/${f.id}`); toast('Territory removed'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const depth = (x: any) => { let n = 0, p = x.parent_id; while (p && n < 3) { n++; p = terr.find(y => y.id === p)?.parent_id; } return n; };
  const exp = () => t && csv('Dealer Targets ' + month, [['Dealer', 'Territory', 'Target primary', 'Billed', '%', 'Target secondary', 'Secondary'], ...t.dealers.map((d: any) => [d.name, d.territory ?? '', d.t_primary, d.primary, d.pct ?? '', d.t_secondary, d.secondary])]);
  const inp = (k: string, v: any, w: 'p' | 's') => <input className="in num" aria-label={`target ${w} ${v.name}`} value={key(k, v)[w]} onChange={e => setEdit({ ...edit, [k]: { ...key(k, v), [w]: e.target.value } })} />;
  return <>
    <Head title="Territories and Targets" text="Set up zones, regions and areas with their managers, place each dealer in an area, and give monthly targets for primary billing (our invoices to the dealer, less returns) and secondary sales (what the dealer reports selling). Areas roll up into regions and zones; a territory without its own target shows the sum of its dealers' targets."
      tools={<><input className="in" type="month" aria-label="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} /><button className="btn" onClick={exp} disabled={!t}>Export</button><button className="btn" onClick={copy}>Copy Last Month</button>
        <button className="btn" onClick={() => { setMsg(''); setF({ code: '', name: '', level: 'area', parent_id: '', manager_id: '' }); }}>Add Territory</button></>} />
    <Tabs t="TGT1" go={go} /><Summary tick={t} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Territories</h2><div className="tw"><table className="rp"><thead><tr><th>Territory</th><th>Manager</th><th className="num">Dealers</th><th className="num">Target ₹</th><th className="num">Billed ₹</th><th className="num">Done</th><th className="num">Secondary ₹</th></tr></thead>
        <tbody>{terr.length ? terr.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF({ ...x, parent_id: x.parent_id ?? '', manager_id: x.manager_id ?? '' }); }}><td style={{ paddingLeft: 8 + depth(x) * 16 }}>{x.name}<small>{x.code} · {LEVEL[x.level]}</small></td><td>{x.manager ?? ''}</td><td className="num">{x.dealers}</td>
          <td className="num" onClick={e => e.stopPropagation()}>{inp('t:' + x.id, { ...x, t_primary: x.own_target ? x.t_primary : 0, t_secondary: x.own_target ? x.t_secondary : 0 }, 'p')}{!x.own_target && x.t_primary ? <small>dealers {amt(x.t_primary)}</small> : null}</td>
          <td className="num">{amt(x.primary)}</td><td className="num">{pct(x.pct)}</td><td className="num">{amt(x.secondary)}</td></tr>)
          : <tr><td colSpan={7} className="empty">{t ? 'No territories yet. Start with Add Territory: zones first, then regions and areas under them.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Dealers in {new Date(month + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><div className="tw"><table className="rp grid"><thead><tr><th>Dealer</th><th>Area</th><th className="num">Target Billing ₹</th><th className="num">Billed ₹</th><th className="num">Done</th><th className="num">Target Secondary ₹</th><th className="num">Secondary ₹</th></tr></thead>
        <tbody>{t?.dealers.length ? t.dealers.map((d: any) => <tr key={d.dealer_id}><td>{d.name}<small>{TIER[d.tier]}</small></td>
          <td><select className="in" aria-label={'area ' + d.name} value={d.territory_id ?? ''} onChange={e => place(d.dealer_id, e.target.value)}><option value="">None</option>{terr.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
          <td>{inp('d:' + d.dealer_id, d, 'p')}</td><td className="num">{amt(d.primary)}</td><td className="num">{pct(d.pct)}</td><td>{inp('d:' + d.dealer_id, d, 's')}</td><td className="num">{amt(d.secondary)}</td></tr>)
          : <tr><td colSpan={7} className="empty">{t ? 'No dealers set up yet.' : 'Loading…'}</td></tr>}</tbody>
        {t?.dealers.length ? <tfoot><tr><td colSpan={2}>Total</td><td className="num">{amt(t.total.t_primary)}</td><td className="num">{amt(t.total.primary)}</td><td></td><td></td><td className="num">{amt(t.total.secondary)}</td></tr></tfoot> : null}</table></div>
        <Err msg={f ? '' : msg} /><div className="foot"><span className="r">{Object.keys(edit).length ? `${Object.keys(edit).length} changed` : ''}</span><button className="btn p" disabled={!Object.keys(edit).length} onClick={save}>Save Targets</button></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? 'Territory ' + f.code : 'Add Territory'}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>
        <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Level</span><select className="in" value={f.level} onChange={e => setF({ ...f, level: e.target.value })}>{Object.entries(LEVEL).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Under</span><select className="in" value={f.parent_id} onChange={e => setF({ ...f, parent_id: e.target.value })}><option value="">Top level</option>{terr.filter(x => x.id !== f.id && x.level !== 'area').map(x => <option key={x.id} value={x.id}>{x.name} ({LEVEL[x.level]})</option>)}</select></label>
        <label className="fld"><span>Manager</span><select className="in" value={f.manager_id} onChange={e => setF({ ...f, manager_id: e.target.value })}><option value="">None</option>{(men ?? []).map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div><Err msg={msg} />
        <div className="foot">{f.id && <button className="btn" onClick={delT}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn" onClick={saveT}>Save Territory</button></div></div></div>}
    </div></>;
}

// ---------- DRT1 ----------
function Returns({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/dealer-returns'); const { data: dealers } = useLoad<any[]>('/api/dealers'); const { data: items } = useLoad<any[]>('/api/items');
  const [sel, setSel] = useState<any>(null); const [plan, setPlan] = useState<any>(null); const [why, setWhy] = useState(''); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const open = async (r: any) => { setMsg(''); setWhy(''); setF(null); setSel(r); setPlan(r.status === 'approved' || r.status === 'requested' ? await send('GET', `/api/dealer-returns/${r.id}/plan`).catch(() => null) : null); };
  const act = async (a: string) => { setMsg(''); try { const r = await send('POST', `/api/dealer-returns/${sel.id}/${a}`, { reason: why }); toast(a === 'credit' ? `Credit notes ${r.notes.map((n: any) => n.number).join(', ')} made` : a === 'approve' ? 'Return approved' : 'Return rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const add = async () => { setMsg(''); try { const r = await send('POST', '/api/dealer-returns', { dealer_id: f.dealer_id, date: f.date, note: f.note, lines: f.lines.filter((l: any) => l.item_id && +l.qty > 0) }); toast(`${r.number} noted`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const goods = (items ?? []).filter((i: any) => !i.is_service);
  return <>
    <Head title="Dealer Returns" text="Goods a dealer sends back: damaged, expired, excess or wrong. Dealers ask on their link or you note it here. Approve it, then make the credit notes: Numera finds the dealer's own invoices for those items, newest first, and makes a sales return against each at the original rate and GST, inside the time allowed for credit notes."
      tools={<button className="btn" onClick={() => { setSel(null); setMsg(''); setF({ dealer_id: '', date: today(), note: '', lines: [{ item_id: '', qty: '', reason: 'damaged' }] }); }}>Note a Return</button>} />
    <Tabs t="DRT1" go={go} /><Summary tick={list} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Return</th><th>Dealer</th><th>Items</th><th>From</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(r => <tr key={r.id} className="click" onClick={() => open(r)}><td className="mono">{r.number}<small>{ddmmyyyy(r.date)}</small></td><td>{r.dealer}</td><td className="wr">{r.lines.map((l: any) => `${l.item} ${l.qty} (${WHY[l.reason] ?? l.reason})`).join(', ')}</td>
        <td>{r.source === 'link' ? 'Dealer link' : 'Office'}</td><td><Pill s={r.status} />{r.notes.length ? <small>{r.notes.map((n: any) => n.number).join(', ')}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No dealer returns yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.dealer}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th>Why</th></tr></thead><tbody>{sel.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}</td><td className="num">{l.qty} {l.uqc ?? ''}</td><td>{WHY[l.reason] ?? l.reason}</td></tr>)}</tbody></table></div>
        {sel.note ? <p className="note">{sel.note}</p> : null}
        {plan && <><p className="note">Credit notes will be made against:</p><div className="tw"><table className="rp"><tbody>{plan.plans.map((p: any) => <tr key={p.invoice_id}><td className="mono">{p.number}</td><td>{p.lines.map((l: any) => `line ${l.line_no}: ${l.qty}`).join(', ')}</td></tr>)}
          {plan.short.map((s: any) => <tr key={s.item_id}><td colSpan={2} className="neg-t">{s.item}: {s.qty} more than billed to this dealer and still open</td></tr>)}</tbody></table></div></>}
        {sel.notes.length ? <p className="note">Credited by {sel.notes.map((n: any) => `${n.number} (against ${n.invoice})`).join(', ')}.</p> : null}
        {sel.status === 'requested' && <div className="fg"><label className="fld wide"><span>Reason if Rejected</span><input className="in" value={why} onChange={e => setWhy(e.target.value)} /></label></div>}<Err msg={msg} />
        <div className="foot">{sel.status === 'requested' && <button className="btn" onClick={() => act('reject')}>Reject</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'requested' && <button className="btn p" onClick={() => act('approve')}>Approve</button>}{sel.status === 'approved' && <button className="btn p" onClick={() => act('credit')}>Make Credit Notes</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Note a Dealer Return</h2><div className="fg">
        <label className="fld"><span>Dealer</span><select className="in" autoFocus value={f.dealer_id} onChange={e => setF({ ...f, dealer_id: e.target.value })}><option value="">Choose…</option>{(dealers ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th>Why</th></tr></thead><tbody>{f.lines.map((l: any, i: number) => { const up = (k: string, v: string) => setF({ ...f, lines: f.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x).concat(i === f.lines.length - 1 && k === 'item_id' && v ? [{ item_id: '', qty: '', reason: 'damaged' }] : []) });
          return <tr key={i}><td><select className="in" aria-label={'item ' + (i + 1)} value={l.item_id} onChange={e => up('item_id', e.target.value)}><option value="">Choose…</option>{goods.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
            <td><input className="in num" aria-label={'qty ' + (i + 1)} value={l.qty} onChange={e => up('qty', e.target.value)} /></td><td><select className="in" aria-label={'why ' + (i + 1)} value={l.reason} onChange={e => up('reason', e.target.value)}>{Object.entries(WHY).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td></tr>; })}</tbody></table></div>
        <div className="fg"><label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={add}>Save Return</button></div></div></div>}
    </div></>;
}

// ---------- DPN1 ----------
function Payments({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/dealer-payments'); const { data: dealers } = useLoad<any[]>('/api/dealers'); const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const banks = (ledgers ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const [sel, setSel] = useState<any>(null); const [plan, setPlan] = useState<any>(null); const [x, setX] = useState<any>({}); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const open = async (p: any) => { setMsg(''); setF(null); setSel(p); setX({ bank_ledger_id: '', date: p.date, reason: '' }); setPlan(p.status === 'reported' ? await send('GET', `/api/dealer-payments/${p.id}/plan`).catch(() => null) : null); };
  const act = async (a: string) => { setMsg(''); try { const r = await send('POST', `/api/dealer-payments/${sel.id}/${a}`, x); toast(a === 'book' ? `Receipt ${r.voucher} made` : 'Payment note rejected'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const add = async () => { setMsg(''); try { const r = await send('POST', '/api/dealer-payments', f); toast(`${r.number} noted`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Dealer Payments', [['Number', 'Date', 'Dealer', 'Amount', 'Mode', 'UTR', 'From', 'Status', 'Receipt'], ...list.map(p => [p.number, p.date, p.dealer, p.amount, MODE[p.mode], p.utr ?? '', p.source, STATE[p.status][0], p.voucher ?? ''])]);
  return <>
    <Head title="Dealer Payments" text="Payments dealers tell us they have made (on their link, or noted by the office or field staff) with the UTR or cheque number. Check it in the bank, then book it: a receipt is made into the bank you choose, set against the dealer's oldest open bills first, and the rest on account."
      tools={<><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn" onClick={() => { setSel(null); setMsg(''); setF({ dealer_id: '', date: today(), amount: '', mode: 'neft', utr: '', note: '' }); }}>Note a Payment</button></>} />
    <Tabs t="DPN1" go={go} /><Summary tick={list} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Note</th><th>Dealer</th><th className="num">Amount</th><th>Mode · UTR</th><th>From</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" onClick={() => open(p)}><td className="mono">{p.number}<small>{ddmmyyyy(p.date)}</small></td><td>{p.dealer}</td><td className="num">{amt(p.amount)}</td><td>{MODE[p.mode]}<small className="mono">{p.utr ?? ''}</small></td>
        <td>{p.source === 'link' ? 'Dealer link' : p.source === 'field' ? 'Field' : 'Office'}</td><td><Pill s={p.status} />{p.voucher ? <small>{p.voucher}</small> : p.reason ? <small>{p.reason}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No payment notes yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.dealer}</h2><p className="note">{rs(sel.amount)} by {MODE[sel.mode]}{sel.utr ? `, ${sel.utr}` : ''}, on {ddmmyyyy(sel.date)}.{sel.note ? ' ' + sel.note : ''}</p>
        {plan && <><p className="note">It will be set against:</p><div className="tw"><table className="rp"><tbody>{plan.refs.map((r: any, i: number) => <tr key={i}><td>{r.ref_type === 'against' ? r.bill_name : 'On account'}</td><td className="num">{amt(r.amount)}</td></tr>)}</tbody></table></div></>}
        {sel.status === 'reported' && <div className="fg"><label className="fld"><span>Into</span><select className="in" autoFocus value={x.bank_ledger_id} onChange={e => setX({ ...x, bank_ledger_id: e.target.value })}><option value="">Choose bank…</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>Date in Bank</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="fld wide"><span>Reason if Rejected</span><input className="in" value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>}<Err msg={msg} />
        <div className="foot">{sel.status === 'reported' && <button className="btn" onClick={() => act('reject')}>Reject</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>{sel.status === 'reported' && <button className="btn p" onClick={() => act('book')}>Book Receipt</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Note a Dealer Payment</h2><div className="fg">
        <label className="fld"><span>Dealer</span><select className="in" autoFocus value={f.dealer_id} onChange={e => setF({ ...f, dealer_id: e.target.value })}><option value="">Choose…</option>{(dealers ?? []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>Amount ₹</span><input className="in num" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label className="fld"><span>Mode</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{Object.entries(MODE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>UTR / Cheque No.</span><input className="in" value={f.utr} onChange={e => setF({ ...f, utr: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={add}>Save</button></div></div></div>}
    </div></>;
}

// ---------- public: dealer application ----------
export function DealerApply({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(''); const [busy, setBusy] = useState(false);
  const [f, setF] = useState<any>({ firm: '', person: '', phone: '', email: '', gstin: '', pan: '', address: '', city: '', pin: '', tier: 'dealer', territory_id: '', monthly: '', shop: '', bank: { holder: '', acno: '', ifsc: '', bank: '' } });
  const [files, setFiles] = useState<Record<string, File | null>>({});
  useEffect(() => { pget('/api/portal/dealer-apply/' + token).then(setD, e => setErr(e.message)); }, [token]);
  const submit = async () => { setMsg(''); setBusy(true); try { const docs = []; for (const [kind, file] of Object.entries(files)) if (file) { if (file.size > 2 * 1024 * 1024) throw new Error(`${file.name} is larger than 2 MB`); docs.push({ kind, name: file.name, file: await readFile(file) }); }
    const r = await ppost('/api/portal/dealer-apply/' + token, { ...f, docs }); setDone(`Thank you. Your application ${r.number} has reached ${d.company}. They will call you on ${f.phone}.`); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  if (done) return <div className="pt-wrap"><div className="pt-head"><div><span>Dealer application</span><h1>{d.company}</h1></div></div><div className="cd"><p className="note">{done}</p></div></div>;
  const fld = (k: string, label: string, extra: any = {}) => <label className={'fld' + (extra.wide ? ' wide' : '')}><span>{label}</span><input className="in" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...(extra.attrs || {})} /></label>;
  return <div className="pt-wrap" style={{ '--sn': '"DAA1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Dealer application</span><h1>{d.company}</h1><p>Apply to become a dealer or distributor. It takes five minutes.</p></div></div>
    <div className="cd"><h2 data-sn="1">Your Firm</h2><div className="fg">{fld('firm', 'Firm Name', { wide: true, attrs: { autoFocus: true } })}{fld('person', 'Owner / Contact Person')}{fld('phone', 'Mobile', { attrs: { inputMode: 'tel' } })}{fld('email', 'E-mail', { attrs: { type: 'email' } })}
      {fld('gstin', 'GSTIN (if registered)')}{fld('pan', 'PAN')}{fld('address', 'Shop Address', { wide: true })}{fld('city', 'City')}{fld('pin', 'PIN Code', { attrs: { inputMode: 'numeric' } })}
      <label className="fld"><span>Apply As</span><select className="in" value={f.tier} onChange={e => setF({ ...f, tier: e.target.value })}>{Object.entries(TIER).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      {d.territories.length ? <label className="fld"><span>Area</span><select className="in" value={f.territory_id} onChange={e => setF({ ...f, territory_id: e.target.value })}><option value="">Choose…</option>{d.territories.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label> : null}
      {fld('monthly', 'Expected Monthly Purchase ₹', { attrs: { inputMode: 'decimal' } })}{fld('shop', 'Shop Owned or Rented, Years in Trade', { wide: true })}</div></div>
    <div className="cd"><h2 data-sn="2">Bank Account for Refunds and Schemes</h2><div className="fg">{(['holder', 'acno', 'ifsc', 'bank'] as const).map(k => <label key={k} className="fld"><span>{{ holder: 'Account Holder', acno: 'Account Number', ifsc: 'IFSC', bank: 'Bank' }[k]}</span>
      <input className="in" value={f.bank[k]} onChange={e => setF({ ...f, bank: { ...f.bank, [k]: e.target.value } })} /></label>)}</div></div>
    <div className="cd"><h2 data-sn="3">Documents (PDF or photo, up to 2 MB each)</h2><div className="fg">{Object.entries(d.docs).map(([k, n]) => <label key={k} className="fld"><span>{n as string}</span><input className="in" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFiles({ ...files, [k]: e.target.files?.[0] ?? null })} /></label>)}</div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Send Application'}</button></div></div>
  </div>;
}

// ---------- on the dealer's own link: account, payment, return ----------
export function DealerAccount({ token, items }: { token: string; items: { id: string; name: string }[] }) {
  const [a, setA] = useState<any>(null); const [p, setP] = useState<any>({ amount: '', mode: 'neft', utr: '', date: today(), note: '' }); const [r, setR] = useState<any>({ q: {}, why: {}, note: '' }); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = () => pget(`/api/portal/dealer/${token}/account`).then(setA, e => setMsg(e.message));
  useEffect(() => { load(); }, [token]);
  const act = async (fn: () => Promise<any>, m: (x: any) => string) => { setMsg(''); setDone(''); try { const x = await fn(); setDone(m(x)); load(); } catch (e: any) { setMsg(e.message); } };
  if (!a) return msg ? <Err msg={msg} /> : null;
  const s = a.statement;
  return <>
    <div className="cd"><h2 data-sn="6">Open Bills</h2><div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">To Pay</th></tr></thead><tbody>{a.bills.length ? a.bills.map((b: any) => <tr key={b.bill}><td className="mono">{b.bill}</td><td>{ddmmyyyy(b.date)}</td>
      <td>{ddmmyyyy(b.due)}{b.late_days ? <small className="neg-t">{b.late_days} days late</small> : null}</td><td className="num">{amt(b.pending)}</td></tr>) : <tr><td colSpan={4} className="empty">Nothing to pay. Thank you.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="7">Tell Us You Have Paid</h2><div className="fg">
      <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="decimal" value={p.amount} onChange={e => setP({ ...p, amount: e.target.value })} /></label>
      <label className="fld"><span>Paid By</span><select className="in" value={p.mode} onChange={e => setP({ ...p, mode: e.target.value })}>{Object.entries(MODE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>UTR / Cheque No.</span><input className="in" value={p.utr} onChange={e => setP({ ...p, utr: e.target.value })} /></label>
      <label className="fld"><span>Date</span><DateInput className="in" value={p.date} onChange={e => setP({ ...p, date: e.target.value })} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => ppost(`/api/portal/dealer/${token}/payment`, p), x => { setP({ amount: '', mode: 'neft', utr: '', date: today(), note: '' }); return `Payment ${x.number} noted. It will show in your account once checked in our bank.`; })}>Send Payment Details</button></div>
      {a.payments.length ? <div className="tw"><table className="rp"><tbody>{a.payments.map((x: any) => <tr key={x.number}><td className="mono">{x.number}</td><td>{ddmmyyyy(x.date)}</td><td className="num">{amt(x.amount)}</td><td>{MODE[x.mode]} {x.utr ?? ''}</td><td><Pill s={x.status} />{x.reason ? <small>{x.reason}</small> : null}</td></tr>)}</tbody></table></div> : null}</div>
    <div className="cd"><h2 data-sn="8">Send Goods Back</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th>Why</th></tr></thead><tbody>{items.map(i => <tr key={i.id}><td>{i.name}</td>
      <td><input className="in num" aria-label={'return ' + i.name} value={r.q[i.id] ?? ''} onChange={e => setR({ ...r, q: { ...r.q, [i.id]: e.target.value } })} /></td>
      <td><select className="in" aria-label={'why ' + i.name} value={r.why[i.id] ?? 'damaged'} onChange={e => setR({ ...r, why: { ...r.why, [i.id]: e.target.value } })}>{Object.entries(WHY).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td></tr>)}</tbody></table></div>
      <div className="fg"><label className="fld wide"><span>Note</span><input className="in" value={r.note} onChange={e => setR({ ...r, note: e.target.value })} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => act(() => ppost(`/api/portal/dealer/${token}/return`, { note: r.note, lines: Object.entries(r.q).map(([item_id, qty]) => ({ item_id, qty, reason: r.why[item_id] ?? 'damaged' })) }), x => { setR({ q: {}, why: {}, note: '' }); return `Return ${x.number} asked. We will tell you when to send the goods.`; })}>Ask to Return</button></div>
      {a.returns.length ? <div className="tw"><table className="rp"><tbody>{a.returns.map((x: any) => <tr key={x.number}><td className="mono">{x.number}</td><td>{ddmmyyyy(x.date)}</td><td className="wr">{x.lines.map((l: any) => `${l.item} ${l.qty}`).join(', ')}</td><td><Pill s={x.status} />{x.notes.length ? <small>{x.notes.join(', ')}</small> : x.reason ? <small>{x.reason}</small> : null}</td></tr>)}</tbody></table></div> : null}</div>
    {done && <div className="cd"><p className="note">{done}</p></div>}<Err msg={msg} />
    <div className="cd"><h2 data-sn="9">Your Statement</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead><tbody>
      <tr><td>{ddmmyyyy(s.from)}</td><td>Opening</td><td></td><td></td><td className="num">{amt(s.opening) || '0'}</td></tr>
      {s.rows.map((x: any, i: number) => <tr key={i}><td>{ddmmyyyy(x.date)}</td><td className="mono">{x.number ?? ''}</td><td className="num">{amt(x.dr)}</td><td className="num">{amt(x.cr)}</td><td className="num">{amt(x.balance) || '0'}</td></tr>)}</tbody>
      <tfoot><tr><td colSpan={4}>Balance you owe us</td><td className="num">{amt(s.closing) || '0'}</td></tr></tfoot></table></div></div>
  </>;
}

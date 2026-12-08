// Marketing menu (MKT-xx). Audience: MKA1 Contacts, MKL1 Lists and Segments, MKX1 Do-Not-Contact List (MKT-01/02).
// Campaigns: MKT1 Templates (MKT-03). Reports: MKM1 Message Log. Setup: MKP1 Sending Services (MKT-04), MKG1 Marketing
// Settings (MKT-02). Public page: Unsubscribe at #/unsubscribe/<token> (UNS1).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, Field } from '../lib/ui';
import { csv } from '../lib/report';
import QRCode from 'qrcode';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { MKA1: ['Contacts', 'Audience'], MKL1: ['Lists and Segments', 'Audience'], MKX1: ['Do-Not-Contact List', 'Audience'], MKC1: ['Campaigns', 'Campaigns'], MKT1: ['Templates', 'Campaigns'], MKJ1: ['Journeys', 'Automation'], MKV1: ['Surveys', 'Surveys and Forms'], MKF1: ['Sign-up Forms', 'Surveys and Forms'], MKD1: ['Marketing Dashboard', 'Reports'],
  MKM1: ['Message Log', 'Reports'], MKP1: ['Sending Services', 'Setup'], MKG1: ['Marketing Settings', 'Setup'] };
const GROUP_TABS: Record<string, string[]> = { Audience: ['MKA1', 'MKL1', 'MKX1'], Campaigns: ['MKC1', 'MKT1'], Automation: ['MKJ1'], 'Surveys and Forms': ['MKV1', 'MKF1'], Reports: ['MKD1', 'MKM1'], Setup: ['MKP1', 'MKG1'] };
const CH: Record<string, string> = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp' };
const CONSENT: Record<string, [string, string]> = { yes: ['Agreed', 'ok'], no: ['Opted out', 'bad'], unknown: ['Not asked', 'mute'] };
const MSG: Record<string, [string, string]> = { queued: ['Queued', 'mute'], sent: ['Sent', 'ok'], delivered: ['Delivered', 'ok'], read: ['Read', 'ok'], failed: ['Failed', 'bad'], bounced: ['Bounced', 'bad'], skipped: ['Skipped', 'warn'] };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ m, s }: { m: Record<string, [string, string]>; s: string }) => { const [n, k] = m[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => { const g = TABS[t][1]; const tabs = GROUP_TABS[g]; if (tabs.length < 2) return null;
  return <div className="cd"><div className="tabs">{tabs.map((k, n) => <button key={k} data-sn={'T' + (n + 1)} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{TABS[k][0]}</button>)}</div></div>; };

export function MarketingScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'MKA1'; const [name, grp] = TABS[t];
  return <div>
    <div className="path">Marketing › {grp} › <b>{name}</b></div>
    {t === 'MKA1' && <MktContacts {...c} />}{t === 'MKL1' && <MktLists {...c} />}{t === 'MKX1' && <MktDoNotContact {...c} />}{t === 'MKC1' && <MktCampaigns {...c} />}{t === 'MKT1' && <MktTemplates {...c} />}{t === 'MKJ1' && <MktJourneys {...c} />}{t === 'MKV1' && <MktSurveys {...c} />}{t === 'MKF1' && <MktForms {...c} />}{t === 'MKD1' && <MktDashboard {...c} />}
    {t === 'MKM1' && <MktMessageLog {...c} />}{t === 'MKP1' && <MktProviders {...c} />}{t === 'MKG1' && <MktSettings {...c} />}
  </div>;
}

// ---------- MKA1 Contacts ----------
const BLANK = { name: '', firm: '', email: '', phone: '', city: '', state_code: '', language: 'en', birthday: '', anniversary: '', tags: '', note: '' };
function MktContacts({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const [tag, setTag] = useState(''); const [list, setList] = useState('');
  const url = `/api/mkt/contacts?q=${encodeURIComponent(q)}&tag=${encodeURIComponent(tag)}${list ? '&list=' + list : ''}`;
  const { data, reload } = useLoad<any>(url); const { data: sum, reload: reSum } = useLoad<any>('/api/mkt/summary');
  const { data: tags } = useLoad<any[]>('/api/mkt/tags'); const { data: lists } = useLoad<any[]>('/api/mkt/lists');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [pane, setPane] = useState<'' | 'import' | 'sync'>('');
  const [chosen, setChosen] = useState<Set<string>>(new Set()); const [bulk, setBulk] = useState({ tag: '', list: '' });
  const again = () => { reload(); reSum(); };
  const open = async (id: string) => { setMsg(''); setPane(''); try { const k = await send('GET', `/api/mkt/contacts/${id}`); setSel(k); setF({ ...BLANK, ...k, phone: k.phone ? '+' + k.phone : '', tags: k.tags.join(', '), birthday: k.birthday ?? '', anniversary: k.anniversary ?? '' }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { if (sel?.id) { await send('PUT', `/api/mkt/contacts/${sel.id}`, f); toast('Contact saved'); open(sel.id); } else { const r = await send('POST', '/api/mkt/contacts', f); toast('Contact added'); open(r.id); } again(); } catch (e: any) { setMsg(e.message); } };
  const rows = data?.rows ?? [];
  const toggle = (id: string) => setChosen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const doBulk = async (what: 'tag' | 'untag' | 'list') => { try {
    if (what === 'list') { const r = await send('POST', `/api/mkt/lists/${bulk.list}/members`, { ids: [...chosen] }); toast(`${r.changed} added to the list`); }
    else { const r = await send('POST', '/api/mkt/contacts/tag', { ids: [...chosen], tags: bulk.tag, remove: what === 'untag' }); toast(`${r.changed} contacts changed`); }
    setChosen(new Set()); again(); } catch (e: any) { toast(e.message); } };
  const exp = () => csv('Marketing Contacts', [['Name', 'Firm', 'Email', 'Mobile', 'City', 'State', 'Tags', 'Email Consent', 'SMS Consent', 'WhatsApp Consent', 'Came From', 'Added'], ...rows.map((r: any) => [r.name, r.firm ?? '', r.email ?? '', r.phone_show, r.city ?? '', r.state_code ?? '', r.tags.join('; '), r.consent_email, r.consent_sms, r.consent_whatsapp, r.source, r.added_on])]);
  return <>
    <Head title="Contacts" text="Everyone you market to: from CRM leads, customers in your books, their contact persons, imports and sign-up forms. One contact per email or mobile. Consent is kept per channel with the proof of how they agreed (DPDP Act 2023)."
      tools={<><input className="in" placeholder="Find name, firm, email, mobile, city" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="tag" value={tag} onChange={e => setTag(e.target.value)}><option value="">All tags</option>{tags?.map(t => <option key={t.tag} value={t.tag}>{t.tag} ({t.n})</option>)}</select>
        <select className="in" aria-label="list" value={list} onChange={e => setList(e.target.value)}><option value="">All lists</option>{lists?.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!rows.length}>Export</button><button className="btn" onClick={() => { setSel(null); setPane('sync'); }}>Bring In</button><button className="btn" onClick={() => { setSel(null); setPane('import'); }}>Import</button>
        <button className="btn p" onClick={() => { setPane(''); setSel({}); setF({ ...BLANK }); setMsg(''); }}>New Contact</button></>} />
    <Tabs t="MKA1" go={go} />
    {sum && <section className="kp">{[['Contacts', sum.contacts], ['With Email', sum.with_email], ['With Mobile', sum.with_phone], ['Agreed to Email', sum.email_yes], ['Agreed to SMS', sum.sms_yes], ['Agreed to WhatsApp', sum.wa_yes], ['Customers in Books', sum.customers], ['Do Not Contact', sum.suppressed]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    {chosen.size > 0 && <div className="cd"><div className="rp-bar"><b>{chosen.size} chosen</b>
      <input className="in" placeholder="tag" aria-label="bulk tag" value={bulk.tag} onChange={e => setBulk({ ...bulk, tag: e.target.value })} /><button className="btn" onClick={() => doBulk('tag')} disabled={!bulk.tag}>Add Tag</button><button className="btn" onClick={() => doBulk('untag')} disabled={!bulk.tag}>Remove Tag</button>
      <select className="in" aria-label="bulk list" value={bulk.list} onChange={e => setBulk({ ...bulk, list: e.target.value })}><option value="">Fixed list…</option>{lists?.filter(l => l.kind === 'static').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      <button className="btn" onClick={() => doBulk('list')} disabled={!bulk.list}>Add to List</button><button className="btn" onClick={() => setChosen(new Set())}>Clear</button></div></div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th><input type="checkbox" aria-label="choose all" checked={!!rows.length && chosen.size === rows.length} onChange={e => setChosen(e.target.checked ? new Set(rows.map((r: any) => r.id)) : new Set())} /></th><th>Name</th><th>Email / Mobile</th><th>City</th><th>Tags</th><th>Consent</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(r.id)} onClick={() => open(r.id)}>
        <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={'choose ' + r.name} checked={chosen.has(r.id)} onChange={() => toggle(r.id)} /></td>
        <td>{r.name}{r.firm && r.firm !== r.name ? <small>{r.firm}</small> : null}</td><td>{r.email ?? ''}{r.email_status !== 'ok' ? <span className="pill bad">{r.email_status}</span> : null}<small className="mono">{r.phone_show}</small></td><td>{r.city ?? ''}</td>
        <td className="wr">{r.tags.join(', ')}</td><td>{(['email', 'sms', 'whatsapp'] as const).map(ch => <span key={ch} title={CH[ch]} className={'pill ' + CONSENT[r['consent_' + ch]][1]}>{ch === 'whatsapp' ? 'WA' : ch === 'sms' ? 'SMS' : 'Mail'}</span>)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? (data.total ? 'Nothing matches. Change the filter.' : 'No contacts yet. Bring them in from CRM and customers, or import a list.') : 'Loading…'}</td></tr>}</tbody></table></div>
        {data && data.total > rows.length && <p className="note">Showing {rows.length} of {data.total}. Search to find others.</p>}</div></div>
      {pane === 'import' && <MktImportPane lists={lists ?? []} close={() => setPane('')} done={() => { again(); }} toast={toast} />}
      {pane === 'sync' && <MktSyncPane crm={sum?.crm} close={() => setPane('')} done={again} toast={toast} />}
      {sel && f && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : 'New Contact'}</h2>
        <div className="fg">
          <Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <Field label="Firm"><input className="in" value={f.firm ?? ''} onChange={e => setF({ ...f, firm: e.target.value })} /></Field>
          <Field label="Email"><input className="in" type="email" value={f.email ?? ''} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Mobile" hint="10 digits, or + and the country code"><input className="in" value={f.phone ?? ''} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="City"><input className="in" value={f.city ?? ''} onChange={e => setF({ ...f, city: e.target.value })} /></Field>
          <Field label="State Code" hint="2 digits, as in GSTIN"><input className="in" maxLength={2} value={f.state_code ?? ''} onChange={e => setF({ ...f, state_code: e.target.value })} /></Field>
          <Field label="Language"><select className="in" value={f.language} onChange={e => setF({ ...f, language: e.target.value })}>{[['en', 'English'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['ta', 'Tamil'], ['te', 'Telugu'], ['kn', 'Kannada'], ['bn', 'Bengali'], ['ml', 'Malayalam'], ['pa', 'Punjabi']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
          <Field label="Birthday"><input className="in" type="date" value={f.birthday ?? ''} onChange={e => setF({ ...f, birthday: e.target.value })} /></Field>
          <Field label="Anniversary"><input className="in" type="date" value={f.anniversary ?? ''} onChange={e => setF({ ...f, anniversary: e.target.value })} /></Field>
          <Field label="Tags" wide hint="Comma between tags"><input className="in" value={f.tags} onChange={e => setF({ ...f, tags: e.target.value })} /></Field>
          <Field label="Note" wide><input className="in" value={f.note ?? ''} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
        </div><Err msg={msg} />
        <div className="foot">{sel.id && <><button className="btn" onClick={() => exportOne(sel.id, toast)}>Export Their Data</button><MktEraseButton id={sel.id} done={() => { setSel(null); again(); }} toast={toast} /></>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save Contact</button></div></div>
        {sel.id && <MktContactMore k={sel} reopen={() => { open(sel.id); again(); }} toast={toast} go={go} />}</div>}
    </div></>;
}
const exportOne = async (id: string, toast: (m: string) => void) => { try { const d = await send('GET', `/api/mkt/contacts/${id}/export`); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = `contact-data-${id.slice(0, 8)}.json`; a.click(); } catch (e: any) { toast(e.message); } };
function MktEraseButton({ id, done, toast }: { id: string; done: () => void; toast: (m: string) => void }) {
  const [ask, setAsk] = useState(false); const [w, setW] = useState('');
  if (!ask) return <button className="btn" onClick={() => setAsk(true)}>Erase…</button>;
  return <><input className="in" placeholder="type ERASE" aria-label="confirm erase" value={w} onChange={e => setW(e.target.value)} autoFocus /><button className="btn" disabled={w.toUpperCase() !== 'ERASE'} onClick={async () => { try { await send('POST', `/api/mkt/contacts/${id}/erase`, { confirm: w }); toast('Erased. Their address stays only as a code on the do-not-contact list.'); done(); } catch (e: any) { toast(e.message); } }}>Erase for Good</button></>;
}
function MktContactMore({ k, reopen, toast, go }: { k: any; reopen: () => void; toast: (m: string) => void; go: (c: string) => void }) {
  const [c, setC] = useState<any>({ channel: 'whatsapp', value: 'yes', source: '', proof: '' }); const [msg, setMsg] = useState('');
  const change = async () => { setMsg(''); try { const r = await send('POST', `/api/mkt/contacts/${k.id}/consent`, c); toast(r.changed ? 'Consent saved' : 'No change'); reopen(); } catch (e: any) { setMsg(e.message); } };
  return <div className="cd"><h2 data-sn="2">Consent and History</h2>
    <div className="tw"><table className="rp"><tbody>{(['email', 'sms', 'whatsapp'] as const).map(ch => <tr key={ch}><td>{CH[ch]}</td><td><Pill m={CONSENT} s={k['consent_' + ch]} /></td></tr>)}
      {k.books && <tr><td>In the books</td><td>Sales in last 365 days ₹{amt(k.books.sales_365) || '0.00'}{k.books.last_purchase ? ` · last bought ${ddmmyyyy(k.books.last_purchase)}` : ' · not bought yet'}</td></tr>}
      {k.lead && <tr><td>CRM lead</td><td>{k.lead.stage}{k.lead.source ? ` · ${k.lead.source}` : ''} <button className="btn" onClick={() => go('LE01')}>Open Leads</button></td></tr>}
      {k.lists.length > 0 && <tr><td>Lists</td><td>{k.lists.map((l: any) => l.name).join(', ')}</td></tr>}</tbody></table></div>
    <div className="fg"><Field label="Channel"><select className="in" value={c.channel} onChange={e => setC({ ...c, channel: e.target.value })}>{Object.entries(CH).map(([x, n]) => <option key={x} value={x}>{n}</option>)}</select></Field>
      <Field label="Consent"><select className="in" value={c.value} onChange={e => setC({ ...c, value: e.target.value })}><option value="yes">Agreed</option><option value="no">Opted out</option><option value="unknown">Not asked</option></select></Field>
      <Field label="How They Agreed" hint="Form, phone call, shop counter, exhibition…"><input className="in" value={c.source} onChange={e => setC({ ...c, source: e.target.value })} /></Field>
      <Field label="Proof" hint="Form name, date, what they said"><input className="in" value={c.proof} onChange={e => setC({ ...c, proof: e.target.value })} /></Field></div>
    <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={change}>Save Consent</button></div>
    {k.consent.length > 0 && <><h2 data-sn="3">Consent Record</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Channel</th><th>Now</th><th>How</th></tr></thead><tbody>{k.consent.map((x: any, i: number) => <tr key={i}><td>{x.at}</td><td>{CH[x.channel]}</td><td><Pill m={CONSENT} s={x.value} /></td><td className="wr">{x.source}{x.proof ? <small>{x.proof}</small> : null}{x.by ? <small>by {x.by}</small> : null}</td></tr>)}</tbody></table></div></>}
    {k.messages.length > 0 && <><h2 data-sn="4">Messages</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Channel</th><th>Message</th><th>Status</th></tr></thead><tbody>{k.messages.map((m: any) => <tr key={m.id}><td>{m.at}</td><td>{CH[m.channel]}{m.is_test ? <small>test</small> : null}</td><td className="wr">{m.subject ?? m.body}</td><td><Pill m={MSG} s={m.status} />{m.opened ? <small>opened</small> : null}{m.clicked ? <small>clicked</small> : null}</td></tr>)}</tbody></table></div></>}
  </div>;
}
/** CSV with a header row: name, firm, email, mobile (or phone), city, state, tags, birthday. Quotes allowed. */
export function parseCsv(text: string) {
  const out: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t' || ch === ';') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const rows = out.filter(r => r.some(x => x.trim())); if (!rows.length) return [];
  const head = rows[0].map(h => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
  const key = (h: string) => ({ name: 'name', contactname: 'name', person: 'name', firm: 'firm', company: 'firm', business: 'firm', email: 'email', emailid: 'email', mail: 'email', mobile: 'mobile', phone: 'mobile', mobileno: 'mobile', whatsapp: 'mobile', city: 'city', town: 'city', state: 'state', statecode: 'state', tags: 'tags', tag: 'tags', birthday: 'birthday', dob: 'birthday' } as Record<string, string>)[h];
  return rows.slice(1).map(r => { const o: any = {}; head.forEach((h, i) => { const k = key(h); if (k && r[i]?.trim()) o[k] = r[i].trim(); }); return o; });
}
function MktImportPane({ lists, close, done, toast }: { lists: any[]; close: () => void; done: () => void; toast: (m: string) => void }) {
  const [text, setText] = useState(''); const [f, setF] = useState<any>({ tags: '', list_id: '', consent: {}, consent_source: '' }); const [msg, setMsg] = useState(''); const [res, setRes] = useState<any>(null);
  const rows = parseCsv(text);
  const go = async () => { setMsg(''); try { const r = await send('POST', '/api/mkt/contacts/import', { ...f, rows }); setRes(r); toast(`${r.added} added, ${r.updated} filled in`); done(); } catch (e: any) { setMsg(e.message); } };
  const file = (fl?: File) => { if (!fl) return; if (!/\.(csv|txt|tsv)$/i.test(fl.name)) { setMsg('Save the Excel sheet as CSV first (File › Save As › CSV)'); return; } fl.text().then(setText); };
  return <div className="col view"><div className="cd"><h2 data-sn="5">Import Contacts</h2>
    <p className="note">First row names the columns: name, firm, email, mobile, city, state (2-digit code), tags, birthday (YYYY-MM-DD). An email or mobile already there fills in that contact; nothing is overwritten.</p>
    <div className="fg"><Field label="CSV File"><input className="in" type="file" accept=".csv,.txt,.tsv" onChange={e => file(e.target.files?.[0])} /></Field>
      <Field label="Or Paste Rows" wide><textarea className="in" rows={6} value={text} onChange={e => setText(e.target.value)} placeholder={'name,firm,email,mobile,city\nRamesh Kumar,Kumar Traders,ramesh@kumar.in,9876543210,Pune'} /></Field>
      <Field label="Tags for All" hint="Comma between tags"><input className="in" value={f.tags} onChange={e => setF({ ...f, tags: e.target.value })} /></Field>
      <Field label="Add to List"><select className="in" value={f.list_id} onChange={e => setF({ ...f, list_id: e.target.value })}><option value="">None</option>{lists.filter(l => l.kind === 'static').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
      <Field label="They Agreed To" wide hint="Tick only what these people actually agreed to"><span>{Object.entries(CH).map(([k, n]) => <label key={k} className="fld chkl"><input type="checkbox" checked={f.consent[k] === 'yes'} onChange={e => setF({ ...f, consent: { ...f.consent, [k]: e.target.checked ? 'yes' : undefined } })} /> {n}</label>)}</span></Field>
      <Field label="How They Agreed" wide><input className="in" value={f.consent_source} onChange={e => setF({ ...f, consent_source: e.target.value })} placeholder="Signed up at our Diwali stall, 2025" /></Field></div>
    <p className="note">{rows.length} rows read.</p>
    {res && <p className="note">{res.added} added · {res.updated} filled in · {res.same} already there{res.bad.length ? ` · ${res.bad.length} skipped: ` + res.bad.slice(0, 5).map((b: any) => `row ${b.row} ${b.why}`).join('; ') : ''}</p>}
    <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={go} disabled={!rows.length}>Import {rows.length || ''}</button></div></div></div>;
}
function MktSyncPane({ crm, close, done, toast }: { crm?: boolean; close: () => void; done: () => void; toast: (m: string) => void }) {
  const [f, setF] = useState({ customers: true, leads: !!crm, contacts: !!crm }); const [msg, setMsg] = useState('');
  useEffect(() => setF(x => ({ ...x, leads: !!crm, contacts: !!crm })), [crm]);
  const go = async () => { setMsg(''); try { const r = await send('POST', '/api/mkt/contacts/sync', f); toast(`${r.added} added, ${r.updated} filled in, ${r.skipped} without email or mobile`); done(); close(); } catch (e: any) { setMsg(e.message); } };
  return <div className="col view"><div className="cd"><h2 data-sn="6">Bring In Contacts</h2>
    <p className="note">Brings people in with their email and mobile, and links them, so campaigns can use sales from your books and lead stages. Consent starts as "not asked": record it before sending SMS or WhatsApp.</p>
    <div className="fg">{([['customers', 'Customers from the books (Sundry Debtors)', true], ['leads', 'CRM leads (lost leads get the tag lost-lead)', crm], ['contacts', 'Contact persons of customers and leads', crm]] as const).map(([k, n, on]) =>
      <label key={k} className="fld chkl"><input type="checkbox" disabled={!on} checked={(f as any)[k]} onChange={e => setF({ ...f, [k]: e.target.checked })} /> {n}{!on ? ' (CRM is not switched on)' : ''}</label>)}</div>
    <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={go}>Bring In</button></div></div></div>;
}

// ---------- MKL1 Lists and Segments ----------
function MktLists({ go, toast }: Ctx) {
  const { data: lists, reload } = useLoad<any[]>('/api/mkt/lists'); const { data: st } = useLoad<any>('/api/mkt/settings');
  const [sel, setSel] = useState<any>(null); const [mem, setMem] = useState<any>(null); const [msg, setMsg] = useState(''); const [prev, setPrev] = useState<any>(null);
  const fields: Record<string, any> = st?.fields ?? {};
  const open = async (l: any) => { setMsg(''); setPrev(null); setSel({ ...l, rules: l.rules ?? [] }); try { setMem(await send('GET', `/api/mkt/lists/${l.id}/members`)); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { if (sel.id) await send('PUT', `/api/mkt/lists/${sel.id}`, sel); else { const r = await send('POST', '/api/mkt/lists', sel); sel.id = r.id; } toast('List saved'); reload(); open(sel); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/lists/${sel.id}`); toast('List removed (contacts stay)'); setSel(null); reload(); } catch (e: any) { toast(e.message); } };
  const preview = async () => { setMsg(''); try { setPrev(await send('POST', '/api/mkt/segments/preview', { rules: sel.rules })); } catch (e: any) { setMsg(e.message); } };
  const setRule = (i: number, r: any) => setSel({ ...sel, rules: sel.rules.map((x: any, j: number) => j === i ? r : x) });
  const remove = async (id: string) => { try { await send('POST', `/api/mkt/lists/${sel.id}/members`, { ids: [id], remove: true }); open(sel); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Lists and Segments" text="A fixed list holds the people you put in it (by import or from Contacts). A segment fills itself from rules each time it is used, including what customers bought in your books: bought in the last 90 days, not bought for 180 days, sales over ₹1 lakh, amount they owe."
      tools={<><button className="btn" onClick={() => { setMem(null); setPrev(null); setSel({ name: '', kind: 'static', rules: [], note: '' }); }}>New Fixed List</button>
        <button className="btn p" onClick={() => { setMem(null); setPrev(null); setSel({ name: '', kind: 'segment', rules: [{ field: 'is_customer', op: 'is', value: true }], note: '' }); }}>New Segment</button></>} />
    <Tabs t="MKL1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>List</th><th>Kind</th><th className="num">People</th><th>Changed</th></tr></thead>
      <tbody>{lists?.length ? lists.map(l => <tr key={l.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(l)} onClick={() => open(l)}><td>{l.name}{l.note ? <small>{l.note}</small> : null}</td><td>{l.kind === 'segment' ? <span className="pill ok">Segment</span> : <span className="pill mute">Fixed</span>}</td><td className="num">{l.members}</td><td>{ddmmyyyy(l.updated_on)}</td></tr>)
        : <tr><td colSpan={4} className="empty">{lists ? 'No lists yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : sel.kind === 'segment' ? 'New Segment' : 'New Fixed List'}</h2>
        <div className="fg"><Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Note" wide><input className="in" value={sel.note ?? ''} onChange={e => setSel({ ...sel, note: e.target.value })} /></Field></div>
        {sel.kind === 'segment' && <><p className="note">People who match all of these:</p>
          {sel.rules.map((r: any, i: number) => { const fd = fields[r.field] ?? { ops: [], kind: 'text' };
            return <div key={i} className="rp-bar"><select className="in" aria-label={`rule ${i + 1} field`} value={r.field} onChange={e => { const nf = fields[e.target.value]; setRule(i, { field: e.target.value, op: nf.ops[0], value: nf.kind === 'bool' ? true : nf.choices?.[0] ?? '' }); }}>{Object.entries(fields).map(([k, x]: any) => <option key={k} value={k}>{x.label}</option>)}</select>
              <select className="in" aria-label={`rule ${i + 1} test`} value={r.op} onChange={e => setRule(i, { ...r, op: e.target.value })}>{fd.ops.map((o: string) => <option key={o} value={o}>{({ is: 'is', is_not: 'is not', contains: 'contains', has: 'has', has_not: 'does not have', within: 'within', over: 'more than', gte: 'at least', lte: 'at most' } as any)[o]}</option>)}</select>
              {fd.kind === 'bool' ? <select className="in" aria-label={`rule ${i + 1} value`} value={r.value ? 'yes' : 'no'} onChange={e => setRule(i, { ...r, value: e.target.value === 'yes' })}><option value="yes">yes</option><option value="no">no</option></select>
                : fd.choices ? <select className="in" aria-label={`rule ${i + 1} value`} value={r.value} onChange={e => setRule(i, { ...r, value: e.target.value })}>{fd.choices.map((x: string) => <option key={x}>{x}</option>)}</select>
                : <input className="in" aria-label={`rule ${i + 1} value`} type={['days', 'amount', 'month'].includes(fd.kind) ? 'number' : 'text'} value={r.value ?? ''} onChange={e => setRule(i, { ...r, value: e.target.value })} />}
              <button className="btn" onClick={() => setSel({ ...sel, rules: sel.rules.filter((_: any, j: number) => j !== i) })}>Remove</button></div>; })}
          <div className="rp-bar"><button className="btn" onClick={() => setSel({ ...sel, rules: [...sel.rules, { field: 'city', op: 'is', value: '' }] })}>Add Rule</button><button className="btn" onClick={preview}>Count Now</button>
            {prev && <span><b>{prev.count}</b> people match{prev.sample.length ? `: ${prev.sample.slice(0, 5).map((x: any) => x.name).join(', ')}${prev.count > 5 ? '…' : ''}` : ''}</span>}</div></>}
        <Err msg={msg} /><div className="foot">{sel.id && <button className="btn" onClick={del}>Remove List</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save List</button></div></div>
        {mem && <div className="cd"><h2 data-sn="2">{mem.count} People</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Email / Mobile</th><th>City</th>{sel.kind === 'static' && <th></th>}</tr></thead>
          <tbody>{mem.rows.map((r: any) => <tr key={r.id}><td>{r.name}</td><td>{r.email ?? ''}<small className="mono">{r.phone_show}</small></td><td>{r.city ?? ''}</td>{sel.kind === 'static' && <td><button className="btn" onClick={() => remove(r.id)}>Take Out</button></td>}</tr>)}</tbody></table></div>
          {sel.kind === 'static' && <p className="note">Add people from Contacts: tick them and choose Add to List.</p>}</div>}</div>}
    </div></>;
}

// ---------- MKX1 Do-Not-Contact ----------
const REASON: Record<string, string> = { unsubscribed: 'Unsubscribed', bounced: 'Bounced', complained: 'Complained', erased: 'Data erased', manual: 'Added by hand', stop_reply: 'Replied STOP' };
function MktDoNotContact({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/mkt/suppression'); const [v, setV] = useState(''); const [msg, setMsg] = useState('');
  const add = async () => { setMsg(''); try { await send('POST', '/api/mkt/suppression', { value: v }); setV(''); toast('Added: nothing will be sent there'); reload(); } catch (e: any) { setMsg(e.message); } };
  const off = async (r: any) => { try { await send('DELETE', `/api/mkt/suppression?kind=${r.kind}&value=${encodeURIComponent(r.value)}&channel=${r.channel}`); toast('Taken off the list'); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Do-Not-Contact List" text="No campaign or journey ever sends to these addresses, even if they are imported again. People land here when they unsubscribe, reply STOP, bounce, or ask for their data to be erased. Opt-outs are lifted only when the person agrees again." tools={<button className="btn" onClick={() => data && csv('Do Not Contact', [['Email or Mobile', 'Channel', 'Why', 'Since'], ...data.map(r => [r.value, r.channel, REASON[r.reason], r.at])])} disabled={!data?.length}>Export</button>} />
    <Tabs t="MKX1" go={go} />
    <div className="cd"><h2 data-sn="1">Add an Address</h2><div className="rp-bar"><input className="in" aria-label="email or mobile" placeholder="Email or mobile" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => e.key === 'Enter' && v && add()} /><button className="btn p" onClick={add} disabled={!v}>Add</button></div><Err msg={msg} /></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Email or Mobile</th><th>Channel</th><th>Why</th><th>Since</th><th></th></tr></thead>
      <tbody>{data?.length ? data.map((r, i) => <tr key={i}><td className="mono">{r.value}</td><td>{r.channel === 'all' ? 'All' : CH[r.channel]}</td><td>{REASON[r.reason]}</td><td>{ddmmyyyy(r.at)}</td><td>{['manual', 'bounced'].includes(r.reason) && <button className="btn" onClick={() => off(r)}>Take Off</button>}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'Nobody on the list.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- MKT1 Templates ----------
const BLOCK_NAMES: Record<string, string> = { heading: 'Heading', text: 'Text', button: 'Button', image: 'Image', divider: 'Line' };
const NEW_TPL: Record<string, any> = {
  email: { channel: 'email', name: '', language: 'en', subject: '', preheader: '', blocks: [{ type: 'heading', text: 'Hello {{first_name}}' }, { type: 'text', text: '' }] },
  sms: { channel: 'sms', name: '', language: 'en', sms_type: 'promotional', sms_header: '', dlt_template_id: '', body: '' },
  whatsapp: { channel: 'whatsapp', name: '', language: 'en', wa_name: '', wa_category: 'marketing', wa_status: 'draft', body: '', buttons: [] },
};
function MktTemplates({ go, toast }: Ctx) {
  const [ch, setCh] = useState(''); const { data, reload } = useLoad<any>(`/api/mkt/templates?channel=${ch}`);
  const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [pv, setPv] = useState<any>(null); const [to, setTo] = useState('');
  const open = (t: any) => { setMsg(''); setPv(null); setSel({ ...t, blocks: t.blocks ?? [], buttons: t.buttons ?? [] }); };
  const save = async () => { setMsg(''); try { if (sel.id) await send('PUT', `/api/mkt/templates/${sel.id}`, sel); else { const r = await send('POST', '/api/mkt/templates', sel); setSel({ ...sel, id: r.id }); } toast('Template saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  const preview = async () => { setMsg(''); try { setPv(await send('POST', '/api/mkt/templates/preview', sel)); } catch (e: any) { setMsg(e.message); } };
  const test = async () => { setMsg(''); try { const r = await send('POST', '/api/mkt/test-send', { template_id: sel.id, to }); toast(r.ok ? (r.test_mode ? 'Logged in test mode: nothing was sent (set up a sending service in MKP1)' : `Sent through ${r.provider}`) : 'Not sent: ' + r.error); } catch (e: any) { setMsg(e.message); } };
  const setB = (i: number, b: any) => setSel({ ...sel, blocks: sel.blocks.map((x: any, j: number) => j === i ? b : x) });
  const move = (i: number, d: number) => { const b = [...sel.blocks]; const j = i + d; if (j < 0 || j >= b.length) return; [b[i], b[j]] = [b[j], b[i]]; setSel({ ...sel, blocks: b }); };
  const merge: Record<string, string> = data?.merge ?? {};
  return <>
    <Head title="Templates" text="Messages ready for campaigns and journeys. Email is built from blocks with merge fields like {{first_name}}; every email gets your address and an unsubscribe link. SMS carry the DLT template ID and header registered with TRAI. WhatsApp templates must be approved by Meta before they can start a conversation."
      tools={<><select className="in" aria-label="channel" value={ch} onChange={e => setCh(e.target.value)}><option value="">All channels</option>{Object.entries(CH).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        {Object.entries(CH).map(([k, n]) => <button key={k} className={k === 'email' ? 'btn p' : 'btn'} onClick={() => open({ ...NEW_TPL[k] })}>New {n}</button>)}</>} />
    <Tabs t="MKT1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Template</th><th>Channel</th><th>Details</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((t: any) => <tr key={t.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(t)} onClick={() => open(t)}><td>{t.name}<small>{t.channel === 'email' ? t.subject : t.body.slice(0, 80)}</small></td><td>{CH[t.channel]}</td>
        <td>{t.channel === 'sms' ? <>{t.sms_type.replace('_', ' ')} · {t.parts} part{t.parts > 1 ? 's' : ''} {t.encoding}{!t.dlt_template_id ? <span className="pill bad">No DLT ID</span> : null}</> : t.channel === 'whatsapp' ? <><span className={'pill ' + (t.wa_status === 'approved' ? 'ok' : t.wa_status === 'rejected' ? 'bad' : 'warn')}>{t.wa_status}</span> {t.wa_category}</> : `${t.blocks.length} blocks`}</td></tr>)
        : <tr><td colSpan={3} className="empty">{data ? 'No templates yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : `New ${CH[sel.channel]} Template`}</h2>
        <div className="fg"><Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Language"><select className="in" value={sel.language} onChange={e => setSel({ ...sel, language: e.target.value })}>{[['en', 'English'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['ta', 'Tamil'], ['te', 'Telugu'], ['kn', 'Kannada'], ['bn', 'Bengali']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
          {sel.channel === 'email' && <><Field label="Subject" wide><input className="in" value={sel.subject} onChange={e => setSel({ ...sel, subject: e.target.value })} /></Field>
            <Field label="Preview Line" wide hint="Shown after the subject in the inbox"><input className="in" value={sel.preheader ?? ''} onChange={e => setSel({ ...sel, preheader: e.target.value })} /></Field></>}
          {sel.channel === 'sms' && <><Field label="Kind"><select className="in" value={sel.sms_type} onChange={e => setSel({ ...sel, sms_type: e.target.value })}><option value="promotional">Promotional (10 am to 9 pm)</option><option value="service_implicit">Service: implicit</option><option value="service_explicit">Service: explicit consent</option><option value="transactional">Transactional</option></select></Field>
            <Field label="Header (Sender ID)" hint={sel.sms_type === 'promotional' ? '6 digits' : '6 letters'}><input className="in" maxLength={6} value={sel.sms_header ?? ''} onChange={e => setSel({ ...sel, sms_header: e.target.value })} /></Field>
            <Field label="DLT Template ID"><input className="in" value={sel.dlt_template_id ?? ''} onChange={e => setSel({ ...sel, dlt_template_id: e.target.value })} /></Field></>}
          {sel.channel === 'whatsapp' && <><Field label="Template Name at Meta" hint="lower_case_with_underscores"><input className="in" value={sel.wa_name ?? ''} onChange={e => setSel({ ...sel, wa_name: e.target.value })} /></Field>
            <Field label="Category"><select className="in" value={sel.wa_category} onChange={e => setSel({ ...sel, wa_category: e.target.value })}><option value="marketing">Marketing</option><option value="utility">Utility</option><option value="authentication">Authentication</option></select></Field>
            <Field label="Approval"><select className="in" value={sel.wa_status} onChange={e => setSel({ ...sel, wa_status: e.target.value })}>{['draft', 'submitted', 'approved', 'rejected', 'paused'].map(x => <option key={x}>{x}</option>)}</select></Field></>}
          {sel.channel !== 'email' && <Field label="Message" wide hint={sel.channel === 'sms' ? 'Must match the DLT template word for word; {{fields}} stand for its {#var#}' : 'Must match the approved template; {{fields}} fill its {{1}}, {{2}}… in order'}><textarea className="in" rows={5} value={sel.body} onChange={e => setSel({ ...sel, body: e.target.value })} /></Field>}
        </div>
        {sel.channel === 'email' && <div className="fg one">{sel.blocks.map((b: any, i: number) => <div key={i}>
          <Field label={`${i + 1}. ${BLOCK_NAMES[b.type]}`} wide>{b.type === 'divider' ? <small className="note">A line across the email</small> : b.type === 'text' ? <textarea className="in" rows={3} aria-label={`block ${i + 1} text`} value={b.text ?? ''} onChange={e => setB(i, { ...b, text: e.target.value })} /> : <input className="in" aria-label={`block ${i + 1} ${b.type === 'image' ? 'alt text' : 'text'}`} placeholder={b.type === 'image' ? 'Describe the picture' : ''} value={b.text ?? ''} onChange={e => setB(i, { ...b, text: e.target.value })} />}</Field>
          {['button', 'image'].includes(b.type) && <Field label={b.type === 'image' ? 'Picture Link' : 'Button Link'} wide><input className="in" aria-label={`block ${i + 1} link`} placeholder="https://" value={b.url ?? ''} onChange={e => setB(i, { ...b, url: e.target.value })} /></Field>}
          <div className="rp-bar"><button className="btn" onClick={() => move(i, -1)} aria-label={`move block ${i + 1} up`}>↑</button><button className="btn" onClick={() => move(i, 1)} aria-label={`move block ${i + 1} down`}>↓</button><button className="btn" onClick={() => setSel({ ...sel, blocks: sel.blocks.filter((_: any, j: number) => j !== i) })}>Remove</button></div></div>)}
          <div className="rp-bar"><span className="note">Add:</span>{Object.entries(BLOCK_NAMES).map(([k, n]) => <button key={k} className="btn" onClick={() => setSel({ ...sel, blocks: [...sel.blocks, { type: k, text: '', url: '' }] })}>{n}</button>)}</div></div>}
        {sel.channel === 'whatsapp' && <div className="fg one"><p className="note">Buttons (up to 3)</p>{sel.buttons.map((b: any, i: number) => <div key={i} className="rp-bar"><select className="in" aria-label={`button ${i + 1} kind`} value={b.type} onChange={e => setSel({ ...sel, buttons: sel.buttons.map((x: any, j: number) => j === i ? { ...x, type: e.target.value } : x) })}><option value="quick_reply">Quick reply</option><option value="url">Link</option></select>
          <input className="in" aria-label={`button ${i + 1} words`} maxLength={25} value={b.text} onChange={e => setSel({ ...sel, buttons: sel.buttons.map((x: any, j: number) => j === i ? { ...x, text: e.target.value } : x) })} />
          {b.type === 'url' && <input className="in" aria-label={`button ${i + 1} link`} value={b.url ?? ''} onChange={e => setSel({ ...sel, buttons: sel.buttons.map((x: any, j: number) => j === i ? { ...x, url: e.target.value } : x) })} />}
          <button className="btn" onClick={() => setSel({ ...sel, buttons: sel.buttons.filter((_: any, j: number) => j !== i) })}>Remove</button></div>)}
          {sel.buttons.length < 3 && <div className="rp-bar"><button className="btn" onClick={() => setSel({ ...sel, buttons: [...sel.buttons, { type: 'quick_reply', text: '' }] })}>Add Button</button></div>}</div>}
        <p className="note">Merge fields: {Object.keys(merge).map(k => `{{${k}}}`).join(' ')}</p>
        <Err msg={msg} /><div className="foot">{sel.id && <button className="btn" onClick={async () => { await send('POST', `/api/mkt/templates/${sel.id}/archive`, { archived: true }); toast('Template put away'); setSel(null); reload(); }}>Put Away</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn" onClick={preview}>Preview</button><button className="btn p" onClick={save}>Save Template</button></div></div>
        {pv && <div className="cd"><h2 data-sn="2">Preview</h2>{pv.warnings.map((w: string) => <p key={w} className="note"><span className="pill warn">Check</span> {w}</p>)}
          {pv.subject && <p><b>{pv.subject}</b></p>}{pv.html ? <iframe title="email preview" sandbox="" srcDoc={pv.html} style={{ width: '100%', height: 420, border: '1px solid var(--line)' }} /> : <pre className="wr">{pv.text}</pre>}
          {pv.parts != null && <p className="note">{pv.chars} characters · {pv.parts} SMS part{pv.parts > 1 ? 's' : ''} · {pv.encoding}</p>}</div>}
        {sel.id && <div className="cd"><h2 data-sn="3">Send a Test to Yourself</h2><div className="rp-bar"><input className="in" aria-label="test address" placeholder={sel.channel === 'email' ? 'your email' : 'your mobile'} value={to} onChange={e => setTo(e.target.value)} onKeyDown={e => e.key === 'Enter' && to && test()} /><button className="btn" onClick={test} disabled={!to}>Send Test</button></div></div>}
      </div>}
    </div></>;
}

// ---------- MKM1 Message Log ----------
function MktMessageLog({ go }: Ctx) {
  const [t, setT] = useState(''); const { data } = useLoad<any[]>(`/api/mkt/messages?test=${t}`);
  return <>
    <Head title="Message Log" text="Every message Marketing has sent or tried to send, with the service used and its answer. Test sends are marked." tools={<><select className="in" aria-label="show" value={t} onChange={e => setT(e.target.value)}><option value="">All</option><option value="0">Campaigns and journeys</option><option value="1">Tests</option></select>
      <button className="btn" onClick={() => data && csv('Marketing Messages', [['When', 'Channel', 'To', 'Contact', 'Subject or Text', 'Status', 'Service', 'Error'], ...data.map(m => [m.at, CH[m.channel], m.to_addr, m.contact ?? '', m.subject ?? m.body, m.status, m.provider, m.error ?? m.skip_reason ?? ''])])} disabled={!data?.length}>Export</button></>} />
    <Tabs t="MKM1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Channel</th><th>To</th><th>Message</th><th>Status</th><th>Service</th></tr></thead>
      <tbody>{data?.length ? data.map(m => <tr key={m.id}><td>{m.at}</td><td>{CH[m.channel]}{m.is_test ? <small>test</small> : null}</td><td className="mono">{m.to_addr}{m.contact ? <small>{m.contact}</small> : null}</td><td className="wr">{m.subject ?? m.body}</td><td><Pill m={MSG} s={m.status} />{m.error || m.skip_reason ? <small>{m.error ?? m.skip_reason}</small> : null}</td><td>{m.provider}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'Nothing sent yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- MKP1 Sending Services ----------
function MktProviders({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/mkt/providers'); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const kinds: Record<string, any> = data?.kinds ?? {};
  const save = async () => { setMsg(''); try { if (sel.id) await send('PUT', `/api/mkt/providers/${sel.id}`, sel); else await send('POST', '/api/mkt/providers', sel); toast('Sending service saved'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const check = async (id: string) => { try { const r = await send('POST', `/api/mkt/providers/${id}/check`); toast(r.message); reload(); } catch (e: any) { toast(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/providers/${sel.id}`); toast('Removed'); setSel(null); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Sending Services" text="Which service carries each channel. Email goes through your own mail server (Settings › Email Settings) at no extra cost. SMS and WhatsApp need your account with a provider (MSG91, Gupshup, Kaleyra, Twilio; Meta Cloud API, Interakt, WATI, Gupshup); they charge per message. Until you set one, every channel runs in test mode: messages are logged and nothing is sent."
      tools={<button className="btn p" onClick={() => { setMsg(''); setSel({ kind: 'smtp', name: 'Our mail server', channel: 'email', config: {}, secret: '', rate_inr: 0, is_default: true, active: true }); }}>Add Service</button>} />
    <Tabs t="MKP1" go={go} />
    {data && <section className="kp">{Object.entries(CH).map(([k, n]) => <div key={k}><small>{n} Goes Through</small><b>{data.defaults[k]}</b></div>)}<div><small>Mail Server</small><b>{data.mail ? data.mail.from_email : 'not set up'}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Service</th><th>Channel</th><th className="num">₹ per Message</th><th>Check</th><th>State</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((p: any) => <tr key={p.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel({ ...p, secret: '' })} onClick={() => { setMsg(''); setSel({ ...p, secret: '' }); }}><td>{p.name}<small>{p.label}</small></td><td>{CH[p.channel]}</td><td className="num">{p.rate_inr ? p.rate_inr.toFixed(2) : ''}</td>
        <td>{p.last_test_at ? <span className={'pill ' + (p.last_test_ok ? 'ok' : 'bad')}>{p.last_test_ok ? 'Complete' : 'Missing'}</span> : ''}{p.last_test_msg && !p.last_test_ok ? <small>{p.last_test_msg}</small> : null}</td>
        <td>{p.active ? (p.is_default ? <span className="pill ok">Default</span> : <span className="pill mute">On</span>) : <span className="pill bad">Off</span>}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'None set up: all channels are in test mode.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : 'Add Sending Service'}</h2>
        <div className="fg">{!sel.id && <Field label="Service"><select className="in" value={sel.kind} onChange={e => { const k = kinds[e.target.value]; setSel({ ...sel, kind: e.target.value, channel: k.channel === 'any' ? sel.channel : k.channel, name: k.label, config: {} }); }} autoFocus>{Object.entries(kinds).map(([k, x]: any) => <option key={k} value={k}>{x.label}</option>)}</select></Field>}
          {kinds[sel.kind]?.channel === 'any' && !sel.id && <Field label="Channel"><select className="in" value={sel.channel} onChange={e => setSel({ ...sel, channel: e.target.value })}>{Object.entries(CH).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>}
          <Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} /></Field>
          {(kinds[sel.kind]?.fields ?? []).map(([k, l]: [string, string]) => <Field key={k} label={l}><input className="in" value={sel.config?.[k] ?? ''} onChange={e => setSel({ ...sel, config: { ...sel.config, [k]: e.target.value } })} /></Field>)}
          {kinds[sel.kind]?.secret && <Field label={kinds[sel.kind].secret} hint={sel.has_secret ? 'Saved. Leave empty to keep it.' : 'Kept locked in the database'}><input className="in" type="password" autoComplete="off" value={sel.secret} onChange={e => setSel({ ...sel, secret: e.target.value })} /></Field>}
          {!['test', 'smtp'].includes(sel.kind) && <Field label="₹ per Message" hint="For cost estimates before a campaign"><input className="in" type="number" step="0.01" value={sel.rate_inr} onChange={e => setSel({ ...sel, rate_inr: e.target.value })} /></Field>}
          <label className="fld chkl"><input type="checkbox" checked={!!sel.is_default} onChange={e => setSel({ ...sel, is_default: e.target.checked })} /> Use for {CH[sel.channel]} by default</label>
          {sel.id && <label className="fld chkl"><input type="checkbox" checked={sel.active} onChange={e => setSel({ ...sel, active: e.target.checked })} /> Switched on</label>}</div>
        {kinds[sel.kind]?.note && <p className="note">{kinds[sel.kind].note}</p>}
        {sel.hook_url && !['test', 'smtp'].includes(sel.kind) && <p className="note">Delivery reports and replies: give this link to the provider as the webhook (for Meta, use it also as the verify token's page): <span className="mono">{sel.hook_url}</span></p>}
        <Err msg={msg} /><div className="foot">{sel.id && <><button className="btn" onClick={del}>Remove</button><button className="btn" onClick={() => check(sel.id)}>Check Set-up</button></>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save Service</button></div></div></div>}
    </div></>;
}

// ---------- MKG1 Settings ----------
function MktSettings({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/mkt/settings'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setF(data); }, [data]);
  const save = async () => { setMsg(''); try { await send('PUT', '/api/mkt/settings', f); toast('Settings saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Marketing Settings" text="Rules every campaign and journey follows: your sender name and address for email footers, quiet hours for promotional SMS and WhatsApp (TRAI allows promotional messages 10 am to 9 pm), how many messages one person may get in a week, and the words that mean STOP." />
    <Tabs t="MKG1" go={go} />
    {f && <div className="cd"><h2 data-sn="1">Rules</h2><div className="fg">
      <Field label="Sender Name"><input className="in" value={f.sender_name ?? ''} onChange={e => setF({ ...f, sender_name: e.target.value })} autoFocus /></Field>
      <Field label="Postal Address" wide hint="Shown in every email footer"><input className="in" value={f.postal_address ?? ''} onChange={e => setF({ ...f, postal_address: e.target.value })} /></Field>
      <Field label="Quiet From"><input className="in" type="time" value={f.quiet_from} onChange={e => setF({ ...f, quiet_from: e.target.value })} /></Field>
      <Field label="Quiet Until"><input className="in" type="time" value={f.quiet_to} onChange={e => setF({ ...f, quiet_to: e.target.value })} /></Field>
      <Field label="Messages a Week, at Most" hint="Per person, all channels; 0 = no limit"><input className="in" type="number" min={0} max={50} value={f.freq_cap_week} onChange={e => setF({ ...f, freq_cap_week: Number(e.target.value) })} /></Field>
      <Field label="DLT Entity ID" hint="From your DLT portal (Jio, Airtel, Vi, BSNL)"><input className="in" value={f.dlt_entity_id ?? ''} onChange={e => setF({ ...f, dlt_entity_id: e.target.value })} /></Field>
      <Field label="STOP Words" wide hint="A reply that is one of these stops messages on that channel"><input className="in" value={f.stop_words} onChange={e => setF({ ...f, stop_words: e.target.value })} /></Field>
      <Field label="Approval Above (Recipients)" hint="A campaign to more people needs a second person to approve; 0 = every campaign"><input className="in" type="number" min={0} value={f.approval_above} onChange={e => setF({ ...f, approval_above: Number(e.target.value) })} /></Field>
      <label className="fld chkl"><input type="checkbox" checked={f.email_needs_consent} onChange={e => setF({ ...f, email_needs_consent: e.target.checked })} /> Send marketing email only to people who agreed (otherwise "not asked" people get email too, never those who opted out)</label>
      <label className="fld chkl"><input type="checkbox" checked={f.double_optin} onChange={e => setF({ ...f, double_optin: e.target.checked })} /> Sign-up forms ask people to confirm by email (double opt-in)</label>
    </div><Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save Settings</button></div></div>}</>;
}

// ---------- MKC1 Campaigns ----------
const CAMP: Record<string, [string, string]> = { draft: ['Draft', 'mute'], waiting_approval: ['Waiting Approval', 'warn'], scheduled: ['Scheduled', 'warn'], sending: ['Sending', 'ok'], sent: ['Sent', 'ok'], paused: ['Paused', 'warn'], cancelled: ['Cancelled', 'bad'] };
const NEW_CAMP = { name: '', channel: 'email', template_id: '', template_b_id: '', ab_percent: 20, ab_metric: 'open', ab_hours: 4, list_ids: [] as string[], exclude_list_ids: [] as string[], provider_id: '', promo: true, crm_campaign_id: '', attribution_days: 30, other_cost: 0, scheduled_at: '', note: '' };
const localDt = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const pc = (a: number, b: number) => b ? (Math.round(a * 1000 / b) / 10) + '%' : '—';
function MktCampaigns({ go, toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/mkt/campaigns'); const { data: tpls } = useLoad<any>('/api/mkt/templates'); const { data: lists } = useLoad<any[]>('/api/mkt/lists');
  const { data: provs } = useLoad<any>('/api/mkt/providers'); const { data: crm } = useLoad<any[]>('/api/mkt/crm-campaigns');
  const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [est, setEst] = useState<any>(null); const [rep, setRep] = useState<any>(null);
  const open = async (id: string) => { setMsg(''); setEst(null); setRep(null); try { const d = await send('GET', `/api/mkt/campaigns/${id}`); setSel({ ...d, template_b_id: d.template_b_id ?? '', provider_id: d.provider_id ?? '', crm_campaign_id: d.crm_campaign_id ?? '', scheduled_at: localDt(d.scheduled_at), note: d.note ?? '' });
    if (d.status === 'draft') setEst(await send('GET', `/api/mkt/campaigns/${id}/estimate`)); else setRep(await send('GET', `/api/mkt/campaigns/${id}/report`)); } catch (e: any) { toast(e.message); } };
  const body = () => ({ ...sel, template_b_id: sel.template_b_id || null, provider_id: sel.provider_id || null, crm_campaign_id: sel.crm_campaign_id || null, scheduled_at: sel.scheduled_at ? new Date(sel.scheduled_at).toISOString() : null });
  const save = async () => { setMsg(''); try { let id = sel.id; if (id) await send('PUT', `/api/mkt/campaigns/${id}`, body()); else id = (await send('POST', '/api/mkt/campaigns', body())).id; toast('Campaign saved'); reload(); open(id); } catch (e: any) { setMsg(e.message); } };
  const act = async (what: string, b?: any, note?: string) => { setMsg(''); try { const r = await send('POST', `/api/mkt/campaigns/${sel.id}/${what}`, b); toast(note ?? (r.status ? `Campaign ${String(r.status).replace('_', ' ')}` : 'Done')); reload(); open(r.id && what === 'copy' ? r.id : sel.id); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/campaigns/${sel.id}`); toast('Draft deleted'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const tl = (tpls?.rows ?? []).filter((t: any) => t.channel === sel?.channel); const draft = !sel?.id || sel.status === 'draft';
  const pick = (k: 'list_ids' | 'exclude_list_ids', id: string, on: boolean) => setSel({ ...sel, [k]: on ? [...sel[k], id] : sel[k].filter((x: string) => x !== id) });
  return <>
    <Head title="Campaigns" text="Send one message to your lists by email, SMS or WhatsApp, now or at a set time. Everyone is checked for consent, the do-not-contact list, quiet hours and the weekly limit before each message goes. Test two versions on part of the list and send the better one to the rest. Large sends wait for a second person's approval."
      tools={<button className="btn p" onClick={() => { setRep(null); setEst(null); setMsg(''); setSel({ ...NEW_CAMP }); }}>New Campaign</button>} />
    <Tabs t="MKC1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Campaign</th><th>Channel</th><th>Status</th><th className="num">Sent</th><th className="num">Opened</th><th className="num">Clicked</th><th className="num">Skipped</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(r.id)} onClick={() => open(r.id)}><td className="mono">{r.number}</td><td>{r.name}<small>{r.template}{r.ab ? ' · A/B' : ''}{r.scheduled_at ? ' · at ' + r.scheduled_at : ''}</small></td><td>{CH[r.channel]}</td><td><Pill m={CAMP} s={r.status} /></td>
        <td className="num">{r.sent || ''}</td><td className="num">{r.channel === 'email' ? pc(r.opened, r.sent) : pc(r.read, r.sent)}</td><td className="num">{pc(r.clicked, r.sent)}</td><td className="num">{r.skipped || ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{rows ? 'No campaigns yet. Make a template first, then a list, then a campaign.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? `${sel.number} ${sel.name}` : 'New Campaign'} {sel.status && <Pill m={CAMP} s={sel.status} />}</h2>
        <div className="fg">
          <Field label="Name"><input className="in" value={sel.name} disabled={!draft} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Channel"><select className="in" value={sel.channel} disabled={!draft} onChange={e => setSel({ ...sel, channel: e.target.value, template_id: '', template_b_id: '', provider_id: '', ab_metric: e.target.value === 'email' ? 'open' : 'read' })}>{Object.entries(CH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Template"><select className="in" value={sel.template_id} disabled={!draft} onChange={e => setSel({ ...sel, template_id: e.target.value })}><option value="">Choose…</option>{tl.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          <Field label="Version B (A/B Test)" hint="Optional: a second template to test"><select className="in" value={sel.template_b_id} disabled={!draft} onChange={e => setSel({ ...sel, template_b_id: e.target.value })}><option value="">No test</option>{tl.filter((t: any) => t.id !== sel.template_id).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          {sel.template_b_id && <><Field label="Test Group %" hint="Half get A, half get B"><input className="in" type="number" min={5} max={50} value={sel.ab_percent} disabled={!draft} onChange={e => setSel({ ...sel, ab_percent: Number(e.target.value) })} /></Field>
            <Field label="Winner By"><select className="in" value={sel.ab_metric} disabled={!draft} onChange={e => setSel({ ...sel, ab_metric: e.target.value })}>{sel.channel === 'email' && <option value="open">Opens</option>}<option value="click">Clicks</option>{sel.channel !== 'email' && <option value="read">Reads</option>}</select></Field>
            <Field label="Test Hours"><input className="in" type="number" min={1} max={72} value={sel.ab_hours} disabled={!draft} onChange={e => setSel({ ...sel, ab_hours: Number(e.target.value) })} /></Field></>}
          <Field label="Sending Service"><select className="in" value={sel.provider_id} disabled={!draft} onChange={e => setSel({ ...sel, provider_id: e.target.value })}><option value="">Default ({provs?.defaults?.[sel.channel] ?? 'Test mode'})</option>{(provs?.rows ?? []).filter((p: any) => p.channel === sel.channel && p.active).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Send At" hint="Leave empty to send on launch"><input className="in" type="datetime-local" value={sel.scheduled_at} disabled={!draft} onChange={e => setSel({ ...sel, scheduled_at: e.target.value })} /></Field>
          <Field label="CRM Campaign" hint="Its leads count as this campaign's leads"><select className="in" value={sel.crm_campaign_id} onChange={e => setSel({ ...sel, crm_campaign_id: e.target.value })}><option value="">None</option>{(crm ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.code ? x.code + ' ' : ''}{x.name}</option>)}</select></Field>
          <Field label="Count Results For (Days)"><input className="in" type="number" min={1} max={180} value={sel.attribution_days} onChange={e => setSel({ ...sel, attribution_days: Number(e.target.value) })} /></Field>
          <Field label="Other Cost (₹)" hint="Design, agency, data"><input className="in" type="number" min={0} value={sel.other_cost} onChange={e => setSel({ ...sel, other_cost: e.target.value })} /></Field>
          <label className="fld chkl"><input type="checkbox" checked={sel.promo} disabled={!draft} onChange={e => setSel({ ...sel, promo: e.target.checked })} /> Marketing message (consent, quiet hours and weekly limit apply). Untick only for service messages.</label>
          <Field label="Note" wide><input className="in" value={sel.note} onChange={e => setSel({ ...sel, note: e.target.value })} /></Field>
        </div>
        <p className="note">Send to:</p><div className="rp-bar">{(lists ?? []).map(l => <label key={l.id} className="chkl"><input type="checkbox" disabled={!draft} checked={sel.list_ids.includes(l.id)} onChange={e => pick('list_ids', l.id, e.target.checked)} /> {l.name} ({l.members})</label>)}{!lists?.length && <span>Make a list first (Lists and Segments).</span>}</div>
        <p className="note">Leave out people on:</p><div className="rp-bar">{(lists ?? []).filter(l => !sel.list_ids.includes(l.id)).map(l => <label key={l.id} className="chkl"><input type="checkbox" disabled={!draft} checked={sel.exclude_list_ids.includes(l.id)} onChange={e => pick('exclude_list_ids', l.id, e.target.checked)} /> {l.name}</label>)}</div>
        {est && <p className="note"><b>{est.eligible}</b> of {est.audience} will get it{est.skipped ? `; ${Object.entries(est.reasons).map(([r, n]) => `${n} ${r}`).join(', ')}` : ''}. Through {est.provider}{est.test_mode ? ' (test mode: nothing is really sent)' : `, about ₹${est.cost}`}.{est.needs_approval ? ` More than ${est.approval_above} people: a second person must approve.` : ''}</p>}
        {sel.status === 'waiting_approval' && <p className="note">Launched by {sel.launched_by_name ?? 'someone'}. Someone else approves or sends it back.</p>}
        <Err msg={msg} /><div className="foot">
          {sel.id && sel.status === 'draft' && <button className="btn" onClick={del}>Delete Draft</button>}
          {sel.id && <button className="btn" onClick={() => act('copy', undefined, 'Copied as a new draft')}>Copy</button>}
          {['sending', 'scheduled'].includes(sel.status) && <button className="btn" onClick={() => act('pause')}>Pause</button>}
          {sel.status === 'paused' && <button className="btn" onClick={() => act('resume')}>Resume</button>}
          {['waiting_approval', 'scheduled', 'sending', 'paused'].includes(sel.status) && <button className="btn" onClick={() => act('cancel')}>Cancel Campaign</button>}
          {sel.status === 'waiting_approval' && <button className="btn" onClick={() => act('reject', { reason: sel.note || 'Sent back' })}>Send Back</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'waiting_approval' ? <button className="btn p" onClick={() => act('approve')}>Approve and Send</button>
            : <><button className={'btn' + (sel.id && draft ? '' : ' p')} onClick={save}>Save</button>{sel.id && draft && <button className="btn p" onClick={() => act('launch')}>{sel.scheduled_at ? 'Schedule' : 'Launch Now'}</button>}</>}
        </div></div>
        {rep && <MktCampaignReport id={sel.id} rep={rep} ab={!!sel.template_b_id} channel={sel.channel} pickWinner={(v: string) => act('winner', { variant: v }, `Version ${v} goes to the rest`)} />}</div>}
    </div></>;
}
function MktCampaignReport({ id, rep, ab, channel, pickWinner }: { id: string; rep: any; ab: boolean; channel: string; pickWinner: (v: string) => void }) {
  const [who, setWho] = useState(''); const { data: people } = useLoad<any[]>(who ? `/api/mkt/campaigns/${id}/recipients?status=${who}` : null);
  const r = rep; const money = (n: number) => '₹' + (amt(n) || '0');
  return <><div className="cd"><h2 data-sn="2">Results</h2>
    <section className="kp"><div><small>Sent</small><b>{r.sent}</b><small>{r.queued ? `${r.queued} still queued` : `${r.skipped} skipped`}</small></div>
      <div><small>Delivered</small><b>{r.rates.delivery}%</b><small>{r.delivered} people</small></div>
      <div><small>{channel === 'email' ? 'Opened' : 'Read'}</small><b>{channel === 'email' ? r.rates.open : pc(r.read, r.sent)}{channel === 'email' ? '%' : ''}</b><small>{channel === 'email' ? r.opened : r.read} people</small></div>
      <div><small>Clicked</small><b>{r.rates.click}%</b><small>{r.clicked} people</small></div>
      <div><small>Unsubscribed</small><b className={r.unsubscribed ? 'bad' : ''}>{r.unsubscribed}</b><small>{r.failed + r.bounced} failed or bounced</small></div>
      <div><small>Leads</small><b>{r.leads.length}</b></div>
      <div><small>Sales After</small><b>{money(r.revenue.amount)}</b><small>{r.revenue.buyers} buyers, {r.revenue.invoices} invoices</small></div>
      <div><small>Cost</small><b>{money(r.total_cost)}</b><small>{r.roi == null ? 'no cost entered' : `return ${r.roi}×`}</small></div></section>
    <p className="note">{r.attribution_note} Opens are counted when the email's images load, so some mail apps under- or over-count them.</p>
    {ab && r.ab && <><table className="rp"><thead><tr><th>Version</th><th className="num">Sent</th><th className="num">Opened</th><th className="num">Clicked</th><th className="num">Read</th><th></th></tr></thead>
      <tbody>{r.ab.versions.map((v: any) => <tr key={v.variant}><td>{v.variant}{r.ab.winner === v.variant ? <span className="pill ok">Winner</span> : null}</td><td className="num">{v.sent}</td><td className="num">{pc(v.opened, v.sent)}</td><td className="num">{pc(v.clicked, v.sent)}</td><td className="num">{pc(v.read, v.sent)}</td>
        <td>{!r.ab.winner && <button className="btn" onClick={() => pickWinner(v.variant)}>Send {v.variant} to the Rest</button>}</td></tr>)}</tbody></table>
      {!r.ab.winner && <p className="note">The winner by {r.ab.metric}s is picked on its own after the test hours.</p>}</>}
    {r.reasons.length > 0 && <p className="note">Not sent: {r.reasons.map((x: any) => `${x.n} ${x.reason}`).join(', ')}.</p>}
    {r.errors.length > 0 && <p className="note">Failed: {r.errors.map((x: any) => `${x.n} × ${x.error}`).join('; ')}</p>}
    {r.links.length > 0 && <table className="rp"><thead><tr><th>Link</th><th className="num">Clicks</th><th className="num">People</th></tr></thead><tbody>{r.links.map((l: any) => <tr key={l.url}><td className="wr">{l.url}</td><td className="num">{l.clicks}</td><td className="num">{l.people}</td></tr>)}</tbody></table>}
    {r.leads.length > 0 && <table className="rp"><thead><tr><th>Lead</th><th>Stage</th><th>Came In</th><th className="num">Value</th></tr></thead><tbody>{r.leads.map((l: any) => <tr key={l.id}><td>{l.name}<small>{l.firm ?? ''}</small></td><td>{l.stage}</td><td>{ddmmyyyy(l.created_on)}</td><td className="num">{amt(l.value)}</td></tr>)}</tbody></table>}
  </div>
  <div className="cd"><h2 data-sn="3">Recipients</h2><div className="rp-bar"><select className="in" aria-label="show recipients" value={who} onChange={e => setWho(e.target.value)}><option value="">Choose who to see…</option>{['sent', 'delivered', 'read', 'opened', 'clicked', 'failed', 'bounced', 'skipped', 'queued'].map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>
    {people && people.length > 0 && <button className="btn" onClick={() => csv(`campaign-${who}.csv`, [['Name', 'To', 'Status', 'Version', 'Sent', 'Opened', 'Clicked', 'Reason'], ...people.map(p => [p.name, p.to_addr, p.status, p.variant ?? '', p.sent_at ?? '', p.opened ? 'yes' : '', p.clicked ? 'yes' : '', p.skip_reason ?? p.error ?? ''])])}>Export CSV</button>}</div>
    {people && <div className="tw"><table className="rp"><thead><tr><th>Name</th><th>To</th><th>Status</th><th>Sent</th><th>Why</th></tr></thead><tbody>{people.length ? people.map(p => <tr key={p.id}><td>{p.name}</td><td className="mono">{p.to_addr}</td><td><Pill m={MSG} s={p.status} />{p.opened ? ' opened' : ''}{p.clicked ? ' clicked' : ''}</td><td>{p.sent_at ?? ''}</td><td>{p.skip_reason ?? p.error ?? ''}</td></tr>) : <tr><td colSpan={5} className="empty">Nobody.</td></tr>}</tbody></table></div>}
  </div></>;
}

// ---------- MKJ1 Journeys ----------
const JST: Record<string, [string, string]> = { draft: ['Draft', 'mute'], active: ['On', 'ok'], paused: ['Paused', 'warn'] };
const STEP_NAMES: Record<string, string> = { wait: 'Wait', send: 'Send a message', tag: 'Tag', task: 'CRM task', stage: 'Move lead stage', branch: 'If … then go to', exit: 'End here' };
const NEW_STEP: Record<string, any> = { wait: { type: 'wait', days: 1, hours: 0 }, send: { type: 'send', template_id: '' }, tag: { type: 'tag', tag: '' }, task: { type: 'task', title: 'Call', kind: 'call', days: 0 }, stage: { type: 'stage', stage: 'contacted' }, branch: { type: 'branch', if: 'opened', yes: 0, no: 0 }, exit: { type: 'exit' } };
function MktJourneys({ go, toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/mkt/journeys'); const { data: meta } = useLoad<any>('/api/mkt/journeys/presets'); const { data: tpls } = useLoad<any>('/api/mkt/templates'); const { data: lists } = useLoad<any[]>('/api/mkt/lists');
  const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState(''); const [add, setAdd] = useState('wait'); const [list, setList] = useState('');
  const open = async (id: string) => { setMsg(''); try { setSel(await send('GET', `/api/mkt/journeys/${id}`)); } catch (e: any) { toast(e.message); } };
  const store = async () => { const b = { ...sel, steps: sel.steps.map((s: any) => s.type === 'send' ? { ...s, template_id: s.template_id || null } : s) }; if (sel.id) { await send('PUT', `/api/mkt/journeys/${sel.id}`, b); return sel.id; } return (await send('POST', '/api/mkt/journeys', b)).id; };
  const save = async () => { setMsg(''); try { const id = await store(); toast('Journey saved'); reload(); open(id); } catch (e: any) { setMsg(e.message); } };
  const switchOn = async () => { setMsg(''); try { const id = await store(); await send('POST', `/api/mkt/journeys/${id}/activate`); toast('Journey saved and switched on'); reload(); open(id); } catch (e: any) { setMsg(e.message); } };
  const act = async (what: string, b?: any) => { setMsg(''); try { const r = await send('POST', `/api/mkt/journeys/${sel.id}/${what}`, b); toast(what === 'enroll' ? `${r.started} started, ${r.already} were on it already` : what === 'activate' ? 'Journey switched on' : 'Journey paused'); reload(); open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const fromPreset = async (key: string) => { try { const r = await send('POST', '/api/mkt/journeys', { preset: key }); toast('Ready-made journey added: choose its templates'); reload(); open(r.id); } catch (e: any) { toast(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/journeys/${sel.id}`); toast('Journey removed'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const setStep = (i: number, s: any) => setSel({ ...sel, steps: sel.steps.map((x: any, j: number) => j === i ? s : x) });
  const tv = meta?.triggers?.[sel?.trigger]?.value; const locked = sel?.status === 'active'; const n = sel?.steps?.length ?? 0;
  const at = (i: number) => sel?.waiting_at?.find((w: any) => w.step === i)?.n ?? 0;
  const goTo = (v: number, set: (x: number) => void) => <select className="in" value={v} disabled={locked} onChange={e => set(Number(e.target.value))}>{Array.from({ length: n + 1 }, (_, k) => k).map(k => <option key={k} value={k}>{k === n ? 'the end' : `step ${k + 1}`}</option>)}</select>;
  return <>
    <Head title="Journeys" text="Messages and follow-ups that run on their own: welcome new leads, wish customers on their birthday, win back customers who have not bought for 90 days, nurture qualified leads. Each person moves through the steps; a branch checks whether they opened, clicked or read the last message."
      tools={<><select className="in" aria-label="ready-made journey" value="" onChange={e => e.target.value && fromPreset(e.target.value)}><option value="">Ready-made…</option>{meta?.presets?.map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
        <button className="btn p" onClick={() => { setMsg(''); setSel({ name: '', trigger: 'manual', trigger_value: '', re_enter: false, steps: [{ type: 'send', template_id: '' }] }); }}>New Journey</button></>} />
    <Tabs t="MKJ1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Journey</th><th>Starts When</th><th>Status</th><th className="num">On It</th><th className="num">Finished</th><th className="num">Messages</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(r.id)} onClick={() => open(r.id)}><td>{r.name}<small>{r.steps} steps</small></td><td>{meta?.triggers?.[r.trigger]?.label ?? r.trigger}{r.trigger_value ? `: ${r.trigger_value}` : ''}</td><td><Pill m={JST} s={r.status} /></td><td className="num">{r.active}</td><td className="num">{r.done}</td><td className="num">{r.sent}</td></tr>)
        : <tr><td colSpan={6} className="empty">{rows ? 'No journeys yet. Start from a ready-made one.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : 'New Journey'} {sel.status && <Pill m={JST} s={sel.status} />}</h2>
        <div className="fg"><Field label="Name"><input className="in" value={sel.name} disabled={locked} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Starts When"><select className="in" value={sel.trigger} disabled={locked} onChange={e => setSel({ ...sel, trigger: e.target.value, trigger_value: e.target.value === 'no_purchase' ? '90' : e.target.value === 'lead_stage' ? 'qualified' : '' })}>{Object.entries(meta?.triggers ?? {}).map(([k, x]: any) => <option key={k} value={k}>{x.label}</option>)}</select></Field>
          {tv && (sel.trigger === 'lead_stage' ? <Field label={tv}><select className="in" value={sel.trigger_value ?? ''} disabled={locked} onChange={e => setSel({ ...sel, trigger_value: e.target.value })}>{['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'].map(s => <option key={s}>{s}</option>)}</select></Field>
            : <Field label={tv}><input className="in" type={sel.trigger === 'no_purchase' ? 'number' : 'text'} value={sel.trigger_value ?? ''} disabled={locked} onChange={e => setSel({ ...sel, trigger_value: e.target.value })} /></Field>)}
          <label className="fld chkl"><input type="checkbox" checked={sel.re_enter} disabled={locked} onChange={e => setSel({ ...sel, re_enter: e.target.checked })} /> A person may go through it again after finishing</label></div>
        <div className="tw"><table className="rp"><thead><tr><th>#</th><th>Step</th><th>Details</th><th className="num">Waiting Here</th><th></th></tr></thead><tbody>
          {sel.steps.map((s: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{STEP_NAMES[s.type]}</td><td><div className="rp-bar">
            {s.type === 'wait' && <><input className="in" aria-label={`step ${i + 1} days`} type="number" min={0} value={s.days} disabled={locked} onChange={e => setStep(i, { ...s, days: Number(e.target.value) })} /> days <input className="in" aria-label={`step ${i + 1} hours`} type="number" min={0} max={23} value={s.hours ?? 0} disabled={locked} onChange={e => setStep(i, { ...s, hours: Number(e.target.value) })} /> hours</>}
            {s.type === 'send' && <select className="in" aria-label={`step ${i + 1} template`} value={s.template_id ?? ''} disabled={locked} onChange={e => setStep(i, { ...s, template_id: e.target.value })}><option value="">Choose template…</option>{(tpls?.rows ?? []).map((t: any) => <option key={t.id} value={t.id}>{CH[t.channel]}: {t.name}</option>)}</select>}
            {s.type === 'tag' && <><input className="in" aria-label={`step ${i + 1} tag`} value={s.tag} disabled={locked} onChange={e => setStep(i, { ...s, tag: e.target.value })} /><label className="chkl"><input type="checkbox" checked={!!s.remove} disabled={locked} onChange={e => setStep(i, { ...s, remove: e.target.checked })} /> remove it</label></>}
            {s.type === 'task' && <><input className="in" aria-label={`step ${i + 1} task`} value={s.title} disabled={locked} onChange={e => setStep(i, { ...s, title: e.target.value })} /><select className="in" aria-label={`step ${i + 1} kind`} value={s.kind} disabled={locked} onChange={e => setStep(i, { ...s, kind: e.target.value })}>{['call', 'visit', 'email', 'whatsapp', 'meeting', 'todo'].map(k => <option key={k}>{k}</option>)}</select> due in <input className="in" aria-label={`step ${i + 1} due`} type="number" min={0} value={s.days} disabled={locked} onChange={e => setStep(i, { ...s, days: Number(e.target.value) })} /> days</>}
            {s.type === 'stage' && <select className="in" aria-label={`step ${i + 1} stage`} value={s.stage} disabled={locked} onChange={e => setStep(i, { ...s, stage: e.target.value })}>{['contacted', 'qualified', 'quoted'].map(k => <option key={k}>{k}</option>)}</select>}
            {s.type === 'branch' && <><select className="in" aria-label={`step ${i + 1} if`} value={s.if} disabled={locked} onChange={e => setStep(i, { ...s, if: e.target.value })}><option value="opened">opened</option><option value="clicked">clicked</option><option value="read">read</option></select> the last message: yes → {goTo(s.yes, v => setStep(i, { ...s, yes: v }))} no → {goTo(s.no, v => setStep(i, { ...s, no: v }))}</>}
          </div></td><td className="num">{at(i) || ''}</td><td>{!locked && <button className="btn" onClick={() => setSel({ ...sel, steps: sel.steps.filter((_: any, j: number) => j !== i) })}>Remove</button>}</td></tr>)}
        </tbody></table></div>
        {!locked && <div className="rp-bar"><select className="in" aria-label="step to add" value={add} onChange={e => setAdd(e.target.value)}>{Object.entries(STEP_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="btn" onClick={() => setSel({ ...sel, steps: [...sel.steps, { ...NEW_STEP[add], ...(add === 'branch' ? { yes: n + 1, no: n + 1 } : {}) }] })}>Add Step</button></div>}
        {sel.status === 'active' && <div className="rp-bar"><select className="in" aria-label="list to add" value={list} onChange={e => setList(e.target.value)}><option value="">Put a list on it now…</option>{(lists ?? []).map(l => <option key={l.id} value={l.id}>{l.name} ({l.members})</option>)}</select>
          <button className="btn" disabled={!list} onClick={() => act('enroll', { list_id: list })}>Add to Journey</button></div>}
        <Err msg={msg} /><div className="foot">
          {sel.id && sel.status !== 'active' && <button className="btn" onClick={del}>Remove</button>}
          {sel.status === 'active' && <button className="btn" onClick={() => act('pause')}>Pause</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.id && !locked && <button className="btn" onClick={switchOn}>Save and Switch On</button>}
          {!locked && <button className="btn p" onClick={save}>Save</button>}
        </div></div>
        {sel.id && <div className="cd"><h2 data-sn="2">People ({sel.runs?.length ?? 0})</h2>
          <p className="note">{sel.messages?.sent ?? 0} messages sent, {sel.messages?.opened ?? 0} opened, {sel.messages?.clicked ?? 0} clicked, {sel.messages?.skipped ?? 0} not sent (consent, opt-out or limit).</p>
          <div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Status</th><th>At Step</th><th>Next</th><th>Last</th><th></th></tr></thead><tbody>
            {sel.runs?.length ? sel.runs.map((r: any) => <tr key={r.id}><td>{r.name}<small>since {r.started_at}</small></td><td>{r.status}</td><td>{r.status === 'active' ? r.step + 1 : ''}</td><td>{r.status === 'active' ? r.next_at : ''}</td><td>{r.log?.at(-1)?.did ?? ''}</td>
              <td>{r.status === 'active' && <button className="btn" onClick={() => act(`runs/${r.id}/exit`)}>Take Off</button>}</td></tr>) : <tr><td colSpan={6} className="empty">Nobody yet.</td></tr>}</tbody></table></div></div>}
      </div>}
    </div></>;
}

// ---------- MKV1 Surveys ----------
const SVS: Record<string, [string, string]> = { draft: ['Draft', 'mute'], open: ['Open', 'ok'], closed: ['Closed', 'warn'] };
const KINDS: Record<string, string> = { nps: 'NPS (recommend us 0-10)', csat: 'Satisfaction (1-5)', custom: 'Your own questions' };
const MktQr = ({ text }: { text: string }) => { const [svg, setSvg] = useState(''); useEffect(() => { QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(setSvg).catch(() => setSvg('')); }, [text]);
  return svg ? <div style={{ width: 'var(--qr-size, 140px)' }} dangerouslySetInnerHTML={{ __html: svg }} /> : null; };
const copy = (t: string, toast: (m: string) => void) => navigator.clipboard?.writeText(t).then(() => toast('Copied'), () => toast('Select and copy it'));
function MktSurveys({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/mkt/surveys'); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const open = async (id: string) => { setMsg(''); try { const d = await send('GET', `/api/mkt/surveys/${id}`); setSel({ ...d, tag_answered: d.tag_answered ?? '', closes_on: d.closes_on ?? '', questions: d.questions.map((q: any) => ({ ...q, options: (q.options ?? []).join('\n') })) }); } catch (e: any) { toast(e.message); } };
  const fresh = (kind: string) => { setMsg(''); setSel({ name: '', kind, title: '', intro: '', thanks: '', tag_answered: '', closes_on: '', detractor_task: true, questions: (data?.starters?.[kind] ?? []).map((q: any) => ({ ...q, options: (q.options ?? []).join('\n') })) }); };
  const body = (extra: any = {}) => ({ ...sel, ...extra, questions: sel.questions.map((q: any) => ({ ...q, options: String(q.options ?? '').split('\n') })) });
  const save = async (extra: any = {}) => { setMsg(''); try { let id = sel.id; if (id) await send('PUT', `/api/mkt/surveys/${id}`, body(extra)); else id = (await send('POST', '/api/mkt/surveys', body())).id; toast('Survey saved'); reload(); open(id); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/surveys/${sel.id}`); toast('Survey removed'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const setQ = (i: number, q: any) => setSel({ ...sel, questions: sel.questions.map((x: any, j: number) => j === i ? q : x) });
  const r = sel?.results;
  return <>
    <Head title="Surveys" text="Ask customers how likely they are to recommend you (NPS), how satisfied they are, or your own questions. Put the personal link in a campaign email so each answer is tied to the person; share the plain link or QR code for anonymous answers. A low score makes a CRM call task; answering can tag the person and start a journey."
      tools={<><button className="btn" onClick={() => fresh('csat')}>New Satisfaction Survey</button><button className="btn p" onClick={() => fresh('nps')}>New NPS Survey</button></>} />
    <Tabs t="MKV1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Survey</th><th>Kind</th><th>Status</th><th className="num">Answers</th><th className="num">NPS / Rating</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((s: any) => <tr key={s.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(s.id)} onClick={() => open(s.id)}><td>{s.name}{s.closes_on ? <small>closes {ddmmyyyy(s.closes_on)}</small> : null}</td><td>{KINDS[s.kind]}</td><td><Pill m={SVS} s={s.status} /></td><td className="num">{s.answers}</td><td className="num">{s.nps ?? s.rating ?? ''}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No surveys yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : 'New Survey'} {sel.status && <Pill m={SVS} s={sel.status} />}</h2>
        <div className="fg"><Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Kind"><select className="in" value={sel.kind} disabled={!!sel.id} onChange={e => setSel({ ...sel, kind: e.target.value, questions: (data?.starters?.[e.target.value] ?? []).map((q: any) => ({ ...q, options: (q.options ?? []).join('\n') })) })}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Page Heading"><input className="in" value={sel.title} onChange={e => setSel({ ...sel, title: e.target.value })} /></Field>
          <Field label="Closes On"><input className="in" type="date" value={sel.closes_on} onChange={e => setSel({ ...sel, closes_on: e.target.value })} /></Field>
          <Field label="Opening Words" wide><input className="in" value={sel.intro ?? ''} onChange={e => setSel({ ...sel, intro: e.target.value })} /></Field>
          <Field label="Thank-you Words" wide><input className="in" value={sel.thanks ?? ''} onChange={e => setSel({ ...sel, thanks: e.target.value })} /></Field>
          <Field label="Tag People Who Answer"><input className="in" value={sel.tag_answered} onChange={e => setSel({ ...sel, tag_answered: e.target.value })} /></Field>
          <label className="fld chkl"><input type="checkbox" checked={sel.detractor_task} onChange={e => setSel({ ...sel, detractor_task: e.target.checked })} /> A low score (NPS 0-6, rating 1-2) makes a CRM call task for the lead or customer</label></div>
        {sel.questions.map((q: any, i: number) => <div key={i} className="fg"><Field label={`Question ${i + 1}`} wide><input className="in" value={q.text} onChange={e => setQ(i, { ...q, text: e.target.value })} /></Field>
          <Field label="Kind"><select className="in" aria-label={`question ${i + 1} kind`} value={q.type} onChange={e => setQ(i, { ...q, type: e.target.value })}>{Object.entries(data?.types ?? {}).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></Field>
          {['choice', 'multi'].includes(q.type) && <Field label="Choices" hint="One a line"><textarea className="in" aria-label={`question ${i + 1} choices`} rows={3} value={q.options} onChange={e => setQ(i, { ...q, options: e.target.value })} /></Field>}
          <label className="fld chkl"><input type="checkbox" checked={!!q.required} onChange={e => setQ(i, { ...q, required: e.target.checked })} /> Must be answered</label>
          <div className="fld"><button className="btn" onClick={() => setSel({ ...sel, questions: sel.questions.filter((_: any, j: number) => j !== i) })}>Remove Question {i + 1}</button></div></div>)}
        <div className="rp-bar"><button className="btn" onClick={() => setSel({ ...sel, questions: [...sel.questions, { type: 'text', text: '', options: '', required: false }] })}>Add Question</button></div>
        {sel.id && <><p className="note">Personal link for a campaign email (button link): <span className="mono mkt-link">{sel.email_link}</span> <button className="btn" onClick={() => copy(sel.email_link, toast)}>Copy</button></p>
          <div className="rp-bar"><MktQr text={sel.link} /><div><p className="note">Anyone with this link answers without a name:</p><p className="mono mkt-link">{sel.link}</p><button className="btn" onClick={() => copy(sel.link, toast)}>Copy Link</button></div></div></>}
        <Err msg={msg} /><div className="foot">{sel.id && <button className="btn" onClick={del}>Remove</button>}
          {sel.id && sel.status !== 'open' && <button className="btn" onClick={() => save({ status: 'open' })}>Save and Open</button>}
          {sel.status === 'open' && <button className="btn" onClick={() => save({ status: 'closed' })}>Close Survey</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => save()}>Save</button></div></div>
        {r && <div className="cd"><h2 data-sn="2">Answers ({r.answers})</h2>
          {r.nps && <section className="kp"><div><small>NPS</small><b className={r.nps.score >= 30 ? 'ok' : r.nps.score < 0 ? 'bad' : ''}>{r.nps.score}</b><small>-100 to +100</small></div><div><small>Promoters (9-10)</small><b>{r.nps.promoters}</b></div><div><small>Passives (7-8)</small><b>{r.nps.passives}</b></div><div><small>Detractors (0-6)</small><b>{r.nps.detractors}</b></div><div><small>With a name</small><b>{r.named}</b></div></section>}
          {r.questions.map((q: any) => <div key={q.id}><p className="note"><b>{q.text}</b> ({q.answered} answered){q.average != null ? ` · average ${q.average} of 5, ${q.satisfied}% satisfied` : ''}</p>
            {q.spread && <div className="rp-bar">{q.spread.map((n: number, i: number) => <span key={i} className="pill mute">{q.type === 'nps' ? i : i + 1}: {n}</span>)}</div>}
            {q.counts && <div className="rp-bar">{q.counts.map((c: any) => <span key={c.option} className="pill mute">{c.option}: {c.n}</span>)}</div>}
            {q.texts && <ul>{q.texts.slice(0, 30).map((t: any, i: number) => <li key={i}>{t.text} <small>{t.name}, {t.at}</small></li>)}</ul>}</div>)}
          {r.rows.length > 0 && <button className="btn" onClick={() => csv(`survey-${sel.name}.csv`, [['When', 'Name', 'Email', 'Mobile', 'Score', ...sel.questions.map((q: any) => q.text)], ...r.rows.map((x: any) => [x.at, x.name ?? 'Anonymous', x.email ?? '', x.phone ?? '', x.score ?? '', ...sel.questions.map((q: any) => { const v = x.answers['q' + (sel.questions.indexOf(q) + 1)]; return Array.isArray(v) ? v.join('; ') : v ?? ''; })])])}>Export Answers</button>}
        </div>}</div>}
    </div></>;
}

// ---------- MKF1 Sign-up Forms ----------
const NEW_FORM = { name: '', title: '', intro: '', thanks: '', fields: [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', required: true }, { key: 'phone', label: 'Mobile', required: false }], consents: ['email'], consent_text: '', list_id: '', tags: '', double_optin: true, status: 'open' };
function MktForms({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/mkt/forms'); const { data: lists } = useLoad<any[]>('/api/mkt/lists'); const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const open = async (id: string) => { setMsg(''); try { const d = await send('GET', `/api/mkt/forms/${id}`); setSel({ ...d, list_id: d.list_id ?? '', tags: (d.tags ?? []).join(', '), consent_text: d.consent_text ?? '' }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg(''); try { const b = { ...sel, list_id: sel.list_id || null }; let id = sel.id; if (id) await send('PUT', `/api/mkt/forms/${id}`, b); else id = (await send('POST', '/api/mkt/forms', b)).id; toast('Form saved'); reload(); open(id); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/mkt/forms/${sel.id}`); toast('Form removed'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const fkeys: Record<string, string> = data?.fields ?? {};
  const has = (k: string) => sel.fields.some((f: any) => f.key === k);
  const setF = (k: string, on: boolean, req?: boolean) => setSel({ ...sel, fields: on ? (has(k) ? sel.fields.map((f: any) => f.key === k ? { ...f, required: req ?? f.required } : f) : [...sel.fields, { key: k, label: fkeys[k], required: !!req }]) : sel.fields.filter((f: any) => f.key !== k) });
  return <>
    <Head title="Sign-up Forms" text="A sign-up page for your website, shop counter (QR code) or social posts. People choose which messages they want; Numera keeps the proof (form, time, network) that DPDP and TRAI ask for. Email sign-ups can be confirmed by a click (double opt-in). New people join a list, get tags and can start a journey."
      tools={<button className="btn p" onClick={() => { setMsg(''); setSel({ ...NEW_FORM }); }}>New Form</button>} />
    <Tabs t="MKF1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Form</th><th>Adds To</th><th>Status</th><th className="num">Sign-ups</th><th className="num">Last 30 Days</th><th className="num">Not Confirmed</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((f: any) => <tr key={f.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && open(f.id)} onClick={() => open(f.id)}><td>{f.name}</td><td>{f.list ?? ''}</td><td>{f.status === 'open' ? <span className="pill ok">Open</span> : <span className="pill warn">Closed</span>}</td><td className="num">{f.entries}</td><td className="num">{f.last_30}</td><td className="num">{f.unconfirmed || ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No forms yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.id ? sel.name : 'New Form'}</h2>
        <div className="fg"><Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} autoFocus /></Field>
          <Field label="Page Heading"><input className="in" value={sel.title} onChange={e => setSel({ ...sel, title: e.target.value })} /></Field>
          <Field label="Opening Words" wide><input className="in" value={sel.intro ?? ''} onChange={e => setSel({ ...sel, intro: e.target.value })} /></Field>
          <Field label="Thank-you Words" wide><input className="in" value={sel.thanks ?? ''} onChange={e => setSel({ ...sel, thanks: e.target.value })} /></Field>
          <Field label="Add to List"><select className="in" value={sel.list_id} onChange={e => setSel({ ...sel, list_id: e.target.value })}><option value="">None</option>{(lists ?? []).filter(l => l.kind === 'static').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          <Field label="Tags" hint="Comma between tags"><input className="in" value={sel.tags} onChange={e => setSel({ ...sel, tags: e.target.value })} /></Field>
          <label className="fld chkl"><input type="checkbox" checked={sel.double_optin} onChange={e => setSel({ ...sel, double_optin: e.target.checked })} /> Email consent counts only after the person clicks the confirmation email (double opt-in)</label>
          <label className="fld chkl"><input type="checkbox" checked={sel.status === 'open'} onChange={e => setSel({ ...sel, status: e.target.checked ? 'open' : 'closed' })} /> Open for sign-ups</label></div>
        <p className="note">Asks for:</p><div className="rp-bar">{Object.entries(fkeys).map(([k, v]) => <span key={k}><label className="chkl"><input type="checkbox" disabled={k === 'name'} checked={has(k)} onChange={e => setF(k, e.target.checked)} /> {v}</label>
          {has(k) && k !== 'name' && <label className="chkl"><input type="checkbox" aria-label={`${v} must be filled`} checked={!!sel.fields.find((f: any) => f.key === k)?.required} onChange={e => setF(k, true, e.target.checked)} /> must</label>}</span>)}</div>
        <p className="note">Lets people agree to:</p><div className="rp-bar">{Object.entries(CH).map(([k, v]) => <label key={k} className="chkl"><input type="checkbox" checked={sel.consents.includes(k)} onChange={e => setSel({ ...sel, consents: e.target.checked ? [...sel.consents, k] : sel.consents.filter((x: string) => x !== k) })} /> {v}</label>)}</div>
        <Field label="Consent Words" wide hint="Shown under the tick boxes; leave empty for the standard words"><input className="in" value={sel.consent_text} onChange={e => setSel({ ...sel, consent_text: e.target.value })} /></Field>
        {sel.id && <div className="rp-bar"><MktQr text={sel.link} /><div><p className="note">Link (print the QR code at the counter):</p><p className="mono mkt-link">{sel.link}</p><button className="btn" onClick={() => copy(sel.link, toast)}>Copy Link</button>
          <p className="note">To put the form on your website, paste:</p><textarea className="in" aria-label="embed code" rows={3} readOnly value={sel.embed} /><button className="btn" onClick={() => copy(sel.embed, toast)}>Copy Code</button></div></div>}
        <Err msg={msg} /><div className="foot">{sel.id && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>
        {sel.id && <div className="cd"><h2 data-sn="2">Sign-ups ({sel.entries?.length ?? 0})</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Name</th><th>Email / Mobile</th><th>Agreed To</th></tr></thead>
          <tbody>{sel.entries?.length ? sel.entries.map((e: any) => <tr key={e.id}><td>{e.at}</td><td>{e.name}</td><td>{e.email ?? ''}<small className="mono">{e.phone ?? ''}</small></td><td>{e.consents.map((c: string) => CH[c]).join(', ')}{e.waiting ? <span className="pill warn">Email not confirmed</span> : null}</td></tr>) : <tr><td colSpan={4} className="empty">Nobody yet.</td></tr>}</tbody></table></div></div>}
      </div>}
    </div></>;
}

// ---------- MKD1 Marketing Dashboard ----------
function MktDashboard({ go }: Ctx) {
  const [days, setDays] = useState(30); const { data: d } = useLoad<any>(`/api/mkt/dashboard?days=${days}`);
  const pct = (a: number, b: number) => b ? Math.round(a * 100 / b) + '%' : '—'; const rs = (n: number) => '₹' + (amt(n) || '0');
  const max = Math.max(1, ...(d?.weeks ?? []).map((w: any) => w.sent));
  return <>
    <Head title="Marketing Dashboard" text="How marketing is doing: who you can reach and on which channel, what was sent and how people responded, which campaigns brought sales (from your books), journeys at work, NPS, sign-ups and opt-outs."
      tools={<select className="in" aria-label="period" value={days} onChange={e => setDays(Number(e.target.value))} autoFocus>{[7, 30, 90, 365].map(n => <option key={n} value={n}>Last {n} days</option>)}</select>} />
    <Tabs t="MKD1" go={go} />
    {!d ? <div className="cd"><p>Loading…</p></div> : <>
      <div className="cd"><h2 data-sn="1">Audience</h2><section className="kp">
        <div><small>Contacts</small><b>{d.audience.contacts}</b><small>{d.audience.added} added</small></div>
        <div><small>Email reachable</small><b>{d.audience.email_ok}</b></div><div><small>SMS agreed</small><b>{d.audience.sms_ok}</b></div><div><small>WhatsApp agreed</small><b>{d.audience.whatsapp_ok}</b></div>
        <div><small>Customers</small><b>{d.audience.customers}</b><small>{d.audience.leads} leads</small></div>
        <div><small>Sign-ups</small><b>{d.forms.signups}</b><small>{d.forms.unconfirmed ? `${d.forms.unconfirmed} not confirmed` : 'from forms'}</small></div>
        <div><small>Opted out</small><b className={d.consent.opted_out ? 'bad' : ''}>{d.consent.opted_out}</b><small>{d.bounced} bounced</small></div></section>
        {d.sources.length > 0 && <p className="note">New contacts came from: {d.sources.map((s: any) => `${s.source} ${s.n}`).join(', ')}.</p>}</div>
      <div className="cd"><h2 data-sn="2">Messages</h2><section className="kp"><div><small>Sent</small><b>{d.totals.sent}</b></div><div><small>Spent</small><b>{rs(d.totals.cost)}</b></div><div><small>Sales after campaigns</small><b>{rs(d.totals.revenue)}</b></div>
        <div><small>NPS</small><b>{d.nps ? d.nps.score : '—'}</b><small>{d.nps ? `${d.nps.answers} answers` : 'no NPS answers'}</small></div><div><small>Journeys on</small><b>{d.journeys.active}</b><small>{d.journeys.people_on} people on them</small></div></section>
        <div className="tw"><table className="rp"><thead><tr><th>Channel</th><th className="num">Sent</th><th className="num">Delivered</th><th className="num">Opened / Read</th><th className="num">Clicked</th><th className="num">Failed</th><th className="num">Not Sent</th><th className="num">From Journeys</th><th className="num">Cost</th></tr></thead>
          <tbody>{d.channels.length ? d.channels.map((c: any) => <tr key={c.channel}><td>{CH[c.channel]}</td><td className="num">{c.sent}</td><td className="num">{pct(c.delivered, c.sent)}</td><td className="num">{pct(c.opened, c.sent)}</td><td className="num">{pct(c.clicked, c.sent)}</td><td className="num">{c.failed || ''}</td><td className="num">{c.skipped || ''}</td><td className="num">{c.from_journeys || ''}</td><td className="num">{amt(c.cost)}</td></tr>)
            : <tr><td colSpan={9} className="empty">Nothing sent in this period.</td></tr>}</tbody></table></div>
        {d.weeks.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Week of</th><th>Sent</th></tr></thead><tbody>{d.weeks.map((w: any) => <tr key={w.week}><td>{ddmmyyyy(w.week)}</td><td><span className="pill ok" style={{ display: 'inline-block', minWidth: `${Math.max(4, Math.round(w.sent * 100 / max))}%` }}>{w.sent}</span></td></tr>)}</tbody></table></div>}</div>
      <div className="cd"><h2 data-sn="3">Campaigns</h2><div className="tw"><table className="rp"><thead><tr><th>Campaign</th><th>Launched</th><th className="num">Sent</th><th className="num">Opened / Read</th><th className="num">Clicked</th><th className="num">Sales After</th><th className="num">Cost</th></tr></thead>
        <tbody>{d.campaigns.length ? d.campaigns.map((c: any) => <tr key={c.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && go('MKC1')} onClick={() => go('MKC1')}><td>{c.number} {c.name}<small>{CH[c.channel]}</small></td><td>{ddmmyyyy(c.launched_on)}</td><td className="num">{c.sent}</td><td className="num">{pct(c.opened, c.sent)}</td><td className="num">{pct(c.clicked, c.sent)}</td><td className="num">{amt(c.revenue)}<small>{c.buyers ? `${c.buyers} buyers` : ''}</small></td><td className="num">{amt(c.total_cost)}</td></tr>)
          : <tr><td colSpan={7} className="empty">No campaigns launched in this period.</td></tr>}</tbody></table></div></div>
    </>}</>;
}

// ---------- public pages: MSV1 survey, MSF1 sign-up form, MSC1 confirm email ----------
const pubGet = async (u: string) => { const r = await fetch(u); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
const pubPost = async (u: string, b: any) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
export function SurveyPage({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [a, setA] = useState<Record<string, any>>({}); const [done, setDone] = useState(''); const [msg, setMsg] = useState('');
  useEffect(() => { pubGet(`/api/mkt-pub/survey/${token}`).then(j => { setD(j); if (j.previous) setA(j.previous); }).catch(e => setErr(e.message)); }, [token]);
  const go = async () => { setMsg(''); try { setDone((await pubPost(`/api/mkt-pub/survey/${token}`, { answers: a })).thanks); } catch (e: any) { setMsg(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"MSV1"' } as React.CSSProperties}><div className="pt-head"><div><span>Survey</span><h1>{d?.company ?? ''}</h1></div></div><div className="cd">
    {err ? <><h2 data-sn="2">Not Available</h2><p>{err}</p></> : !d ? <p>Loading…</p> : done ? <><h2 data-sn="3">Thank You</h2><p>{done}</p></> : d.closed ? <><h2 data-sn="4">Closed</h2><p>This survey is closed. Thank you.</p></> : <>
      <h2 data-sn="1">{d.title}</h2>{d.name && <p>Hello {d.name},</p>}{d.intro && <p className="note">{d.intro}</p>}
      {d.questions.map((q: any) => <div key={q.id} className="fld"><p><b>{q.text}</b>{q.required ? ' *' : ''}</p>
        {(q.type === 'nps' || q.type === 'rating') && <div className="rp-bar" role="radiogroup" aria-label={q.text}>{Array.from({ length: q.type === 'nps' ? 11 : 5 }, (_, i) => q.type === 'nps' ? i : i + 1).map(n => <button key={n} role="radio" aria-checked={a[q.id] === n} className={'btn' + (a[q.id] === n ? ' p' : '')} onClick={() => setA({ ...a, [q.id]: n })}>{n}</button>)}</div>}
        {q.type === 'nps' && <p className="note">0 = not at all likely, 10 = very likely</p>}
        {q.type === 'choice' && q.options.map((o: string) => <label key={o} className="chkl"><input type="radio" name={q.id} checked={a[q.id] === o} onChange={() => setA({ ...a, [q.id]: o })} /> {o}</label>)}
        {q.type === 'multi' && q.options.map((o: string) => <label key={o} className="chkl"><input type="checkbox" checked={(a[q.id] ?? []).includes(o)} onChange={e => setA({ ...a, [q.id]: e.target.checked ? [...(a[q.id] ?? []), o] : (a[q.id] ?? []).filter((x: string) => x !== o) })} /> {o}</label>)}
        {q.type === 'text' && <textarea className="in" aria-label={q.text} rows={3} value={a[q.id] ?? ''} onChange={e => setA({ ...a, [q.id]: e.target.value })} />}</div>)}
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={go}>Send Answers</button></div></>}
  </div></div>;
}
export function SignupPage({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [v, setV] = useState<Record<string, string>>({}); const [chs, setChs] = useState<string[]>([]); const [done, setDone] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { pubGet(`/api/mkt-pub/form/${token}`).then(setD).catch(e => setErr(e.message)); }, [token]);
  const go = async () => { setMsg(''); try { setDone(await pubPost(`/api/mkt-pub/form/${token}`, { ...v, consents: chs })); } catch (e: any) { setMsg(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"MSF1"' } as React.CSSProperties}><div className="pt-head"><div><span>Sign up</span><h1>{d?.company ?? ''}</h1></div></div><div className="cd">
    {err ? <><h2 data-sn="2">Not Available</h2><p>{err}</p></> : !d ? <p>Loading…</p> : done ? <><h2 data-sn="3">Thank You</h2><p>{done.thanks}</p>{done.confirm_email && <p className="note">We have sent you an email: please click the link in it to confirm.</p>}</> : d.closed ? <><h2 data-sn="4">Closed</h2><p>This form is closed.</p></> : <>
      <h2 data-sn="1">{d.title}</h2>{d.intro && <p className="note">{d.intro}</p>}
      <div className="fg one">{d.fields.map((f: any, i: number) => <Field key={f.key} label={f.label + (f.required ? ' *' : '')}><input className="in" autoFocus={i === 0} type={f.key === 'email' ? 'email' : f.key === 'phone' ? 'tel' : f.key === 'birthday' ? 'date' : 'text'} value={v[f.key] ?? ''} onChange={e => setV({ ...v, [f.key]: e.target.value })} /></Field>)}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-5000px' }} value={v.website ?? ''} onChange={e => setV({ ...v, website: e.target.value })} /></div>
      {d.consents.map((c: any) => <label key={c.channel} className="fld chkl"><input type="checkbox" checked={chs.includes(c.channel)} onChange={e => setChs(e.target.checked ? [...chs, c.channel] : chs.filter(x => x !== c.channel))} /> {c.text}</label>)}
      {d.consents.length > 0 && <p className="note">{d.consent_text}</p>}
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={go}>Sign Up</button></div></>}
  </div></div>;
}
export function ConfirmEmail({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { pubGet(`/api/mkt-pub/confirm/${token}`).then(j => { setD(j); setDone(j.confirmed); }).catch(e => setErr(e.message)); }, [token]);
  const go = async () => { try { await pubPost(`/api/mkt-pub/confirm/${token}`, {}); setDone(true); } catch (e: any) { setErr(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"MSC1"' } as React.CSSProperties}><div className="pt-head"><div><span>Confirm your email</span><h1>{d?.company ?? ''}</h1></div></div><div className="cd">
    {err ? <><h2 data-sn="2">Link Not Valid</h2><p>{err}</p></> : !d ? <p>Loading…</p> : done ? <><h2 data-sn="3">Confirmed</h2><p>Thank you. {d.company} may now send you email. Every email has a link to stop.</p></> : <>
      <h2 data-sn="1">Confirm Your Email</h2><p>Press the button to confirm that {d.company} may send you email.</p>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={go} autoFocus>Confirm</button></div></>}
  </div></div>;
}

// ---------- UNS1 public unsubscribe page ----------
export function Unsubscribe({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [chs, setChs] = useState<string[]>(['email']); const [done, setDone] = useState<string[] | null>(null); const [reason, setReason] = useState('');
  useEffect(() => { fetch(`/api/mkt-pub/unsub/${token}`).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); }).catch(e => setErr(e.message)); }, [token]);
  const go = async () => { try { const r = await fetch(`/api/mkt-pub/unsub/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channels: chs, reason }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setDone(j.stopped); } catch (e: any) { setErr(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"UNS1"' } as React.CSSProperties}><div className="pt-head"><div><span>Unsubscribe</span><h1>{d?.company ?? ''}</h1></div></div><div className="cd">
    {err ? <><h2 data-sn="2">Link Not Valid</h2><p>{err}</p></> : !d ? <p>Loading…</p> : done ? <><h2 data-sn="3">Done</h2><p>You will not get {done.length ? done.map(c => CH[c]).join(', ') : 'these'} messages from {d.company} any more.</p></> : <>
      <h2 data-sn="1">Stop Messages from {d.company}</h2>
      <p className="note">{[d.email, d.phone].filter(Boolean).join(' · ')}</p>
      {Object.entries(CH).filter(([k]) => k === 'email' ? d.email : d.phone).map(([k, n]) => <label key={k} className="fld chkl"><input type="checkbox" checked={chs.includes(k)} onChange={e => setChs(e.target.checked ? [...chs, k] : chs.filter(x => x !== k))} /> {n}{d.consent[k] === 'no' ? ' (already stopped)' : ''}</label>)}
      <Field label="Why (optional)" wide><input className="in" value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={go} disabled={!chs.length}>Stop These Messages</button></div></>}
  </div></div>;
}

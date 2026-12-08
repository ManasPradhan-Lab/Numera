// Marketing menu (MKT-xx). Audience: MKA1 Contacts, MKL1 Lists and Segments, MKX1 Do-Not-Contact List (MKT-01/02).
// Campaigns: MKT1 Templates (MKT-03). Reports: MKM1 Message Log. Setup: MKP1 Sending Services (MKT-04), MKG1 Marketing
// Settings (MKT-02). Public page: Unsubscribe at #/unsubscribe/<token> (UNS1).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, Field } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { MKA1: ['Contacts', 'Audience'], MKL1: ['Lists and Segments', 'Audience'], MKX1: ['Do-Not-Contact List', 'Audience'], MKT1: ['Templates', 'Campaigns'],
  MKM1: ['Message Log', 'Reports'], MKP1: ['Sending Services', 'Setup'], MKG1: ['Marketing Settings', 'Setup'] };
const GROUP_TABS: Record<string, string[]> = { Audience: ['MKA1', 'MKL1', 'MKX1'], Campaigns: ['MKT1'], Reports: ['MKM1'], Setup: ['MKP1', 'MKG1'] };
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
    {t === 'MKA1' && <MktContacts {...c} />}{t === 'MKL1' && <MktLists {...c} />}{t === 'MKX1' && <MktDoNotContact {...c} />}{t === 'MKT1' && <MktTemplates {...c} />}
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
      <label className="fld chkl"><input type="checkbox" checked={f.email_needs_consent} onChange={e => setF({ ...f, email_needs_consent: e.target.checked })} /> Send marketing email only to people who agreed (otherwise "not asked" people get email too, never those who opted out)</label>
      <label className="fld chkl"><input type="checkbox" checked={f.double_optin} onChange={e => setF({ ...f, double_optin: e.target.checked })} /> Sign-up forms ask people to confirm by email (double opt-in)</label>
    </div><Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save Settings</button></div></div>}</>;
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

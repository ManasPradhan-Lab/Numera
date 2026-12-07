// LE01 Leads (CRM-01, CRM-03): enquiries with calls, visits and notes, the next follow-up, and the stage. A lead becomes a
// customer and gets a quotation from here; when that quotation becomes a sales order or invoice the lead is won.
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, ddmmyyyy, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const STAGES = [['new', 'New'], ['contacted', 'Contacted'], ['qualified', 'Qualified'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost']] as const;
const SN: Record<string, string> = Object.fromEntries(STAGES);
const PILL: Record<string, string> = { new: 'info', contacted: 'info', qualified: 'warn', quoted: 'warn', won: 'ok', lost: 'bad' };
const KINDS = [['call', 'Call'], ['visit', 'Visit'], ['meeting', 'Meeting'], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['note', 'Note']] as const;
const SOURCES = ['Walk-in', 'Referral', 'Website', 'Phone enquiry', 'IndiaMART', 'JustDial', 'Exhibition', 'Social media', 'Existing customer'];
const today = () => new Date().toLocaleDateString('en-CA');
const blank = { name: '', firm: '', phone: '', email: '', city: '', source: '', need: '', value: '', salesman_id: '', next_follow_up: '' };

export function Leads({ toast, go }: Ctx) {
  const [stage, setStage] = useState(''); const [q, setQ] = useState('');
  const { data: leads, reload } = useLoad<any[]>(`/api/leads?stage=${stage}&q=${encodeURIComponent(q)}`);
  const { data: men } = useLoad<any[]>('/api/salesmen'); const { data: items } = useLoad<any[]>('/api/items');
  const [sel, setSel] = useState(''); const { data: L, reload: reL } = useLoad<any>(sel ? `/api/leads/${sel}` : null);
  const [ed, setEd] = useState<any>(null); const [err, setErr] = useState('');
  const [act, setAct] = useState({ kind: 'call', text: '', next: '' }); const [lost, setLost] = useState<string | null>(null);
  const [quote, setQuote] = useState<any[] | null>(null);
  const both = () => { reload(); reL(); };
  const run = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast(msg); setErr(''); both(); } catch (e: any) { setErr(e.message); } };
  const saveLead = () => run(async () => { const r = await send('POST', '/api/leads', ed); setEd(null); setSel(r.id); }, 'Lead saved');
  const addAct = () => run(async () => { await send('POST', `/api/leads/${sel}/activity`, { kind: act.kind, text: act.text, ...(act.next ? { next_follow_up: act.next } : {}) }); setAct({ kind: 'call', text: '', next: '' }); }, 'Noted');
  const toStage = (s: string, reason?: string) => run(async () => { await send('POST', `/api/leads/${sel}/stage`, { stage: s, reason }); setLost(null); }, 'Stage changed');
  const makeQuote = () => run(async () => {
    const lines = quote!.filter(l => l.item).map(l => { const it = items?.find(i => i.name.toLowerCase() === l.item.trim().toLowerCase()); if (!it) throw new Error(`No item called ${l.item}`); return { item_id: it.id, qty: Number(l.qty), rate: Number(l.rate) }; });
    await send('POST', `/api/leads/${sel}/quote`, { lines }); setQuote(null); }, 'Quotation made');
  return <div>
    <div className="path">Sales › CRM › <b>Leads</b></div>
    <div className="ph"><div><h1>Leads</h1><p>Enquiries and their follow-ups. Note every call or visit with the next date; missed follow-ups show in the bell. Quote from the lead; it is won when the quotation becomes an order or invoice. See the <button className="lnk" onClick={() => go('PP01')}>Sales Pipeline</button>.</p></div>
      <div className="tools"><input className="in" placeholder="Search name, firm, phone" value={q} onChange={e => setQ(e.target.value)} aria-label="Search leads" />
        <button className="btn p" onClick={() => { setErr(''); setEd({ ...blank }); setSel(''); }}><Icon k="plus" />New Lead</button></div></div>
    <div className="cd"><div className="tabs"><button data-sn="T1" className={!stage ? 'on' : ''} onClick={() => setStage('')}>All</button>{STAGES.map(([k, n], ti) => <button data-sn={'T' + (ti + 2)} key={k} className={stage === k ? 'on' : ''} onClick={() => setStage(k)}>{n}</button>)}</div></div>
    <div className={ed || sel ? 'split' : ''}>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Lead</th><th>Stage</th><th className="num">Value ₹</th><th>Follow-up</th><th>Source</th></tr></thead>
        <tbody>{leads?.length ? leads.map(l => <tr key={l.id} className={'click' + (l.id === sel ? ' on' : '')} onClick={() => { setEd(null); setErr(''); setSel(l.id); setQuote(null); setLost(null); }}>
          <td><b>{l.firm || l.name}</b><small>{[l.firm && l.name, l.phone, l.city, l.salesman].filter(Boolean).join(' · ')}</small></td>
          <td><span className={'pill ' + PILL[l.stage]}>{SN[l.stage]}</span></td><td className="num">{l.value ? f2(l.value) : ''}</td>
          <td>{l.next_follow_up ? <span className={l.next_follow_up < today() ? 'pill bad' : l.next_follow_up === today() ? 'pill warn' : ''}>{ddmmyyyy(l.next_follow_up)}</span> : ''}</td><td>{l.source || ''}</td></tr>)
          : <tr><td colSpan={5} className="empty">No leads here yet.</td></tr>}</tbody></table></div></div>

      {ed && <div className="cd"><h2 data-sn="1">{ed.id ? 'Change lead' : 'New lead'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Contact name"><input autoFocus value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field>
          <Field label="Firm"><input value={ed.firm || ''} onChange={e => setEd({ ...ed, firm: e.target.value })} /></Field>
          <Field label="Phone"><input value={ed.phone || ''} onChange={e => setEd({ ...ed, phone: e.target.value })} /></Field>
          <Field label="Email"><input value={ed.email || ''} onChange={e => setEd({ ...ed, email: e.target.value })} /></Field>
          <Field label="City"><input value={ed.city || ''} onChange={e => setEd({ ...ed, city: e.target.value })} /></Field>
          <Field label="Source"><input list="nm-lead-src" value={ed.source || ''} onChange={e => setEd({ ...ed, source: e.target.value })} /></Field>
          <Field label="Needs" wide><input value={ed.need || ''} onChange={e => setEd({ ...ed, need: e.target.value })} /></Field>
          <Field label="Expected value ₹"><input inputMode="decimal" value={ed.value ?? ''} onChange={e => setEd({ ...ed, value: e.target.value })} /></Field>
          <Field label="Salesman"><select value={ed.salesman_id || ''} onChange={e => setEd({ ...ed, salesman_id: e.target.value })}><option value="">None</option>{men?.filter(m => m.is_active).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Next follow-up"><DateInput value={ed.next_follow_up || ''} onChange={e => setEd({ ...ed, next_follow_up: e.target.value })} /></Field></div>
        <div className="fbar"><button className="btn p" onClick={saveLead}>Save</button><button className="btn" onClick={() => setEd(null)}>Close</button></div></div>}

      {!ed && sel && L && <div className="cd"><h2 data-sn="2">{L.firm || L.name} <span className={'pill ' + PILL[L.stage]}>{SN[L.stage]}</span></h2>{err && <p className="msg bad">{err}</p>}
        <dl className="kv"><dt>Contact</dt><dd>{[L.name, L.phone, L.email, L.city].filter(Boolean).join(' · ')}</dd><dt>Needs</dt><dd>{L.need || '—'}</dd>
          <dt>Value</dt><dd>{L.value ? '₹' + f2(L.value) : '—'}</dd><dt>Source</dt><dd>{L.source || '—'}</dd><dt>Salesman</dt><dd>{L.salesman || '—'}</dd>
          <dt>Customer</dt><dd>{L.customer || '—'}</dd><dt>Quotation</dt><dd>{L.quote_no ? <button className="lnk" onClick={() => go('QT01')}>{L.quote_no}</button> : '—'}</dd>
          {L.lost_reason && <><dt>Lost because</dt><dd>{L.lost_reason}</dd></>}</dl>
        <div className="fbar"><button className="btn" onClick={() => setEd({ ...blank, ...L, value: L.value ?? '', salesman_id: L.salesman_id || '' })}>Change</button>
          {!L.ledger_id && <button className="btn" onClick={() => run(() => send('POST', `/api/leads/${sel}/customer`, {}), 'Customer made')}>Make Customer</button>}
          {L.ledger_id && !['won', 'lost'].includes(L.stage) && !L.quote_id && <button className="btn" onClick={() => setQuote([{ item: '', qty: '1', rate: '' }])}>Make Quotation</button>}
          {!['won', 'lost'].includes(L.stage) && <>{L.stage !== 'qualified' && L.stage !== 'quoted' && <button className="btn t" onClick={() => toStage('qualified')}>Qualified</button>}
            <button className="btn t" onClick={() => toStage('won')}>Won</button><button className="btn t" onClick={() => setLost('')}>Lost</button></>}
          {['won', 'lost'].includes(L.stage) && <button className="btn t" onClick={() => toStage('contacted')}>Reopen</button>}</div>
        {lost != null && <div className="foot"><span>Why was it lost?</span><input className="in" list="nm-lead-lost" autoFocus value={lost} onChange={e => setLost(e.target.value)} /><span className="r"></span>
          <button className="btn" onClick={() => setLost(null)}>Keep</button><button className="btn p" disabled={!lost.trim()} onClick={() => toStage('lost', lost)}>Mark Lost</button></div>}
        {quote && <div className="cd-pad"><h2 data-sn="3">Quotation lines</h2><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate ₹</th></tr></thead>
          <tbody>{quote.map((l, i) => <tr key={i}><td><input className="in" list="nm-lead-items" value={l.item} onChange={e => setQuote(quote.map((x, k) => k === i ? { ...x, item: e.target.value } : x))} aria-label="Item" /></td>
            <td><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setQuote(quote.map((x, k) => k === i ? { ...x, qty: e.target.value } : x))} aria-label="Quantity" /></td>
            <td><input className="in num" inputMode="decimal" value={l.rate} onChange={e => setQuote(quote.map((x, k) => k === i ? { ...x, rate: e.target.value } : x))} aria-label="Rate" /></td></tr>)}</tbody></table>
          <div className="fbar"><button className="btn t" onClick={() => setQuote([...quote, { item: '', qty: '1', rate: '' }])}>+ Add Line</button><span className="r"></span><button className="btn p" onClick={makeQuote}>Save Quotation</button><button className="btn" onClick={() => setQuote(null)}>Close</button></div></div>}
        {!['won', 'lost'].includes(L.stage) && <div className="frm"><Field label="Note a call, visit or message" wide><span className="row"><select className="in" value={act.kind} onChange={e => setAct({ ...act, kind: e.target.value })} aria-label="Kind">{KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <input className="in" placeholder="What was discussed" value={act.text} onChange={e => setAct({ ...act, text: e.target.value })} /></span></Field>
          <Field label="Next follow-up"><DateInput value={act.next} onChange={e => setAct({ ...act, next: e.target.value })} /></Field>
          <Field label=" "><button className="btn p" disabled={!act.text.trim()} onClick={addAct}>Add</button></Field></div>}
        <ul className="ls">{L.activities.map((a: any) => <li key={a.id}><span className="code">{new Date(a.at).toLocaleDateString('en-IN')}</span><span><b>{a.kind === 'stage' ? 'Stage' : KINDS.find(k => k[0] === a.kind)?.[1]}</b> {a.text}</span><span className="r note">{a.by_name || ''}</span></li>)}
          {!L.activities.length && <li className="note">Nothing noted yet. Next follow-up: {L.next_follow_up ? ddmmyyyy(L.next_follow_up) : 'not set'}.</li>}</ul>
      </div>}
    </div>
    <datalist id="nm-lead-src">{SOURCES.map(s => <option key={s} value={s} />)}</datalist>
    <datalist id="nm-lead-lost">{['Price too high', 'Bought elsewhere', 'No budget', 'No longer needed', 'No reply', 'Delivery time'].map(s => <option key={s} value={s} />)}</datalist>
    <datalist id="nm-lead-items">{items?.filter(i => i.is_active !== false).map(i => <option key={i.id} value={i.name} />)}</datalist>
  </div>;
}

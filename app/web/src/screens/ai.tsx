// AI helpers (Claude API). One screen, five menu codes:
// AIB1 Scan Purchase Bills (AI-01, AI-02), AIV1 Invoice by Typing or Voice (AI-04, AI-14), AIP1 Read Paper Books (AI-15),
// ASK1 Ask Your Books (AI-03, AI-19), AIS1 AI Helpers settings and usage.
// Whatever the AI reads becomes a draft that a person checks and posts; figures and names it was unsure of are marked.
import { useEffect, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

const toB64 = (f: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(f); });
const inr = (n: any) => n == null || n === '' ? '' : '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Speech to text in the browser (Chrome, Edge, Safari): free, nothing leaves the browser except the text you then send.
export const LANGS: [string, string][] = [['hi-IN', 'Hindi'], ['en-IN', 'English (India)'], ['mr-IN', 'Marathi'], ['gu-IN', 'Gujarati'], ['bn-IN', 'Bengali'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'], ['kn-IN', 'Kannada'], ['ml-IN', 'Malayalam'], ['pa-IN', 'Punjabi'], ['or-IN', 'Odia'], ['ur-IN', 'Urdu']];
function useSpeech(onText: (t: string) => void) {
  const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  const [on, setOn] = useState(false); const ref = useRef<any>(null);
  const start = (lang: string) => {
    if (!SR) return; const r = new SR(); r.lang = lang; r.interimResults = false; r.continuous = false;
    r.onresult = (e: any) => onText(Array.from(e.results).map((x: any) => x[0].transcript).join(' ')); r.onend = () => setOn(false); r.onerror = () => setOn(false);
    ref.current = r; setOn(true); r.start();
  };
  const stop = () => { ref.current?.stop(); setOn(false); };
  return { supported: !!SR, on, start, stop };
}
function Mic({ onText }: { onText: (t: string) => void }) {
  const [lang, setLang] = useState(() => localStorage.getItem('nm.voice') || 'hi-IN'); const sp = useSpeech(onText);
  if (!sp.supported) return <span className="note">Voice needs Chrome, Edge or Safari</span>;
  return <><select className="in" value={lang} onChange={e => { setLang(e.target.value); localStorage.setItem('nm.voice', e.target.value); }}>{LANGS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <button className={'btn' + (sp.on ? ' p' : '')} onClick={() => sp.on ? sp.stop() : sp.start(lang)}>{sp.on ? 'Listening… stop' : 'Speak'}</button></>;
}

function NotReady() {
  const { data: st } = useLoad<any>('/api/ai/status');
  if (!st || st.ready) return null;
  return <div className="cd"><h2 data-sn="1">AI is not available yet</h2><p className="note">{st.reason}</p></div>;
}
const Problems = ({ list }: { list: any[] }) => list?.length ? <ul className="errs ai-p">{list.map((p, i) => <li key={i} className={p.block ? '' : 'warn'}>{p.text}</li>)}</ul> : null;
const statusPill = (d: any) => <span className={'pill ' + (d.status === 'posted' ? 'ok' : d.status === 'discarded' ? '' : d.problems ? 'warn' : 'info')}>{d.status === 'posted' ? (d.auto_posted ? 'Posted (trusted)' : 'Posted') : d.status === 'discarded' ? 'Discarded' : d.problems ? `${d.problems} to check` : 'Ready to post'}</span>;

function DraftList({ kind, pick, stamp }: { kind: string; pick: (id: string) => void; stamp: number }) {
  const [status, setStatus] = useState('');
  const { data, reload } = useLoad<any[]>(`/api/ai/drafts?kind=${kind}&status=${status}`); useEffect(reload, [stamp]);
  return <div className="cd"><h2 data-sn="2">Drafts <select className="in ai-f" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option><option value="review">Waiting</option><option value="posted">Posted</option><option value="discarded">Discarded</option></select></h2>
    <div className="tw"><table className="rp"><thead><tr><th>Read</th><th>{kind === 'invoice' ? 'Order' : 'File'}</th><th>Party</th><th>Status</th></tr></thead>
      <tbody>{data?.length ? data.map(d => <tr key={d.id} className="click" onClick={() => pick(d.id)}><td>{d.created}</td>
        <td>{kind === 'invoice' ? d.prompt : d.source_name}{d.bill_no && <small>Bill {d.bill_no}{d.read_total ? `, ${inr(d.read_total)}` : ''}</small>}{d.numbers && <small>{d.numbers}</small>}</td><td>{d.party ?? ''}</td><td>{statusPill(d)}</td></tr>)
        : <tr><td colSpan={4} className="empty">Nothing yet.</td></tr>}</tbody></table></div></div>;
}

// Review one draft: correct party, items and figures, then post. Bills and invoices share this; paper pages list entries.
function Review({ id, go, toast, done }: { id: string; go: Ctx['go']; toast: Ctx['toast']; done: () => void }) {
  const { data: d, reload } = useLoad<any>(`/api/ai/drafts/${id}`);
  const { data: ledgers } = useLoad<any[]>('/api/ledgers'); const { data: items } = useLoad<any[]>('/api/items');
  const [b, setB] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (d) setB(JSON.parse(JSON.stringify(d.body))); }, [d]);
  if (!d || !b) return <div className="cd"><p className="note">Loading…</p></div>;
  const open = d.status === 'review';
  const act = async (what: 'save' | 'post' | 'discard') => {
    setBusy(true);
    try {
      if (what === 'discard') { await send('POST', `/api/ai/drafts/${id}/discard`, {}); toast('Discarded'); done(); return; }
      if (what === 'save' || JSON.stringify(b) !== JSON.stringify(d.body)) await send('PUT', `/api/ai/drafts/${id}`, { body: b });
      if (what === 'post') { const r = await send('POST', `/api/ai/drafts/${id}/post`, {}); toast(`Posted ${r.posted.map((p: any) => p.number).join(', ')}`); done(); }
      reload();
    } catch (e: any) { toast(e.message); reload(); } finally { setBusy(false); }
  };
  const L = (i: number, k: string, v: any) => setB({ ...b, lines: b.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l) });
  const E = (i: number, k: string, v: any) => setB({ ...b, entries: b.entries.map((e: any, j: number) => j === i ? { ...e, [k]: v } : e) });
  const ledgerSel = (v: string | null, on: (v: string) => void, filter?: (l: any) => boolean) => <select className="in" value={v || ''} disabled={!open} onChange={e => on(e.target.value)}><option value="">Choose…</option>{(ledgers || []).filter(filter || (() => true)).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>;
  const itemSel = (v: string | null, on: (v: string) => void) => <select className="in" value={v || ''} disabled={!open} onChange={e => on(e.target.value)}><option value="">Choose item…</option>{(items || []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>;
  const r = d.read || {};
  return <div className="cd">
    <h2 data-sn="3">{d.kind === 'bill' ? `Bill ${r.bill_no ?? ''} from ${r.supplier_name ?? '?'}` : d.kind === 'invoice' ? 'Invoice draft' : `Page: ${(r.doc_type || '').replace('_', ' ')}`} {statusPill({ ...d, problems: d.problems.length })}</h2>
    {d.prompt && <p className="note ai-said">“{d.prompt}”</p>}
    {d.kind === 'bill' && <p className="note ai-said">Read from the bill: GSTIN {r.supplier_gstin ?? 'not seen'}, dated {ddmmyyyy(r.bill_date) || '?'}, total {inr(r.grand_total) || 'not seen'}{r.cgst || r.igst ? ` (GST ${inr((r.cgst || 0) + (r.sgst || 0) + (r.igst || 0))})` : ''}.</p>}
    <Problems list={d.problems} />
    {d.kind !== 'book' ? <>
      <div className="fg"><label className="fld"><span>{d.kind === 'bill' ? 'Supplier' : 'Customer'}</span>{ledgerSel(b.party_id, v => setB({ ...b, party_id: v }))}</label>
        <label className="fld"><span>Date</span><DateInput className="in" disabled={!open} value={b.date || ''} onChange={e => setB({ ...b, date: e.target.value })} /></label>
        {d.kind === 'bill' && <label className="fld"><span>Supplier's bill no.</span><input className="in" disabled={!open} value={b.ref_no || ''} onChange={e => setB({ ...b, ref_no: e.target.value })} /></label>}</div>
      <div className="tw"><table className="rp"><thead><tr><th>Read as</th><th>Item</th><th className="n">Qty</th><th className="n">Rate</th><th className="n">Disc %</th></tr></thead>
        <tbody>{b.lines.map((l: any, i: number) => <tr key={i}><td>{b.read_as?.[i] ?? ''}</td><td>{itemSel(l.item_id, v => L(i, 'item_id', v))}</td>
          <td className="n"><input className="in n ai-q" disabled={!open} value={l.qty ?? ''} onChange={e => L(i, 'qty', e.target.value)} /></td>
          <td className="n"><input className="in n ai-q" disabled={!open} value={l.rate ?? ''} onChange={e => L(i, 'rate', e.target.value)} /></td>
          <td className="n"><input className="in n ai-q" disabled={!open} value={l.discount_pct ?? ''} onChange={e => L(i, 'discount_pct', e.target.value)} /></td></tr>)}</tbody></table></div></>
      : <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Written</th><th>Party</th><th>Kind</th><th>Cash / bank</th><th className="n">Amount</th><th>Skip</th></tr></thead>
        <tbody>{b.entries.map((e: any, i: number) => <tr key={i} className={e.skip ? 'ai-skip' : ''}>
          <td><DateInput className="in" disabled={!open || e.voucher_id} value={e.date || ''} onChange={x => E(i, 'date', x.target.value)} /></td>
          <td>{e.particulars}{e.unsure && <span className="pill warn">check</span>}{e.party && <small>{e.party}</small>}{(e.lines || []).length > 0 && <small>{e.lines.map((l: any) => `${l.read_as} ${l.qty ?? ''} × ${l.rate ?? ''}`).join('; ')}</small>}{e.number && <small className="click" onClick={() => openVoucher(e.voucher_id, e.direction === 'received' ? 'receipt' : e.direction === 'paid' ? 'payment' : e.direction === 'sold' ? 'sales' : 'purchase', go)}>{e.number}</small>}</td>
          <td>{ledgerSel(e.party_id, v => E(i, 'party_id', v))}</td>
          <td><select className="in" disabled={!open || e.voucher_id} value={e.direction} onChange={x => E(i, 'direction', x.target.value)}><option value="received">Received</option><option value="paid">Paid</option><option value="sold">Sold</option><option value="bought">Bought</option><option value="other">Other</option></select></td>
          <td>{['received', 'paid'].includes(e.direction) ? ledgerSel(e.contra_id, v => E(i, 'contra_id', v), l => ['cash', 'bank'].includes(l.group_code) || l.system_code === 'cash') : ''}</td>
          <td className="n"><input className="in n ai-q" disabled={!open || e.voucher_id} value={e.amount ?? ''} onChange={x => E(i, 'amount', x.target.value)} /></td>
          <td><input type="checkbox" disabled={!open || e.voucher_id} checked={!!e.skip} onChange={x => E(i, 'skip', x.target.checked)} /></td></tr>)}</tbody></table></div>}
    {d.vouchers?.length > 0 && <p className="note ai-said">Entries: {d.vouchers.map((v: any) => <span key={v.id} className="click ai-src" onClick={() => openVoucher(v.id, d.kind === 'bill' ? 'purchase' : d.kind === 'invoice' ? 'sales' : 'journal', go)}>{v.number}</span>)}</p>}
    <div className="foot"><span className="r note">Read by {d.model} · {d.created}{d.edited ? ' · corrected' : ''}</span>
      {open && <><button className="btn" disabled={busy} onClick={() => act('discard')}>Discard</button><button className="btn" disabled={busy} onClick={() => act('save')}>Check Again</button><button className="btn p" disabled={busy} onClick={() => act('post')}>Post</button></>}</div>
  </div>;
}

function Upload({ label, url, extra, onDraft, toast }: { label: string; url: string; extra?: any; onDraft: (d: any) => void; toast: Ctx['toast'] }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const go = async (f?: File) => {
    if (!f) return; setBusy(true); setMsg('');
    try { const d = await send('POST', url, { file: await toB64(f), mime: f.type || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : ''), name: f.name, ...extra }); onDraft(d); if (d.auto_posted) toast(`Trusted supplier: posted ${d.vouchers?.[0]?.number ?? ''}`); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return <div className="fg one"><label className="fld"><span>{busy ? 'Reading… this takes 10 to 40 seconds' : label}</span><input className="in" type="file" accept="image/*,application/pdf" capture="environment" disabled={busy} onChange={e => { go(e.target.files?.[0]); e.target.value = ''; }} /></label>{msg && <ul className="errs"><li>{msg}</li></ul>}</div>;
}

function ScanBills({ go, toast }: Ctx) {
  const [sel, setSel] = useState<string | null>(null); const [stamp, setStamp] = useState(0); const { data: tr, reload } = useLoad<any>('/api/ai/trust');
  const refresh = () => { setStamp(s => s + 1); reload(); };
  return <div>
    <div className="path">Purchase › Documents › <b>Scan Purchase Bills</b></div>
    <div className="ph"><div><h1>Scan Purchase Bills</h1><p>Take a photo of a supplier's bill or upload its PDF. The bill is read into a draft purchase entry: supplier by GSTIN, items, quantities, rates and the bill total. Check the marked points, then post. A supplier whose last {tr?.need ?? 5} bills were read with no correction becomes trusted, and their bills post straight away{tr && !tr.auto_post ? ' (switched off by the owner)' : ''}.</p></div></div>
    <NotReady />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="4">Read a bill</h2><Upload label="Photo or PDF of the bill" url="/api/ai/bills" toast={toast} onDraft={d => { setSel(d.id); refresh(); }} /></div>
      <DraftList kind="bill" pick={setSel} stamp={stamp} />
      <div className="cd"><h2 data-sn="5">Trusted suppliers</h2><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th className="n">Bills read</th><th className="n">Corrected</th><th className="n">Clean in a row</th><th>Status</th></tr></thead>
        <tbody>{tr?.rows?.length ? tr.rows.map((r: any) => <tr key={r.id}><td>{r.name}<small>last {ddmmyyyy(r.last)}</small></td><td className="n">{r.bills}</td><td className="n">{r.corrected}</td><td className="n">{r.streak}</td><td><span className={'pill ' + (r.trusted ? 'ok' : '')}>{r.trusted ? 'Trusted' : `${Math.max(r.need - r.streak, 0)} more`}</span></td></tr>)
          : <tr><td colSpan={5} className="empty">No bills read yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col view">{sel ? <Review key={sel + stamp} id={sel} go={go} toast={toast} done={refresh} /> : <div className="cd"><p className="note cd-pad">Read a bill or pick a draft to check it here.</p></div>}</div></div>
  </div>;
}

function InvoiceByVoice({ go, toast }: Ctx) {
  const [text, setText] = useState(''); const [sel, setSel] = useState<string | null>(null); const [stamp, setStamp] = useState(0); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const make = async () => { setBusy(true); setMsg(''); try { const d = await send('POST', '/api/ai/invoice', { text }); setSel(d.id); setStamp(s => s + 1); setText(''); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return <div>
    <div className="path">Sales › Documents › <b>Invoice by Typing or Voice</b></div>
    <div className="ph"><div><h1>Invoice by Typing or Voice</h1><p>Type or say the sale the way you would tell your clerk, in English, Hindi, Hinglish or your own language: “Ramesh ko 10 bag cement, 380 rupaye”. It becomes a draft invoice with your own customer and item names and usual rates; check it and post.</p></div></div>
    <NotReady />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="6">What was sold?</h2>
      <div className="fg one"><label className="fld"><span>Order</span><textarea className="in ai-t" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Ramesh ko 10 bag cement, 380 rupaye, udhaar" /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><Mic onText={t => setText(x => (x ? x + ' ' : '') + t)} /><span className="r"></span><button className="btn p" disabled={busy || text.trim().length < 3} onClick={make}>{busy ? 'Reading…' : 'Make Draft'}</button></div></div>
      <DraftList kind="invoice" pick={setSel} stamp={stamp} /></div>
      <div className="col view">{sel ? <Review key={sel + stamp} id={sel} go={go} toast={toast} done={() => setStamp(s => s + 1)} /> : <div className="cd"><p className="note cd-pad">The draft shows here.</p></div>}</div></div>
  </div>;
}

function PaperBooks({ go, toast }: Ctx) {
  const [hint, setHint] = useState(''); const [sel, setSel] = useState<string | null>(null); const [stamp, setStamp] = useState(0);
  return <div>
    <div className="path">Accounting › From Paper › <b>Read Paper Books</b></div>
    <div className="ph"><div><h1>Read Paper Books</h1><p>Photograph a page of your bahi-khata, rokad (cash book), a kachcha bill or a challan, handwritten or printed, in any Indian language. Each line becomes a proposed receipt, payment, sale or purchase. Lines the reader was unsure of are marked; check them against the page, skip what is not an entry, and post.</p></div></div>
    <NotReady />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="6">Read a page</h2>
      <div className="fg one"><label className="fld"><span>About this page (optional)</span><input className="in" value={hint} onChange={e => setHint(e.target.value)} placeholder="Rokad bahi of October, left side is jama" /></label></div>
      <Upload label="Photo or PDF of the page" url="/api/ai/books" extra={{ hint }} toast={toast} onDraft={d => { setSel(d.id); setStamp(s => s + 1); }} /></div>
      <DraftList kind="book" pick={setSel} stamp={stamp} /></div>
      <div className="col view">{sel ? <Review key={sel + stamp} id={sel} go={go} toast={toast} done={() => setStamp(s => s + 1)} /> : <div className="cd"><p className="note cd-pad">The entries read from the page show here.</p></div>}</div></div>
  </div>;
}

function AskBooks({ go }: Ctx) {
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const { data: past, reload } = useLoad<any[]>('/api/ai/questions'); const [chat, setChat] = useState<any[]>([]);
  const ask = async () => {
    setBusy(true); setMsg('');
    try { const r = await send('POST', '/api/ai/ask', { question: q, history: chat.slice(-3).map(c => ({ q: c.question, a: c.answer })) }); setChat(c => [...c, { question: q, ...r }]); setQ(''); reload(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const Src = ({ s }: { s: any[] }) => s?.length ? <p className="note ai-said">From: {s.slice(0, 12).map(x => <span key={x.id} className="click ai-src" onClick={() => openVoucher(x.id, x.base_type || 'journal', go)}>{x.number}</span>)}{s.length > 12 ? ` and ${s.length - 12} more` : ''}</p> : null;
  return <div>
    <div className="path">Reports › Ask › <b>Ask Your Books</b></div>
    <div className="ph"><div><h1>Ask Your Books</h1><p>Ask about sales, dues, stock, cash and profit in plain words, typed or spoken, in English, Hindi or your own language: “Is mahine sabse zyada kisne kharida?”, “Ramesh ka kitna baaki hai?”. Answers use only your books and name the entries they come from.</p></div></div>
    <NotReady />
    <div className="cd"><div className="fg one"><label className="fld"><span>Question</span><textarea className="in ai-t" rows={2} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && q.trim()) { e.preventDefault(); ask(); } }} placeholder="Which customers owe more than ₹50,000 for over 60 days?" /></label></div>
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><Mic onText={t => setQ(x => (x ? x + ' ' : '') + t)} /><span className="r"></span><button className="btn p" disabled={busy || q.trim().length < 2} onClick={ask}>{busy ? 'Looking in the books…' : 'Ask'}</button></div></div>
    {[...chat].reverse().map((c, i) => <div key={i} className="cd"><h2 data-sn="6">{c.question}</h2><div className="ai-a">{c.answer}</div><Src s={c.sources} /></div>)}
    {!chat.length && past?.length ? <div className="cd"><h2 data-sn="7">Asked before</h2>{past.slice(0, 10).map(p => <div key={p.id} className="ai-old"><b>{p.question}</b><small>{p.at}</small><div className="ai-a">{p.answer}</div><Src s={p.sources} /></div>)}</div> : null}
  </div>;
}

function AiSettings({ toast }: Ctx) {
  const { data: st, reload } = useLoad<any>('/api/ai/status');
  const put = async (key: string, value: any) => { try { await send('PUT', `/api/settings/${key}`, { value }); reload(); toast('Saved'); } catch (e: any) { toast(e.message); } };
  if (!st) return null;
  return <div>
    <div className="path">Settings › Setup › <b>AI Helpers</b></div>
    <div className="ph"><div><h1>AI Helpers</h1><p>Bill scanning, invoice by voice, paper-book reading and Ask Your Books use Anthropic's Claude service ({st.model}). The service key sits in the app's .env file on the server, never in the books. Bills, pages and questions are sent to the service only when someone uses these screens.</p></div></div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="6">Status</h2><dl className="kv">
      <dt>Service key</dt><dd><span className={'pill ' + (st.key ? 'ok' : 'warn')}>{st.key ? 'Set' : 'Not set'}</span>{!st.key && <small> Add ANTHROPIC_API_KEY=… to .env and restart the app.</small>}</dd>
      <dt>Ready</dt><dd>{st.ready ? 'Yes' : st.reason}</dd>
      <dt>Used this month</dt><dd>{Number(st.used).toLocaleString('en-IN')} tokens{st.cap ? ` of ${Number(st.cap).toLocaleString('en-IN')}` : ''}</dd></dl></div>
      <div className="cd"><h2 data-sn="7">Settings</h2><div className="fg">
        <label className="fld"><span>AI helpers on</span><select className="in" value={String(st.on)} onChange={e => put('ai.on', e.target.value === 'true')}><option value="true">On</option><option value="false">Off</option></select></label>
        <label className="fld"><span>Post trusted suppliers' bills automatically</span><select className="in" value={String(st.auto_post)} onChange={e => put('ai.auto_post', e.target.value === 'true')}><option value="true">Yes</option><option value="false">No, review every bill</option></select></label>
        <label className="fld"><span>Trust a supplier after (clean bills in a row)</span><input className="in" type="number" min={0} defaultValue={st.trust_after} onBlur={e => Number(e.target.value) !== st.trust_after && put('ai.trust_after', Number(e.target.value))} /></label>
        <label className="fld"><span>Monthly limit (tokens, 0 = none)</span><input className="in" type="number" min={0} defaultValue={st.cap} onBlur={e => Number(e.target.value) !== st.cap && put('ai.monthly_tokens', Number(e.target.value))} /></label></div>
        <p className="note">Only the owner can change these.</p></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="8">Use this month</h2><div className="tw"><table className="rp"><thead><tr><th>Helper</th><th className="n">Calls</th><th className="n">Tokens in</th><th className="n">Tokens out</th><th className="n">Failed</th></tr></thead>
        <tbody>{st.by_feature?.length ? st.by_feature.map((f: any) => <tr key={f.feature}><td>{({ bill: 'Bill scanning', invoice: 'Invoice by voice', books: 'Paper books', ask: 'Ask your books' } as any)[f.feature] ?? f.feature}</td><td className="n">{f.calls}</td><td className="n">{amt(f.input).replace('.00', '')}</td><td className="n">{amt(f.output).replace('.00', '')}</td><td className="n">{f.failed || ''}</td></tr>)
          : <tr><td colSpan={5} className="empty">Not used yet this month.</td></tr>}</tbody></table></div></div></div></div>
  </div>;
}

export function AiTools(c: Ctx) {
  const t = c.tab || 'AIB1';
  return t === 'AIV1' ? <InvoiceByVoice {...c} /> : t === 'AIP1' ? <PaperBooks {...c} /> : t === 'ASK1' ? <AskBooks {...c} /> : t === 'AIS1' ? <AiSettings {...c} /> : <ScanBills {...c} />;
}

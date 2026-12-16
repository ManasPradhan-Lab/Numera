// ASK-01..08 Ask Numera: the assistant panel on every screen (Alt Q, AskPanel in the shell) and its own screens:
// ANA1 Ask Numera (full page with past conversations), ANK1 Knowledge and Sources, ANN1 Teach Numera, ANU1 Use and Feedback.
// AIK1 AI Services is in aiservices.tsx (Settings › Setup).
// Keyboard-first: Enter asks (Shift+Enter for a new line), Esc closes the panel, Tab reaches every button, rows open with Enter.
import { useEffect, useRef, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';
import { openVoucher } from './voucher';
import { suggestFor, PAGE_AREAS } from '../lib/asksuggest';

const TITLES: Record<string, string> = { ANA1: 'Ask Numera', ANK1: 'Knowledge and Sources', ANN1: 'Teach Numera', ANU1: 'Use and Feedback' };
const MODE: Record<string, [string, string]> = { claude: ['Claude', 'info'], model: ['AI model', 'info'], search: ['Search only · free', 'ok'], off: ['Switched off', 'mute'] };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const openLink = (link?: string | null) => { if (link) location.hash = link; };

/** One answer: the text, then sources, entries and screens to open. */
function Answer({ m, go, rate }: { m: any; go: (c: string) => void; rate?: (v: number) => void }) {
  const [fb, setFb] = useState<number | null>(m.feedback ?? null);
  const vote = (v: number) => { const n = fb === v ? 0 : v; setFb(n || null); rate?.(n); };
  return <div className="ask-m">
    <div className="ask-q">{m.question}</div>
    <div className="ask-a">{m.answer}</div>
    {m.note && <p className="note ask-note">{m.note}</p>}
    {m.actions?.length > 0 && <div className="ask-act">{m.actions.map((a: any) => <button key={a.code} className="btn" title={a.why || undefined} onClick={() => go(a.code)}>Open {a.title} <code>{a.code}</code></button>)}</div>}
    {m.sources?.length > 0 && <details className="ask-src" open={m.mode === 'search'}><summary>Sources ({m.sources.length})</summary><ol>{m.sources.map((s: any) => <li key={s.n} value={s.n}>
      <span className={s.link ? 'click' : ''} tabIndex={s.link ? 0 : -1} onClick={() => openLink(s.link)} onKeyDown={e => { if (e.key === 'Enter') openLink(s.link); }}><b>{s.title}</b></span> <small>{s.kind_name}{s.how?.includes('meaning') ? ' · by meaning' : ''}</small>
      {s.snippet && <div className="ask-snip">{String(s.snippet).replace(/[«»]/g, '')}</div>}</li>)}</ol></details>}
    {m.entries?.length > 0 && <p className="note ask-ent">Entries: {m.entries.slice(0, 12).map((x: any) => <span key={x.id} className="click ai-src" tabIndex={0} onClick={() => openVoucher(x.id, x.base_type || 'journal', go)} onKeyDown={e => { if (e.key === 'Enter') openVoucher(x.id, x.base_type || 'journal', go); }}>{x.number}</span>)}{m.entries.length > 12 ? ` and ${m.entries.length - 12} more` : ''}</p>}
    <div className="ask-foot"><small>{(MODE[m.mode] || [m.mode])[0]}{m.model ? ` · ${m.model}` : ''}{m.ms ? ` · ${(m.ms / 1000).toFixed(1)} s` : ''}</small>
      {rate && <span className="ask-fb"><button className={'btn t' + (fb === 1 ? ' on' : '')} aria-pressed={fb === 1} title="Helpful" onClick={() => vote(1)}>👍</button><button className={'btn t' + (fb === -1 ? ' on' : '')} aria-pressed={fb === -1} title="Not helpful" onClick={() => vote(-1)}>👎</button></span>}</div>
  </div>;
}

/** The conversation box, shared by the panel and ANA1. */
function Chat({ go, screen, chatId, setChatId, compact }: { go: (c: string) => void; screen?: string; chatId: string | null; setChatId: (id: string | null) => void; compact?: boolean }) {
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [list, setList] = useState<any[]>([]);
  const { data: st } = useLoad<any>('/api/ask/status'); const ta = useRef<HTMLTextAreaElement>(null); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!chatId) { setList([]); return; } send('GET', `/api/ask/chats/${chatId}`).then(c => setList(c.messages)).catch(() => setList([])); }, [chatId]);
  useEffect(() => { ta.current?.focus(); }, [chatId]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list.length, busy]);
  const ask = async (text = q) => {
    if (text.trim().length < 2 || busy) return; setBusy(true); setMsg('');
    try { const r = await send('POST', '/api/ask', { question: text, chat_id: chatId, screen }); setList(l => [...l, r]); if (r.chat_id !== chatId) setChatId(r.chat_id); setQ(''); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); setTimeout(() => ta.current?.focus(), 0); }
  };
  const rate = (id: string) => (v: number) => { send('POST', `/api/ask/messages/${id}/feedback`, { value: v }).catch(() => {}); };
  const mode = st?.mode;
  return <div className={'ask-chat' + (compact ? ' c' : '')}>
    <div className="ask-list">
      {!list.length && !busy && <div className="ask-empty"><p>Ask about your books, GST, documents, or how to do something in Numera. Answers say where they come from.</p>
        {compact ? (() => { const sg = suggestFor(screen); return <div className="ask-area"><small>{sg.title}</small>
          <div className="ask-sm">{sg.questions.map(s => <button key={s} className="btn t" onClick={() => ask(s)}>{s}</button>)}</div></div>; })()
          : PAGE_AREAS.map(a => <div key={a.name} className="ask-area"><small>{a.name}</small>
            <div className="ask-sm">{a.questions.map(s => <button key={s} className="btn t" onClick={() => ask(s)}>{s}</button>)}</div></div>)}</div>}
      {list.map(m => <Answer key={m.id} m={m} go={go} rate={rate(m.id)} />)}
      {busy && <div className="ask-m"><div className="ask-q">{q}</div><p className="note">{mode === 'search' ? 'Searching…' : 'Looking in your books and documents…'}</p></div>}
      <div ref={end} />
    </div>
    <Err msg={msg} />
    <div className="ask-in">
      <textarea ref={ta} className="in" rows={compact ? 2 : 3} value={q} aria-label="Question" placeholder="Ask anything… (Enter to ask, Shift+Enter for a new line)"
        onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} />
      <div className="ask-bar"><span className={'pill ' + ((MODE[mode] || [])[1] || 'mute')}>{(MODE[mode] || ['…'])[0]}</span>{st?.answers && <small>{st.answers.name}</small>}
        <span className="r" />{chatId && <button className="btn t" onClick={() => setChatId(null)}>New conversation</button>}<button className="btn p" disabled={busy || q.trim().length < 2} onClick={() => ask()}>Ask</button></div>
    </div>
  </div>;
}

/** ASK-01 the panel on every screen: Alt Q opens and closes it; Esc closes it. Knows which screen it was opened on. */
export function AskPanel({ open, close, go, screen }: { open: boolean; close: () => void; go: (c: string) => void; screen?: string }) {
  const [chatId, setChatId] = useState<string | null>(() => { try { return sessionStorage.getItem('nm-ask-chat'); } catch { return null; } });
  useEffect(() => { try { chatId ? sessionStorage.setItem('nm-ask-chat', chatId) : sessionStorage.removeItem('nm-ask-chat'); } catch { /* private mode */ } }, [chatId]);
  if (!open) return null;
  return <aside className="ask-p" role="dialog" aria-label="Ask Numera" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
    <div className="ask-h"><b data-snf="TOP1-5">Ask Numera</b><small>Alt Q</small><span className="r" /><button className="btn t" onClick={() => { close(); go('ANA1'); }}>Full page</button><button className="btn t" aria-label="Close" onClick={close}>✕</button></div>
    <Chat go={c => { go(c); }} screen={screen} chatId={chatId} setChatId={setChatId} compact />
  </aside>;
}

export function AskNumeraScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'ANA1';
  return <div><div className="path">Ask Numera › Assistant › <b>{TITLES[t]}</b></div>
    {t === 'ANA1' && <AskPage {...c} />}{t === 'ANK1' && <Knowledge {...c} />}{t === 'ANN1' && <Notes {...c} />}{t === 'ANU1' && <Usage {...c} />}</div>;
}

// ---------- ANA1 ----------
function AskPage({ go }: Ctx) {
  const [chatId, setChatId] = useState<string | null>(null); const { data: chats, reload } = useLoad<any[]>('/api/ask/chats');
  useEffect(() => { reload(); }, [chatId]);
  const del = async (id: string) => { await send('DELETE', `/api/ask/chats/${id}`).catch(() => {}); if (id === chatId) setChatId(null); reload(); };
  return <>
    <Head title="Ask Numera" text="Ask in plain words, typed or spoken, in English, Hindi or your own language. Figures come from your books; how-to and policy answers come from Numera's help, your Document Vault, help articles and the notes you teach it, with the sources shown. It only reads: you do the work on the screen it opens. Alt Q opens it on any screen." />
    <div className="ask-page"><div className="ask-side"><div className="cd"><h2 data-sn="1">Conversations</h2><div className="tw"><table className="rp"><tbody>
      <tr {...row(() => setChatId(null))}><td><b>+ New conversation</b></td><td /></tr>
      {(chats || []).map(ch => <tr key={ch.id} {...row(() => setChatId(ch.id))} className={'click' + (ch.id === chatId ? ' on' : '')}><td>{ch.title}<small>{ch.updated} · {ch.questions} question{ch.questions === 1 ? '' : 's'}</small></td>
        <td className="num"><button className="btn t" aria-label="Delete conversation" onClick={e => { e.stopPropagation(); del(ch.id); }}>✕</button></td></tr>)}
      {chats && !chats.length && <tr><td className="empty" colSpan={2}>No conversations yet.</td></tr>}</tbody></table></div></div></div>
      <div className="ask-main"><div className="cd"><h2 data-sn="2">Ask</h2><Chat go={go} screen="ANA1" chatId={chatId} setChatId={setChatId} /></div></div></div>
  </>;
}

// ---------- ANK1 ----------
function Knowledge({ go, toast }: Ctx) {
  const { data: st, reload: rs } = useLoad<any>('/api/ask/status'); const { data: src, reload } = useLoad<any[]>('/api/ask/sources');
  const [q, setQ] = useState(''); const [hits, setHits] = useState<any[] | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const find = async () => { if (q.trim().length < 2) return; setBusy(true); try { setHits(await send('GET', '/api/ask/search?q=' + encodeURIComponent(q))); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const reindex = async (all = false) => { setBusy(true); setMsg(''); try { const r = await send('POST', '/api/ask/reindex', { all }); toast(`Index refreshed: ${r.read} source${r.read === 1 ? '' : 's'} read`); reload(); rs(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const kinds = (st?.index || []) as any[]; const n = (k: string) => kinds.find(x => x.kind === k) || { sources: 0, chunks: 0, no_text: 0 };
  return <>
    <Head title="Knowledge and Sources" text="What Ask Numera reads: Numera's own help and screens, and your Document Vault (PDF, Word and Excel text), published help articles and Teach Numera notes. Everything stays in your own database. Search by words is free and always on; search by meaning is added when an embedding service is chosen in AI Services.">
      {st?.manager && <><button className="btn" disabled={busy} onClick={() => reindex(false)}>Refresh Index</button><button className="btn t" disabled={busy} onClick={() => reindex(true)}>Read Everything Again</button></>}</Head>
    <Err msg={msg} />
    <section className="kp">{[['Numera help', n('help').sources], ['Screens', n('screen').sources], ['Documents', n('document').sources], ['Help articles', n('kb').sources], ['Notes', n('note').sources],
      ['Search by meaning', st?.embeddings ? `${st.embeddings.done} of ${st.embeddings.of}` : 'Off (free: words)'], ['pgvector', st?.pgvector ? 'In use' : 'Not installed']].map(([l, v]) =>
      <div key={String(l)}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Try a Search</h2>
      <div className="fg one"><label className="fld"><span>Words or a question</span><input className="in" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); find(); } }} placeholder="lease end date, e-invoice setup, credit terms…" /></label></div>
      <div className="foot"><span className="r" /><button className="btn p" disabled={busy || q.trim().length < 2} onClick={find}>Search</button></div>
      {hits && <div className="tw"><table className="rp"><thead><tr><th>Found</th><th>From</th></tr></thead><tbody>{hits.length ? hits.map((h, i) => <tr key={i} {...row(() => openLink(h.link))}>
        <td><b>{h.title}</b><small>{String(h.snippet || '').replace(/[«»]/g, '')}</small></td><td>{h.kind_name}{h.how?.includes('meaning') && <small>by meaning</small>}</td></tr>) : <tr><td colSpan={2} className="empty">Nothing found.</td></tr>}</tbody></table></div>}</div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Your Sources</h2><div className="tw"><table className="rp"><thead><tr><th>Source</th><th>Kind</th><th className="num">Passages</th><th>Read</th></tr></thead>
        <tbody>{(src || []).length ? src!.map(s => <tr key={s.id} {...row(() => openLink(s.link))}><td>{s.title}{s.note && <small>{s.note}</small>}</td><td>{s.kind_name}</td><td className="num">{s.chunks}</td>
          <td>{s.status === 'ok' ? s.indexed : <span className={'pill ' + (s.status === 'error' ? 'bad' : 'warn')}>{s.status === 'error' ? 'Could not read' : 'No text'}</span>}</td></tr>)
          : <tr><td colSpan={4} className="empty">No documents, help articles or notes yet. Add files in the Document Vault or write a note in Teach Numera.</td></tr>}</tbody></table></div>
        <div className="foot"><button className="btn t" onClick={() => go('DOC1')}>Document Vault</button><button className="btn t" onClick={() => go('ANN1')}>Teach Numera</button><button className="btn t" onClick={() => go('AIK1')}>AI Services</button></div></div></div></div>
  </>;
}

// ---------- ANN1 ----------
function Notes({ toast }: Ctx) {
  const { data: notes, reload } = useLoad<any[]>('/api/ask/notes'); const { data: st } = useLoad<any>('/api/ask/status');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/ask/notes/${f.id}`, f); else await send('POST', '/api/ask/notes', f); setF(null); reload(); toast('Saved. Ask Numera uses it from the next question.'); } catch (e: any) { setMsg(e.message); } };
  const flip = async (n: any) => { await send('PUT', `/api/ask/notes/${n.id}`, { active: !n.active }).catch((e: any) => toast(e.message)); reload(); };
  return <>
    <Head title="Teach Numera" text="Write down what your staff keep asking: credit terms, discount rules, who approves what, how a job is done here. Ask Numera answers from these notes and names them. A note for managers is seen only by the owner and accountants.">
      {st?.manager && !f && <button className="btn p" onClick={() => setF({ title: '', body: '', audience: 'all' })}>New Note</button>}</Head>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Notes</h2><div className="tw"><table className="rp"><thead><tr><th>Note</th><th>Who sees it</th><th>Updated</th></tr></thead>
      <tbody>{(notes || []).length ? notes!.map(n => <tr key={n.id} {...row(() => st?.manager && setF({ ...n }))} className={'click' + (n.active ? '' : ' off')}><td><b>{n.title}</b><small>{n.body.slice(0, 140)}{n.body.length > 140 ? '…' : ''}</small></td>
        <td>{n.audience === 'managers' ? 'Owner and accountants' : 'Everyone'}{!n.active && <small>Not in use</small>}</td><td>{n.updated}<small>{n.by_name}</small></td></tr>) : <tr><td colSpan={3} className="empty">No notes yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col view">{f ? <div className="cd"><h2 data-sn="2">{f.id ? 'Edit Note' : 'New Note'}</h2>
        <div className="fg one"><label className="fld"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Credit terms for dealers" /></label>
          <label className="fld"><span>What Numera should know</span><textarea className="in" rows={8} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} placeholder="Dealers get 45 days. Above ₹5 lakh outstanding, stop dispatch until the owner approves." /></label>
          <label className="fld"><span>Who sees it</span><select className="in" value={f.audience} onChange={e => setF({ ...f, audience: e.target.value })}><option value="all">Everyone in the company</option><option value="managers">Owner and accountants only</option></select></label></div>
        <Err msg={msg} /><div className="foot">{f.id && <button className="btn t" onClick={() => { flip(f); setF(null); }}>{f.active ? 'Stop Using' : 'Use Again'}</button>}<span className="r" /><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div>
        : <div className="cd"><p className="note cd-pad">{st?.manager ? 'Choose a note to change it, or press New Note.' : 'Only the owner or an accountant can write notes.'}</p></div>}</div></div>
  </>;
}

// ---------- ANU1 ----------
function Usage({ go }: Ctx) {
  const { data: u } = useLoad<any>('/api/ask/usage');
  return <>
    <Head title="Use and Feedback" text="Questions asked this month, by how they were answered, and what it cost in tokens. Search-only answers and local models cost nothing. Questions marked not helpful, or with nothing found, show what to add to Teach Numera or the Document Vault." />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">This Month</h2><div className="tw"><table className="rp"><thead><tr><th>Answered by</th><th className="num">Questions</th><th className="num">Tokens in</th><th className="num">Tokens out</th><th className="num">Avg time</th><th className="num">👍</th><th className="num">👎</th></tr></thead>
      <tbody>{u?.month?.length ? u.month.map((m: any, i: number) => <tr key={i}><td>{(MODE[m.mode] || [m.mode])[0]}{m.model && <small>{m.model}</small>}</td><td className="num">{m.questions}</td><td className="num">{(m.input || 0).toLocaleString('en-IN')}</td><td className="num">{(m.output || 0).toLocaleString('en-IN')}</td>
        <td className="num">{((m.ms || 0) / 1000).toFixed(1)} s</td><td className="num">{m.helpful || ''}</td><td className="num">{m.not_helpful || ''}</td></tr>) : <tr><td colSpan={7} className="empty">No questions yet this month.</td></tr>}</tbody></table></div>
      {u && <p className="note cd-pad">Claude use by all AI features this month: {Number(u.claude.used).toLocaleString('en-IN')} tokens{u.claude.cap ? ` of the ${Number(u.claude.cap).toLocaleString('en-IN')} limit` : ''}.</p>}</div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Not Answered Well</h2><div className="tw"><table className="rp"><tbody>{u?.misses?.length ? u.misses.map((m: any, i: number) => <tr key={i}><td><b>{m.question}</b><small>{m.at}</small></td></tr>)
        : <tr><td className="empty">{u && !u.misses ? 'Shown to the owner and accountants.' : 'Nothing to improve yet.'}</td></tr>}</tbody></table></div>
        <div className="foot"><button className="btn t" onClick={() => go('ANN1')}>Teach Numera</button></div></div></div></div>
  </>;
}

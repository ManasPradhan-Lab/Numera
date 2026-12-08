// HDK-04/05 public pages: HLP1 Help Centre (#/help/<key>: knowledge base and a form to raise a ticket) and
// HLM1 My Tickets (#/help-me/<token>: a customer contact's tickets, conversation, reply, mark solved, rate, new ticket).
// HDK-06: HLR1 Rate Your Ticket (#/rate/<token>: 1-5 stars and a comment for one resolved ticket).
import { useEffect, useState } from 'react';

const call = async (method: string, url: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Failed (${r.status})`); return j;
};
const when = (s?: string | null) => s ? `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : '';
function Stars({ value, set }: { value: number; set: (n: number) => void }) {
  return <div className="hd-stars" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(n => <button key={n} role="radio" aria-checked={value === n} aria-label={`${n} of 5`} className={n <= value ? 'on' : ''} onClick={() => set(n)}
    onKeyDown={e => { if (e.key === 'ArrowRight' && n < 5) { e.preventDefault(); set(n + 1); (e.currentTarget.nextSibling as HTMLElement)?.focus(); } if (e.key === 'ArrowLeft' && n > 1) { e.preventDefault(); set(n - 1); (e.currentTarget.previousSibling as HTMLElement)?.focus(); } }}>★</button>)}</div>;
}
const FEEL = ['', 'Very unhappy', 'Unhappy', 'All right', 'Happy', 'Very happy'];
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;

export function HelpCentre({ token }: { token: string }) {
  const [home, setHome] = useState<any>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [list, setList] = useState<any[]>([]); const [art, setArt] = useState<any>(null);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState<any>(null); const [voted, setVoted] = useState(false);
  useEffect(() => { call('GET', `/api/hd-portal/p/${token}`).then(setHome, e => setErr(e.message)); }, [token]);
  useEffect(() => { if (!home) return; const t = setTimeout(() => call('GET', `/api/hd-portal/p/${token}/kb?q=${encodeURIComponent(q)}`).then(setList, () => {}), 250); return () => clearTimeout(t); }, [q, home, token]);
  const open = async (id: string) => { setVoted(false); try { setArt(await call('GET', `/api/hd-portal/p/${token}/kb/${id}`)); } catch (e: any) { setErr(e.message); } };
  const vote = async (helpful: boolean) => { await call('POST', `/api/hd-portal/p/${token}/kb/${art.id}/vote`, { helpful }).catch(() => {}); setVoted(true); };
  const submit = async () => { setMsg(''); try { setDone(await call('POST', `/api/hd-portal/p/${token}/tickets`, f)); setF(null); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!home) return null;
  return <div className="pt-wrap" style={{ '--sn': '"HLP1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Help centre</span><h1>{home.company}</h1><p>Search our answers, or raise a ticket and we will get back to you.</p></div>
      <div className="pt-due"><button className="btn p" onClick={() => { setMsg(''); setDone(null); setF({ name: '', email: '', phone: '', subject: q, description: '', website: '' }); }}>Raise a Ticket</button></div></div>
    {done && <div className="cd note ok">Ticket {done.number} is with us. Keep this link to follow it and reply: <a href={done.link}>{location.origin + location.pathname + done.link}</a></div>}
    {f && <div className="cd"><h2 data-sn="2">Raise a Ticket</h2><div className="fg">
      <label className="fld"><span>Your Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
      <label className="fld wide"><span>Subject</span><input className="in" value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
      <label className="fld wide"><span>Tell us more</span><textarea className="in" rows={5} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
      <input className="hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} aria-hidden="true" /></div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Back</button><button className="btn p" disabled={!f.subject || !f.name} onClick={submit}>Send</button></div></div>}
    <div className="cd"><h2 data-sn="1">Answers</h2>
      <div className="fg"><label className="fld wide"><span>Search</span><input className="in" placeholder="Type your question" value={q} onChange={e => setQ(e.target.value)} /></label></div>
      {art ? <div className="kb-art"><h3>{art.title}</h3><div className="kb-body">{art.body}</div><p className="note">Updated {when(art.updated)}</p>
        <div className="foot">{voted ? <span className="note">Thank you for telling us.</span> : <><span className="note">Did this help?</span><button className="btn" onClick={() => vote(true)}>Yes</button><button className="btn" onClick={() => vote(false)}>No</button></>}
          <span className="r"></span><button className="btn" onClick={() => setArt(null)}>All Answers</button></div></div>
        : <div className="tw"><table className="rp"><tbody>{list.length ? list.map(a => <tr key={a.id} className="click" onClick={() => open(a.id)}><td><b>{a.title}</b><small>{a.intro}</small></td><td>{a.category || ''}</td></tr>)
          : <tr><td className="empty">{q ? 'No answers match. Raise a ticket and we will help.' : 'No answers published yet.'}</td></tr>}</tbody></table></div>}</div>
  </div>;
}

export function HelpMe({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [sel, setSel] = useState<any>(null); const [text, setText] = useState(''); const [msg, setMsg] = useState(''); const [f, setF] = useState<any>(null);
  const load = () => call('GET', `/api/hd-portal/me/${token}`).then(setD, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const open = async (id: string) => { setMsg(''); setText(''); setF(null); try { setSel(await call('GET', `/api/hd-portal/me/${token}/tickets/${id}`)); } catch (e: any) { setMsg(e.message); } };
  const act = async (fn: () => Promise<any>) => { setMsg(''); try { await fn(); setText(''); await load(); if (sel) await open(sel.id); } catch (e: any) { setMsg(e.message); } };
  const raise = async () => { setMsg(''); try { const r = await call('POST', `/api/hd-portal/me/${token}/tickets`, f); setF(null); await load(); open(r.id); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  const live = sel && !['resolved', 'closed'].includes(sel.status);
  return <div className="pt-wrap" style={{ '--sn': '"HLM1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Your tickets with</span><h1>{d.company}</h1><p>{d.name}{d.help_key ? <> · <a href={`#/help/${d.help_key}`}>Help centre</a></> : null}</p></div>
      <div className="pt-due"><button className="btn p" onClick={() => { setSel(null); setMsg(''); setF({ subject: '', description: '' }); }}>New Ticket</button></div></div>
    {f && <div className="cd"><h2 data-sn="3">New Ticket</h2><div className="fg">
      <label className="fld wide"><span>Subject</span><input className="in" autoFocus value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
      <label className="fld wide"><span>Tell us more</span><textarea className="in" rows={5} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label></div>
      <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Back</button><button className="btn p" disabled={!f.subject} onClick={raise}>Send</button></div></div>}
    {sel && <div className="cd"><h2 data-sn="2">{sel.number} · {sel.subject}</h2><p className="note">{sel.state}</p>
      <div className="hd-thr">{sel.messages.map((m: any, i: number) => <div key={i} className={'hd-m ' + (m.kind === 'reply' ? 'reply' : 'customer')}><small><b>{m.author}</b> · {when(m.at)}</small><div>{m.body}</div></div>)}</div>
      {sel.status !== 'closed' && <div className="fg"><label className="fld wide"><span>{live ? 'Your reply' : 'Not solved? Write to reopen it'}</span><textarea className="in" rows={3} value={text} onChange={e => setText(e.target.value)} /></label></div>}
      {!live && <div className="hd-rate"><span className="note">{sel.rating ? 'Your rating' : 'How did we do?'}</span><Stars value={sel.rating || 0} set={n => act(() => call('POST', `/api/hd-portal/me/${token}/tickets/${sel.id}/rate`, { score: n, comment: sel.rating_comment || '' }))} /></div>}
      <Err msg={msg} /><div className="foot">{live && <button className="btn" onClick={() => act(() => call('POST', `/api/hd-portal/me/${token}/tickets/${sel.id}/solved`))}>It Is Solved</button>}<span className="r"></span>
        <button className="btn" onClick={() => setSel(null)}>All Tickets</button>{sel.status !== 'closed' && <button className="btn p" disabled={!text.trim()} onClick={() => act(() => call('POST', `/api/hd-portal/me/${token}/tickets/${sel.id}/reply`, { body: text }))}>Send</button>}</div></div>}
    <div className="cd"><h2 data-sn="1">Tickets</h2><div className="tw"><table className="rp"><thead><tr><th>Ticket</th><th>Subject</th><th>Raised</th><th>Status</th></tr></thead>
      <tbody>{d.tickets.length ? d.tickets.map((t: any) => <tr key={t.id} className="click" onClick={() => open(t.id)}><td className="mono">{t.number}</td><td className="wr">{t.subject}</td><td>{when(t.opened)}</td><td>{t.state}</td></tr>)
        : <tr><td colSpan={4} className="empty">No tickets yet.</td></tr>}</tbody></table></div></div>
  </div>;
}

export function RateTicket({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [score, setScore] = useState(0); const [comment, setComment] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false);
  useEffect(() => { call('GET', `/api/hd-portal/rate/${token}`).then(x => { setD(x); setScore(x.score || 0); setComment(x.comment || ''); }, e => setErr(e.message)); }, [token]);
  const save = async () => { setMsg(''); try { await call('POST', `/api/hd-portal/rate/${token}`, { score, comment }); setDone(true); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d) return null;
  return <div className="pt-wrap" style={{ '--sn': '"HLR1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>How did we do?</span><h1>{d.company}</h1><p>Ticket {d.number} · {d.subject}</p></div></div>
    <div className="cd"><h2 data-sn="1">Your Rating</h2>
      {done ? <p className="note ok">Thank you. {score <= 2 ? 'We are sorry it was not better: someone will get in touch.' : 'We are glad we could help.'}</p> : <>
        <Stars value={score} set={setScore} /><p className="note">{FEEL[score] || 'Pick 1 to 5 stars'}</p>
        <div className="fg"><label className="fld wide"><span>Anything to tell us? (optional)</span><textarea className="in" rows={3} value={comment} onChange={e => setComment(e.target.value)} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" disabled={!score} onClick={save}>{d.score ? 'Change Rating' : 'Send Rating'}</button></div></>}</div>
  </div>;
}

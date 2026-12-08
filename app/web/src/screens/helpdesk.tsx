// HDK-01..07 Helpdesk (HDK-06 HDA1 Helpdesk Reports; HDK-07 HPL1 Support Plans, HTB1 Time Billing, time on tickets): HDT1 Ticket Inbox (views, new ticket, conversation with replies and internal notes, canned replies, merge,
// engineer visit, customer 360), HDS1 SLA Policies, HDR1 Rules, HDK1 Canned Replies, HDC1 Teams and Working Hours.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { HDT1: 'Ticket Inbox', HDP1: 'Portal and Channels', HKB1: 'Knowledge Base', HDA1: 'Helpdesk Reports', HPL1: 'Support Plans', HTB1: 'Time Billing', HDS1: 'SLA Policies', HDR1: 'Rules', HDK1: 'Canned Replies', HDC1: 'Teams and Working Hours' };
const GROUP: Record<string, string> = { HDT1: 'Tickets', HDP1: 'Tickets', HKB1: 'Knowledge Base', HDA1: 'Reports', HPL1: 'Billing', HTB1: 'Billing' };
const STATUS: Record<string, [string, string]> = { new: ['New', 'warn'], open: ['Open', 'warn'], pending: ['Waiting on customer', 'mute'], on_hold: ['On hold', 'mute'], resolved: ['Resolved', 'ok'], closed: ['Closed', 'mute'], merged: ['Merged', 'mute'] };
const PRI: Record<string, [string, string]> = { urgent: ['Urgent', 'bad'], high: ['High', 'warn'], medium: ['Medium', 'info'], low: ['Low', 'mute'] };
const CH: Record<string, string> = { phone: 'Phone', email: 'E-mail', portal: 'Portal', whatsapp: 'WhatsApp', web: 'Web form', walk_in: 'Walk-in', manual: 'Other' };
const TYPE: Record<string, string> = { question: 'Question', incident: 'Incident', problem: 'Problem', request: 'Service request', complaint: 'Complaint' };
const COVER: Record<string, string> = { warranty: 'Under warranty', amc: 'Under AMC', chargeable: 'Chargeable' };
const VIEWS: Record<string, string> = { mine: 'My Tickets', unassigned: 'Unassigned', open: 'All Open', overdue: 'Overdue', resolved: 'Resolved', all: 'All' };
const PRIS = ['urgent', 'high', 'medium', 'low'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const when = (s?: string | null) => s ? `${ddmmyyyy(s.slice(0, 10))} ${s.slice(11, 16)}` : '';
const hm = (m: number) => m >= 1440 && m % 1440 === 0 ? `${m / 1440}d` : m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m}m`;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ m, s }: { m: Record<string, [string, string]>; s: string }) => { const [n, k] = m[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const useCustomers = () => { const { data } = useLoad<any[]>('/api/ledgers'); return (data ?? []).filter(l => l.group_code === 'sd' || ['customer', 'both'].includes(l.party_type)); };

export function HelpdeskScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'HDT1';
  return <div>
    <div className="path">Helpdesk › {GROUP[t] || 'SLA and Automation'} › <b>{TABS[t]}</b></div>
    {t === 'HDT1' && <Inbox {...c} />}{t === 'HDP1' && <Channels {...c} />}{t === 'HKB1' && <Kb {...c} />}{t === 'HDA1' && <Reports {...c} />}{t === 'HPL1' && <Plans {...c} />}{t === 'HTB1' && <Billing {...c} />}{t === 'HDS1' && <Slas {...c} />}{t === 'HDR1' && <Rules {...c} />}{t === 'HDK1' && <Canned {...c} />}{t === 'HDC1' && <Teams {...c} />}
  </div>;
}

function Summary({ setView }: { setView: (v: string) => void }) {
  const { data: s } = useLoad<any>('/api/hd/summary'); if (!s) return null;
  const k: [string, string, number][] = [['mine', 'My Open', s.mine], ['unassigned', 'Unassigned', s.unassigned], ['overdue', 'Overdue', s.overdue], ['open', 'Due Today', s.due_today], ['open', 'Waiting on Customer', s.pending], ['resolved', 'Resolved Today', s.resolved_today]];
  return <section className="kp">{k.map(([v, l, n]) => <div key={l} className="click" onClick={() => setView(v)}><small>{l}</small><b>{n}</b></div>)}</section>;
}

// ---------- HDT1 ----------
function Inbox({ go, toast }: Ctx) {
  const [view, setView] = useState('open'); const [q, setQ] = useState('');
  const { data: list, reload } = useLoad<any[]>(`/api/hd/tickets?view=${view}${q ? '&q=' + encodeURIComponent(q) : ''}`);
  const [selId, setSelId] = useState<string | null>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const cus = useCustomers(); const { data: teams } = useLoad<any[]>('/api/hd/teams'); const { data: agents } = useLoad<any[]>('/api/hd/agents'); const { data: items } = useLoad<any[]>('/api/items');
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/hd/tickets', f); toast(`Ticket ${r.number} logged${r.cover ? ' · ' + COVER[r.cover] : ''}`); setF(null); setSelId(r.id); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Helpdesk tickets', [['Ticket', 'Subject', 'Customer', 'Contact', 'Channel', 'Priority', 'Status', 'Team', 'Agent', 'Opened', 'First response due', 'Resolve by', 'First response late', 'Resolution late'],
    ...list.map(t => [t.number, t.subject, t.customer || '', t.contact_name || '', CH[t.channel], PRI[t.priority][0], STATUS[t.status][0], t.team || '', t.agent || '', when(t.opened), when(t.first_due), when(t.resolve_due), t.first_late ? 'Yes' : '', t.resolve_late ? 'Yes' : ''])]);
  return <>
    <div className="ph"><div><h1>Ticket Inbox</h1><p>Customer issues from phone, e-mail, portal, WhatsApp and walk-ins. Each ticket carries its SLA: the first response and resolution times run on working hours and stop while waiting on the customer.</p></div>
      <div className="tools rp-bar"><input className="in" placeholder="Search number, subject, customer, serial" value={q} onChange={e => setQ(e.target.value)} aria-label="Search tickets" />
        <button className="btn" onClick={exp} disabled={!list?.length}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setSelId(null); setF({ subject: '', description: '', channel: 'phone', priority: 'medium', type: 'question', customer_id: '', contact_name: '', contact_phone: '', contact_email: '', item_id: '', serial_no: '', team_id: '', agent_id: '' }); }}>New Ticket</button></div></div>
    <Tabs t="HDT1" go={go} /><Summary setView={setView} />
    <div className="cd"><div className="tabs">{Object.entries(VIEWS).map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={k === view ? 'on' : ''} onClick={() => setView(k)}>{n}</button>)}</div></div>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Ticket</th><th>Subject</th><th>Customer</th><th>Priority</th><th>Agent</th><th>Due</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(t => <tr key={t.id} className={'click' + (t.id === selId ? ' sel' : '')} onClick={() => { setF(null); setSelId(t.id); }}><td className="mono">{t.number}<small>{CH[t.channel]} · {when(t.opened)}</small></td>
        <td className="wr">{t.subject}{t.tags?.length ? <small>{t.tags.join(', ')}</small> : null}</td><td>{t.customer || t.contact_name || '—'}{t.cover ? <small>{COVER[t.cover]}</small> : null}</td>
        <td><Pill m={PRI} s={t.priority} /></td><td>{t.agent || <span className="neg-t">Unassigned</span>}{t.team ? <small>{t.team}</small> : null}</td>
        <td>{t.status === 'resolved' || t.status === 'closed' ? when(t.resolved) : t.paused ? <small>clock stopped</small> : <>{when(!t.first_response ? t.first_due : t.resolve_due)}{(t.first_late || t.resolve_late) && <small className="neg-t">{t.first_late && !t.first_response ? 'response overdue' : 'overdue'}{t.escalation ? ` · L${t.escalation}` : ''}</small>}</>}</td>
        <td><Pill m={STATUS} s={t.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No tickets here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Ticket</h2><div className="fg">
        <label className="fld wide"><span>Subject</span><input className="in" autoFocus value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>
        <label className="fld wide"><span>What the customer says</span><textarea className="in" rows={3} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
        <label className="fld"><span>Channel</span><select className="in" value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}>{Object.entries(CH).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}>{PRIS.map(p => <option key={p} value={p}>{PRI[p][0]}</option>)}</select></label>
        <label className="fld"><span>Type</span><select className="in" value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{Object.entries(TYPE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Customer</span><select className="in" value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Find from phone or e-mail</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Contact Person</span><input className="in" value={f.contact_name} onChange={e => setF({ ...f, contact_name: e.target.value })} /></label>
        <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.contact_phone} onChange={e => setF({ ...f, contact_phone: e.target.value })} /></label>
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.contact_email} onChange={e => setF({ ...f, contact_email: e.target.value })} /></label>
        <label className="fld"><span>Product</span><select className="in" value={f.item_id} onChange={e => setF({ ...f, item_id: e.target.value })}><option value="">None</option>{(items ?? []).map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Serial No.</span><input className="in" value={f.serial_no} onChange={e => setF({ ...f, serial_no: e.target.value })} /></label>
        <label className="fld"><span>Team</span><select className="in" value={f.team_id} onChange={e => setF({ ...f, team_id: e.target.value })}><option value="">By rules</option>{(teams ?? []).filter(t => t.active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld"><span>Agent</span><select className="in" value={f.agent_id} onChange={e => setF({ ...f, agent_id: e.target.value })}><option value="">By team</option>{(agents ?? []).map(a => <option key={a.id} value={a.id}>{a.name} ({a.open} open)</option>)}</select></label>
      </div><Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" disabled={!f.subject} onClick={save}>Log Ticket</button></div></div></div>}
      {selId && !f && <Ticket id={selId} close={() => setSelId(null)} changed={reload} toast={toast} go={go} teams={teams ?? []} agents={agents ?? []} customers={cus} />}
    </div></>;
}

function Ticket({ id, close, changed, toast, go, teams, agents, customers }: { id: string; close: () => void; changed: () => void; toast: (m: string) => void; go: (k: string) => void; teams: any[]; agents: any[]; customers: any[] }) {
  const { data: t, reload } = useLoad<any>(`/api/hd/tickets/${id}`); const { data: canned } = useLoad<any[]>('/api/hd/canned'); const { data: sug } = useLoad<any[]>(`/api/hd/kb/suggest?ticket=${id}`);
  const [link, setLink] = useState('');
  const [mode, setMode] = useState<'reply' | 'note' | 'customer'>('reply'); const [text, setText] = useState(''); const [after, setAfter] = useState('pending'); const [msg, setMsg] = useState(''); const [merge, setMerge] = useState(''); const [eng, setEng] = useState('');
  useEffect(() => { setText(''); setMsg(''); setMerge(''); setLink(''); }, [id]);
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); reload(); changed(); } catch (e: any) { setMsg(e.message); } };
  if (!t) return <div className="col view"><div className="cd"><p className="note">Loading…</p></div></div>;
  const live = !['closed', 'merged'].includes(t.status);
  const put = (b: any) => run(() => send('PUT', `/api/hd/tickets/${t.id}`, b), 'Saved');
  const post = () => { const url = `/api/hd/tickets/${t.id}/${mode}`; return run(async () => { await send('POST', url, mode === 'reply' ? { body: text, status: after } : { body: text }); setText(''); }, mode === 'reply' ? 'Reply sent' : mode === 'note' ? 'Note added' : 'Customer message logged'); };
  const useCanned = async (k: string) => { if (!k) return; try { const r = await send('GET', `/api/hd/canned/${k}/fill?ticket=${t.id}`); setMode('reply'); setText(x => (x ? x + '\n' : '') + r.body); } catch (e: any) { setMsg(e.message); } };
  const byNumber = async () => { const r = await send('GET', `/api/hd/tickets?view=all&q=${encodeURIComponent(merge)}`); const into = r.find((x: any) => x.number.toLowerCase() === merge.trim().toLowerCase()); if (!into) throw new Error(`No ticket ${merge}`); await send('POST', `/api/hd/tickets/${t.id}/merge`, { into: into.id }); };
  return <div className="col view">
    <div className="cd"><h2 data-sn="2">{t.number} · {t.subject}</h2>
      <p className="note"><Pill m={STATUS} s={t.status} /> <Pill m={PRI} s={t.priority} /> {TYPE[t.type]} by {CH[t.channel]}, opened {when(t.opened)}.{t.sla ? ` SLA: ${t.sla}.` : ''}
        {t.status !== 'resolved' && t.status !== 'closed' && <> First response {t.first_response ? `given ${when(t.first_response)}` : `due ${when(t.first_due)}`}{t.first_late ? ' (late)' : ''}; resolve by {when(t.resolve_due)}{t.resolve_late ? ' (late)' : ''}{t.paused ? ', clock stopped' : ''}.</>}
        {t.csat ? ` Customer rated it ${'★'.repeat(t.csat)}${'☆'.repeat(5 - t.csat)}${t.csat_comment ? `: "${t.csat_comment}"` : ''}.` : ''}
        {t.merged_number && ` Merged into ${t.merged_number}.`}{t.merged?.length ? ` Took in ${t.merged.map((m: any) => m.number).join(', ')}.` : ''}</p>
      {live && <div className="fg">
        <label className="fld"><span>Status</span><select className="in" value={t.status} onChange={e => run(() => send('POST', `/api/hd/tickets/${t.id}/status`, { status: e.target.value }), 'Status changed')}>{['new', 'open', 'pending', 'on_hold', 'resolved', 'closed'].filter(s => s !== 'new' || t.status === 'new').map(s => <option key={s} value={s}>{STATUS[s][0]}</option>)}</select></label>
        <label className="fld"><span>Priority</span><select className="in" value={t.priority} onChange={e => put({ priority: e.target.value })}>{PRIS.map(p => <option key={p} value={p}>{PRI[p][0]}</option>)}</select></label>
        <label className="fld"><span>Type</span><select className="in" value={t.type} onChange={e => put({ type: e.target.value })}>{Object.entries(TYPE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Team</span><select className="in" value={t.team_id || ''} onChange={e => put({ team_id: e.target.value || null })}><option value="">None</option>{teams.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Agent</span><select className="in" value={t.agent_id || ''} onChange={e => put({ agent_id: e.target.value || null })}><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="fld"><span>Customer</span><select className="in" value={t.customer_id || ''} onChange={e => put({ customer_id: e.target.value || null })}><option value="">Not known</option>{customers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Category</span><input className="in" defaultValue={t.category || ''} key={'c' + t.id + t.updated} onBlur={e => e.target.value !== (t.category || '') && put({ category: e.target.value })} /></label>
        <label className="fld"><span>Tags</span><input className="in" defaultValue={(t.tags || []).join(', ')} key={'t' + t.id + t.updated} onBlur={e => e.target.value !== (t.tags || []).join(', ') && put({ tags: e.target.value })} /></label>
      </div>}
      <p className="note">{[t.contact_name, t.contact_phone, t.contact_email].filter(Boolean).join(' · ')}{t.item ? ` · ${t.item}${t.serial_no ? ' #' + t.serial_no : ''}` : ''}{t.cover ? ` · ${COVER[t.cover]}${t.contract ? ' ' + t.contract : ''}` : ''}{t.service_ticket ? ` · engineer visit ${t.service_ticket}` : ''}</p>
    </div>
    <div className="cd"><h2 data-sn="3">Conversation</h2>
      <div className="hd-thr">{t.messages.map((m: any) => <div key={m.id} className={'hd-m ' + m.kind}><small><b>{m.kind === 'note' ? 'Internal note' : m.kind === 'system' ? 'Numera' : m.author || 'Customer'}</b>{m.kind === 'note' && m.author ? ` · ${m.author}` : ''} · {when(m.at)}</small><div>{m.body}</div></div>)}
        {!t.messages.length && <p className="note">No messages yet.</p>}</div>
      {live && <><div className="tabs">{([['reply', 'Reply to Customer'], ['note', 'Internal Note'], ['customer', 'Customer Said']] as const).map(([k, n], i) => <button key={k} data-sn={'T' + (i + 7)} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{n}</button>)}</div>
        <div className="fg"><label className="fld wide"><span>{mode === 'reply' ? 'Reply (the customer sees this)' : mode === 'note' ? 'Note (only staff see this)' : 'What the customer said (call, e-mail)'}</span><textarea className="in" rows={4} value={text} onChange={e => setText(e.target.value)} /></label>
          {mode === 'reply' && <><label className="fld"><span>Canned Reply</span><select className="in" value="" onChange={e => useCanned(e.target.value)}><option value="">Insert…</option>{(canned ?? []).map(k => <option key={k.id} value={k.id}>{k.title}</option>)}</select></label>
            <label className="fld"><span>Then</span><select className="in" value={after} onChange={e => setAfter(e.target.value)}><option value="pending">Wait on customer</option><option value="open">Keep open</option><option value="on_hold">On hold</option><option value="resolved">Resolved</option></select></label></>}</div></>}
      <Err msg={msg} />
      <div className="foot">{live && <><button className="btn" onClick={() => go('HDK1')}>Canned Replies</button>{t.customer_id && !t.service_ticket_id && <><input className="in" placeholder="Engineer" value={eng} onChange={e => setEng(e.target.value)} aria-label="Engineer" /><button className="btn" onClick={() => run(() => send('POST', `/api/hd/tickets/${t.id}/field-service`, { engineer: eng }), 'Engineer visit opened in Service Tickets')}>Send Engineer</button></>}
        <input className="in" placeholder="Merge into HD/…" value={merge} onChange={e => setMerge(e.target.value)} aria-label="Merge into ticket" /><button className="btn" disabled={!merge} onClick={() => run(byNumber, 'Merged')}>Merge</button></>}
        <button className="btn" onClick={() => run(async () => { const r = await send('POST', '/api/hd/contact-links', { ticket_id: t.id }); setLink(location.origin + location.pathname + r.url); }, 'Portal link made')}>Portal Link</button>
        {['resolved', 'closed'].includes(t.status) && <button className="btn" onClick={() => run(async () => { const r = await send('POST', `/api/hd/tickets/${t.id}/rating-link`); setLink(location.origin + location.pathname + r.url); }, 'Rating link made')}>Rating Link</button>}
        <span className="r"></span><button className="btn" onClick={close}>Close</button>{live && <button className="btn p" disabled={!text.trim()} onClick={post}>{mode === 'reply' ? 'Send Reply' : mode === 'note' ? 'Add Note' : 'Log Message'}</button>}</div>
    </div>
    <TicketTime id={t.id} live={t.status !== 'merged'} toast={toast} />
    {link && <div className="cd"><p className="note">{link.includes('#/rate/') ? 'Send this link to the customer to rate the help they got (the previous rating link stops working):' : 'Send this private link to the customer: they can follow and answer their tickets there.'} <span className="mono">{link}</span></p></div>}
    {!!sug?.length && <div className="cd"><h2 data-sn="5">Suggested Answers</h2><div className="tw"><table className="rp"><tbody>{sug.map(a => <tr key={a.id}><td><b>{a.title}</b>{a.visibility === 'internal' && <small>internal only</small>}<small>{a.body.slice(0, 140)}…</small></td>
      <td><button className="btn" onClick={() => { setMode(a.visibility === 'internal' ? 'note' : 'reply'); setText(x => (x ? x + '\n\n' : '') + a.body); }}>Use</button></td></tr>)}</tbody></table></div></div>}
    {t.customer && <div className="cd"><h2 data-sn="4">Customer · {t.customer_id && customers.find(l => l.id === t.customer_id)?.name}</h2>
      <p className="note">Balance {t.customer.balance > 0 ? `₹${amt(t.customer.balance)} receivable` : t.customer.balance < 0 ? `₹${amt(-t.customer.balance)} advance` : 'nil'} · {t.customer.open_tickets} other open ticket{t.customer.open_tickets === 1 ? '' : 's'}</p>
      <div className="tw"><table className="rp"><tbody>{t.customer.tickets.map((x: any) => <tr key={x.id}><td className="mono">{x.number}</td><td className="wr">{x.subject}</td><td>{ddmmyyyy(x.opened)}</td><td><Pill m={STATUS} s={x.status} /></td></tr>)}
        {t.customer.invoices.map((v: any) => <tr key={v.id}><td className="mono">{v.number}</td><td>Invoice</td><td>{ddmmyyyy(v.date)}</td><td className="num">{amt(v.total)}</td></tr>)}</tbody></table></div></div>}
  </div>;
}

// ---------- HDS1 ----------
function Slas({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hd/slas'); const cus = useCustomers(); const { data: agents } = useLoad<any[]>('/api/hd/agents');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const blank = { name: '', is_default: !list?.length, for_amc: false, customer_id: '', escalate_l2: '', active: true, targets: { urgent: { first: 30, resolve: 240 }, high: { first: 60, resolve: 480 }, medium: { first: 240, resolve: 1440 }, low: { first: 480, resolve: 2880 } } };
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hd/slas' + (f.id ? '/' + f.id : ''), f); toast('SLA policy saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const setT = (p: string, k: string, v: string) => setF({ ...f, targets: { ...f.targets, [p]: { ...f.targets[p], [k]: Number(v) } } });
  return <>
    <div className="ph"><div><h1>SLA Policies</h1><p>How fast you promise to answer and fix, by priority, in working minutes (see Teams and Working Hours). A customer's own policy comes first, then the AMC customers' policy, then the default. When a target is missed the ticket is escalated to the team lead, and later to the second-level person.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Policy</button></div></div>
    <Tabs t="HDS1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Policy</th><th>For</th>{PRIS.map(p => <th key={p}>{PRI[p][0]}</th>)}<th>Level 2</th></tr></thead>
      <tbody>{list?.length ? list.map(s => <tr key={s.id} className="click" onClick={() => { setMsg(''); setF({ ...s, customer_id: s.customer_id || '', escalate_l2: s.escalate_l2 || '' }); }}><td>{s.name}{!s.active && <small>off</small>}</td>
        <td>{s.is_default ? 'Everyone else (default)' : s.for_amc ? 'AMC customers' : s.customer || '—'}</td>{PRIS.map(p => <td key={p}>{hm(s.targets[p].first)} / {hm(s.targets[p].resolve)}</td>)}<td>{s.escalate_l2_name || ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No policies: built-in times apply (urgent 30m / 4h, high 1h / 8h, medium 4h / 1 day, low 8h / 2 days).' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New SLA Policy'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Customer</span><select className="in" value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Not one customer</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Second Level</span><select className="in" value={f.escalate_l2} onChange={e => setF({ ...f, escalate_l2: e.target.value })}><option value="">Owner</option>{(agents ?? []).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="chkl"><input type="checkbox" checked={f.is_default} disabled={!!f.customer_id} onChange={e => setF({ ...f, is_default: e.target.checked })} />Default policy</label>
        <label className="chkl"><input type="checkbox" checked={f.for_amc} disabled={!!f.customer_id} onChange={e => setF({ ...f, for_amc: e.target.checked })} />For AMC customers</label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />In use</label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Priority</th><th className="num">First response (minutes)</th><th className="num">Resolve (minutes)</th></tr></thead>
          <tbody>{PRIS.map(p => <tr key={p}><td>{PRI[p][0]}</td><td><input className="in num" inputMode="numeric" value={f.targets[p].first} onChange={e => setT(p, 'first', e.target.value)} aria-label={`${p} first response`} /></td>
            <td><input className="in num" inputMode="numeric" value={f.targets[p].resolve} onChange={e => setT(p, 'resolve', e.target.value)} aria-label={`${p} resolve`} /></td></tr>)}</tbody></table></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Policy</button></div></div></div>}
    </div></>;
}

// ---------- HDR1 ----------
function Rules({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/hd/rules'); const { data: teams } = useLoad<any[]>('/api/hd/teams'); const { data: agents } = useLoad<any[]>('/api/hd/agents');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hd/rules' + (f.id ? '/' + f.id : ''), f); toast('Rule saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', '/api/hd/rules/' + f.id); toast('Rule removed'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const show = (a: any) => a.do === 'set_team' ? teams?.find(t => t.id === a.value)?.name : a.do === 'assign' ? agents?.find(x => x.id === a.value)?.name : a.do === 'set_priority' ? PRI[a.value]?.[0] : a.value;
  const valueField = (a: any, set: (v: string) => void) => a.do === 'set_team' ? <select className="in" value={a.value} onChange={e => set(e.target.value)} aria-label="Team"><option value="">Choose…</option>{(teams ?? []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
    : a.do === 'assign' ? <select className="in" value={a.value} onChange={e => set(e.target.value)} aria-label="Agent"><option value="">Choose…</option>{(agents ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
    : a.do === 'set_priority' ? <select className="in" value={a.value} onChange={e => set(e.target.value)} aria-label="Priority"><option value="">Choose…</option>{PRIS.map(p => <option key={p} value={p}>{PRI[p][0]}</option>)}</select>
    : a.do === 'set_type' ? <select className="in" value={a.value} onChange={e => set(e.target.value)} aria-label="Type"><option value="">Choose…</option>{Object.entries(TYPE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
    : <input className="in" value={a.value} onChange={e => set(e.target.value)} aria-label="Value" />;
  const upd = (k: 'conditions' | 'actions', i: number, x: any) => setF({ ...f, [k]: f[k].map((y: any, j: number) => j === i ? { ...y, ...x } : y) });
  return <>
    <div className="ph"><div><h1>Rules</h1><p>Triage without anyone reading every ticket: when a ticket comes in (or the customer replies) and every condition matches, the actions run. Words separated by commas mean any of them. Rules run top to bottom.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ name: '', event: 'created', sort: (data?.rules.length ?? 0), active: true, conditions: [{ field: 'text', op: 'contains', value: '' }], actions: [{ do: 'set_priority', value: '' }] }); }}>New Rule</button></div></div>
    <Tabs t="HDR1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Rule</th><th>When</th><th>If</th><th>Then</th><th className="num">Used</th></tr></thead>
      <tbody>{data?.rules.length ? data.rules.map((r: any) => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF(r); }}><td>{r.name}{!r.active && <small>off</small>}</td><td>{r.event === 'created' ? 'Ticket comes in' : 'Customer replies'}</td>
        <td className="wr">{r.conditions.map((c: any) => `${data.fields[c.field]} ${data.ops[c.op]} ${c.value}`).join('; ') || 'Always'}</td><td className="wr">{r.actions.map((a: any) => `${data.actions[a.do]}: ${show(a) ?? a.value}`).join('; ')}</td><td className="num">{r.runs}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No rules yet. Example: if the subject contains "invoice, GST, payment", send to the Billing team.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && data && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Rule'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>When</span><select className="in" value={f.event} onChange={e => setF({ ...f, event: e.target.value })}><option value="created">A ticket comes in</option><option value="customer_reply">The customer replies</option></select></label>
        <label className="fld"><span>Order</span><input className="in num" inputMode="numeric" value={f.sort} onChange={e => setF({ ...f, sort: Number(e.target.value) || 0 })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />In use</label></div>
        {f.conditions.map((c: any, i: number) => <div className="fg" key={'c' + i}>
          <label className="fld"><span>{i ? 'And if' : 'If'}</span><select className="in" value={c.field} onChange={e => upd('conditions', i, { field: e.target.value })}>{Object.entries(data.fields).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
          <label className="fld"><span>Test</span><select className="in" value={c.op} onChange={e => upd('conditions', i, { op: e.target.value })}>{Object.entries(data.ops).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
          <label className="fld wide"><span>Value</span><input className="in" value={c.value} onChange={e => upd('conditions', i, { value: e.target.value })} /></label>
          <button className="btn" onClick={() => setF({ ...f, conditions: f.conditions.filter((_: any, j: number) => j !== i) })}>Remove Condition</button></div>)}
        <div className="foot"><button className="btn" onClick={() => setF({ ...f, conditions: [...f.conditions, { field: 'text', op: 'contains', value: '' }] })}>Add Condition</button></div>
        {f.actions.map((a: any, i: number) => <div className="fg" key={'a' + i}>
          <label className="fld"><span>{i ? 'And then' : 'Then'}</span><select className="in" value={a.do} onChange={e => upd('actions', i, { do: e.target.value, value: '' })}>{Object.entries(data.actions).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></label>
          <label className="fld"><span>Value</span>{valueField(a, v => upd('actions', i, { value: v }))}</label>
          <button className="btn" onClick={() => setF({ ...f, actions: f.actions.filter((_: any, j: number) => j !== i) })}>Remove Action</button></div>)}
        <Err msg={msg} /><div className="foot"><button className="btn" onClick={() => setF({ ...f, actions: [...f.actions, { do: 'add_tag', value: '' }] })}>Add Action</button>{f.id && <button className="btn" onClick={del}>Remove Rule</button>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Rule</button></div></div></div>}
    </div></>;
}

// ---------- HDK1 ----------
function Canned({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hd/canned'); const { data: teams } = useLoad<any[]>('/api/hd/teams');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hd/canned' + (f.id ? '/' + f.id : ''), f); toast('Reply saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', '/api/hd/canned/' + f.id); toast('Removed'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="ph"><div><h1>Canned Replies</h1><p>Ready answers for common questions. In a reply pick one from Insert; {'{customer} {contact} {number} {subject} {agent} {company}'} are filled in.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ title: '', body: '', team_id: '' }); }}>New Reply</button></div></div>
    <Tabs t="HDK1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Title</th><th>Reply</th><th>Team</th><th className="num">Used</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setF({ ...k, team_id: k.team_id || '' }); }}><td>{k.title}</td><td className="wr">{k.body.slice(0, 120)}{k.body.length > 120 ? '…' : ''}</td><td>{k.team || 'All'}</td><td className="num">{k.uses}</td></tr>)
        : <tr><td colSpan={4} className="empty">{list ? 'No canned replies yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.title : 'New Canned Reply'}</h2><div className="fg">
        <label className="fld"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Team</span><select className="in" value={f.team_id} onChange={e => setF({ ...f, team_id: e.target.value })}><option value="">All teams</option>{(teams ?? []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld wide"><span>Reply</span><textarea className="in" rows={8} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Reply</button></div></div></div>}
    </div></>;
}

// ---------- HDC1 ----------
function Teams({ go, toast }: Ctx) {
  const { data: teams, reload } = useLoad<any[]>('/api/hd/teams'); const { data: people } = useLoad<any[]>('/api/people'); const { data: st, reload: reloadSt } = useLoad<any>('/api/hd/settings');
  const [f, setF] = useState<any>(null); const [s, setS] = useState<any>(null); const [hol, setHol] = useState({ day: '', name: '' }); const [msg, setMsg] = useState(''); const [msg2, setMsg2] = useState('');
  useEffect(() => { if (st) setS({ ...st, hours: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(d => [d, st.hours[d] || ['', '']])) }); }, [st]);
  const saveTeam = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hd/teams' + (f.id ? '/' + f.id : ''), f); toast('Team saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const saveHours = async () => { setMsg2(''); try { await send('PUT', '/api/hd/settings', { ...s, hours: Object.fromEntries(Object.entries(s.hours).map(([d, w]: any) => [d, w[0] ? w : null])) }); toast('Working hours saved'); reloadSt(); } catch (e: any) { setMsg2(e.message); } };
  const addHol = async () => { setMsg2(''); try { await send('POST', '/api/hd/holidays', hol); setHol({ day: '', name: '' }); reloadSt(); } catch (e: any) { setMsg2(e.message); } };
  const delHol = async (d: string) => { try { await send('DELETE', '/api/hd/holidays/' + d); reloadSt(); } catch (e: any) { setMsg2(e.message); } };
  const has = (u: string) => f.members.find((m: any) => m.user_id === u);
  const toggle = (u: string) => setF({ ...f, members: has(u) ? f.members.filter((m: any) => m.user_id !== u) : [...f.members, { user_id: u, active: true }] });
  const MODE: Record<string, string> = { manual: 'Manual', round_robin: 'Round robin', least_loaded: 'Least loaded' };
  return <>
    <div className="ph"><div><h1>Teams and Working Hours</h1><p>Teams take tickets: round robin gives each member the next ticket in turn; least loaded gives it to whoever has the fewest open tickets. Members marked away are skipped. Any user in a team can work on tickets. SLA times count only in working hours.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ name: '', assign_mode: 'round_robin', escalate_to: '', active: true, members: [] }); }}>New Team</button></div></div>
    <Tabs t="HDC1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Teams</h2><div className="tw"><table className="rp"><thead><tr><th>Team</th><th>Assignment</th><th>Members</th><th>Escalate to</th><th className="num">Open</th></tr></thead>
      <tbody>{teams?.length ? teams.map(t => <tr key={t.id} className="click" onClick={() => { setMsg(''); setF({ ...t, escalate_to: t.escalate_to || '', members: t.members.map((m: any) => ({ user_id: m.user_id, active: m.active })) }); }}><td>{t.name}{!t.active && <small>off</small>}</td><td>{MODE[t.assign_mode]}</td>
        <td className="wr">{t.members.map((m: any) => m.name + (m.active ? '' : ' (away)')).join(', ')}</td><td>{t.escalate_name || ''}</td><td className="num">{t.open}</td></tr>)
        : <tr><td colSpan={5} className="empty">{teams ? 'No teams yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {s && <div className="cd"><h2 data-sn="3">Working Hours</h2>
        <div className="fg"><label className="chkl"><input type="checkbox" checked={s.always_open} onChange={e => setS({ ...s, always_open: e.target.checked })} />Open all hours (24x7)</label>
          <label className="fld"><span>Auto-close resolved after (days)</span><input className="in num" inputMode="numeric" value={s.auto_close_days} onChange={e => setS({ ...s, auto_close_days: Number(e.target.value) || 0 })} /></label>
          <label className="fld"><span>Number Prefix</span><input className="in" value={s.prefix} onChange={e => setS({ ...s, prefix: e.target.value })} /></label></div>
        {!s.always_open && <div className="tw"><table className="rp"><thead><tr><th>Day</th><th>From</th><th>To</th></tr></thead><tbody>{DAYS.map((d, i) => <tr key={d}><td>{d}</td>
          <td><input className="in" placeholder="closed" value={s.hours[i + 1][0]} onChange={e => setS({ ...s, hours: { ...s.hours, [i + 1]: [e.target.value, s.hours[i + 1][1]] } })} aria-label={`${d} from`} /></td>
          <td><input className="in" value={s.hours[i + 1][1]} onChange={e => setS({ ...s, hours: { ...s.hours, [i + 1]: [s.hours[i + 1][0], e.target.value] } })} aria-label={`${d} to`} /></td></tr>)}</tbody></table></div>}
        <div className="tw"><table className="rp"><thead><tr><th>Holiday</th><th>Name</th><th></th></tr></thead><tbody>{st.holidays.map((x: any) => <tr key={x.day}><td>{ddmmyyyy(x.day)}</td><td>{x.name}</td><td><button className="del" title="Remove" onClick={() => delHol(x.day)}>✕</button></td></tr>)}
          <tr><td><DateInput className="in" value={hol.day} onChange={e => setHol({ ...hol, day: e.target.value })} aria-label="Holiday date" /></td><td><input className="in" value={hol.name} onChange={e => setHol({ ...hol, name: e.target.value })} aria-label="Holiday name" /></td><td><button className="btn" disabled={!hol.day || !hol.name} onClick={addHol}>Add</button></td></tr></tbody></table></div>
        <Err msg={msg2} /><div className="foot"><span className="r"></span><button className="btn p" onClick={saveHours}>Save Hours</button></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Team'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Assignment</span><select className="in" value={f.assign_mode} onChange={e => setF({ ...f, assign_mode: e.target.value })}>{Object.entries(MODE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Escalate to</span><select className="in" value={f.escalate_to} onChange={e => setF({ ...f, escalate_to: e.target.value })}><option value="">Agent</option>{(people ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />In use</label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Person</th><th>Member</th><th>Away</th></tr></thead><tbody>{(people ?? []).map((p: any) => <tr key={p.id}><td>{p.name}<small>{p.role}</small></td>
          <td><input type="checkbox" checked={!!has(p.id)} onChange={() => toggle(p.id)} aria-label={`${p.name} member`} /></td>
          <td><input type="checkbox" disabled={!has(p.id)} checked={!!has(p.id) && !has(p.id).active} onChange={e => setF({ ...f, members: f.members.map((m: any) => m.user_id === p.id ? { ...m, active: !e.target.checked } : m) })} aria-label={`${p.name} away`} /></td></tr>)}</tbody></table></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={saveTeam}>Save Team</button></div></div></div>}
    </div></>;
}

// ---------- HDP1 ----------
function Channels({ go, toast }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/hd/portal'); const cus = useCustomers();
  const [intake, setIntake] = useState(''); const [f, setF] = useState<any>(null); const [made, setMade] = useState(''); const [msg, setMsg] = useState('');
  const full = (h: string) => location.origin + location.pathname + h;
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); reload(); } catch (e: any) { setMsg(e.message); } };
  const OUT: Record<string, [string, string]> = { new: ['New ticket', 'ok'], reply: ['Added to ticket', 'ok'], ignored: ['Ignored', 'mute'] };
  if (!d) return <p className="note">Loading…</p>;
  const cfg = { portal_on: d.portal_on, email_replies: d.email_replies, csat_on: d.csat_on, site_url: location.origin + location.pathname };   // links in e-mails use this address
  return <>
    <div className="ph"><div><h1>Portal and Channels</h1><p>Where tickets come from. The help centre is a public page with your published answers and a form to raise a ticket. Each customer contact can have a private link to follow and answer their own tickets. E-mail and WhatsApp providers post incoming messages to the intake address.</p></div></div>
    <Tabs t="HDP1" go={go} />
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Help Centre and E-mail</h2>
        <div className="fg"><label className="chkl"><input type="checkbox" checked={d.portal_on} onChange={e => run(() => send('PUT', '/api/hd/portal', { ...cfg, portal_on: e.target.checked }), 'Saved')} />Help centre and customer links open</label>
          <label className="chkl"><input type="checkbox" checked={d.email_replies} onChange={e => run(() => send('PUT', '/api/hd/portal', { ...cfg, email_replies: e.target.checked }), 'Saved')} />E-mail replies to the customer</label>
          <label className="chkl"><input type="checkbox" checked={d.csat_on} onChange={e => run(() => send('PUT', '/api/hd/portal', { ...cfg, csat_on: e.target.checked }), 'Saved')} />Ask for a rating when a ticket is resolved</label></div>
        <p className="note">{d.help_url ? <>Help centre: <a className="mono" href={d.help_url} target="_blank" rel="noreferrer">{full(d.help_url)}</a></> : 'No help centre link yet.'}
          {d.site_url && <> Links in e-mails open {d.site_url}.</>}
          {d.email_replies && !d.mail_ready && <> E-mail replies need the mail server: <button className="lnk" onClick={() => go('ML01')}>Email Settings</button>.</>}</p>
        <div className="foot"><button className="btn" onClick={() => run(() => send('POST', '/api/hd/portal/help-link'), 'New help centre link made')}>{d.help_url ? 'New Help Centre Link' : 'Make Help Centre Link'}</button>
          <button className="btn" onClick={() => run(async () => { const r = await send('POST', '/api/hd/portal/intake-key'); setIntake(location.origin + r.url); }, 'New intake address made')}>{d.intake_set ? 'New Intake Address' : 'Make Intake Address'}</button></div>
        {intake && <p className="note">Give this address to your e-mail forwarding (inbound parse) or WhatsApp provider. It is shown only now; the old one stops working. Post JSON: {'{ channel: "email" | "whatsapp", from, name, subject, text }'}. <span className="mono">{intake}</span></p>}
        <Err msg={msg} /></div>
      <div className="cd"><h2 data-sn="2">Customer Links</h2><div className="tw"><table className="rp"><thead><tr><th>Contact</th><th>Customer</th><th>Made</th><th>Last Seen</th><th></th></tr></thead>
        <tbody>{d.links.length ? d.links.map((l: any) => <tr key={l.id}><td>{l.name}<small>{[l.email, l.phone].filter(Boolean).join(' · ')}</small></td><td>{l.customer || ''}</td><td>{ddmmyyyy(l.made)}</td><td>{when(l.seen)}</td>
          <td>{l.revoked ? <span className="pill mute">Withdrawn</span> : <button className="btn" onClick={() => run(() => send('POST', `/api/hd/contact-links/${l.id}/revoke`), 'Link withdrawn')}>Withdraw</button>}</td></tr>)
          : <tr><td colSpan={5} className="empty">No links yet. Make one here or from a ticket (Portal Link).</td></tr>}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setMade(''); setF({ customer_id: '', name: '', email: '', phone: '' }); }}>New Link</button></div></div>
      <div className="cd"><h2 data-sn="3">Messages Received</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>From</th><th>Message</th><th>Result</th></tr></thead>
        <tbody>{d.inbound.length ? d.inbound.map((i: any) => <tr key={i.id}><td>{when(i.at)}<small>{i.channel === 'email' ? 'E-mail' : 'WhatsApp'}</small></td><td>{i.sender}</td><td className="wr">{i.subject ? <b>{i.subject} </b> : null}{i.body}</td>
          <td><Pill m={OUT} s={i.outcome} />{i.ticket ? <small>{i.ticket}</small> : i.note ? <small>{i.note}</small> : null}</td></tr>)
          : <tr><td colSpan={4} className="empty">Nothing received yet.</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="4">New Customer Link</h2><div className="fg">
        <label className="fld"><span>Customer</span><select className="in" autoFocus value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Not a customer in the books</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Contact Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>E-mail</span><input className="in" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label></div>
        <p className="note">With a customer, the link shows all that customer's tickets; without one, only tickets from this e-mail or mobile.</p>
        {made && <p className="note">Send this link to the contact: <span className="mono">{made}</span></p>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/hd/contact-links', f); setMade(full(r.url)); }, 'Link made')}>Make Link</button></div></div></div>}
    </div></>;
}

// ---------- HDA1 (HDK-06) ----------
const mins = (m: number | null) => m == null ? '–' : hm(m);
const pc = (x: number | null) => x == null ? '–' : `${x}%`;
function Reports({ go }: Ctx) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [by, setBy] = useState('agents');
  const { data: r, err: error } = useLoad<any>(`/api/hd/reports?from=${from}&to=${to}`);
  const BY: Record<string, string> = { agents: 'Agents', teams: 'Teams', channels: 'Channels', priorities: 'Priorities', categories: 'Categories' };
  const name = (k: string, n: string) => k === 'channels' ? CH[n] || n : k === 'priorities' ? PRI[n]?.[0] || n : n;
  if (error) return <ul className="errs"><li>{String(error)}</li></ul>;
  if (!r) return <p className="note">Loading…</p>;
  const T = r.totals; const max = Math.max(1, ...r.days.map((d: any) => Math.max(d.created, d.resolved)));
  const rows = r[by] as any[];
  return <>
    <div className="ph"><div><h1>Helpdesk Reports</h1><p>Tickets raised from {ddmmyyyy(r.from)} to {ddmmyyyy(r.to)}: how many, how fast (in working hours, time waiting on the customer left out), SLA kept, and what customers said.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={from || r.from} onChange={e => setFrom(e.target.value)} /></label><label className="rp-d"><span>To</span><DateInput className="in" value={to || r.to} onChange={e => setTo(e.target.value)} /></label>
        
        <button className="btn" onClick={() => csv(`Helpdesk report ${BY[by]} ${r.from} to ${r.to}`, [['Name', 'Tickets', 'Open', 'Resolved', 'First response met %', 'Resolution met %', 'Avg first response (min)', 'Avg resolution (min)', 'CSAT avg', 'Ratings'], ...rows.map(x => [name(by, x.name), x.tickets, x.open, x.resolved, x.fr_met_pct ?? '', x.res_met_pct ?? '', x.fr_avg ?? '', x.res_avg ?? '', x.csat_avg ?? '', x.csat_n])])}>Export CSV</button></div></div>
    <Tabs t="HDA1" go={go} />
    <section className="kp">
      <div><small>Tickets</small><b>{T.tickets}</b></div><div><small>Resolved</small><b>{T.resolved}</b></div><div><small>Backlog Now</small><b>{T.backlog}</b></div>
      <div><small>First Response in SLA</small><b>{pc(T.fr_met_pct)}</b></div><div><small>Resolved in SLA</small><b>{pc(T.res_met_pct)}</b></div>
      <div><small>Median First Response</small><b>{mins(T.fr_median)}</b></div><div><small>Median Resolution</small><b>{mins(T.res_median)}</b></div>
      <div><small>Satisfaction ({T.csat_n} rated)</small><b>{T.csat_avg == null ? '–' : `${T.csat_avg}/5 · ${pc(T.csat_pct)} happy`}</b></div></section>
    <div className="cd"><h2 data-sn="1">Raised and Resolved by Day</h2>
        <div className="hd-bars" role="img" aria-label="Tickets raised and resolved each day">{r.days.map((d: any) => <div key={d.day} title={`${ddmmyyyy(d.day)}: ${d.created} raised, ${d.resolved} resolved`}>
          <i className="in" style={{ height: `${100 * d.created / max}%` }} /><i className="out" style={{ height: `${100 * d.resolved / max}%` }} /></div>)}</div>
        <p className="note"><span className="hd-key in" /> Raised <span className="hd-key out" /> Resolved</p></div>
      <div className="cd"><h2 data-sn="2">Breakdown</h2>
        <div className="tabs">{Object.entries(BY).map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th>{BY[by].replace(/ies$/, 'y').replace(/s$/, '')}</th><th className="num">Tickets</th><th className="num">Open</th><th className="num">Resolved</th><th className="num">First Response in SLA</th><th className="num">Resolved in SLA</th><th className="num">Avg First Response</th><th className="num">Avg Resolution</th><th className="num">Satisfaction</th></tr></thead>
          <tbody>{rows.length ? rows.map(x => <tr key={x.name}><td>{name(by, x.name)}</td><td className="num">{x.tickets}</td><td className="num">{x.open}</td><td className="num">{x.resolved}</td><td className="num">{pc(x.fr_met_pct)}</td><td className="num">{pc(x.res_met_pct)}</td>
            <td className="num">{mins(x.fr_avg)}</td><td className="num">{mins(x.res_avg)}</td><td className="num">{x.csat_avg ?? '–'}{x.csat_n ? <small>{x.csat_n} rated</small> : null}</td></tr>)
            : <tr><td colSpan={9} className="empty">No tickets in these dates.</td></tr>}</tbody></table></div></div>
    <div className="g2">
        <div className="cd"><h2 data-sn="3">Backlog Ageing</h2><div className="tw"><table className="rp"><thead><tr><th>Open for</th>{PRIS.map(p => <th key={p} className="num">{PRI[p][0]}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>{r.ageing.map((a: any) => <tr key={a.name}><td>{a.name}</td>{PRIS.map(p => <td key={p} className="num">{a[p] || ''}</td>)}<td className="num"><b>{a.total}</b></td></tr>)}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="4">What Customers Said</h2>
          <p className="note">{r.csat.dist.slice().reverse().map((x: any) => `${x.score}★ ${x.n}`).join(' · ')}</p>
          <div className="tw"><table className="rp"><tbody>{r.csat.comments.length ? r.csat.comments.map((x: any) => <tr key={x.id}><td className="mono">{x.number}<small>{ddmmyyyy(x.at)}</small></td><td><span className={'pill ' + (x.csat <= 2 ? 'bad' : x.csat === 3 ? 'warn' : 'ok')}>{x.csat}★</span></td><td className="wr">{x.csat_comment || 'No comment'}<small>{x.subject}{x.agent ? ` · ${x.agent}` : ''}</small></td></tr>)
            : <tr><td className="empty">No ratings in these dates. Customers get a rating link when a ticket is resolved.</td></tr>}</tbody></table></div></div></div>
  </>;
}

// ---------- HDK-07: time on a ticket ----------
function TicketTime({ id, live, toast }: { id: string; live: boolean; toast: (m: string) => void }) {
  const { data: d, reload } = useLoad<any>(`/api/hd/tickets/${id}/time`);
  const [f, setF] = useState({ hours: '', note: '', billable: true, date: '' }); const [msg, setMsg] = useState('');
  const add = async () => { setMsg(''); try { await send('POST', `/api/hd/tickets/${id}/time`, { ...f, hours: Number(f.hours), date: f.date || undefined }); toast('Time logged'); setF({ hours: '', note: '', billable: true, date: '' }); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async (x: string) => { setMsg(''); try { await send('DELETE', `/api/hd/time/${x}`); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return null;
  const p = d.plan;
  return <div className="cd"><h2 data-sn="6">Time · {d.total} h{d.billable !== d.total ? ` (${d.billable} h billable)` : ''}</h2>
    {p && p.now && <p className="note">Support plan {p.name}: {p.now.used} of {p.now.allowance} {p.kind === 'hours' ? 'hours' : 'tickets'} used {PER[p.period]}{p.now.over > 0 ? `, ${p.now.over} above the allowance` : ''}.</p>}
    {!!d.entries.length && <div className="tw"><table className="rp"><tbody>{d.entries.map((e: any) => <tr key={e.id}><td>{ddmmyyyy(e.date)}<small>{e.person}</small></td><td className="num">{e.hours} h</td>
      <td className="wr">{e.note || ''}{!e.billable && <small>not billable</small>}</td><td>{e.invoice && !e.open ? <small>billed {e.invoice}</small> : <button className="btn" onClick={() => del(e.id)}>Remove</button>}</td></tr>)}</tbody></table></div>}
    {live && <div className="fg">
      <label className="fld"><span>Hours</span><input className="in num" inputMode="decimal" placeholder="0.5" value={f.hours} onChange={e => setF({ ...f, hours: e.target.value })} onKeyDown={e => e.key === 'Enter' && f.hours && add()} /></label>
      <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
      <label className="fld wide"><span>What was done</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} onKeyDown={e => e.key === 'Enter' && f.hours && add()} /></label>
      <label className="chkl"><input type="checkbox" checked={f.billable} onChange={e => setF({ ...f, billable: e.target.checked })} />Billable</label></div>}
    <Err msg={msg} />{live && <div className="foot"><span className="r"></span><button className="btn" disabled={!f.hours} onClick={add}>Log Time</button></div>}</div>;
}

// ---------- HPL1 (HDK-07) ----------
const PER: Record<string, string> = { month: 'this month', quarter: 'this quarter', year: 'this year', term: 'in the term' };
const PERIOD: Record<string, string> = { month: 'Each month', quarter: 'Each quarter', year: 'Each year', term: 'Whole term' };
function Plans({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hd/plans'); const { data: slas } = useLoad<any[]>('/api/hd/slas'); const cus = useCustomers();
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState('');
  const { data: det } = useLoad<any>(sel ? `/api/hd/plans/${sel}` : null);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const save = async () => { setMsg(''); try { const r = await send(f.id ? 'PUT' : 'POST', '/api/hd/plans' + (f.id ? '/' + f.id : ''), { ...f, quantity: Number(f.quantity), overage_rate: Number(f.overage_rate || 0) }); toast('Plan saved'); setF(null); setSel(r.id); reload(); } catch (e: any) { setMsg(e.message); } };
  const edit = (p: any) => { setMsg(''); setF({ id: p.id, name: p.name, customer_id: p.customer_id, kind: p.kind, quantity: String(p.quantity), period: p.period, from_date: p.from_date, to_date: p.to_date, sla_id: p.sla_id || '', overage_rate: String(p.overage_rate), status: p.status, note: p.note || '' }); };
  return <>
    <div className="ph"><div><h1>Support Plans</h1><p>What each customer is entitled to: hours of support or a number of tickets each month, quarter, year or for the whole term, an SLA of their own, and the rate for use above the allowance. New tickets from the customer join their plan.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ name: '', customer_id: '', kind: 'hours', quantity: '', period: 'month', from_date: today, to_date: '', sla_id: '', overage_rate: '', status: 'active', note: '' }); }}>New Plan</button></div></div>
    <Tabs t="HPL1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Plan</th><th>Customer</th><th>Allowance</th><th>Dates</th><th className="num">Used Now</th><th></th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" tabIndex={0} onClick={() => { setF(null); setSel(p.id); }} onKeyDown={e => e.key === 'Enter' && (setF(null), setSel(p.id))}><td>{p.name}{p.sla && <small>SLA {p.sla}</small>}</td><td>{p.customer}</td>
        <td>{p.quantity} {p.kind === 'hours' ? 'h' : 'tickets'}<small>{PERIOD[p.period]}</small></td><td>{ddmmyyyy(p.from_date)} to {ddmmyyyy(p.to_date)}</td>
        <td className="num">{p.now ? <>{p.now.used} / {p.now.allowance}{p.now.over > 0 && <small>{p.now.over} over</small>}</> : '–'}</td><td>{p.status === 'ended' ? <span className="pill mute">Ended</span> : <span className="pill ok">Active</span>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No support plans yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Support Plan'}</h2><div className="fg">
        <label className="fld"><span>Plan Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Customer</span><select className="in" value={f.customer_id} onChange={e => setF({ ...f, customer_id: e.target.value })}><option value="">Choose…</option>{cus.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Allowance Of</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="hours">Hours of support</option><option value="tickets">Tickets</option></select></label>
        <label className="fld"><span>{f.kind === 'hours' ? 'Hours' : 'Tickets'} Allowed</span><input className="in num" inputMode="decimal" value={f.quantity} onChange={e => setF({ ...f, quantity: e.target.value })} /></label>
        <label className="fld"><span>Period</span><select className="in" value={f.period} onChange={e => setF({ ...f, period: e.target.value })}>{Object.entries(PERIOD).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => setF({ ...f, from_date: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={f.to_date} onChange={e => setF({ ...f, to_date: e.target.value })} /></label>
        <label className="fld"><span>SLA</span><select className="in" value={f.sla_id} onChange={e => setF({ ...f, sla_id: e.target.value })}><option value="">The usual SLA</option>{(slas ?? []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld"><span>Rate Above Allowance (₹ per {f.kind === 'hours' ? 'hour' : 'ticket'})</span><input className="in num" inputMode="decimal" value={f.overage_rate} onChange={e => setF({ ...f, overage_rate: e.target.value })} /></label>
        {f.id && <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="active">Active</option><option value="ended">Ended</option></select></label>}
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Plan</button></div></div></div>}
      {!f && det && <div className="col view"><div className="cd"><h2 data-sn="2">{det.name} · {det.customer}</h2>
        <p className="note">{det.quantity} {det.kind === 'hours' ? 'hours' : 'tickets'} {PERIOD[det.period].toLowerCase()}, {ddmmyyyy(det.from_date)} to {ddmmyyyy(det.to_date)}{det.sla ? `, SLA ${det.sla}` : ''}{det.overage_rate ? `, ${amt(det.overage_rate)} per ${det.kind === 'hours' ? 'hour' : 'ticket'} above` : ''}.{det.note ? ' ' + det.note : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Period</th><th className="num">Used</th><th className="num">Over</th><th className="num">Billed</th><th className="num">To Bill</th></tr></thead>
          <tbody>{det.periods.length ? det.periods.slice().reverse().map((u: any) => <tr key={u.from}><td>{ddmmyyyy(u.from)} to {ddmmyyyy(u.to)}</td><td className="num">{u.used} / {u.allowance}</td><td className="num">{u.over || ''}</td><td className="num">{u.billed || ''}</td><td className="num">{u.due ? <b>{u.due}</b> : ''}</td></tr>)
            : <tr><td colSpan={5} className="empty">Not started yet.</td></tr>}</tbody></table></div>
        {!!det.tickets.length && <div className="tw"><table className="rp"><thead><tr><th>Ticket</th><th>Subject</th><th className="num">Hours</th></tr></thead><tbody>{det.tickets.slice(0, 20).map((t: any) => <tr key={t.id}><td className="mono">{t.number}<small>{ddmmyyyy(t.opened)}</small></td><td className="wr">{t.subject}</td><td className="num">{t.hours || ''}</td></tr>)}</tbody></table></div>}
        {!!det.bills.length && <p className="note">Bills: {det.bills.map((b: any) => `${b.invoice || '?'}${b.status === 'cancelled' ? ' (cancelled)' : ''} ${amt(b.amount)}`).join(' · ')}</p>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => edit(det)}>Change</button></div></div></div>}
    </div></>;
}

// ---------- HTB1 (HDK-07) ----------
function Billing({ go, toast }: Ctx) {
  const [upto, setUpto] = useState(''); const { data: d, reload } = useLoad<any>(`/api/hd/billing?upto=${upto}`); const { data: items } = useLoad<any[]>('/api/items');
  const [s, setS] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  useEffect(() => { if (d && !s) setS({ hour_rate: String(d.setting.hour_rate || ''), bill_item_id: d.setting.bill_item_id || '' }); }, [d]);
  const saveS = async () => { setMsg(''); try { await send('PUT', '/api/hd/billing/settings', { hour_rate: Number(s.hour_rate || 0), bill_item_id: s.bill_item_id || null }); toast('Saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  const bill = async (cid: string) => { setMsg(''); setBusy(cid); try { const r = await send('POST', '/api/hd/billing/invoice', { customer_id: cid, upto: d.upto }); toast(`Invoice ${r.number} made`); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  if (!d) return <p className="note">Loading…</p>;
  const services = (items ?? []).filter((i: any) => i.is_service);
  return <>
    <div className="ph"><div><h1>Time Billing</h1><p>Support to bill up to {ddmmyyyy(d.upto)}: use above each support plan's allowance, and billable time on tickets of customers without a plan at the hourly rate. Each bill is a sales invoice in the books.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Up to</span><DateInput className="in" value={upto || d.upto} onChange={e => setUpto(e.target.value)} /></label></div></div>
    <Tabs t="HTB1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">To Bill</h2>
      {d.customers.length ? d.customers.map((x: any) => <div key={x.customer_id} className="hd-bill"><div className="tw"><table className="rp"><thead><tr><th>{x.customer}</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
        <tbody>{x.lines.map((l: any, i: number) => <tr key={i}><td className="wr">{l.description}</td><td className="num">{l.qty}</td><td className="num">{l.rate ? amt(l.rate) : <small>no rate</small>}</td><td className="num">{amt(l.amount)}</td></tr>)}
          <tr><td colSpan={3}><b>Total before GST</b></td><td className="num"><b>{amt(x.total)}</b></td></tr></tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn p" disabled={!x.total || busy === x.customer_id} onClick={() => bill(x.customer_id)}>Make Invoice</button></div></div>)
        : <p className="empty">Nothing to bill up to this date.</p>}
      {d.no_customer_entries > 0 && <p className="note">{d.no_customer_entries} time entr{d.no_customer_entries === 1 ? 'y is' : 'ies are'} on tickets with no customer: set the customer on the ticket to bill it.</p>}
      <Err msg={msg} /></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Billing Settings</h2>{s && <div className="fg">
        <label className="fld"><span>Hourly Rate (customers without a plan)</span><input className="in num" inputMode="decimal" value={s.hour_rate} onChange={e => setS({ ...s, hour_rate: e.target.value })} /></label>
        <label className="fld"><span>Service Item on Bills</span><select className="in" value={s.bill_item_id} onChange={e => setS({ ...s, bill_item_id: e.target.value })}><option value="">Choose…</option>{services.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label></div>}
        <p className="note">The item gives the SAC code and GST rate. Plans set their own rate above the allowance.</p>
        <div className="foot"><button className="btn" onClick={() => go('HPL1')}>Support Plans</button><span className="r"></span><button className="btn p" onClick={saveS}>Save</button></div></div></div></div>
  </>;
}

// ---------- HKB1 ----------
function Kb({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const { data: list, reload } = useLoad<any[]>(`/api/hd/kb/articles${q ? '?q=' + encodeURIComponent(q) : ''}`); const { data: cats, reload: reloadCats } = useLoad<any[]>('/api/hd/kb/categories');
  const [f, setF] = useState<any>(null); const [cat, setCat] = useState(''); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hd/kb/articles' + (f.id ? '/' + f.id : ''), f); toast('Article saved'); setF(null); reload(); reloadCats(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', '/api/hd/kb/articles/' + f.id); toast('Article removed'); setF(null); reload(); reloadCats(); } catch (e: any) { setMsg(e.message); } };
  const addCat = async () => { setMsg(''); try { await send('POST', '/api/hd/kb/categories', { name: cat, sort: cats?.length ?? 0 }); setCat(''); reloadCats(); } catch (e: any) { setMsg(e.message); } };
  const ST: Record<string, [string, string]> = { draft: ['Draft', 'mute'], published: ['Published', 'ok'] };
  return <>
    <div className="ph"><div><h1>Knowledge Base</h1><p>Answers to common questions. Published public articles show on the help centre; internal ones are for staff only. Articles that fit a ticket's words are suggested on the ticket.</p></div>
      <div className="tools rp-bar"><input className="in" placeholder="Search articles" value={q} onChange={e => setQ(e.target.value)} aria-label="Search articles" />
        <button className="btn p" onClick={() => { setMsg(''); setF({ title: '', body: '', category_id: '', status: 'draft', visibility: 'public', tags: '' }); }}>New Article</button></div></div>
    <Tabs t="HKB1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Article</th><th>Category</th><th>Status</th><th className="num">Views</th><th className="num">Helpful</th><th>Updated</th></tr></thead>
      <tbody>{list?.length ? list.map(a => <tr key={a.id} className="click" onClick={() => { setMsg(''); setF({ ...a, category_id: a.category_id || '', tags: (a.tags || []).join(', ') }); }}><td><b>{a.title}</b>{a.visibility === 'internal' && <small>internal only</small>}</td><td>{a.category || ''}</td>
        <td><Pill m={ST} s={a.status} /></td><td className="num">{a.views}</td><td className="num">{a.helpful + a.not_helpful ? `${Math.round(a.helpful / (a.helpful + a.not_helpful) * 100)}%` : ''}</td><td>{ddmmyyyy(a.updated)}<small>{a.updated_by || ''}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No articles yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Categories</h2><div className="tw"><table className="rp"><tbody>{(cats ?? []).map(k => <tr key={k.id}><td>{k.name}</td><td className="num">{k.articles} article{k.articles === 1 ? '' : 's'}</td></tr>)}
        <tr><td><input className="in" placeholder="New category" value={cat} onChange={e => setCat(e.target.value)} aria-label="New category" /></td><td><button className="btn" disabled={!cat} onClick={addCat}>Add</button></td></tr></tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.title : 'New Article'}</h2><div className="fg">
        <label className="fld wide"><span>Title</span><input className="in" autoFocus value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Category</span><select className="in" value={f.category_id} onChange={e => setF({ ...f, category_id: e.target.value })}><option value="">None</option>{(cats ?? []).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
        <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
        <label className="fld"><span>Who Sees It</span><select className="in" value={f.visibility} onChange={e => setF({ ...f, visibility: e.target.value })}><option value="public">Customers and staff</option><option value="internal">Staff only</option></select></label>
        <label className="fld"><span>Tags</span><input className="in" value={f.tags} onChange={e => setF({ ...f, tags: e.target.value })} /></label>
        <label className="fld wide"><span>Article</span><textarea className="in" rows={12} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label></div>
        <Err msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Article</button></div></div></div>}
    </div></>;
}

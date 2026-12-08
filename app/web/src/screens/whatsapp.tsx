// WhatsApp menu (WA-xx). Inbox: WAI1 Team Inbox (WA-05/06), WAB1 Send and Broadcast (WA-04). Commerce: WAO1 Chat Orders,
// WAP1 Payment Links, WAK1 Catalogue (WA-07). Audience: WAC1 Opt-ins and Contacts (WA-03), WAT1 WhatsApp Templates (WA-02).
// Automation: WAU1 Auto-replies and Bot (WA-09). Reports: WAD1 Dashboard (WA-10), WAM1 Message Log, WAX1 Costs (WA-08).
// Setup: WAS1 WhatsApp Setup (WA-01). Public page: payment link at #/pay/<token> (WPY1).
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useLoad, send, ddmmyyyy, Field } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, [string, string]> = { WAI1: ['Team Inbox', 'Inbox'], WAB1: ['Send and Broadcast', 'Inbox'], WAO1: ['Chat Orders', 'Commerce'], WAP1: ['Payment Links', 'Commerce'], WAK1: ['Catalogue', 'Commerce'],
  WAC1: ['Opt-ins and Contacts', 'Audience'], WAT1: ['WhatsApp Templates', 'Audience'], WAU1: ['Auto-replies and Bot', 'Automation'], WAD1: ['WhatsApp Dashboard', 'Reports'], WAM1: ['WhatsApp Message Log', 'Reports'],
  WAX1: ['WhatsApp Costs', 'Reports'], WAS1: ['WhatsApp Setup', 'Setup'] };
const GROUP_TABS: Record<string, string[]> = { Inbox: ['WAI1', 'WAB1'], Commerce: ['WAO1', 'WAP1', 'WAK1'], Audience: ['WAC1', 'WAT1'], Automation: ['WAU1'], Reports: ['WAD1', 'WAM1', 'WAX1'], Setup: ['WAS1'] };
const ST: Record<string, [string, string]> = { received: ['Received', 'mute'], queued: ['Queued', 'mute'], sent: ['Sent', 'ok'], delivered: ['Delivered', 'ok'], read: ['Read', 'ok'], failed: ['Failed', 'bad'], skipped: ['Held', 'warn'] };
const TPL: Record<string, [string, string]> = { draft: ['Draft', 'mute'], submitted: ['With Meta', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], paused: ['Paused', 'bad'] };
const CONSENT: Record<string, [string, string]> = { yes: ['Opted in', 'ok'], no: ['Opted out', 'bad'], unknown: ['Not asked', 'mute'] };
const ORD: Record<string, [string, string]> = { new: ['New', 'warn'], converted: ['Sales order made', 'ok'], cancelled: ['Cancelled', 'bad'] };
const PAY: Record<string, [string, string]> = { open: ['Waiting', 'mute'], reported: ['Customer says paid', 'warn'], paid: ['Receipt posted', 'ok'], cancelled: ['Cancelled', 'bad'] };
const CAT: Record<string, string> = { marketing: 'Marketing', utility: 'Utility', authentication: 'Authentication', service: 'Service (reply in 24 h)' };
const ACTIONS: Record<string, string> = { reply: 'Reply with this text', menu: 'Show the menu buttons', balance: 'Tell the balance (from the books)', statement: 'Send the statement (last entries)', last_invoice: 'Send the last invoices', order_status: 'Tell open orders', catalogue: 'Send the price list', ticket: 'Open a helpdesk ticket', lead: 'Add a CRM lead', human: 'Hand over to a person' };
const DAYN: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const rs = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs4 = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ m, s }: { m: Record<string, [string, string]>; s: string }) => { const [n, k] = m[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, tools }: { title: string; text: string; tools?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div>{tools ? <div className="tools rp-bar">{tools}</div> : null}</div>;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => { const g = TABS[t][1]; const tabs = GROUP_TABS[g]; if (tabs.length < 2) return null;
  return <div className="cd"><div className="tabs">{tabs.map((k, n) => <button key={k} data-sn={'T' + (n + 1)} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{TABS[k][0]}</button>)}</div></div>; };
const rowKeys = (open: () => void) => ({ tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') open(); } });
/** Fields for a template's {{placeholders}}. */
const Values = ({ names, v, set }: { names: string[]; v: Record<string, string>; set: (x: Record<string, string>) => void }) => <>{names.filter(n => !['company'].includes(n)).map(n =>
  <Field key={n} label={'{{' + n + '}}'}><input className="in" value={v[n] ?? ''} onChange={e => set({ ...v, [n]: e.target.value })} /></Field>)}</>;

export function WhatsAppScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'WAI1'; const [name, grp] = TABS[t];
  return <div>
    <div className="path">WhatsApp › {grp} › <b>{name}</b></div>
    {t === 'WAI1' && <WaInbox {...c} />}{t === 'WAB1' && <WaSend {...c} />}{t === 'WAO1' && <WaOrders {...c} />}{t === 'WAP1' && <WaPayLinks {...c} />}{t === 'WAK1' && <WaCatalogue {...c} />}
    {t === 'WAC1' && <WaContacts {...c} />}{t === 'WAT1' && <WaTemplates {...c} />}{t === 'WAU1' && <WaRules {...c} />}{t === 'WAD1' && <WaDashboard {...c} />}{t === 'WAM1' && <WaLog {...c} />}
    {t === 'WAX1' && <WaCosts {...c} />}{t === 'WAS1' && <WaSetup {...c} />}
  </div>;
}

// ---------- WAI1 Team Inbox ----------
function WaInbox({ go, toast }: Ctx) {
  const [view, setView] = useState('open'); const [q, setQ] = useState(''); const [label, setLabel] = useState('');
  const url = `/api/wa/conversations?status=${view === 'resolved' ? 'resolved' : view === 'all' ? 'all' : 'open'}${view === 'mine' ? '&mine=1' : ''}${view === 'unassigned' ? '&unassigned=1' : ''}&q=${encodeURIComponent(q)}&label=${encodeURIComponent(label)}`;
  const { data, reload } = useLoad<any>(url); const [sel, setSel] = useState<string | null>(null); const [starting, setStarting] = useState(false);
  const rows = data?.rows ?? []; const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(reload, 20000); return () => clearInterval(t); }, [reload]);   // new messages every 20 s
  const move = (e: React.KeyboardEvent) => { if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !rows.length) return; e.preventDefault();
    const i = rows.findIndex((r: any) => r.id === sel); const n = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; setSel(n.id);
    (listRef.current?.querySelector(`[data-id="${n.id}"]`) as HTMLElement | null)?.focus(); };
  return <>
    <Head title="Team Inbox" text="Every WhatsApp chat with customers, staff and new enquiries in one place. Inside 24 hours of the customer's last message you can write freely (service replies, 1,000 free a month per number); after that WhatsApp allows only approved templates. ↑ ↓ move between chats, Ctrl+Enter sends."
      tools={<><input className="in" placeholder="Find name, mobile, customer" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="label" value={label} onChange={e => setLabel(e.target.value)}><option value="">All labels</option>{data?.labels?.map((l: any) => <option key={l.l} value={l.l}>{l.l} ({l.n})</option>)}</select>
        <button className="btn p" onClick={() => { setSel(null); setStarting(true); }}>New Chat</button></>} />
    <Tabs t="WAI1" go={go} />
    {data && <div className="cd"><div className="tabs">{[['open', `Open (${data.counts.open})`], ['mine', `Mine (${data.counts.mine})`], ['unassigned', `Unassigned (${data.counts.unassigned})`], ['resolved', 'Resolved'], ['all', 'All']].map(([k, n], i) =>
      <button key={k} data-sn={'T' + (i + 3)} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{n}</button>)}</div></div>}
    <div className="ent">
      <div className="col view"><div className="cd"><h2 data-sn="1">Chats{data?.counts.unread ? ` · ${data.counts.unread} unread` : ''}</h2>
        <div className="tw" ref={listRef} onKeyDown={move}><table className="rp"><tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} data-id={r.id} className={'click' + (sel === r.id ? ' on' : '')} {...rowKeys(() => setSel(r.id))} onClick={() => { setStarting(false); setSel(r.id); }}>
          <td><b>{r.name || r.phone_show}</b>{r.unread ? <span className="pill warn">{r.unread}</span> : null}{r.customer && r.customer !== r.name ? <small>{r.customer}</small> : null}<small>{r.last_text}</small></td>
          <td className="num"><small>{r.at.slice(5).replace(' ', ' · ')}</small>{r.window ? <span className="pill ok" title="Customer wrote in the last 24 hours">24 h</span> : null}<small>{r.assigned ?? ''}</small>{r.labels.map((l: string) => <span key={l} className="pill mute">{l}</span>)}</td></tr>)
          : <tr><td className="empty">{data ? 'No chats here. When customers write to your WhatsApp number they appear here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {starting && <WaNewChat close={() => setStarting(false)} done={(id: string) => { setStarting(false); reload(); setSel(id); }} toast={toast} />}
      {sel && !starting && <WaChat id={sel} key={sel} toast={toast} changed={reload} />}
    </div></>;
}
function WaNewChat({ close, done, toast }: { close: () => void; done: (id: string) => void; toast: (t: string) => void }) {
  const { data: tpls } = useLoad<any>('/api/wa/templates'); const [f, setF] = useState<any>({ phone: '', name: '', template_id: '', values: {} }); const [msg, setMsg] = useState('');
  const t = tpls?.rows?.find((x: any) => x.id === f.template_id);
  const go = async () => { setMsg(''); try { const r = await send('POST', '/api/wa/conversations', f); toast(r.status === 'sent' ? (r.test_mode ? 'Sent (test mode: logged only)' : 'Sent') : `Not sent: ${r.error}`); done(r.conversation_id); } catch (e: any) { setMsg(e.message); } };
  return <div className="col view"><div className="cd"><h2 data-sn="2">Start a Chat</h2>
    <p className="note">WhatsApp lets a business start a chat only with an approved template. Once they reply you can write freely for 24 hours.</p>
    <div className="fg"><Field label="Mobile"><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} autoFocus /></Field>
      <Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Template" wide><select className="in" value={f.template_id} onChange={e => setF({ ...f, template_id: e.target.value, values: {} })}><option value="">Choose…</option>{tpls?.rows?.map((x: any) => <option key={x.id} value={x.id}>{x.name} ({TPL[x.wa_status]?.[0]})</option>)}</select></Field>
      {t && <Values names={t.placeholders.filter((n: string) => n !== 'name')} v={f.values} set={v => setF({ ...f, values: v })} />}</div>
    {t && <p className="note mono">{t.body}</p>}
    <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={close}>Close</button><button className="btn p" onClick={go}>Send</button></div></div></div>;
}
function WaChat({ id, toast, changed }: { id: string; toast: (t: string) => void; changed: () => void }) {
  const { data: k, reload } = useLoad<any>(`/api/wa/conversations/${id}`); const { data: tpls } = useLoad<any>('/api/wa/templates'); const { data: qr } = useLoad<any[]>('/api/wa/quick-replies');
  const { data: people } = useLoad<any>('/api/wa/people');
  const [text, setText] = useState(''); const [tpl, setTpl] = useState(''); const [vals, setVals] = useState<Record<string, string>>({}); const [note, setNote] = useState(false); const [msg, setMsg] = useState('');
  const [labels, setLabels] = useState(''); const [pay, setPay] = useState<any>(null); const thr = useRef<HTMLDivElement>(null);
  useEffect(() => { if (k) setLabels(k.labels.join(', ')); thr.current?.scrollTo(0, 1e6); }, [k]);
  useEffect(() => { const t = setInterval(reload, 15000); return () => clearInterval(t); }, [reload]);
  const again = () => { reload(); changed(); };
  const t = tpls?.rows?.find((x: any) => x.id === tpl);
  const sendIt = async () => { setMsg(''); try {
    if (note) { await send('POST', `/api/wa/conversations/${id}/note`, { text }); setText(''); setNote(false); again(); return; }
    const r = await send('POST', `/api/wa/conversations/${id}/reply`, k.window && !tpl ? { text } : { template_id: tpl, values: vals });
    if (r.status !== 'sent') setMsg(`Not sent: ${r.error}`); else { setText(''); setTpl(''); setVals({}); } again(); } catch (e: any) { setMsg(e.message); } };
  const keys = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendIt(); return; }
    if (e.key === 'Tab' && text.startsWith('/')) { const hit = qr?.find(x => '/' + x.shortcut === text.trim().toLowerCase()); if (hit) { e.preventDefault(); setText(hit.text); } }
  };
  const put = async (b: any, ok: string) => { try { await send('PUT', `/api/wa/conversations/${id}`, { ...b }); toast(ok); again(); } catch (e: any) { toast(e.message); } };
  const act = async (what: 'ticket' | 'lead') => { try { const r = await send('POST', `/api/wa/conversations/${id}/${what}`, {}); toast(what === 'ticket' ? `Ticket ${r.number} opened` : 'Lead added in CRM'); again(); } catch (e: any) { toast(e.message); } };
  const payGo = async () => { try { const r = await send('POST', '/api/wa/pay-links', { conversation_id: id, amount: pay.amount, note: pay.note, bill_name: pay.bill_name }); toast(r.sent?.status === 'sent' ? 'Payment link sent' : 'Link made: ' + r.url); setPay(null); again(); } catch (e: any) { toast(e.message); } };
  if (!k) return <div className="col view"><div className="cd"><p className="note">Loading…</p></div></div>;
  const cls = (m: any) => m.dir === 'in' ? 'customer' : m.dir === 'note' ? (m.kind === 'system' ? 'system' : 'note') : 'reply';
  return <>
    <div className="col view"><div className="cd"><h2 data-sn="3">{k.name || k.phone_show}</h2>
      <p className="note"><span className="mono">{k.phone_show}</span> · {k.window ? <span className="pill ok">Free reply for {k.window_hours} more hours</span> : <span className="pill warn">Template only (no message from them in 24 hours)</span>}
        {k.contact ? <> · <Pill m={CONSENT} s={k.contact.consent_whatsapp} /></> : null}</p>
      <div className="hd-thr" ref={thr}>{k.messages.length ? k.messages.map((m: any) => <div key={m.id} className={'hd-m ' + cls(m)}>
        <small><b>{m.dir === 'in' ? (k.name || 'Customer') : m.dir === 'note' ? (m.kind === 'system' ? 'Numera' : 'Note · ' + (m.by ?? '')) : m.by_bot ? 'Bot' : m.by ?? 'Numera'}</b> · {m.at.slice(5)}{m.template ? ' · template ' + m.template : ''}{m.dir === 'out' ? <> · <Pill m={ST} s={m.status} /></> : null}</small>
        {m.body || `[${m.kind}]`}{m.media?.buttons ? <small>{m.media.buttons.map((b: any) => '[' + b.title + ']').join(' ')}</small> : null}{m.error ? <small>{m.error}</small> : null}</div>)
        : <p className="note">No messages yet.</p>}</div>
      <div className="fg">
        {(k.window && !tpl) || note ? <Field label={note ? 'Internal note (the customer does not see it)' : 'Reply (type /shortcut then Tab for a quick reply)'} wide><textarea className="in" rows={3} value={text} onChange={e => setText(e.target.value)} onKeyDown={keys} autoFocus /></Field> : null}
        {!note && <Field label={k.window ? 'Or send a template' : 'Template'} wide><select className="in" value={tpl} onChange={e => { setTpl(e.target.value); setVals({}); }}><option value="">{k.window ? 'No template: free text' : 'Choose an approved template…'}</option>
          {tpls?.rows?.map((x: any) => <option key={x.id} value={x.id}>{x.name} · {CAT[x.wa_category]} · {TPL[x.wa_status]?.[0]}</option>)}</select></Field>}
        {t && !note && <Values names={t.placeholders.filter((n: string) => n !== 'name')} v={vals} set={setVals} />}</div>
      {t && !note && <p className="note mono">{t.body}</p>}
      <Err msg={msg} />
      <div className="foot"><label className="fld chkl"><input type="checkbox" checked={note} onChange={e => setNote(e.target.checked)} /> Note</label><span className="r"></span>
        <button className="btn p" onClick={sendIt} disabled={note ? !text.trim() : k.window && !tpl ? !text.trim() : !tpl}>{note ? 'Add Note' : 'Send'}</button></div></div></div>
    <div className="col view"><div className="cd"><h2 data-sn="4">Who and Actions</h2>
      <div className="fg">
        <Field label="Assigned To"><select className="in" value={k.assigned_to ?? ''} onChange={e => put({ assigned_to: e.target.value || null }, 'Assigned')}><option value="">Nobody</option>{people?.users?.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <Field label="Customer in Books"><select className="in" value={k.ledger_id ?? ''} onChange={e => put({ ledger_id: e.target.value || null }, 'Customer linked')}><option value="">Not linked</option>
          {k.customer && !people?.customers?.some((x: any) => x.id === k.ledger_id) ? <option value={k.ledger_id}>{k.customer.name}</option> : null}{people?.customers?.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Labels" hint="Comma separated, Enter to save"><input className="in" value={labels} onChange={e => setLabels(e.target.value)} onKeyDown={e => e.key === 'Enter' && put({ labels: labels.split(',') }, 'Labels saved')} /></Field></div>
      <div className="foot">{k.status === 'open' ? <button className="btn" onClick={() => put({ status: 'resolved' }, 'Resolved')}>Resolve</button> : <button className="btn" onClick={() => put({ status: 'open' }, 'Opened again')}>Open Again</button>}
        {k.helpdesk_on && !k.ticket && <button className="btn" onClick={() => act('ticket')}>Make Ticket</button>}{k.crm_on && !k.lead && !k.customer && <button className="btn" onClick={() => act('lead')}>Make Lead</button>}
        <button className="btn" onClick={() => setPay({ amount: k.customer?.balance > 0 ? k.customer.balance : '', note: '', bill_name: '' })}>Payment Link</button></div>
      {pay && <div className="fg"><Field label="Amount ₹"><input className="in" type="number" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} autoFocus /></Field>
        <Field label="For"><input className="in" value={pay.note} placeholder="Order, bill or balance" onChange={e => setPay({ ...pay, note: e.target.value })} /></Field>
        {k.customer?.invoices?.length ? <Field label="Against Bill"><select className="in" value={pay.bill_name} onChange={e => { const b = k.customer.invoices.find((x: any) => x.number === e.target.value); setPay({ ...pay, bill_name: e.target.value, amount: b?.due || pay.amount }); }}><option value="">On account</option>{k.customer.invoices.filter((x: any) => x.due > 0).map((x: any) => <option key={x.id} value={x.number}>{x.number} ({rs(x.due)} due)</option>)}</select></Field> : null}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPay(null)}>Close</button><button className="btn p" onClick={payGo}>Send Link</button></div></div>}
      {k.ticket && <p className="note">Helpdesk ticket <b>{k.ticket.number}</b> ({k.ticket.status}): {k.ticket.subject}. Replies on the ticket go back here on WhatsApp.</p>}
      {k.lead && <p className="note">CRM lead: {k.lead.name} ({k.lead.stage})</p>}
      {k.employee && <p className="note">Employee {k.employee.code} {k.employee.name}{k.employee.department ? ', ' + k.employee.department : ''}</p>}
      {k.customer && <><h2 data-sn="5">{k.customer.name}</h2><section className="kp"><div><small>Balance</small><b>{k.customer.balance >= 0 ? rs(k.customer.balance) + ' Dr' : rs(-k.customer.balance) + ' Cr'}</b></div><div><small>Open Orders</small><b>{k.customer.orders.length}</b></div></section>
        <div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Date</th><th className="num">Amount</th><th className="num">Due</th></tr></thead><tbody>{k.customer.invoices.map((x: any) => <tr key={x.id}><td>{x.number}</td><td>{ddmmyyyy(x.date)}</td><td className="num">{rs(x.total)}</td><td className="num">{x.due ? rs(x.due) : 'Paid'}</td></tr>)}</tbody></table></div></>}
      {k.orders.length || k.pays.length ? <p className="note">{k.orders.map((o: any) => `${o.number} ${rs(o.total)} (${ORD[o.status][0]})`).concat(k.pays.map((p: any) => `Link ${rs(p.amount)} (${PAY[p.status][0]})`)).join(' · ')}</p> : null}
    </div></div></>;
}

// ---------- WAB1 Send and Broadcast ----------
function WaSend({ go, toast }: Ctx) {
  const { data: tpls } = useLoad<any>('/api/wa/templates'); const { data: lists } = useLoad<any[]>('/api/wa/lists');
  const [f, setF] = useState<any>({ to: '', name: '', template_id: '', values: {} }); const [b, setB] = useState<any>({ template_id: '', list_id: 'all' }); const [m, setM] = useState({ month: new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 7) });
  const [msg, setMsg] = useState(''); const [res, setRes] = useState<any>(null);
  const t = tpls?.rows?.find((x: any) => x.id === f.template_id);
  const one = async () => { setMsg(''); try { const r = await send('POST', '/api/wa/send', f); toast(r.status === 'sent' ? (r.test_mode ? 'Sent (test mode: logged only)' : `Sent, ${rs4(r.cost)}`) : `Not sent: ${r.error}`); } catch (e: any) { setMsg(e.message); } };
  const cast = async (confirm?: number) => { setMsg(''); try { const r = await send('POST', '/api/wa/broadcast', { ...b, confirm }); if (r.confirm_needed) { if (window.confirm(`Send to ${r.confirm_needed} people who opted in?`)) cast(r.confirm_needed); return; } setRes(r); toast(`${r.sent} sent, ${r.skipped} held, ${r.failed} failed`); } catch (e: any) { setMsg(e.message); } };
  const slips = async () => { setMsg(''); try { const r = await send('POST', '/api/wa/send/payslips', m); toast(`${r.sent} payslips sent, ${r.no_mobile} without mobile, ${r.failed} failed`); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Send and Broadcast" text="Invoices, receipts, reminders, approvals and payslips are sent from their own screens with the WhatsApp button; this screen sends any approved template to one number, payslips for a month, and offers to everyone who opted in. Bigger campaigns with schedules and approvals are in Marketing." />
    <Tabs t="WAB1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Send to One Number</h2><div className="fg">
      <Field label="Mobile"><input className="in" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} autoFocus /></Field>
      <Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Template" wide><select className="in" value={f.template_id} onChange={e => setF({ ...f, template_id: e.target.value, values: {} })}><option value="">Choose…</option>{tpls?.rows?.map((x: any) => <option key={x.id} value={x.id}>{x.name} · {CAT[x.wa_category]} · {TPL[x.wa_status]?.[0]}</option>)}</select></Field>
      {t && <Values names={t.placeholders.filter((n: string) => n !== 'name')} v={f.values} set={v => setF({ ...f, values: v })} />}</div>
      {t && <p className="note mono">{t.body}</p>}<div className="foot"><span className="r"></span><button className="btn p" onClick={one} disabled={!f.template_id || !f.to}>Send</button></div></div>
      <div className="cd"><h2 data-sn="3">Payslips for a Month</h2><div className="fg"><Field label="Month"><input className="in" type="month" value={m.month} onChange={e => setM({ month: e.target.value })} /></Field></div>
        <p className="note">Each employee with a mobile gets the Payslip template with the month and net pay. Uses the payroll posted for that month.</p>
        <div className="foot"><span className="r"></span><button className="btn" onClick={slips}>Send Payslips</button></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Broadcast to Opted-in People</h2><div className="fg">
        <Field label="Template" wide><select className="in" value={b.template_id} onChange={e => setB({ ...b, template_id: e.target.value })}><option value="">Choose…</option>{tpls?.rows?.filter((x: any) => x.wa_status === 'approved' || x.wa_status === 'submitted').map((x: any) => <option key={x.id} value={x.id}>{x.name} · {CAT[x.wa_category]}</option>)}</select></Field>
        <Field label="Who" wide><select className="in" value={b.list_id} onChange={e => setB({ ...b, list_id: e.target.value })}><option value="all">Everyone who opted in to WhatsApp</option>{lists?.map(l => <option key={l.id} value={l.id}>{l.name} ({l.n} opted in)</option>)}</select></Field></div>
        <p className="note">Only people who agreed to WhatsApp messages get it; opted-out numbers and the do-not-contact list are skipped. Up to 1,000 at a time; offers stop when the monthly spend limit is reached.</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => cast()} disabled={!b.template_id}>Broadcast</button></div>
        {res && <section className="kp"><div><small>Sent</small><b>{res.sent}</b></div><div><small>Held</small><b>{res.skipped}</b></div><div><small>Failed</small><b>{res.failed}</b></div><div><small>Cost</small><b>{rs4(res.cost)}</b></div></section>}</div></div></div></>;
}

// ---------- WAO1 Chat Orders ----------
function WaOrders({ go, toast }: Ctx) {
  const [st, setSt] = useState('new'); const { data, reload } = useLoad<any[]>(`/api/wa/orders?status=${st}`); const { data: people } = useLoad<any>('/api/wa/people');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState('');
  const open = (o: any) => { setMsg(''); setSel(o); setF({ ledger_id: o.ledger_id ?? '', date: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), reason: '' }); };
  const convert = async () => { setMsg(''); try { const r = await send('POST', `/api/wa/orders/${sel.id}/convert`, f); toast(`Sales order ${r.number} made${r.told?.status === 'sent' ? ' and the customer told' : ''}`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const cancel = async () => { setMsg(''); try { await send('POST', `/api/wa/orders/${sel.id}/cancel`, { reason: f.reason }); toast('Cancelled and the customer told'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Chat Orders" text="Orders customers send on WhatsApp (ORDER code qty, or the WhatsApp cart). Check them and make the sales order with one key: prices, GST, credit limits and approvals of the Sales Order screen all apply. The customer is told on WhatsApp."
      tools={<select className="in" aria-label="status" value={st} onChange={e => setSt(e.target.value)}><option value="new">New</option><option value="converted">Sales order made</option><option value="cancelled">Cancelled</option><option value="">All</option></select>} />
    <Tabs t="WAO1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>From</th><th>Items</th><th className="num">Amount</th><th>State</th></tr></thead>
      <tbody>{data?.length ? data.map(o => <tr key={o.id} className="click" {...rowKeys(() => open(o))} onClick={() => open(o)}><td>{o.number}<small>{o.at}</small></td><td>{o.customer ?? o.name ?? ''}<small className="mono">+{o.phone}</small></td>
        <td className="wr">{o.lines.map((l: any) => `${l.code} × ${l.qty}`).join(', ')}</td><td className="num">{rs(o.total)}</td><td><Pill m={ORD} s={o.status} />{o.sales_order ? <small>{o.sales_order}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No orders here. Add items to the Catalogue (WAK1) so customers can order by code.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">Order {sel.number}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead><tbody>{sel.lines.map((l: any, i: number) => <tr key={i}><td>{l.code} {l.name}</td><td className="num">{l.qty}</td><td className="num">{rs(l.rate)}</td><td className="num">{rs(l.amount)}</td></tr>)}
          <tr><td colSpan={3}><b>Total before tax</b></td><td className="num"><b>{rs(sel.total)}</b></td></tr></tbody></table></div>
        {sel.status === 'new' && <><div className="fg"><Field label="Customer"><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })} autoFocus><option value="">Choose…</option>
          {sel.ledger_id && !people?.customers?.some((x: any) => x.id === sel.ledger_id) ? <option value={sel.ledger_id}>{sel.customer}</option> : null}{people?.customers?.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Order Date"><input className="in" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Reason (to cancel)" wide><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></Field></div>
          <Err msg={msg} /><div className="foot"><button className="btn" onClick={cancel} disabled={!f.reason}>Cancel Order</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={convert} disabled={!f.ledger_id}>Make Sales Order</button></div></>}
        {sel.status !== 'new' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div>}</div></div>}</div></>;
}

// ---------- WAP1 Payment Links ----------
function WaPayLinks({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/wa/pay-links'); const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState('');
  const open = (p: any) => { setMsg(''); setSel(p); setF({ bank_ledger_id: data?.banks?.[0]?.id ?? '', date: p.paid_on ?? new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), utr: p.utr ?? '' }); };
  const post = async () => { setMsg(''); try { const r = await send('POST', `/api/wa/pay-links/${sel.id}/post`, f); toast(`Receipt ${r.number} posted`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const check = async () => { try { const r = await send('POST', `/api/wa/pay-links/${sel.id}/check`); toast(r.message); reload(); } catch (e: any) { toast(e.message); } };
  const cancel = async () => { try { await send('POST', `/api/wa/pay-links/${sel.id}/cancel`); toast('Cancelled'); setSel(null); reload(); } catch (e: any) { toast(e.message); } };
  const rows = data?.rows ?? [];
  return <>
    <Head title="Payment Links" text="Links sent in chats (Payment Link in the inbox). UPI links use the company UPI ID and cost nothing; Razorpay links use your own Razorpay account. When the customer has paid, post the receipt here: it goes into the books against the bill and the customer gets a thank-you on WhatsApp."
      tools={<button className="btn" onClick={() => csv('WhatsApp Payment Links', [['Date', 'Customer', 'For', 'Amount', 'Kind', 'State', 'UTR', 'Receipt'], ...rows.map((p: any) => [p.at, p.customer ?? p.name ?? '', p.note, p.amount, p.kind, PAY[p.status][0], p.utr ?? '', p.receipt ?? ''])])} disabled={!rows.length}>Export</button>} />
    <Tabs t="WAP1" go={go} />
    {data && <section className="kp"><div><small>To Post</small><b>{rows.filter((r: any) => r.status === 'reported').length}</b></div><div><small>Waiting</small><b>{rows.filter((r: any) => r.status === 'open').length}</b></div><div><small>Collected</small><b>{rs(rows.filter((r: any) => r.status === 'paid').reduce((a: number, r: any) => a + r.amount, 0))}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Sent</th><th>Customer</th><th>For</th><th className="num">Amount</th><th>State</th></tr></thead>
      <tbody>{rows.length ? rows.map((p: any) => <tr key={p.id} className="click" {...rowKeys(() => open(p))} onClick={() => open(p)}><td>{p.at}</td><td>{p.customer ?? p.name ?? ''}</td><td>{p.note}{p.bill_name ? <small>Bill {p.bill_name}</small> : null}</td><td className="num">{rs(p.amount)}</td>
        <td><Pill m={PAY} s={p.status} />{p.utr ? <small className="mono">{p.utr}</small> : null}{p.receipt ? <small>{p.receipt}</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No payment links yet. Send one from a chat in the Team Inbox.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{rs(sel.amount)} · {sel.note}</h2>
        <p className="note">{sel.customer ?? sel.name ?? ''} · {sel.kind === 'upi' ? 'UPI link' : 'Razorpay'} · valid till {ddmmyyyy(sel.expires_on)}</p>
        {['open', 'reported'].includes(sel.status) ? <><div className="fg">
          <Field label="Money Came Into"><select className="in" value={f.bank_ledger_id} onChange={e => setF({ ...f, bank_ledger_id: e.target.value })} autoFocus>{data.banks.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Date"><input className="in" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="UTR / Reference"><input className="in" value={f.utr} onChange={e => setF({ ...f, utr: e.target.value })} /></Field></div>
          <Err msg={msg} /><div className="foot"><button className="btn" onClick={cancel}>Cancel Link</button>{sel.kind === 'razorpay' && <button className="btn" onClick={check}>Check Razorpay</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={post} disabled={!f.bank_ledger_id}>Post Receipt</button></div></>
          : <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button></div>}</div></div>}</div></>;
}

// ---------- WAK1 Catalogue ----------
function WaCatalogue({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/wa/catalogue'); const [q, setQ] = useState(''); const { data: items } = useLoad<any[]>(`/api/wa/items?q=${encodeURIComponent(q)}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('POST', '/api/wa/catalogue', f); toast('Saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', `/api/wa/catalogue/${id}`); toast('Removed'); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Catalogue" text="Items customers can see (PRICE) and order on WhatsApp by a short code: ORDER C53 50, B7 2. Prices come from the item's sale rate unless you give one here. Tax is added when the sales order is made."
      tools={<><input className="in" placeholder="Find an item to add" aria-label="find item" value={q} onChange={e => setQ(e.target.value)} /></>} />
    <Tabs t="WAK1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">On WhatsApp</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Item</th><th className="num">Price</th><th>State</th><th></th></tr></thead>
      <tbody>{data?.length ? data.map(x => <tr key={x.item_id} className="click" {...rowKeys(() => setF({ item_id: x.item_id, name: x.name, code: x.code, price: x.rate, active: x.active }))} onClick={() => setF({ item_id: x.item_id, name: x.name, code: x.code, price: x.rate, active: x.active })}>
        <td className="mono">{x.code}</td><td>{x.name}</td><td className="num">{rs(x.rate)}{x.uqc ? '/' + x.uqc : ''}</td><td>{x.active ? <span className="pill ok">Shown</span> : <span className="pill mute">Hidden</span>}</td>
        <td><button className="btn" onClick={e => { e.stopPropagation(); del(x.item_id); }}>Remove</button></td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'Nothing yet. Find an item above and add it.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {q && <div className="cd"><h2 data-sn="2">Items</h2><div className="tw"><table className="rp"><tbody>{items?.map(x => <tr key={x.id} className="click" {...rowKeys(() => setF({ item_id: x.id, name: x.name, code: x.code ?? '', price: '', active: true }))} onClick={() => setF({ item_id: x.id, name: x.name, code: x.code ?? '', price: '', active: true })}>
        <td>{x.name}</td><td className="mono">{x.code ?? ''}</td><td className="num">{x.sale_rate ? rs(x.sale_rate) : ''}</td></tr>)}</tbody></table></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.name}</h2><div className="fg">
        <Field label="Code Customers Type"><input className="in" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} autoFocus /></Field>
        <Field label="Price ₹" hint="Empty = the item's sale rate"><input className="in" type="number" value={f.price ?? ''} onChange={e => setF({ ...f, price: e.target.value })} /></Field>
        <label className="fld chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /> Shown on WhatsApp</label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div></>;
}

// ---------- WAC1 Opt-ins and Contacts ----------
const WaQr = ({ text }: { text: string }) => { const [svg, setSvg] = useState(''); useEffect(() => { QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(setSvg).catch(() => setSvg('')); }, [text]);
  return <div className="qr" style={{ width: 180 }} dangerouslySetInnerHTML={{ __html: svg }} />; };
function WaContacts({ go, toast }: Ctx) {
  const [cons, setCons] = useState(''); const [q, setQ] = useState(''); const { data, reload } = useLoad<any>(`/api/wa/contacts?consent=${cons}&q=${encodeURIComponent(q)}`);
  const { data: log, reload: reLog } = useLoad<any[]>('/api/wa/consent-log'); const { data: link } = useLoad<any>('/api/wa/optin-link');
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const again = () => { reload(); reLog(); };
  const save = async () => { setMsg(''); try { if (sel?.id) { await send('POST', `/api/wa/contacts/${sel.id}/consent`, { value: f.consent, proof: f.proof }); toast('Consent saved'); } else { await send('POST', '/api/wa/contacts', f); toast('Contact added'); } setSel(null); setF(null); again(); } catch (e: any) { setMsg(e.message); } };
  const rows = data?.rows ?? [];
  return <>
    <Head title="Opt-ins and Contacts" text="Who agreed to get WhatsApp messages from you, and how (DPDP Act 2023; Meta needs an opt-in for business-started chats). STOP by reply opts out at once; START opts back in. Offers go only to those opted in; invoices, reminders and other business messages go unless they opted out. Shared with Marketing contacts."
      tools={<><input className="in" placeholder="Find name or mobile" aria-label="find" value={q} onChange={e => setQ(e.target.value)} />
        <select className="in" aria-label="consent" value={cons} onChange={e => setCons(e.target.value)}><option value="">Everyone</option><option value="yes">Opted in</option><option value="no">Opted out</option><option value="unknown">Not asked</option></select>
        <button className="btn" onClick={() => csv('WhatsApp Opt-ins', [['Name', 'Firm', 'Mobile', 'Consent', 'Last Change', 'Came From', 'Added'], ...rows.map((r: any) => [r.name, r.firm ?? '', r.phone_show, CONSENT[r.consent][0], r.last_change ?? '', r.source, r.added])])} disabled={!rows.length}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setSel({}); setF({ name: '', phone: '', consent: 'yes', proof: '' }); }}>Add Contact</button></>} />
    <Tabs t="WAC1" go={go} />
    {data && <section className="kp"><div><small>Opted In</small><b>{data.sum.yes}</b></div><div><small>Opted Out</small><b>{data.sum.no}</b></div><div><small>Not Asked</small><b>{data.sum.unknown}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Contacts with a Mobile</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Mobile</th><th>WhatsApp</th><th>Last Change</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} className="click" {...rowKeys(() => { setSel(r); setF({ consent: r.consent, proof: '' }); })} onClick={() => { setMsg(''); setSel(r); setF({ consent: r.consent, proof: '' }); }}>
        <td>{r.name}{r.firm && r.firm !== r.name ? <small>{r.firm}</small> : null}</td><td className="mono">{r.phone_show}</td><td><Pill m={CONSENT} s={r.consent} /></td><td><small>{r.last_change ?? ''}</small></td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'Nobody here yet. Contacts come from WhatsApp chats, Marketing and the opt-in link.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="3">Consent Changes</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Who</th><th>Change</th><th>How</th></tr></thead><tbody>{log?.slice(0, 50).map((g, i) => <tr key={i}><td>{g.at}</td><td>{g.name ?? g.address}</td><td><Pill m={CONSENT} s={g.value} /></td><td>{g.source}{g.proof ? <small>{g.proof}</small> : null}{g.by ? <small>by {g.by}</small> : null}</td></tr>)}</tbody></table></div></div></div>
      <div className="col view">
        {sel && f && <div className="cd"><h2 data-sn="2">{sel.id ? sel.name : 'Add Contact'}</h2><div className="fg">
          {!sel.id && <><Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></Field><Field label="Mobile"><input className="in" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field></>}
          <Field label="WhatsApp"><select className="in" value={f.consent} onChange={e => setF({ ...f, consent: e.target.value })} autoFocus={!!sel.id}><option value="yes">Opted in</option><option value="no">Opted out</option><option value="unknown">Not asked</option></select></Field>
          <Field label="How They Agreed" wide hint="Needed for an opt-in: e.g. signed form at counter, 8 Dec"><input className="in" value={f.proof} onChange={e => setF({ ...f, proof: e.target.value })} /></Field></div>
          <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>}
        <div className="cd"><h2 data-sn="4">Opt-in Link and QR</h2>{link?.link ? <><WaQr text={link.link} /><p className="note mono">{link.link}</p></> : null}<p className="note">{link?.note}</p>
          {link?.link && <div className="foot"><span className="r"></span><button className="btn" onClick={() => { navigator.clipboard?.writeText(link.link); toast('Link copied'); }}>Copy Link</button></div>}</div></div></div></>;
}

// ---------- WAT1 WhatsApp Templates ----------
const BLANK_T = { name: '', wa_name: '', language: 'en', wa_category: 'utility', wa_header_type: 'none', wa_header_text: '', body: '', wa_footer: '', buttons: [] as any[] };
function WaTemplates({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/wa/templates'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const body = useRef<HTMLTextAreaElement>(null);
  const rows = data?.rows ?? [];
  const save = async () => { setMsg(''); try { if (f.id) { const r = await send('PUT', `/api/wa/templates/${f.id}`, f); toast(r.back_to_draft ? 'Saved. The words changed, so submit it to Meta again.' : 'Saved'); } else { const r = await send('POST', '/api/wa/templates', f); setF({ ...f, id: r.id, wa_status: 'draft' }); toast('Saved as draft'); } reload(); } catch (e: any) { setMsg(e.message); } };
  const act = async (what: 'submit' | 'sync') => { setMsg(''); try { const r = await send('POST', `/api/wa/templates/${f.id}/${what}`, {}); toast(r.message); setF({ ...f, wa_status: r.status }); reload(); } catch (e: any) { setMsg(e.message); } };
  const byHand = async (status: string) => { try { await send('PUT', `/api/wa/templates/${f.id}/status`, { status }); toast('Status set'); setF({ ...f, wa_status: status }); reload(); } catch (e: any) { toast(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/wa/templates/${f.id}`); toast('Removed'); setF(null); reload(); } catch (e: any) { toast(e.message); } };
  const starter = async () => { try { const r = await send('POST', '/api/wa/templates/starter'); toast(`${r.made} ready templates added as drafts. Submit them to Meta.`); reload(); } catch (e: any) { toast(e.message); } };
  const field = (k: string) => { const el = body.current; const at = el?.selectionStart ?? f.body.length; setF({ ...f, body: f.body.slice(0, at) + `{{${k}}}` + f.body.slice(at) }); el?.focus(); };
  return <>
    <Head title="WhatsApp Templates" text="Messages a business may send when the customer has not written in 24 hours. Meta approves each one (usually within minutes). Utility: invoices, reminders, orders (₹0.115 each). Marketing: offers (₹0.86 each, opt-in needed). Authentication: one-time codes. These templates are shared with Marketing campaigns."
      tools={<><button className="btn" onClick={starter}>Add Ready Templates</button><button className="btn p" onClick={() => { setMsg(''); setF({ ...BLANK_T }); }}>New Template</button></>} />
    <Tabs t="WAT1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Template</th><th>Kind</th><th>Used For</th><th>Meta</th></tr></thead>
      <tbody>{rows.length ? rows.map((t: any) => <tr key={t.id} className="click" {...rowKeys(() => setF({ ...t, wa_header_text: t.wa_header_text ?? '', wa_footer: t.wa_footer ?? '' }))} onClick={() => { setMsg(''); setF({ ...t, wa_header_text: t.wa_header_text ?? '', wa_footer: t.wa_footer ?? '' }); }}>
        <td>{t.name}<small className="mono">{t.wa_name} · {t.language}</small></td><td>{CAT[t.wa_category]}</td><td className="wr">{t.purposes.join(', ')}</td><td><Pill m={TPL} s={t.wa_status} />{t.wa_reject_reason ? <small>{t.wa_reject_reason}</small> : null}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'No WhatsApp templates yet. Add Ready Templates gives one for each business message (invoice, reminder, payslip, OTP ...).' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Template'} {f.id ? <Pill m={TPL} s={f.wa_status} /> : null}</h2><div className="fg">
        <Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value, wa_name: f.id ? f.wa_name : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') })} autoFocus /></Field>
        <Field label="Name for Meta" hint="lower_case_with_underscores"><input className="in mono" value={f.wa_name} onChange={e => setF({ ...f, wa_name: e.target.value })} /></Field>
        <Field label="Kind"><select className="in" value={f.wa_category} onChange={e => setF({ ...f, wa_category: e.target.value })}><option value="utility">Utility (business message)</option><option value="marketing">Marketing (offer)</option><option value="authentication">Authentication (code)</option></select></Field>
        <Field label="Language"><select className="in" value={f.language} onChange={e => setF({ ...f, language: e.target.value })}>{[['en', 'English'], ['en_US', 'English (US)'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['ta', 'Tamil'], ['te', 'Telugu'], ['kn', 'Kannada'], ['bn', 'Bengali'], ['ml', 'Malayalam'], ['pa', 'Punjabi']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field label="Header"><select className="in" value={f.wa_header_type} onChange={e => setF({ ...f, wa_header_type: e.target.value })}><option value="none">None</option><option value="text">Text</option><option value="document">Document (PDF)</option><option value="image">Image</option></select></Field>
        {f.wa_header_type === 'text' && <Field label="Header Text"><input className="in" maxLength={60} value={f.wa_header_text} onChange={e => setF({ ...f, wa_header_text: e.target.value })} /></Field>}
        <Field label="Message" wide hint="Do not start or end with a {{field}}; Meta refuses those"><textarea ref={body} className="in" rows={5} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></Field>
        <Field label="Footer" wide><input className="in" maxLength={60} value={f.wa_footer} onChange={e => setF({ ...f, wa_footer: e.target.value })} /></Field></div>
        <p className="note">Fields: {data?.fields?.map((k: string) => <button key={k} className="btn" onClick={() => field(k)}>{'{{' + k + '}}'}</button>)}</p>
        <h2 data-sn="2">Buttons (up to 3)</h2>{f.buttons.map((b: any, i: number) => <div className="fg" key={i}>
          <Field label="Kind"><select className="in" value={b.type} onChange={e => setF({ ...f, buttons: f.buttons.map((x: any, j: number) => j === i ? { ...x, type: e.target.value } : x) })}><option value="quick_reply">Quick reply</option><option value="url">Link</option></select></Field>
          <Field label="Words"><input className="in" maxLength={25} value={b.text} onChange={e => setF({ ...f, buttons: f.buttons.map((x: any, j: number) => j === i ? { ...x, text: e.target.value } : x) })} /></Field>
          {b.type === 'url' && <Field label="Link"><input className="in" value={b.url ?? ''} onChange={e => setF({ ...f, buttons: f.buttons.map((x: any, j: number) => j === i ? { ...x, url: e.target.value } : x) })} /></Field>}
          <button className="btn" onClick={() => setF({ ...f, buttons: f.buttons.filter((_: any, j: number) => j !== i) })}>Remove</button></div>)}
        {f.buttons.length < 3 && <p><button className="btn" onClick={() => setF({ ...f, buttons: [...f.buttons, { type: 'quick_reply', text: '' }] })}>Add Button</button></p>}
        {f.wa_reject_reason && <p className="note">Meta said: {f.wa_reject_reason}</p>}
        <Err msg={msg} /><div className="foot">{f.id && <><button className="btn" onClick={del}>Remove</button>{f.wa_status !== 'approved' && <button className="btn" onClick={() => act('submit')}>Submit to Meta</button>}<button className="btn" onClick={() => act('sync')}>Check Status</button>
          <select className="in" aria-label="status by hand" value="" onChange={e => e.target.value && byHand(e.target.value)}><option value="">Set status by hand…</option>{Object.entries(TPL).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div></>;
}

// ---------- WAU1 Auto-replies and Bot ----------
function WaRules({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/wa/rules'); const { data: s, reload: reS } = useLoad<any>('/api/wa/settings'); const { data: qr, reload: reQ } = useLoad<any[]>('/api/wa/quick-replies');
  const [f, setF] = useState<any>(null); const [st, setSt] = useState<any>(null); const [q, setQ] = useState({ shortcut: '', text: '' }); const [msg, setMsg] = useState('');
  useEffect(() => { if (s) setSt({ welcome_on: s.welcome_on, welcome_text: s.welcome_text, away_on: s.away_on, away_text: s.away_text, menu_on: s.menu_on, route_unknown: s.route_unknown, ticket_words: s.ticket_words }); }, [s]);
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/wa/rules/${f.id}`, f); else await send('POST', '/api/wa/rules', f); toast('Rule saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/wa/rules/${f.id}`); toast('Removed'); setF(null); reload(); } catch (e: any) { toast(e.message); } };
  const saveSt = async () => { try { await send('PUT', '/api/wa/settings', st); toast('Saved'); reS(); } catch (e: any) { toast(e.message); } };
  const addQ = async () => { try { await send('POST', '/api/wa/quick-replies', q); setQ({ shortcut: '', text: '' }); reQ(); toast('Quick reply saved'); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="Auto-replies and Bot" text="What WhatsApp answers by itself. Customers known in your books can ask BALANCE, STATEMENT, INVOICE or ORDERS and get the answer from the books at once; PRICE sends the catalogue; complaint words open a helpdesk ticket; anyone can ask for a person. Rules are checked top to bottom."
      tools={<button className="btn p" onClick={() => { setMsg(''); setF({ name: '', keywords: '', match: 'exact', action: 'reply', reply: '', active: true, sort: 100 }); }}>New Rule</button>} />
    <Tabs t="WAU1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Keyword Rules</h2><div className="tw"><table className="rp"><thead><tr><th>Rule</th><th>Words</th><th>Does</th><th className="num">Used</th></tr></thead>
      <tbody>{data?.length ? data.map(r => <tr key={r.id} className="click" {...rowKeys(() => setF(r))} onClick={() => { setMsg(''); setF(r); }}><td>{r.name}{!r.active ? <span className="pill mute">Off</span> : null}</td><td className="wr">{r.keywords}<small>{r.match === 'exact' ? 'whole message' : 'anywhere in it'}</small></td><td>{ACTIONS[r.action]}</td><td className="num">{r.hits}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'No rules.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {st && <div className="cd"><h2 data-sn="3">Welcome, Away and Routing</h2><div className="fg">
        <label className="fld chkl"><input type="checkbox" checked={st.welcome_on} onChange={e => setSt({ ...st, welcome_on: e.target.checked })} /> Welcome a new number</label>
        <Field label="Welcome Message" wide><textarea className="in" rows={2} value={st.welcome_text} onChange={e => setSt({ ...st, welcome_text: e.target.value })} /></Field>
        <label className="fld chkl"><input type="checkbox" checked={st.away_on} onChange={e => setSt({ ...st, away_on: e.target.checked })} /> Away message outside office hours (once in 12 hours)</label>
        <Field label="Away Message" wide><textarea className="in" rows={2} value={st.away_text} onChange={e => setSt({ ...st, away_text: e.target.value })} /></Field>
        <label className="fld chkl"><input type="checkbox" checked={st.menu_on} onChange={e => setSt({ ...st, menu_on: e.target.checked })} /> Menu buttons (My balance, Last invoice, Talk to a person)</label>
        <Field label="A New Number Goes To"><select className="in" value={st.route_unknown} onChange={e => setSt({ ...st, route_unknown: e.target.value })}><option value="inbox">The inbox only</option><option value="lead">A CRM lead too</option><option value="ticket">A helpdesk ticket</option></select></Field>
        <Field label="Complaint Words (open a ticket)" wide><input className="in" value={st.ticket_words} onChange={e => setSt({ ...st, ticket_words: e.target.value })} /></Field></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={saveSt}>Save</button></div></div>}</div>
      <div className="col view">{f && <div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Rule'}</h2><div className="fg">
        <Field label="Name"><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Words (comma separated)" wide><input className="in" value={f.keywords} onChange={e => setF({ ...f, keywords: e.target.value })} /></Field>
        <Field label="Match"><select className="in" value={f.match} onChange={e => setF({ ...f, match: e.target.value })}><option value="exact">The whole message</option><option value="contains">Anywhere in the message</option></select></Field>
        <Field label="Does"><select className="in" value={f.action} onChange={e => setF({ ...f, action: e.target.value })}>{Object.entries(ACTIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field label="Reply" wide hint="For 'Reply with this text'; optional for the others"><textarea className="in" rows={3} value={f.reply ?? ''} onChange={e => setF({ ...f, reply: e.target.value })} /></Field>
        <Field label="Order"><input className="in" type="number" value={f.sort} onChange={e => setF({ ...f, sort: e.target.value })} /></Field>
        <label className="fld chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /> On</label></div>
        <Err msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={del}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>}
        <div className="cd"><h2 data-sn="4">Quick Replies for the Team</h2><p className="note">In the inbox, type /shortcut and press Tab.</p>
          <div className="tw"><table className="rp"><tbody>{qr?.map(x => <tr key={x.id}><td className="mono">/{x.shortcut}</td><td className="wr">{x.text}</td><td><button className="btn" onClick={async () => { await send('DELETE', `/api/wa/quick-replies/${x.id}`); reQ(); }}>Remove</button></td></tr>)}</tbody></table></div>
          <div className="fg"><Field label="Shortcut"><input className="in" value={q.shortcut} onChange={e => setQ({ ...q, shortcut: e.target.value })} /></Field><Field label="Reply" wide><input className="in" value={q.text} onChange={e => setQ({ ...q, text: e.target.value })} onKeyDown={e => e.key === 'Enter' && addQ()} /></Field></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={addQ} disabled={!q.shortcut || !q.text}>Add</button></div></div></div></div></>;
}

// ---------- WAD1 Dashboard ----------
function WaDashboard({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/wa/dashboard'); if (!d) return <p className="note">Loading…</p>;
  const max = Math.max(1, ...d.days.map((x: any) => Math.max(x.received, x.sent)));
  return <>
    <Head title="WhatsApp Dashboard" text="The last 30 days on WhatsApp: chats waiting, how fast the team answers, what was delivered and read, opt-ins, orders and money collected in chat, and this month's bill." />
    <Tabs t="WAD1" go={go} />
    {d.alert && <div className="msg bad">This month's WhatsApp spend {rs(d.spend)} is near or over the limit of {rs(d.limit)} (WhatsApp Setup).</div>}
    <section className="kp">{[['Open Chats', d.chats.open], ['Unassigned', d.chats.unassigned], ['Unread', d.chats.unread], ['First Reply (median)', d.first_reply_mins == null ? '—' : d.first_reply_mins + ' min'], ['Received', d.messages.received], ['Sent', d.messages.sent],
      ['Delivered', d.rates.delivered + '%'], ['Read', d.rates.read + '%'], ['Failed', d.messages.failed], ['Bot Answers', d.messages.bot], ['Opt-ins / Outs', `${d.consent.optin} / ${d.consent.optout}`], ['Spend This Month', rs(d.spend)]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Messages per Day (14 days)</h2>
      <div className="hd-bars" role="img" aria-label="Messages received and sent each day">{d.days.map((x: any) => <div key={x.day} title={`${ddmmyyyy(x.day)}: ${x.received} received, ${x.sent} sent`}><i className="in" style={{ height: (x.received / max * 100) + '%' }} /><i className="out" style={{ height: (x.sent / max * 100) + '%' }} /></div>)}</div>
      <p className="note"><span className="hd-key in" /> Received <span className="hd-key out" /> Sent</p></div>
      <div className="cd"><h2 data-sn="2">Team</h2><div className="tw"><table className="rp"><thead><tr><th>Person</th><th className="num">Chats</th><th className="num">Replies</th></tr></thead><tbody>{d.agents.length ? d.agents.map((a: any) => <tr key={a.name}><td>{a.name}</td><td className="num">{a.chats}</td><td className="num">{a.replies}</td></tr>) : <tr><td colSpan={3} className="empty">No replies yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Commerce and Set-up</h2><section className="kp"><div><small>New Chat Orders</small><b>{d.orders.new}</b></div><div><small>Orders Made (30 d)</small><b>{d.orders.converted} · {rs(d.orders.value)}</b></div>
        <div><small>Payments to Post</small><b>{d.pays.to_post}</b></div><div><small>Collected in Chat (30 d)</small><b>{rs(d.pays.collected)}</b></div><div><small>Templates Approved</small><b>{d.templates.approved}</b></div><div><small>Waiting / Rejected</small><b>{d.templates.waiting} / {d.templates.rejected}</b></div></section>
        <div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Quality</th><th>Daily Limit</th></tr></thead><tbody>{d.numbers.length ? d.numbers.map((n: any) => <tr key={n.name}><td>{n.name}<small>{n.kind === 'test' ? 'test mode' : n.kind}</small></td><td>{n.quality ?? 'unknown'}</td><td>{n.tier ?? ''}</td></tr>) : <tr><td colSpan={3} className="empty">No number yet: everything is in test mode. Add one in WhatsApp Setup.</td></tr>}</tbody></table></div></div></div></div></>;
}

// ---------- WAM1 Message Log ----------
function WaLog({ go }: Ctx) {
  const [f, setF] = useState({ dir: '', status: '', purpose: '' }); const { data } = useLoad<any[]>(`/api/wa/messages?dir=${f.dir}&status=${f.status}&purpose=${f.purpose}`);
  const rows = data ?? [];
  return <>
    <Head title="WhatsApp Message Log" text="Every WhatsApp message in and out (except Marketing campaigns, which are in Marketing's Message Log): what it was for, its kind and cost, and whether it was delivered and read. Held = not sent because of opt-out or the spend limit."
      tools={<><select className="in" aria-label="direction" value={f.dir} onChange={e => setF({ ...f, dir: e.target.value })}><option value="">In and out</option><option value="in">Received</option><option value="out">Sent</option></select>
        <select className="in" aria-label="status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">Any state</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" disabled={!rows.length} onClick={() => csv('WhatsApp Message Log', [['When', 'Way', 'Name', 'Mobile', 'For', 'Kind', 'Message', 'State', 'Delivered', 'Read', 'Cost', 'Free', 'By', 'Number', 'Error'],
          ...rows.map((r: any) => [r.at, r.dir === 'in' ? 'Received' : 'Sent', r.name ?? '', r.phone, r.purpose ?? '', r.category ?? '', r.body, ST[r.status]?.[0] ?? r.status, r.delivered ?? '', r.read ?? '', r.cost, r.free ? 'yes' : '', r.by_bot ? 'Bot' : r.by ?? '', r.number ?? '', r.error ?? ''])])}>Export</button></>} />
    <Tabs t="WAM1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Who</th><th>For</th><th>Message</th><th>State</th><th className="num">Cost</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id}><td>{r.at}<small>{r.dir === 'in' ? 'Received' : 'Sent'}</small></td><td>{r.name ?? ''}<small className="mono">{r.phone}</small></td><td>{r.purpose ?? ''}<small>{r.category ? CAT[r.category] : ''}</small></td>
        <td className="wr">{r.body}{r.template ? <small>template {r.template}</small> : null}{r.error ? <small>{r.error}</small> : null}</td><td><Pill m={ST} s={r.status} />{r.read ? <small>read {r.read}</small> : r.delivered ? <small>delivered {r.delivered}</small> : null}</td>
        <td className="num">{r.dir === 'out' ? (r.free ? 'Free' : rs4(r.cost)) : ''}</td></tr>) : <tr><td colSpan={6} className="empty">{data ? 'No messages.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- WAX1 Costs ----------
function WaCosts({ go }: Ctx) {
  const [month, setMonth] = useState(new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7)); const { data: d } = useLoad<any>(`/api/wa/costs?month=${month}`);
  const months = useMemo(() => { const m: Record<string, Record<string, number>> = {}; for (const r of d?.months ?? []) (m[r.month] ??= {})[r.category] = r.cost; return m; }, [d]);
  return <>
    <Head title="WhatsApp Costs" text="What WhatsApp costs, by kind of message and by what it was for. Meta charges per message delivered: marketing, utility and authentication templates at their rates; replies inside 24 hours are free for the first 1,000 a month per number. Rates are set in WhatsApp Setup; check them against Meta's price list. Your partner (if any) may add a fee."
      tools={<><input className="in" type="month" aria-label="month" value={month} onChange={e => setMonth(e.target.value)} />
        <button className="btn" disabled={!d} onClick={() => csv('WhatsApp Costs ' + month, [['For', 'Messages', 'Failed', 'Cost'], ...d.by_purpose.map((r: any) => [r.label, r.n, r.failed, r.cost])])}>Export</button></>} />
    <Tabs t="WAX1" go={go} />
    {d && <>{d.test_mode && <div className="msg ok">Test mode: no real messages go out, so nothing is billed. Costs show what the same messages would cost.</div>}
      {d.alert && <div className="msg bad">Spend this month {rs(d.this_month_spend)} is near or over your limit of {rs(d.limit)}. Offers stop at the limit; business messages still go.</div>}
      <section className="kp"><div><small>Total {month}</small><b>{rs(d.total)}</b></div>{d.by_category.map((r: any) => <div key={r.category}><small>{CAT[r.category]}</small><b>{rs(r.cost)} · {r.n}{r.free ? ` (${r.free} free)` : ''}</b></div>)}<div><small>Monthly Limit</small><b>{d.limit ? rs(d.limit) : 'None'}</b></div></section>
      <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">By What It Was For</h2><div className="tw"><table className="rp"><thead><tr><th>For</th><th className="num">Messages</th><th className="num">Failed</th><th className="num">Cost</th></tr></thead>
        <tbody>{d.by_purpose.length ? d.by_purpose.map((r: any) => <tr key={r.purpose}><td>{r.label}</td><td className="num">{r.n}</td><td className="num">{r.failed || ''}</td><td className="num">{rs4(r.cost)}</td></tr>) : <tr><td colSpan={4} className="empty">Nothing sent in {month}.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="2">By Number</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th className="num">Messages</th><th className="num">Service Replies</th><th className="num">Free Left</th><th className="num">Cost</th></tr></thead>
          <tbody>{d.by_number.map((r: any) => <tr key={r.number}><td>{r.number}</td><td className="num">{r.n}</td><td className="num">{r.service}</td><td className="num">{Math.max(0, d.free_service - r.service)}</td><td className="num">{rs4(r.cost)}</td></tr>)}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="3">Last 6 Months</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th>{Object.keys(CAT).map(k => <th key={k} className="num">{CAT[k].split(' ')[0]}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>{Object.entries(months).map(([m, v]) => <tr key={m}><td>{m}</td>{Object.keys(CAT).map(k => <td key={k} className="num">{v[k] ? rs4(v[k]) : ''}</td>)}<td className="num">{rs4(Object.values(v).reduce((a, b) => a + b, 0))}</td></tr>)}</tbody></table></div>
          <p className="note">Rates used: {Object.entries(d.rates).map(([k, v]) => `${CAT[k]?.split(' ')[0]} ${rs4(v as number)}`).join(' · ')}</p></div></div></div></>}</>;
}

// ---------- WAS1 Setup ----------
function WaSetup({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/wa/numbers'); const { data: purp, reload: reP } = useLoad<any[]>('/api/wa/purposes'); const { data: tpls } = useLoad<any>('/api/wa/templates'); const { data: s, reload: reS } = useLoad<any>('/api/wa/settings');
  const [sel, setSel] = useState<any>(null); const [pp, setPp] = useState<any[] | null>(null); const [st, setSt] = useState<any>(null); const [msg, setMsg] = useState('');
  useEffect(() => { if (purp) setPp(purp); }, [purp]); useEffect(() => { if (s) setSt({ ...s, holidays: (s.holidays ?? []).join(', '), razorpay_secret: '' }); }, [s]);
  const kinds: Record<string, any> = data?.kinds ?? {};
  const save = async () => { setMsg(''); try { if (sel.id) await send('PUT', `/api/wa/numbers/${sel.id}`, sel); else await send('POST', '/api/wa/numbers', sel); toast('Number saved'); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const sync = async (id: string) => { try { const r = await send('POST', `/api/wa/numbers/${id}/sync`); toast(r.message); reload(); } catch (e: any) { toast(e.message); } };
  const del = async () => { try { await send('DELETE', `/api/wa/numbers/${sel.id}`); toast('Removed'); setSel(null); reload(); } catch (e: any) { toast(e.message); } };
  const saveP = async () => { try { await send('PUT', '/api/wa/purposes', pp); toast('Saved'); reP(); } catch (e: any) { toast(e.message); } };
  const saveS = async () => { try { await send('PUT', '/api/wa/settings', { ...st, holidays: String(st.holidays).split(/[,\s]+/).filter(Boolean) }); toast('Settings saved'); reS(); } catch (e: any) { toast(e.message); } };
  return <>
    <Head title="WhatsApp Setup" text="Your WhatsApp numbers (Meta's Cloud API direct, the cheapest, or a partner you already use: Gupshup, Interakt, WATI), which template each kind of business message uses, office hours, team assignment, costs and payments. Until a number is added everything runs in test mode: logged, nothing sent, no cost. Numbers added in Marketing appear here too."
      tools={<button className="btn p" onClick={() => { setMsg(''); setSel({ kind: 'meta', name: 'WhatsApp', config: {}, secret: '', team: '', is_default: true, active: true }); }}>Add Number</button>} />
    <Tabs t="WAS1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Numbers</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Service</th><th>Quality</th><th>Check</th><th>State</th></tr></thead>
      <tbody>{data?.rows?.length ? data.rows.map((p: any) => <tr key={p.id} className="click" {...rowKeys(() => setSel({ ...p, secret: '' }))} onClick={() => { setMsg(''); setSel({ ...p, secret: '' }); }}><td>{p.name}<small>{p.display_phone ?? ''}{p.verified_name ? ' · ' + p.verified_name : ''}{p.team ? ' · ' + p.team : ''}</small></td><td>{p.label}</td>
        <td>{p.quality}{p.tier ? <small>{p.tier}</small> : null}</td><td>{p.last_test_ok == null ? '' : <span className={'pill ' + (p.last_test_ok ? 'ok' : 'bad')}>{p.last_test_ok ? 'Connected' : 'Problem'}</span>}{p.last_test_msg && !p.last_test_ok ? <small>{p.last_test_msg}</small> : null}</td>
        <td>{p.active ? (p.is_default ? <span className="pill ok">Default</span> : <span className="pill mute">On</span>) : <span className="pill bad">Off</span>}</td></tr>)
        : <tr><td colSpan={5} className="empty">{data ? 'No number yet: test mode.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {pp && <div className="cd"><h2 data-sn="3">Template for Each Business Message</h2><p className="note">Used when the customer has not written in 24 hours. Add Ready Templates in WhatsApp Templates (WAT1) fills these in.</p>
        <div className="tw"><table className="rp"><thead><tr><th>Message</th><th>Template</th><th>Number</th></tr></thead><tbody>{pp.map((x: any, i: number) => <tr key={x.purpose}><td>{x.label}<small>{CAT[x.category]}</small></td>
          <td><select className="in" aria-label={x.label + ' template'} value={x.template_id ?? ''} onChange={e => setPp(pp.map((y, j) => j === i ? { ...y, template_id: e.target.value || null } : y))}><option value="">None</option>{tpls?.rows?.map((t: any) => <option key={t.id} value={t.id}>{t.name} ({TPL[t.wa_status]?.[0]})</option>)}</select></td>
          <td><select className="in" aria-label={x.label + ' number'} value={x.provider_id ?? ''} onChange={e => setPp(pp.map((y, j) => j === i ? { ...y, provider_id: e.target.value || null } : y))}><option value="">Default</option>{data?.rows?.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td></tr>)}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={saveP}>Save</button></div></div>}</div>
      <div className="col view">{sel && <div className="cd"><h2 data-sn="2">{sel.id ? sel.name : 'Add Number'}</h2><div className="fg">
        {!sel.id && <Field label="Service"><select className="in" value={sel.kind} onChange={e => setSel({ ...sel, kind: e.target.value, name: kinds[e.target.value].label, config: {} })} autoFocus>{Object.entries(kinds).map(([k, x]: [string, any]) => <option key={k} value={k}>{x.label}</option>)}</select></Field>}
        <Field label="Name"><input className="in" value={sel.name} onChange={e => setSel({ ...sel, name: e.target.value })} /></Field>
        <Field label="Team"><input className="in" placeholder="sales, support, accounts" value={sel.team ?? ''} onChange={e => setSel({ ...sel, team: e.target.value })} /></Field>
        {(kinds[sel.kind]?.fields ?? []).map(([k, l]: [string, string]) => <Field key={k} label={l}><input className="in" value={sel.config?.[k] ?? ''} onChange={e => setSel({ ...sel, config: { ...sel.config, [k]: e.target.value } })} /></Field>)}
        {kinds[sel.kind]?.secret && <Field label={kinds[sel.kind].secret} hint={sel.has_secret ? 'Saved. Leave empty to keep it.' : 'Kept locked in the database'}><input className="in" type="password" autoComplete="off" value={sel.secret} onChange={e => setSel({ ...sel, secret: e.target.value })} /></Field>}
        <label className="fld chkl"><input type="checkbox" checked={!!sel.is_default} onChange={e => setSel({ ...sel, is_default: e.target.checked })} /> Default WhatsApp number</label>
        {sel.id && <label className="fld chkl"><input type="checkbox" checked={sel.active} onChange={e => setSel({ ...sel, active: e.target.checked })} /> Switched on</label>}</div>
        {kinds[sel.kind]?.note && <p className="note">{kinds[sel.kind].note}</p>}
        {sel.hook_url && sel.kind !== 'test' && <p className="note">Webhook: give the provider this link for messages and delivery reports{sel.kind === 'meta' ? ', with this verify token' : ''}: <span className="mono">{sel.hook_url}</span>{sel.kind === 'meta' ? <> · verify token <span className="mono">{sel.verify_token}</span></> : null}</p>}
        <Err msg={msg} /><div className="foot">{sel.id && <><button className="btn" onClick={del}>Remove</button><button className="btn" onClick={() => sync(sel.id)}>Check Connection</button></>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div>}
        {st && <div className="cd"><h2 data-sn="4">Office Hours, Team and Costs</h2><div className="fg">
          {Object.keys(DAYN).map(d => <Field key={d} label={DAYN[d]}><span className="rp-bar"><input className="in" type="time" aria-label={DAYN[d] + ' opens'} value={st.hours?.[d]?.[0] ?? ''} onChange={e => setSt({ ...st, hours: { ...st.hours, [d]: [e.target.value, st.hours?.[d]?.[1] ?? '18:30'] } })} />
            <input className="in" type="time" aria-label={DAYN[d] + ' closes'} value={st.hours?.[d]?.[1] ?? ''} onChange={e => setSt({ ...st, hours: { ...st.hours, [d]: [st.hours?.[d]?.[0] ?? '09:30', e.target.value] } })} />
            <button className="btn" onClick={() => setSt({ ...st, hours: { ...st.hours, [d]: null } })}>Closed</button></span></Field>)}
          <Field label="Holidays" wide hint="YYYY-MM-DD, comma separated"><input className="in" value={st.holidays} onChange={e => setSt({ ...st, holidays: e.target.value })} /></Field>
          <Field label="Assign New Chats"><select className="in" value={st.assign_mode} onChange={e => setSt({ ...st, assign_mode: e.target.value })}><option value="none">Nobody (pick from the inbox)</option><option value="round_robin">In turn to these people</option></select></Field>
          {st.assign_mode === 'round_robin' && <Field label="People" wide>{st.users.map((u: any) => <label key={u.id} className="fld chkl"><input type="checkbox" checked={st.assign_users.includes(u.id)} onChange={e => setSt({ ...st, assign_users: e.target.checked ? [...st.assign_users, u.id] : st.assign_users.filter((x: string) => x !== u.id) })} /> {u.name}</label>)}</Field>}
          <Field label="Customer Link Days" hint="Invoices and reminders carry a link to the customer's statement; 0 = no link"><input className="in" type="number" value={st.portal_link_days} onChange={e => setSt({ ...st, portal_link_days: e.target.value })} /></Field>
          {Object.keys(CAT).map(k => <Field key={k} label={`₹ per ${CAT[k].split(' ')[0]} Message`}><input className="in" type="number" step="0.0001" value={st.rates?.[k] ?? ''} onChange={e => setSt({ ...st, rates: { ...st.rates, [k]: e.target.value } })} /></Field>)}
          <Field label="Free Replies a Month per Number"><input className="in" type="number" value={st.free_service} onChange={e => setSt({ ...st, free_service: e.target.value })} /></Field>
          <Field label="Monthly Spend Limit ₹" hint="0 = no limit. At the limit offers stop; business messages still go"><input className="in" type="number" value={st.monthly_limit} onChange={e => setSt({ ...st, monthly_limit: e.target.value })} /></Field>
          <Field label="Warn at %"><input className="in" type="number" value={st.alert_pct} onChange={e => setSt({ ...st, alert_pct: e.target.value })} /></Field>
          <Field label="Payment Links"><select className="in" value={st.pay_kind} onChange={e => setSt({ ...st, pay_kind: e.target.value })}><option value="upi">UPI (company UPI ID, free)</option><option value="razorpay">Razorpay (your account)</option></select></Field>
          {st.pay_kind === 'razorpay' && <><Field label="Razorpay Key ID"><input className="in mono" value={st.razorpay_key_id ?? ''} onChange={e => setSt({ ...st, razorpay_key_id: e.target.value })} /></Field>
            <Field label="Razorpay Key Secret" hint={st.has_razorpay_secret ? 'Saved. Leave empty to keep it.' : 'Kept locked in the database'}><input className="in" type="password" autoComplete="off" value={st.razorpay_secret} onChange={e => setSt({ ...st, razorpay_secret: e.target.value })} /></Field></>}</div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={saveS}>Save Settings</button></div></div>}</div></div></>;
}

// ---------- WPY1 public payment page ----------
export function WaPayPage({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [utr, setUtr] = useState(''); const [done, setDone] = useState(''); const [svg, setSvg] = useState('');
  useEffect(() => { fetch(`/api/wa-pub/pay/${token}`).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); if (j.upi) QRCode.toString(j.upi.link, { type: 'svg', margin: 1 }).then(setSvg).catch(() => {}); }).catch(e => setErr(e.message)); }, [token]);
  const paid = async () => { try { const r = await fetch(`/api/wa-pub/pay/${token}/paid`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ utr }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setDone(j.message); } catch (e: any) { setErr(e.message); } };
  return <div className="pt-wrap" style={{ '--sn': '"WPY1"' } as React.CSSProperties}><div className="pt-head"><div><span>Payment</span><h1>{d?.company ?? ''}</h1></div></div><div className="cd">
    {err && !d ? <><h2 data-sn="2">Link Not Valid</h2><p>{err}</p></> : !d ? <p>Loading…</p> : done ? <><h2 data-sn="3">Thank You</h2><p>{done}</p></> : <>
      <h2 data-sn="1">Pay {rs(d.amount)}</h2><p className="note">{d.note} · valid till {ddmmyyyy(d.expires_on)}</p>
      {d.status !== 'open' ? <p>{d.status === 'paid' ? 'This is paid. Thank you.' : d.status === 'reported' ? 'We have your payment details and will confirm soon.' : `This link is ${d.status}.`}</p> : d.upi ? <>
        <p><a className="btn p" href={d.upi.link}>Pay with a UPI App</a></p>{svg && <div className="qr" style={{ width: 200 }} dangerouslySetInnerHTML={{ __html: svg }} />}<p className="note">UPI ID <span className="mono">{d.upi.id}</span> ({d.upi.name})</p>
        <Field label="After paying, the UPI reference (UTR)"><input className="in" value={utr} onChange={e => setUtr(e.target.value)} /></Field>{err && <Err msg={err} />}
        <div className="foot"><span className="r"></span><button className="btn p" onClick={paid} disabled={!utr}>I Have Paid</button></div></> : <p>Please contact us to pay.</p>}</>}
  </div></div>;
}

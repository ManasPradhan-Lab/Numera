// EDN-02 phone app: one app for every role, inside the web app at #/m (installable as a home-screen app).
// Each role gets the tabs it works in: office roles see the day's figures and approve, record money and ask;
// sales see leads, store sees stock, the guard keeps the gate; everyone has Me (leave, payslips, claims).
// EDN-03: it feels like an app on the phone: splash, sliding screens, pull to refresh, swipe between tabs, entries kept when there
// is no signal (sent by themselves later, never twice), figures shown at once from the last visit, and push notifications.
import type { AppDef } from '../../../shared/apps';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, inr } from '../lib/api';
import { send, ddmmyyyy } from '../lib/ui';
import { useCached as useLoad, saveOrKeep, startQueue, flushQueue, useQueue, useOnline, removeJob, retryJob, setPhoneUser, forgetPhone, clearFigures,
  pushState, pushOn, pushOff, pushTest, useInstall, buzz, type PushState, type Job } from '../lib/phone';

type Me = { name: string; email: string; role: string | null };
type Tab = { key: string; label: string; icon: ReactNode; view: () => ReactNode };
/** Said when an entry is kept on the phone for want of signal. */
const KEPT = 'No signal: kept on the phone. It will be sent by itself when the signal is back.';
const OFFICE = ['owner', 'accountant', 'ca_reviewer'];
const monthName = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t); }, [msg]);
  return { msg, toast: setMsg };
}
// sn: screen number of a form (docs/screen-numbers.md), shown before its title.
const Card = ({ title, children, right, push, sn }: { title?: string; children: ReactNode; right?: ReactNode; push?: boolean; sn?: string }) =>
  <section className={'m-card' + (push ? ' m-push' : '')}>{title && <h2 data-snf={sn}>{title}{right && <span className="m-right">{right}</span>}</h2>}{children}</section>;
const Empty = ({ children }: { children: ReactNode }) => <p className="m-empty">{children}</p>;
const Row = ({ a, b, sub, onClick }: { a: ReactNode; b?: ReactNode; sub?: ReactNode; onClick?: () => void }) =>
  <div className={'m-row' + (onClick ? ' m-tap' : '')} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? e => { if (e.key === 'Enter') onClick(); } : undefined}>
    <div><div className="m-a">{a}</div>{sub && <div className="m-sub">{sub}</div>}</div>{b !== undefined && <div className="m-b">{b}</div>}
  </div>;
const Chip = ({ s }: { s: string }) => <span className={'m-chip m-' + s}>{s.replace('_', ' ')}</span>;
const ATT_KIND: Record<string, string> = { missed_punch: 'Missed punch', on_duty: 'On duty outside', wfh: 'Worked from home' };
const L = ({ label, children }: { label: string; children: ReactNode }) => <label className="m-field"><span>{label}</span>{children}</label>;

/* ---------- Home ---------- */
function Home({ me, go }: { me: Me; go: (t: string) => void }) {
  const h = useLoad<any>('/api/me/home');
  const office = OFFICE.includes(me.role || '');
  const d = useLoad<any>(office ? '/api/dashboard' : null);
  const w = h.data?.waiting || {};
  const items = [
    w.approvals ? { n: w.approvals, t: w.approvals === 1 ? 'entry to approve' : 'entries to approve', tab: 'approve' } : null,
    w.leaves ? { n: w.leaves, t: w.leaves === 1 ? 'leave request from your team' : 'leave requests from your team', tab: 'approve' } : null,
    w.claims ? { n: w.claims, t: w.claims === 1 ? 'expense claim to approve' : 'expense claims to approve', tab: 'approve' } : null,
    w.attendance ? { n: w.attendance, t: w.attendance === 1 ? 'attendance correction from your team' : 'attendance corrections from your team', tab: 'approve' } : null,
    w.visitors ? { n: w.visitors, t: w.visitors === 1 ? 'visitor inside now' : 'visitors inside now', tab: 'gate' } : null,
  ].filter(Boolean) as { n: number; t: string; tab: string }[];
  return <>
    <Card title={`Hello, ${me.name.split(' ')[0]}`}>
      {h.err && <Empty>{h.err}</Empty>}
      {h.data && (items.length ? items.map(x => <Row key={x.t} a={<><b>{x.n}</b> {x.t}</>} b="›" onClick={() => go(x.tab)} />) : <Empty>Nothing is waiting for you.</Empty>)}
    </Card>
    {office && d.data && <>
      <Card title={`This Month${d.data.month?.label ? ', ' + monthName(d.data.month.label) : ''}`}>
        <Row a="Sales" b={'₹ ' + inr(d.data.month?.sales)} sub={`Last month to the same day ₹ ${inr(d.data.month?.salesLast)}`} />
        <Row a="Purchases" b={'₹ ' + inr(d.data.month?.purchases)} />
      </Card>
      <Card title="Money">
        <Row a="Cash and bank" b={'₹ ' + inr(d.data.cash?.total)} />
        <Row a="To receive" b={'₹ ' + inr(d.data.receivable?.total)} sub={d.data.receivable?.overdue ? `Overdue ₹ ${inr(d.data.receivable.overdue)}` : undefined} />
        <Row a="To pay" b={'₹ ' + inr(d.data.payable?.total)} sub={d.data.payable?.overdue ? `Overdue ₹ ${inr(d.data.payable.overdue)}` : undefined} />
        {d.data.year?.profit != null && <Row a={`Profit, ${d.data.fy?.label || 'this year'}`} b={'₹ ' + inr(d.data.year.profit)} />}
      </Card>
    </>}
  </>;
}

/* ---------- Approve ---------- */
function TeamAttendance({ toast }: { toast: (t: string) => void }) {
  const t = useLoad<any>('/api/me/att-requests'); const team: any[] = t.data?.team || []; const [no, setNo] = useState<any>(null);
  const act = async (id: string, a: string, note?: string) => { try { await send('POST', `/api/me/att-requests/${id}/${a}`, { note }); toast(a === 'approve' ? 'Marked present' : 'Rejected'); setNo(null); t.reload(); } catch (e: any) { toast(e.message); } };
  if (t.err || !team.length) return null;
  return <Card title="Team attendance corrections">{team.map(r => <div key={r.id} className="m-item"><Row a={`${r.name} · ${ddmmyyyy(r.date)}`} b={ATT_KIND[r.kind]} sub={[r.in_time && 'in ' + r.in_time, r.out_time && 'out ' + r.out_time, r.reason].filter(Boolean).join(' · ')} />
    {no?.id === r.id ? <><L label="Reason for rejecting"><input autoFocus value={no.note} onChange={x => setNo({ ...no, note: x.target.value })} /></L><div className="m-btns"><button className="m-btn" onClick={() => setNo(null)}>Back</button><button className="m-btn p" onClick={() => act(r.id, 'reject', no.note)}>Reject</button></div></>
      : <div className="m-btns"><button className="m-btn" onClick={() => setNo({ id: r.id, note: '' })}>Reject</button><button className="m-btn p" onClick={() => act(r.id, 'approve')}>Approve</button></div>}</div>)}</Card>;
}
// CON-03: modules switched off for this company (from sign-in); their tabs, cards and loads are left out.
let OFF: string[] = [];
const on = (k: string) => !OFF.includes(k);
function Approve({ toast, office, entries = true }: { toast: (t: string) => void; office: boolean; entries?: boolean }) {
  const a = useLoad<any[]>(entries ? '/api/approvals/mine' : null);
  const l = useLoad<any>(on('hrms') ? '/api/me/leaves' : null);
  const c = useLoad<any[]>(on('claims') ? '/api/claims?status=submitted' : null);
  const act = async (url: string, body: any, done: () => void, ok: string) => {
    let b = body;
    if (body && body.ask) { const note = prompt('Reason for rejecting'); if (!note) return; b = { ...body, ask: undefined, reasonKey: undefined, [body.reasonKey || 'note']: note }; }
    try { await send('POST', url, b); toast(ok); done(); } catch (e: any) { toast(e.message); }
  };
  const btns = (yes: () => void, no: () => void) => <div className="m-btns"><button className="m-btn" onClick={no}>Reject</button><button className="m-btn p" onClick={yes}>Approve</button></div>;
  const claims = (c.data || []).filter(x => (x.mine_to_approve || office) && !x.in_approval);
  const tr = useLoad<any[]>(on('claims') ? '/api/trips?status=submitted' : null); const trips = (tr.data || []).filter(x => x.mine_to_approve || office);
  // PLT-32: tap an entry to see what it holds (lines, bills attached, who decided so far) before deciding.
  const [open, setOpen] = useState<string>(''); const [det, setDet] = useState<any>(null);
  const show = async (id: string) => { if (open === id) { setOpen(''); return; } setOpen(id); setDet(null); try { setDet(await api(`/api/approvals/${id}`)); } catch (e: any) { toast(e.message); } };
  return <>
    {entries && <Card title="Entries">
      {a.err ? <Empty>{a.err}</Empty> : !a.data ? null : !a.data.length ? <Empty>No entries waiting.</Empty> : a.data.map(q =>
        <div key={q.id} className="m-item"><Row a={`${q.type_name || q.doc_type} ${q.party ? '· ' + q.party : ''}`} b={'₹ ' + inr(q.amount, 2)} onClick={() => show(q.id)}
            sub={`${q.number || ''} · ${ddmmyyyy(q.doc_date)} · by ${q.requested_by_name || ''}${q.on_behalf_of ? ` · for ${q.on_behalf_of}` : ''}${q.escalated_at ? ' · waiting long' : ''}`} />
          {open === q.id && (!det ? <Empty>Loading…</Empty> : <div className="m-det">
            {det.narration && <p className="m-sub">{det.narration}</p>}
            {det.lines.map((l: any, i: number) => <Row key={i} a={l.what} sub={[l.date && ddmmyyyy(l.date), l.qty != null && `${l.qty} × ₹ ${inr(l.rate, 2)}`, l.side, l.note].filter(Boolean).join(' · ')} b={'₹ ' + inr(l.amount, 2)} />)}
            {det.files.map((f: any) => <a key={f.id} className="m-link" href={f.url} target="_blank" rel="noreferrer">Bill for line {f.line_no}: {f.name}</a>)}
            {det.steps.map((s: any, i: number) => <p key={i} className="m-sub">{s.name}: {s.decision}{s.note ? ` (${s.note})` : ''}</p>)}</div>)}
          {btns(() => act(`/api/approvals/${q.id}/decide`, { decision: 'approve' }, a.reload, 'Approved'), () => act(`/api/approvals/${q.id}/decide`, { decision: 'reject', ask: 1 }, a.reload, 'Rejected'))}</div>)}
    </Card>}
    <TeamAttendance toast={toast} />
    <Card title="Team leave">
      {!l.data ? null : !l.data.team.length ? <Empty>No leave requests waiting.</Empty> : l.data.team.map((r: any) =>
        <div key={r.id} className="m-item"><Row a={`${r.employee} · ${r.type_name}`} b={`${r.days} d`} sub={`${ddmmyyyy(r.from_date)}${r.to_date !== r.from_date ? ' to ' + ddmmyyyy(r.to_date) : ''}${r.reason ? ' · ' + r.reason : ''}`} />
          {btns(() => act(`/api/hr/leaves/${r.id}/approve`, {}, l.reload, 'Leave approved'), () => act(`/api/hr/leaves/${r.id}/reject`, { ask: 1 }, l.reload, 'Leave rejected'))}</div>)}
    </Card>
    <Card title="Trips">
      {tr.err ? <Empty>{tr.err}</Empty> : !tr.data ? null : !trips.length ? <Empty>No trips waiting.</Empty> : trips.map(x =>
        <div key={x.id} className="m-item"><Row a={`${x.employee} · ${x.from_city} to ${x.to_city}`} b={x.advance ? '₹ ' + inr(x.advance, 2) : ''} sub={`${x.number} · ${ddmmyyyy(x.start_date)}${x.end_date !== x.start_date ? ' to ' + ddmmyyyy(x.end_date) : ''} · ${x.mode_name} · ${x.purpose}`} />
          {btns(() => act(`/api/trips/${x.id}/approve`, {}, tr.reload, 'Trip approved'), () => act(`/api/trips/${x.id}/reject`, { ask: 1, reasonKey: 'reason' }, tr.reload, 'Trip rejected'))}</div>)}
    </Card>
    <Card title="Expense claims">
      {c.err ? <Empty>{c.err}</Empty> : !c.data ? null : !claims.length ? <Empty>No claims waiting.</Empty> : claims.map(x =>
        <div key={x.id} className="m-item"><Row a={`${x.employee} · ${x.title}`} b={'₹ ' + inr(x.total, 2)} sub={`${x.number} · ${x.receipts} receipt${x.receipts === 1 ? '' : 's'}`} />
          {btns(() => act(`/api/claims/${x.id}/approve`, {}, c.reload, 'Claim approved'), () => act(`/api/claims/${x.id}/reject`, { ask: 1 }, c.reload, 'Claim rejected'))}</div>)}
    </Card>
  </>;
}

/* ---------- Add: receipt, payment, bill photo ---------- */
const fileData = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('Could not read the file')); r.readAsDataURL(f); });
function Add({ toast, role }: { toast: (t: string) => void; role: string }) {
  const kinds = role === 'sales' ? ['sale'] as const : ['sale', 'receipt', 'payment', 'bill'] as const;
  const [kind, setKind] = useState<'sale' | 'receipt' | 'payment' | 'bill'>(kinds[0]);
  const led = useLoad<any[]>(kind === 'bill' ? null : '/api/ledgers');
  const money = (led.data || []).filter(x => ['cash', 'bank'].includes(x.group_code) && x.is_active !== false);
  const parties = (led.data || []).filter(x => !['cash', 'bank'].includes(x.group_code) && x.is_active !== false);
  const [f, setF] = useState({ party: '', money: '', amount: '', note: '', date: today() });
  const [busy, setBusy] = useState(false); const [bill, setBill] = useState<any>(null);
  useEffect(() => { if (!f.money && money.length) setF(v => ({ ...v, money: money[0].id })); }, [money.length]);
  const save = async () => {
    const amt = Math.round(Number(f.amount) * 100) / 100;
    const p = parties.find(x => x.name.toLowerCase() === f.party.trim().toLowerCase());
    if (!p) return toast('Choose the party from the list'); if (!(amt > 0)) return toast('Give the amount'); if (!f.money) return toast('Choose cash or bank');
    const lines = kind === 'receipt' ? [{ ledger_id: f.money, dr: amt, cr: 0 }, { ledger_id: p.id, dr: 0, cr: amt }] : [{ ledger_id: p.id, dr: amt, cr: 0 }, { ledger_id: f.money, dr: 0, cr: amt }];
    setBusy(true);
    const what = `${kind === 'receipt' ? 'Money in from' : 'Money out to'} ${p.name} · ₹ ${inr(amt, 2)}`;
    try { const r = await saveOrKeep(what, [{ method: 'POST', url: '/api/vouchers', body: { type: kind, date: f.date, narration: f.note || null, status: 'posted', lines } }]); toast(r ? `${kind === 'receipt' ? 'Receipt' : 'Payment'} ${r[0].number || ''} saved` : KEPT); setF({ ...f, party: '', amount: '', note: '' }); }
    catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const scan = async (file?: File) => {
    if (!file) return; if (file.size > 10 * 1024 * 1024) return toast('The photo is over 10 MB');
    setBusy(true); setBill(null);
    try { setBill(await send('POST', '/api/ai/bills', { file: await fileData(file), mime: file.type || 'image/jpeg', name: file.name })); }
    catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const postBill = async () => { setBusy(true); try { await send('POST', `/api/ai/drafts/${bill.id}/post`, {}); toast('Bill posted'); setBill(null); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const out = bill?.out || bill?.read || {};
  return <>
    {kinds.length > 1 && <div className="m-seg" role="tablist">{kinds.map((k, i) =>
      <button key={k} role="tab" data-snf={kind === k && kinds.length > 1 ? 'MAD1-T' + (['sale', 'receipt', 'payment', 'bill'].indexOf(k) + 1) : undefined} aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{{ sale: 'Sale', receipt: 'Money In', payment: 'Money Out', bill: 'Bill Photo' }[k]}</button>)}</div>}
    {kind === 'sale' ? <><Sale toast={toast} parties={parties.filter(x => x.group_code === 'sd')} /><datalist id="m-parties">{parties.filter(x => x.group_code === 'sd').map(x => <option key={x.id} value={x.name} />)}</datalist></>
    : kind !== 'bill' ? <Card>
      <L label={kind === 'receipt' ? 'Received From' : 'Paid To'}><input list="m-parties" value={f.party} onChange={e => setF({ ...f, party: e.target.value })} autoComplete="off" /></L>
      <datalist id="m-parties">{parties.map(x => <option key={x.id} value={x.name} />)}</datalist>
      <L label="Amount (₹)"><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></L>
      <L label={kind === 'receipt' ? 'Into' : 'From'}><select value={f.money} onChange={e => setF({ ...f, money: e.target.value })}>{money.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></L>
      <L label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></L>
      <L label="Note"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></L>
      <button className="m-btn p wide" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
    </Card> : <Card>
      <p className="m-sub">Take a photo of a purchase bill. Numera reads it and makes a draft for you to post.</p>
      <label className="m-btn p wide m-file">{busy ? 'Reading…' : 'Take or Choose Photo'}<input type="file" accept="image/*,application/pdf" capture="environment" disabled={busy} onChange={e => scan(e.target.files?.[0])} /></label>
      {bill && <div className="m-item">
        <Row a={bill.party?.name || out.supplier_name || 'Supplier not found'} b={out.bill_no || ''} sub={bill.posted ? 'Posted automatically (trusted supplier)' : `${(bill.problems || []).length} point${(bill.problems || []).length === 1 ? '' : 's'} to check`} />
        {(bill.problems || []).map((p: any, i: number) => <p key={i} className="m-warn">{p.text || String(p)}</p>)}
        {!bill.posted && !(bill.problems || []).some((p: any) => p.block) && <button className="m-btn p wide" disabled={busy} onClick={postBill}>Post Bill</button>}
        {!bill.posted && <p className="m-sub">You can also open it later in AI Tools (AIB1) on the computer.</p>}
      </div>}
    </Card>}
  </>;
}


/* ---------- Quick sale invoice ---------- */
function Sale({ toast, parties }: { toast: (t: string) => void; parties: any[] }) {
  const items = useLoad<any[]>('/api/items');
  const blank = () => ({ item: '', qty: '1', rate: '' });
  const [party, setParty] = useState(''); const [date, setDate] = useState(today()); const [lines, setLines] = useState([blank()]);
  const [busy, setBusy] = useState(false); const [total, setTotal] = useState<number | null>(null);
  const find = (n: string) => (items.data || []).find(i => i.name.toLowerCase() === n.trim().toLowerCase() || (i.code || '').toLowerCase() === n.trim().toLowerCase());
  const set = (i: number, k: string, v: string) => { setTotal(null); setLines(lines.map((l, j) => { if (j !== i) return l; const n = { ...l, [k]: v }; if (k === 'item') { const it = find(v); if (it && !l.rate) n.rate = String(it.sale_rate || ''); } return n; })); };
  const body = () => {
    const p = parties.find(x => x.name.toLowerCase() === party.trim().toLowerCase()); if (!p) throw new Error('Choose the customer from the list');
    const used = lines.filter(l => l.item.trim());
    if (!used.length) throw new Error('Add an item');
    return { kind: 'sales', date, party_id: p.id, narration: 'From the phone app', lines: used.map((l, i) => { const it = find(l.item); if (!it) throw new Error(`Line ${i + 1}: choose the item from the list`); if (!(Number(l.qty) > 0)) throw new Error(`Line ${i + 1}: give the quantity`); return { item_id: it.id, qty: Number(l.qty), rate: Number(l.rate) || 0, uqc: it.uqc || undefined }; }) };
  };
  const preview = async () => { try { const r = await send('POST', '/api/invoices/preview', body()); setTotal(r.doc?.totals?.total ?? r.totals?.total ?? null); } catch (e: any) { toast(e.message); } };
  const save = async () => { setBusy(true); try { const b = body(); const r = await saveOrKeep(`Sale invoice to ${party.trim()}`, [{ method: 'POST', url: '/api/invoices', body: b }]); toast(r ? `Invoice ${r[0].number} saved` : KEPT); setParty(''); setLines([blank()]); setTotal(null); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <Card>
    <L label="Customer"><input list="m-parties" value={party} onChange={e => { setParty(e.target.value); setTotal(null); }} autoComplete="off" /></L>
    <datalist id="m-items">{(items.data || []).filter(i => i.is_active !== false).map(i => <option key={i.id} value={i.name} />)}</datalist>
    {lines.map((l, i) => <div key={i} className="m-item">
      <L label={`Item ${i + 1}`}><input list="m-items" value={l.item} onChange={e => set(i, 'item', e.target.value)} autoComplete="off" /></L>
      <div className="m-two"><L label="Quantity"><input inputMode="decimal" value={l.qty} onChange={e => set(i, 'qty', e.target.value)} /></L>
        <L label="Rate (₹)"><input inputMode="decimal" value={l.rate} onChange={e => set(i, 'rate', e.target.value)} /></L></div>
    </div>)}
    <button className="m-btn wide" onClick={() => setLines([...lines, blank()])}>Add Another Item</button>
    <L label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></L>
    {total != null && <div className="m-total"><span>Total with GST</span><span>₹ {inr(total, 2)}</span></div>}
    <div className="m-btns"><button className="m-btn" onClick={preview}>Work Out Total</button><button className="m-btn p" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save Invoice'}</button></div>
  </Card>;
}

/* ---------- Ask ---------- */
function Ask() {
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [log, setLog] = useState<{ q: string; a: string }[]>([]);
  const ask = async () => {
    if (q.trim().length < 2) return; setBusy(true);
    try { const r = await send('POST', '/api/ai/ask', { question: q }); setLog([{ q, a: r.answer }, ...log]); setQ(''); }
    catch (e: any) { setLog([{ q, a: e.message }, ...log]); } finally { setBusy(false); }
  };
  return <>
    <Card><L label="Ask About Your Books"><textarea rows={3} value={q} onChange={e => setQ(e.target.value)} placeholder="How much does Sharma Traders owe us?" /></L>
      <button className="m-btn p wide" disabled={busy} onClick={ask}>{busy ? 'Thinking…' : 'Ask'}</button></Card>
    {log.map((x, i) => <Card key={i}><p className="m-q">{x.q}</p><p className="m-ans">{x.a}</p></Card>)}
  </>;
}

/* ---------- Leads (sales) ---------- */
function Leads({ toast }: { toast: (t: string) => void }) {
  const l = useLoad<any[]>('/api/leads'); const [open, setOpen] = useState<any>(null); const [add, setAdd] = useState(false);
  const [n, setN] = useState({ name: '', firm: '', phone: '', need: '' }); const [act, setAct] = useState({ kind: 'call', text: '', next: '' });
  const live = (l.data || []).filter(x => !['won', 'lost'].includes(x.stage));
  const create = async () => { try { toast(await saveOrKeep(`New lead ${n.name}`, [{ method: 'POST', url: '/api/leads', body: n }]) ? 'Lead added' : KEPT); setAdd(false); setN({ name: '', firm: '', phone: '', need: '' }); l.reload(); } catch (e: any) { toast(e.message); } };
  const log = async () => { try { toast(await saveOrKeep(`${act.kind} with ${open.name}`, [{ method: 'POST', url: `/api/leads/${open.id}/activity`, body: { kind: act.kind, text: act.text, next_follow_up: act.next || undefined } }]) ? 'Saved' : KEPT); setOpen(null); setAct({ kind: 'call', text: '', next: '' }); l.reload(); } catch (e: any) { toast(e.message); } };
  if (open) return <Card push title={open.name} right={<button className="m-link" onClick={() => setOpen(null)}>Close</button>}>
    <p className="m-sub">{[open.firm, open.city, open.need].filter(Boolean).join(' · ')}</p>
    {open.phone && <a className="m-btn wide" href={'tel:' + open.phone}>Call {open.phone}</a>}
    <L label="What Happened"><select value={act.kind} onChange={e => setAct({ ...act, kind: e.target.value })}>{['call', 'visit', 'whatsapp', 'email', 'meeting', 'note'].map(k => <option key={k} value={k}>{k}</option>)}</select></L>
    <L label="Notes"><textarea rows={3} value={act.text} onChange={e => setAct({ ...act, text: e.target.value })} /></L>
    <L label="Next Follow-Up"><input type="date" value={act.next} onChange={e => setAct({ ...act, next: e.target.value })} /></L>
    <button className="m-btn p wide" onClick={log}>Save</button>
  </Card>;
  return <>
    {add ? <Card title="New Lead" push right={<button className="m-link" onClick={() => setAdd(false)}>Close</button>}>
      <L label="Contact Name"><input value={n.name} onChange={e => setN({ ...n, name: e.target.value })} /></L>
      <L label="Firm"><input value={n.firm} onChange={e => setN({ ...n, firm: e.target.value })} /></L>
      <L label="Phone"><input inputMode="tel" value={n.phone} onChange={e => setN({ ...n, phone: e.target.value })} /></L>
      <L label="Needs"><input value={n.need} onChange={e => setN({ ...n, need: e.target.value })} /></L>
      <button className="m-btn p wide" onClick={create}>Add Lead</button>
    </Card> : <button className="m-btn p wide" onClick={() => setAdd(true)}>New Lead</button>}
    <Card title="Open Leads">{l.err ? <Empty>{l.err}</Empty> : !l.data ? null : !live.length ? <Empty>No open leads.</Empty> : live.map(x =>
      <Row key={x.id} a={x.name + (x.firm ? ' · ' + x.firm : '')} b={x.value ? '₹ ' + inr(x.value) : ''} onClick={() => setOpen(x)}
        sub={<>{x.stage}{x.next_follow_up ? <span className={x.next_follow_up <= today() ? 'm-due' : ''}> · follow up {ddmmyyyy(x.next_follow_up)}</span> : ''}</>} />)}</Card>
  </>;
}

/* ---------- Stock (store) ---------- */
function Stock() {
  const s = useLoad<any>('/api/stock/summary'); const [q, setQ] = useState('');
  const rows = (s.data?.rows || []).filter((r: any) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  return <Card title="Stock in Hand" right={s.data?.belowReorder ? <span className="m-chip m-pending">{s.data.belowReorder} to reorder</span> : undefined}>
    <input className="m-search" placeholder="Find item" value={q} onChange={e => setQ(e.target.value)} />
    {s.err ? <Empty>{s.err}</Empty> : rows.slice(0, 200).map((r: any) => <Row key={r.item_id || r.id || r.name} a={r.name} b={`${inr(r.qty, 2)} ${r.unit || ''}`}
      sub={r.reorder != null && r.qty < r.reorder ? <span className="m-due">Below reorder level {inr(r.reorder)}</span> : undefined} />)}
  </Card>;
}

/* ---------- Gate (guard) ---------- */
function Gate({ toast }: { toast: (t: string) => void }) {
  const v = useLoad<any[]>('/api/visitors'); const [n, setN] = useState({ kind: 'visitor', name: '', phone: '', from_company: '', purpose: '', host_name: '', vehicle_no: '' });
  const [add, setAdd] = useState(false);
  const rows = Array.isArray(v.data) ? v.data : (v.data as any)?.rows || [];
  const inside = rows.filter((x: any) => x.status === 'in'); const expected = rows.filter((x: any) => x.status === 'expected');
  const call = async (url: string, body: any, ok: string, who = '') => { try { const r = (await saveOrKeep(`${ok}${who ? ': ' + who : ''}`, [{ method: 'POST', url, body }]))?.[0]; toast(r ? ok + (r?.pass_no ? ' · pass ' + r.pass_no : '') : KEPT); v.reload(); return true; } catch (e: any) { toast(e.message); return false; } };
  return <>
    {add ? <Card title="New Entry" push right={<button className="m-link" onClick={() => setAdd(false)}>Close</button>}>
      <L label="Kind"><select value={n.kind} onChange={e => setN({ ...n, kind: e.target.value })}><option value="visitor">Visitor</option><option value="vehicle">Vehicle</option><option value="material_in">Material In</option><option value="material_out">Material Out</option></select></L>
      <L label="Name"><input value={n.name} onChange={e => setN({ ...n, name: e.target.value })} /></L>
      <L label="Phone"><input inputMode="tel" value={n.phone} onChange={e => setN({ ...n, phone: e.target.value })} /></L>
      <L label="From (Company)"><input value={n.from_company} onChange={e => setN({ ...n, from_company: e.target.value })} /></L>
      <L label="To Meet"><input value={n.host_name} onChange={e => setN({ ...n, host_name: e.target.value })} /></L>
      <L label="Purpose"><input value={n.purpose} onChange={e => setN({ ...n, purpose: e.target.value })} /></L>
      {n.kind !== 'visitor' && <L label="Vehicle No."><input value={n.vehicle_no} onChange={e => setN({ ...n, vehicle_no: e.target.value.toUpperCase() })} /></L>}
      <button className="m-btn p wide" onClick={async () => { if (await call('/api/visitors', n, 'Checked in', n.name)) { setAdd(false); setN({ ...n, name: '', phone: '', from_company: '', purpose: '', host_name: '', vehicle_no: '' }); } }}>Check In</button>
    </Card> : <button className="m-btn p wide" onClick={() => setAdd(true)}>New Visitor or Vehicle</button>}
    <Card title={`Inside Now (${inside.length})`}>{v.err ? <Empty>{v.err}</Empty> : !inside.length ? <Empty>Nobody is inside.</Empty> : inside.map((x: any) =>
      <div key={x.id} className="m-item"><Row a={x.name} b={x.pass_no} sub={[x.from_company, x.host && 'to meet ' + x.host, x.vehicle_no].filter(Boolean).join(' · ')} />
        <div className="m-btns"><button className="m-btn" onClick={() => call('/api/visitors/out', { id: x.id }, 'Checked out', x.name)}>Check Out</button></div></div>)}</Card>
    {!!expected.length && <Card title="Expected Today">{expected.map((x: any) =>
      <div key={x.id} className="m-item"><Row a={x.name} sub={[x.from_company, x.host && 'to meet ' + x.host].filter(Boolean).join(' · ')} />
        <div className="m-btns"><button className="m-btn" onClick={() => call(`/api/visitors/${x.id}/in`, {}, 'Checked in', x.name)}>Arrived</button></div></div>)}</Card>}
  </>;
}

/* ---------- Hire (rental yard and drivers, RNT-08) ---------- */
const COND: Record<string, string> = { ok: 'OK', clean: 'Needs cleaning', damaged: 'Damaged', missing: 'Missing' };
function Hire({ toast }: { toast: (t: string) => void }) {
  const v = useLoad<any[]>('/api/rent/to-deliver'); const rq = useLoad<any>('/api/rent/requests?status=new');
  const [job, setJob] = useState<any>(null); const [f, setF] = useState<any>(null); const [busy, setBusy] = useState(false);
  const rows = Array.isArray(v.data) ? v.data : []; const T = today();
  const pickups = (rq.data?.requests ?? []).filter((r: any) => r.kind === 'pickup');
  const toSend = rows.filter((b: any) => b.pending.length && b.start_on <= addD(T, 2)); const onSite = rows.filter((b: any) => b.on_hire > 0);
  const open = async (b: any, kind: 'out' | 'in') => { try { const d = await api(`/api/rent/bookings/${b.id}/on-hire`); setJob({ ...d, kind, address: b.site_address });
    setF({ vehicle: '', driver: '', received_by: '', lines: d.lines.map((l: any) => ({ line_id: l.id, qty: kind === 'out' ? String(Math.max(0, l.qty - l.delivered)) : String(l.on_hire), unit_ids: [] as string[], units: l.units.map((u: any) => ({ unit_id: u.id, back: false, meter: '', condition: 'ok', note: '' })), condition: 'ok', note: '' })) }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setBusy(true); try {
    const lines = job.kind === 'out' ? f.lines.map((l: any) => ({ line_id: l.line_id, qty: Number(l.qty) || 0, unit_ids: l.unit_ids }))
      : f.lines.flatMap((l: any, i: number) => job.lines[i].track === 'unit' ? l.units.filter((u: any) => u.back).map((u: any) => ({ line_id: l.line_id, unit_id: u.unit_id, meter: u.meter, condition: u.condition, note: u.note }))
        : Number(l.qty) > 0 ? [{ line_id: l.line_id, qty: Number(l.qty), condition: l.condition, note: l.note }] : []);
    const what = job.kind === 'out' ? 'Delivered' : 'Taken back';
    const r = (await saveOrKeep(`${what}: ${job.number}`, [{ method: 'POST', url: `/api/rent/bookings/${job.id}/${job.kind === 'out' ? 'deliver' : 'return'}`, body: { date: T, vehicle: f.vehicle, driver: f.driver, received_by: f.received_by, lines } }]))?.[0];
    toast(r ? `${what}: ${r.number}${r.charges ? ` · charges ₹${inr(r.charges)}` : ''}` : KEPT); setJob(null); setF(null); v.reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const setLine = (i: number, x: any) => setF({ ...f, lines: f.lines.map((l: any, j: number) => j === i ? { ...l, ...x } : l) });
  if (job && f) return <Card title={`${job.kind === 'out' ? 'Deliver' : 'Take Back'} ${job.number}`} sn="MHR1-1" push right={<button className="m-link" onClick={() => setJob(null)}>Close</button>}>
    <Row a={job.customer} sub={[job.site, job.address].filter(Boolean).join(' · ')} />
    {job.lines.map((l: any, i: number) => <div key={l.id} className="m-item">
      <Row a={l.item} b={job.kind === 'out' ? `${r2(l.qty - l.delivered)} to send` : `${l.on_hire} on site`} />
      {l.track === 'unit' ? (job.kind === 'out'
        ? job.free_units.filter((u: any) => u.rent_item_id === l.rent_item_id).map((u: any) => <label key={u.id} className="m-check"><input type="checkbox" checked={f.lines[i].unit_ids.includes(u.id)}
            onChange={e => setLine(i, { unit_ids: e.target.checked ? [...f.lines[i].unit_ids, u.id] : f.lines[i].unit_ids.filter((x: string) => x !== u.id) })} /> {u.unit_no}{u.depot ? ` · ${u.depot}` : ''}</label>)
        : f.lines[i].units.map((u: any, k: number) => { const set = (x: any) => setLine(i, { units: f.lines[i].units.map((y: any, n: number) => n === k ? { ...y, ...x } : y) });
            return <div key={u.unit_id}><label className="m-check"><input type="checkbox" checked={u.back} onChange={e => set({ back: e.target.checked })} /> {l.units[k].unit_no} back</label>
              {u.back && <><L label="Hour Meter"><input inputMode="decimal" value={u.meter} onChange={e => set({ meter: e.target.value })} placeholder={l.units[k].meter_out != null ? `out at ${l.units[k].meter_out}` : ''} /></L>
                <L label="Condition"><select value={u.condition} onChange={e => set({ condition: e.target.value })}>{Object.entries(COND).map(([k2, n]) => <option key={k2} value={k2}>{n}</option>)}</select></L>
                {u.condition !== 'ok' && <L label="What Is Wrong"><input value={u.note} onChange={e => set({ note: e.target.value })} /></L>}</>}</div>; }))
        : <><L label={`Quantity (${l.uqc})`}><input inputMode="decimal" value={f.lines[i].qty} onChange={e => setLine(i, { qty: e.target.value })} /></L>
          {job.kind === 'in' && <><L label="Condition"><select value={f.lines[i].condition} onChange={e => setLine(i, { condition: e.target.value })}>{Object.entries(COND).map(([k2, n]) => <option key={k2} value={k2}>{n}</option>)}</select></L>
            {f.lines[i].condition !== 'ok' && <L label="What Is Wrong"><input value={f.lines[i].note} onChange={e => setLine(i, { note: e.target.value })} /></L>}</>}</>}
    </div>)}
    <L label="Vehicle No."><input value={f.vehicle} onChange={e => setF({ ...f, vehicle: e.target.value.toUpperCase() })} /></L>
    <L label="Driver"><input value={f.driver} onChange={e => setF({ ...f, driver: e.target.value })} /></L>
    <L label={job.kind === 'out' ? 'Received By (at Site)' : 'Handed Over By'}><input value={f.received_by} onChange={e => setF({ ...f, received_by: e.target.value })} /></L>
    <button className="m-btn p wide" disabled={busy} onClick={save}>{job.kind === 'out' ? 'Save Challan' : 'Save Return Note'}</button>
  </Card>;
  return <>
    {!!pickups.length && <Card title={`Pickups Asked (${pickups.length})`} sn="MHR1-2">{pickups.map((r: any) => { const b = rows.find((x: any) => x.id === r.booking_id);
      return <div key={r.id} className="m-item"><Row a={r.customer || r.name} b={r.start_on ? ddmmyyyy(r.start_on) : ''} sub={[r.booking, r.note].filter(Boolean).join(' · ')} />
        {b && <div className="m-btns"><button className="m-btn" onClick={() => open(b, 'in')}>Take Back</button></div>}</div>; })}</Card>}
    <Card title={`To Deliver (${toSend.length})`} sn="MHR1-3">{v.err ? <Empty>{v.err}</Empty> : !toSend.length ? <Empty>Nothing to send in the next two days.</Empty> : toSend.map((b: any) =>
      <div key={b.id} className="m-item"><Row a={b.customer} b={ddmmyyyy(b.start_on)} sub={[b.number, b.site, b.pending.map((p: any) => `${p.qty} ${p.item}`).join(', ')].filter(Boolean).join(' · ')} />
        {b.site_address && <p className="m-sub">{b.site_address}</p>}<div className="m-btns">{b.site_address && <a className="m-btn" href={`https://maps.google.com/?q=${encodeURIComponent(b.site_address)}`} target="_blank" rel="noreferrer">Map</a>}<button className="m-btn p" onClick={() => open(b, 'out')}>Deliver</button></div></div>)}</Card>
    <Card title={`On Site (${onSite.length})`} sn="MHR1-4">{!onSite.length ? <Empty>Nothing is on hire.</Empty> : onSite.map((b: any) =>
      <div key={b.id} className="m-item"><Row a={b.customer} b={b.overdue_days ? <span className="m-due">{b.overdue_days} days late</span> : `till ${ddmmyyyy(b.end_on)}`} sub={[b.number, b.site].filter(Boolean).join(' · ')} />
        <div className="m-btns"><button className="m-btn" onClick={() => open(b, 'in')}>Take Back</button></div></div>)}</Card>
  </>;
}
const addD = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- Me: leave, payslips, claims ---------- */
function MeTab({ me, toast, onSignOut }: { me: Me; toast: (t: string) => void; onSignOut: () => void }) {
  const e = useLoad<any>('/api/me/employee'); const lv = useLoad<any>(on('hrms') ? '/api/me/leaves' : null); const ps = useLoad<any[]>(on('payroll') ? '/api/me/payslips' : null);
  const cl = useLoad<any[]>(e.data?.employee && on('claims') ? '/api/claims' : null);
  const tv = useLoad<any>(e.data?.employee && on('claims') ? '/api/me/travel' : null); const [trip, setTrip] = useState<any>(null);
  const [view, setView] = useState<'' | 'leave' | 'slip' | 'claim' | 'trip' | 'tripclaim' | 'att' | 'letter' | 'resign'>(''); const [slip, setSlip] = useState<any>(null);
  // HR-13..16: attendance corrections, letters, items with me, training, resignation
  const hr = !!e.data?.employee && on('hrms'); const ar = useLoad<any>(hr ? '/api/me/att-requests' : null); const lt = useLoad<any[]>(hr ? '/api/me/letters' : null);
  const as = useLoad<any[]>(hr ? '/api/me/assets' : null); const tr = useLoad<any>(hr ? '/api/me/trainings' : null); const ex = useLoad<any>(hr ? '/api/me/exit' : null);
  const [af, setAf] = useState({ date: today(), kind: 'missed_punch', in_time: '', out_time: '', reason: '' }); const [letter, setLetter] = useState<any>(null);
  const [rf, setRf] = useState({ resign_on: today(), reason: '', sure: false });
  const askAtt = async () => { try { await send('POST', '/api/me/att-requests', af); toast('Sent to your manager'); setView(''); ar.reload(); } catch (x: any) { toast(x.message); } };
  const resign = async () => { try { const r = await send('POST', '/api/me/resign', rf); toast(`Resignation sent: last day ${ddmmyyyy(r.last_day)}`); setView(''); ex.reload(); } catch (x: any) { toast(x.message); } };
  const withdraw = async () => { try { await send('POST', '/api/me/exit/withdraw', {}); toast('Resignation withdrawn'); ex.reload(); } catch (x: any) { toast(x.message); } };
  const [lf, setLf] = useState({ type: '', from_date: today(), to_date: today(), half_day: false, reason: '' });
  const emp = e.data?.employee; const bal: any[] = e.data?.leave || [];
  const mine = (cl.data || []).filter(x => x.code === emp?.code);
  const applyLeave = async () => { try { toast(await saveOrKeep(`Leave from ${ddmmyyyy(lf.from_date)}`, [{ method: 'POST', url: '/api/hr/leaves', body: { ...lf, type: lf.type || bal[0]?.code } }]) ? 'Leave applied' : KEPT); setView(''); lv.reload(); e.reload(); } catch (x: any) { toast(x.message); } };
  const cancel = async (id: string) => { try { toast(await saveOrKeep('Cancel leave request', [{ method: 'POST', url: `/api/hr/leaves/${id}/cancel`, body: {} }]) ? 'Request cancelled' : KEPT); lv.reload(); e.reload(); } catch (x: any) { toast(x.message); } };
  const openSlip = async (id: string) => { try { setSlip(await api(`/api/me/payslips/${id}`)); setView('slip'); } catch (x: any) { toast(x.message); } };

  if (view === 'leave') return <Card sn="MME1-1" push title="Apply for Leave" right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <L label="Leave Type"><select value={lf.type || bal[0]?.code} onChange={x => setLf({ ...lf, type: x.target.value })}>{bal.map(b => <option key={b.code} value={b.code}>{b.name}{b.paid !== false ? ` (${Math.max(b.balance - b.pending, 0)} left)` : ''}</option>)}</select></L>
    <L label="From"><input type="date" value={lf.from_date} onChange={x => setLf({ ...lf, from_date: x.target.value, to_date: x.target.value > lf.to_date ? x.target.value : lf.to_date })} /></L>
    <L label="To"><input type="date" value={lf.to_date} onChange={x => setLf({ ...lf, to_date: x.target.value })} /></L>
    <label className="m-check"><input type="checkbox" checked={lf.half_day} onChange={x => setLf({ ...lf, half_day: x.target.checked, to_date: lf.from_date })} /> Half day</label>
    <L label="Reason"><input value={lf.reason} onChange={x => setLf({ ...lf, reason: x.target.value })} /></L>
    <button className="m-btn p wide" onClick={applyLeave}>Apply</button>
  </Card>;
  if (view === 'slip' && slip) return <Card sn="MME1-2" push title={`Payslip · ${slip.month_name}`} right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <p className="m-sub">{slip.name} · {slip.code}{slip.designation ? ' · ' + slip.designation : ''} · paid days {slip.paid_days} of {slip.month_days}</p>
    {(slip.lines || []).filter((x: any) => x.kind !== 'employer' && x.amount).map((x: any, i: number) =>
      <Row key={i} a={x.name} b={(x.kind === 'deduction' ? '− ' : '') + inr(x.amount, 2)} />)}
    <Row a="Gross" b={inr(slip.gross, 2)} /><Row a="Deductions" b={inr(slip.deductions, 2)} />
    <div className="m-total"><span>Net Pay</span><span>₹ {inr(slip.net, 2)}</span></div>
    {slip.bank && <p className="m-sub">Paid to {slip.bank.name || 'bank'} account {slip.bank.acno}</p>}
  </Card>;
  if (view === 'att') return <Card sn="MME1-6" push title="Correct Attendance" right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <p className="m-sub">For a day in the last 30 days. Your manager approves it; then the day is marked present.</p>
    <L label="Date"><input type="date" value={af.date} max={today()} onChange={x => setAf({ ...af, date: x.target.value })} /></L>
    <L label="What Happened"><select value={af.kind} onChange={x => setAf({ ...af, kind: x.target.value })}><option value="missed_punch">Missed punch</option><option value="on_duty">On duty outside</option><option value="wfh">Worked from home</option></select></L>
    <L label="In Time"><input type="time" value={af.in_time} onChange={x => setAf({ ...af, in_time: x.target.value })} /></L>
    <L label="Out Time"><input type="time" value={af.out_time} onChange={x => setAf({ ...af, out_time: x.target.value })} /></L>
    <L label="Reason"><input value={af.reason} onChange={x => setAf({ ...af, reason: x.target.value })} /></L>
    <button className="m-btn p wide" onClick={askAtt}>Send to Manager</button>
  </Card>;
  if (view === 'letter' && letter) return <Card sn="MME1-7" push title={letter.title} right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <p className="m-sub">{letter.number} · {ddmmyyyy(letter.issued_on)}</p><div className="m-letter">{letter.body}</div>
  </Card>;
  if (view === 'resign') return <Card sn="MME1-8" push title="Resign" right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <p className="m-sub">Your notice period comes from your grade. HR accepts the resignation and confirms your last day; until then you can withdraw it.</p>
    <L label="Resignation Date"><input type="date" value={rf.resign_on} min={today()} onChange={x => setRf({ ...rf, resign_on: x.target.value })} /></L>
    <L label="Reason"><input value={rf.reason} onChange={x => setRf({ ...rf, reason: x.target.value })} /></L>
    <label className="m-check"><input type="checkbox" checked={rf.sure} onChange={x => setRf({ ...rf, sure: x.target.checked })} /> I want to resign</label>
    <button className="m-btn p wide" disabled={!rf.sure} onClick={resign}>Send Resignation</button>
  </Card>;
  if (view === 'claim') return <ClaimForm toast={toast} close={() => { setView(''); cl.reload(); }} />;
  if (view === 'trip') return <TripForm toast={toast} modes={tv.data?.modes || {}} allowed={tv.data?.policy?.modes} close={() => { setView(''); tv.reload(); }} />;
  if (view === 'tripclaim' && trip) return <TripClaimForm toast={toast} trip={trip} policy={tv.data?.policy} close={() => { setView(''); setTrip(null); tv.reload(); cl.reload(); }} />;

  return <>
    <Card title={me.name}><p className="m-sub">{emp ? [emp.code, emp.designation, emp.department, emp.manager && 'reports to ' + emp.manager].filter(Boolean).join(' · ') : me.email}</p></Card>
    {emp ? <>
      {on('hrms') && <><Card title="Leave" right={<button className="m-link" onClick={() => setView('leave')}>Apply</button>}>
        {bal.filter(b => b.paid !== false).map(b => <Row key={b.code} a={b.name} b={`${b.balance} days`} sub={b.pending ? `${b.pending} waiting for approval` : undefined} />)}
        {(lv.data?.mine || []).slice(0, 6).map((r: any) => <div key={r.id} className="m-item"><Row a={`${r.type_name} · ${r.days} d`} b={<Chip s={r.status} />} sub={ddmmyyyy(r.from_date) + (r.to_date !== r.from_date ? ' to ' + ddmmyyyy(r.to_date) : '')} />
          {r.status === 'pending' && <div className="m-btns"><button className="m-btn" onClick={() => cancel(r.id)}>Cancel Request</button></div>}</div>)}
      </Card>
      <Card title="Attendance Corrections" right={<button className="m-link" onClick={() => setView('att')}>Ask</button>}>
        {!ar.data ? null : !ar.data.mine.length ? <Empty>Missed a punch or worked outside? Ask here.</Empty> : ar.data.mine.slice(0, 5).map((r: any) => <Row key={r.id} a={`${ddmmyyyy(r.date)} · ${ATT_KIND[r.kind]}`} b={<Chip s={r.status} />} sub={r.note || r.reason} />)}
      </Card></>}
      {on('payroll') && <Card title="Payslips">{!ps.data ? null : !ps.data.length ? <Empty>No payslips yet.</Empty> : ps.data.map(s => <Row key={s.id} a={s.month_name} b={'₹ ' + inr(s.net, 2)} onClick={() => openSlip(s.id)} />)}</Card>}
      {on('claims') && <><Card title="Trips" right={<button className="m-link" onClick={() => setView('trip')}>New</button>}>
        {!tv.data ? null : !tv.data.trips.length ? <Empty>No trips yet. Ask for one before you travel.</Empty> : tv.data.trips.slice(0, 8).map((x: any) => <div key={x.id} className="m-item">
          <Row a={`${x.from_city} to ${x.to_city}`} b={<Chip s={x.status} />} sub={`${x.number} · ${ddmmyyyy(x.start_date)}${x.days > 1 ? ` · ${x.days} days` : ''}${x.advance_paid ? ` · advance ₹ ${inr(x.advance_paid, 2)}` : ''}${x.recover_amount ? ` · ₹ ${inr(x.recover_amount, 2)} from salary` : ''}`} />
          {x.status === 'approved' && <div className="m-btns"><button className="m-btn p" onClick={() => { setTrip(x); setView('tripclaim'); }}>Claim for Trip</button></div>}</div>)}
      </Card>
      <Card title="Expense Claims" right={<button className="m-link" onClick={() => setView('claim')}>New</button>}>
        {!cl.data ? null : !mine.length ? <Empty>No claims yet.</Empty> : mine.slice(0, 10).map(x => <Row key={x.id} a={x.title} b={<Chip s={x.status} />} sub={`${x.number} · ₹ ${inr(x.total, 2)}`} />)}
      </Card></>}
      {lt.data?.length ? <Card title="My Letters">{lt.data.map((l: any) => <Row key={l.id} a={l.title} b={ddmmyyyy(l.issued_on)} sub={l.number} onClick={() => { setLetter(l); setView('letter'); }} />)}</Card> : null}
      {as.data?.length ? <Card title="Items with Me">{as.data.map((x: any, i: number) => <Row key={i} a={x.description} b={x.returned_on ? 'Returned' : ''} sub={[x.serial_no, 'since ' + ddmmyyyy(x.issued_on)].filter(Boolean).join(' · ')} />)}</Card> : null}
      {tr.data && (tr.data.trainings.length || tr.data.skills.length) ? <Card title="Training and Skills">
        {tr.data.skills.map((x: any) => <Row key={x.name} a={x.name} b={`Level ${x.level}`} sub={x.certified_till ? 'Certified till ' + ddmmyyyy(x.certified_till) : undefined} />)}
        {tr.data.trainings.slice(0, 6).map((x: any) => <Row key={x.number} a={x.title} b={x.status === 'done' ? (x.attended ? 'Attended' : 'Missed') : ddmmyyyy(x.starts_on)} sub={`${x.number} · ${x.hours} h${x.score != null ? ' · score ' + x.score : ''}`} />)}
      </Card> : null}
      {ex.data && ex.data.status !== 'withdrawn' ? <Card sn="MME1-9" title="My Resignation">
        <Row a={`Last day ${ddmmyyyy(ex.data.last_day)}`} b={<Chip s={ex.data.status === 'raised' ? 'pending' : ex.data.status === 'cleared' ? 'approved' : 'submitted'} />} sub={`${ex.data.number} · ${ex.data.notice_days} days notice`} />
        {(ex.data.clearance || []).map((k: any, i: number) => <Row key={i} a={k.item} b={k.status} />)}
        {ex.data.status === 'raised' && <div className="m-btns"><button className="m-btn" onClick={withdraw}>Withdraw Resignation</button></div>}
      </Card> : null}
    </> : e.data && <Card><Empty>Your login is not linked to an employee record, so leave, payslips and claims are not shown. Ask the office to link it.</Empty></Card>}
    <PhoneCard toast={toast} />
    {emp && hr && ex.data !== undefined && !(ex.data && ['raised', 'accepted', 'cleared'].includes(ex.data.status)) && <button className="m-btn wide" onClick={() => setView('resign')}>Resign</button>}
    <button className="m-btn wide" onClick={() => { location.hash = '#/home'; }}>Open Full Screens</button>
    <button className="m-btn wide" onClick={onSignOut}>Sign Out</button>
  </>;
}

function ClaimForm({ toast, close }: { toast: (t: string) => void; close: () => void }) {
  const heads = useLoad<any[]>('/api/me/expense-heads');
  const [title, setTitle] = useState(''); const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState([{ date: today(), ledger_id: '', amount: '', note: '', file: null as File | null }]);
  const set = (i: number, k: string, v: any) => setLines(lines.map((l, j) => j === i ? { ...l, [k]: v } : l));
  const save = async (submit: boolean) => {
    setBusy(true);
    try {
      // One entry of several steps: the claim, each receipt, then sending it. Without signal the whole of it waits on the phone.
      const steps: { method: 'POST'; url: string; body: unknown }[] = [{ method: 'POST', url: '/api/claims', body: { title, pay_mode: 'bank', lines: lines.map(l => ({ date: l.date, ledger_id: l.ledger_id || heads.data?.[0]?.id, amount: Number(l.amount), note: l.note })) } }];
      for (const [i, l] of lines.entries()) if (l.file) steps.push({ method: 'POST', url: '/api/claims/{0}/receipts', body: { line_no: i + 1, name: l.file.name, mime: l.file.type || 'image/jpeg', data: await fileData(l.file) } });
      if (submit) steps.push({ method: 'POST', url: '/api/claims/{0}/submit', body: {} });
      const r = await saveOrKeep(`Expense claim ${title || ''}`.trim(), steps); const x = r?.[0];
      toast(!x ? KEPT : submit ? `Claim ${x.number} sent for approval` : `Claim ${x.number} saved`); close();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return <Card sn="MME1-3" title="New Expense Claim" push right={<button className="m-link" onClick={close}>Close</button>}>
    <L label="Title"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Client visit, Pune" /></L>
    {lines.map((l, i) => <div key={i} className="m-item">
      <L label={`Expense ${i + 1}`}><select value={l.ledger_id || heads.data?.[0]?.id || ''} onChange={e => set(i, 'ledger_id', e.target.value)}>{(heads.data || []).map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></L>
      <div className="m-two"><L label="Date"><input type="date" value={l.date} onChange={e => set(i, 'date', e.target.value)} /></L>
        <L label="Amount (₹)"><input inputMode="decimal" value={l.amount} onChange={e => set(i, 'amount', e.target.value)} /></L></div>
      <L label="Note"><input value={l.note} onChange={e => set(i, 'note', e.target.value)} /></L>
      <label className="m-btn m-file">{l.file ? 'Receipt: ' + l.file.name : 'Add Receipt Photo'}<input type="file" accept="image/*,application/pdf" capture="environment" onChange={e => set(i, 'file', e.target.files?.[0] || null)} /></label>
    </div>)}
    <button className="m-btn wide" onClick={() => setLines([...lines, { date: today(), ledger_id: '', amount: '', note: '', file: null }])}>Add Another Expense</button>
    <div className="m-btns"><button className="m-btn" disabled={busy} onClick={() => save(false)}>Save Draft</button><button className="m-btn p" disabled={busy} onClick={() => save(true)}>Send for Approval</button></div>
  </Card>;
}

/* ---------- Trips (HR-31): ask before travel, claim after it ---------- */
function TripForm({ toast, close, modes, allowed }: { toast: (t: string) => void; close: () => void; modes: Record<string, string>; allowed?: string[] }) {
  const ms = Object.entries(modes).filter(([k]) => !allowed || allowed.includes(k));
  const [f, setF] = useState({ purpose: '', from_city: '', to_city: '', start_date: today(), end_date: today(), mode: '', est_cost: '', advance: '' }); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true);
    try { const r = await saveOrKeep(`Trip to ${f.to_city}`, [{ method: 'POST', url: '/api/trips', body: { ...f, mode: f.mode || ms[0]?.[0], submit: true } }]); toast(r?.[0] ? `Trip ${r[0].number} sent for approval` : KEPT); close(); }
    catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <Card sn="MME1-4" title="New Trip" push right={<button className="m-link" onClick={close}>Close</button>}>
    <L label="Purpose"><input value={f.purpose} onChange={e => setF({ ...f, purpose: e.target.value })} placeholder="Dealer meet" /></L>
    <div className="m-two"><L label="From"><input value={f.from_city} onChange={e => setF({ ...f, from_city: e.target.value })} /></L><L label="To"><input value={f.to_city} onChange={e => setF({ ...f, to_city: e.target.value })} /></L></div>
    <div className="m-two"><L label="Leaving"><input type="date" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value, end_date: e.target.value > f.end_date ? e.target.value : f.end_date })} /></L><L label="Back"><input type="date" value={f.end_date} onChange={e => setF({ ...f, end_date: e.target.value })} /></L></div>
    <L label="Travel by"><select value={f.mode || ms[0]?.[0] || ''} onChange={e => setF({ ...f, mode: e.target.value })}>{ms.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></L>
    <div className="m-two"><L label="Estimated cost (₹)"><input inputMode="decimal" value={f.est_cost} onChange={e => setF({ ...f, est_cost: e.target.value })} /></L><L label="Advance wanted (₹)"><input inputMode="decimal" value={f.advance} onChange={e => setF({ ...f, advance: e.target.value })} /></L></div>
    <button className="m-btn p wide" disabled={busy} onClick={save}>Send for Approval</button>
  </Card>;
}
function TripClaimForm({ toast, close, trip, policy }: { toast: (t: string) => void; close: () => void; trip: any; policy: any }) {
  const heads = useLoad<any[]>('/api/me/expense-heads'); const [busy, setBusy] = useState(false); const [da, setDa] = useState(true);
  const blank = () => ({ kind: 'bill', date: trip.end_date < today() ? trip.end_date : today(), ledger_id: '', amount: '', km: '', vehicle: 'two', note: '', file: null as File | null });
  const [lines, setLines] = useState([blank()]); const set = (i: number, k: string, v: any) => setLines(lines.map((l, j) => j === i ? { ...l, [k]: v } : l));
  const daLine = da && policy?.da > 0 ? 1 : 0;
  const save = async () => { setBusy(true);
    try { const steps: { method: 'POST'; url: string; body: unknown }[] = [{ method: 'POST', url: `/api/trips/${trip.id}/claim`, body: { daily_allowance: da, pay_mode: 'bank',
        lines: lines.filter(l => l.kind === 'km' ? Number(l.km) > 0 : Number(l.amount) > 0).map(l => l.kind === 'km' ? { date: l.date, km: Number(l.km), vehicle: l.vehicle, note: l.note } : { kind: l.kind, date: l.date, ledger_id: l.ledger_id || undefined, amount: Number(l.amount), note: l.note }) } }];
      const kept = lines.filter(l => l.kind === 'km' ? Number(l.km) > 0 : Number(l.amount) > 0);
      for (const [i, l] of kept.entries()) if (l.file && l.kind !== 'km') steps.push({ method: 'POST', url: '/api/claims/{0}/receipts', body: { line_no: i + 1 + daLine, name: l.file.name, mime: l.file.type || 'image/jpeg', data: await fileData(l.file) } });
      steps.push({ method: 'POST', url: '/api/claims/{0}/submit', body: {} });
      const r = await saveOrKeep(`Claim for trip ${trip.number}`, steps); toast(r?.[0] ? `Claim ${r[0].number} sent for approval` : KEPT); close();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <Card sn="MME1-5" title={`Claim for ${trip.number}`} push right={<button className="m-link" onClick={close}>Close</button>}>
    <p className="m-sub">{trip.from_city} to {trip.to_city} · {trip.days} day{trip.days > 1 ? 's' : ''}{trip.advance_paid ? ` · advance ₹ ${inr(trip.advance_paid, 2)} will be set off` : ''}</p>
    {policy?.da > 0 && <label className="m-check"><input type="checkbox" checked={da} onChange={e => setDa(e.target.checked)} /> Daily allowance ₹ {inr(policy.da)} × {trip.days}</label>}
    {lines.map((l, i) => <div key={i} className="m-item">
      <L label={`Item ${i + 1}`}><select value={l.kind} onChange={e => set(i, 'kind', e.target.value)}><option value="bill">Bill (ticket, cab, food…)</option><option value="hotel">Hotel</option><option value="km">Own vehicle, kilometres</option></select></L>
      {l.kind === 'km' ? <div className="m-two"><L label="Kilometres"><input inputMode="decimal" value={l.km} onChange={e => set(i, 'km', e.target.value)} /></L>
          <L label="Vehicle"><select value={l.vehicle} onChange={e => set(i, 'vehicle', e.target.value)}><option value="two">Two-wheeler{policy?.two ? ` (₹ ${policy.two}/km)` : ''}</option><option value="four">Car{policy?.four ? ` (₹ ${policy.four}/km)` : ''}</option></select></L></div>
        : <><L label="For"><select value={l.ledger_id} onChange={e => set(i, 'ledger_id', e.target.value)}><option value="">Travelling Expenses</option>{(heads.data || []).map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></L>
          <L label="Amount (₹)"><input inputMode="decimal" value={l.amount} onChange={e => set(i, 'amount', e.target.value)} /></L></>}
      <div className="m-two"><L label="Date"><input type="date" value={l.date} onChange={e => set(i, 'date', e.target.value)} /></L><L label="Note"><input value={l.note} onChange={e => set(i, 'note', e.target.value)} /></L></div>
      {l.kind !== 'km' && <label className="m-btn m-file">{l.file ? 'Receipt: ' + l.file.name : 'Add Receipt Photo'}<input type="file" accept="image/*,application/pdf" capture="environment" onChange={e => set(i, 'file', e.target.files?.[0] || null)} /></label>}
    </div>)}
    <button className="m-btn wide" onClick={() => setLines([...lines, blank()])}>Add Another Item</button>
    <button className="m-btn p wide" disabled={busy} onClick={save}>Send Claim for Approval</button>
  </Card>;
}

/* ---------- Beat (SAL-31): today's outlets in order; check in, sell from the van, order, collect, check out ---------- */
const where = () => new Promise<{ lat?: number; lng?: number }>(ok => { if (!navigator.geolocation) return ok({});
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok({}), { timeout: 8000, maximumAge: 60000, enableHighAccuracy: true }); });
function Beat({ toast }: { toast: (t: string) => void }) {
  const d = useLoad<any>('/api/van/today'); const [cus, setCus] = useState<any>(null);
  if (d.data && !d.data.salesman) return <><Card title="Beat"><Empty>Your login is not linked to a salesman, so no beat is shown. The office links it in Sales › Field Sales (VAN1).</Empty></Card><Add toast={toast} role="sales" /></>;
  if (cus) return <Outlet toast={toast} cus={cus} reasons={d.data?.reasons || {}} van={!!d.data?.salesman?.van_godown_id} stock={d.data?.stock || []} close={() => { setCus(null); d.reload(); }} />;
  const t = d.data?.totals;
  return <>
    {d.err && <Card><Empty>{d.err}</Empty></Card>}
    {d.data && <Card title={`${d.data.salesman.name} · ${ddmmyyyy(d.data.on)}`}>
      <Row a="Outlets visited" b={String(t.calls)} /><Row a="Ordered" b={'₹ ' + inr(t.ordered, 2)} /><Row a="Sold from van" b={'₹ ' + inr(t.sold, 2)} /><Row a="Collected" b={'₹ ' + inr(t.collected, 2)} />
      {d.data.salesman.van && <p className="m-sub">{d.data.salesman.van}: {d.data.stock.length ? d.data.stock.map((x: any) => `${x.name} ${x.qty}`).join(' · ') : 'empty'}</p>}</Card>}
    {d.data && !d.data.beats.length && <Card><Empty>No beat for today. Pick any customer from Add, or ask the office to set beat days.</Empty></Card>}
    {(d.data?.beats || []).map((b: any) => <Card key={b.id} title={b.name}>
      {!b.customers.length ? <Empty>No outlets on this beat.</Empty> : b.customers.map((c: any, i: number) => { const last = c.calls[c.calls.length - 1];
        return <Row key={c.id} onClick={() => setCus({ ...c, beat: b.name })} a={`${i + 1}. ${c.name}`} b={last ? <Chip s={last.check_out_at ? (last.outcome || 'done') : 'at_outlet'} /> : undefined}
          sub={[c.city, c.balance ? `owes ₹ ${inr(c.balance, 2)}` : '', c.last_bill ? `last bill ${ddmmyyyy(c.last_bill)}` : ''].filter(Boolean).join(' · ')} />; })}
    </Card>)}
    {(d.data?.other_calls || []).length > 0 && <Card title="Other outlets today">{d.data.other_calls.map((k: any) => <Row key={k.id} a={k.customer} b={<Chip s={k.check_out_at ? (k.outcome || 'done') : 'at_outlet'} />} onClick={() => setCus({ id: k.customer_id, name: k.customer })} />)}</Card>}
  </>;
}
function Outlet({ toast, cus, reasons, van, stock, close }: { toast: (t: string) => void; cus: any; reasons: Record<string, string>; van: boolean; stock: any[]; close: () => void }) {
  const items = useLoad<any[]>('/api/items'); const [k, setK] = useState<any>(null); const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'' | 'sell' | 'order' | 'collect' | 'out'>('');
  const blank = () => ({ item: '', qty: '1', rate: '' }); const [lines, setLines] = useState([blank()]);
  const [amt, setAmt] = useState(''); const [pay, setPay] = useState('cash'); const [ref, setRef] = useState(''); const [why, setWhy] = useState(''); const [note, setNote] = useState('');
  const find = (n: string) => (items.data || []).find(i => i.name.toLowerCase() === n.trim().toLowerCase() || (i.code || '').toLowerCase() === n.trim().toLowerCase());
  const set = (i: number, f: string, v: string) => setLines(lines.map((l, j) => { if (j !== i) return l; const n = { ...l, [f]: v }; if (f === 'item') { const it = find(v); if (it && !l.rate) n.rate = String(it.sale_rate || ''); } return n; }));
  const open = (cus.calls || []).find((c: any) => !c.check_out_at);
  useEffect(() => { if (open) api(`/api/van/calls/${open.id}`).then(setK).catch((e: any) => toast(e.message)); }, []);
  const run = async (f: () => Promise<any>, ok: string) => { setBusy(true); try { const r = await f(); if (r?.id) setK({ ...k, ...r, bills: r.bills ?? k?.bills }); toast(ok); setMode(''); setLines([blank()]); setAmt(''); setRef(''); return r; } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const checkIn = () => run(async () => { const g = await where(); const r = await send('POST', '/api/van/calls', { customer_id: cus.id, ...g }); return { ...r, bills: (await api(`/api/van/calls/${r.id}`)).bills }; }, 'Checked in');
  const body = () => lines.filter(l => l.item.trim()).map((l, i) => { const it = find(l.item); if (!it) throw new Error(`Line ${i + 1}: choose the item from the list`); if (!(Number(l.qty) > 0)) throw new Error(`Line ${i + 1}: give the quantity`); return { item_id: it.id, qty: Number(l.qty), rate: Number(l.rate) || undefined }; });
  const refresh = async (r: any) => ({ ...r, bills: (await api(`/api/van/calls/${k.id}`)).bills });
  if (!k) return <Card sn="MBT1-1" push title={cus.name} right={<button className="m-link" onClick={close}>Back</button>}>
    <p className="m-sub">{[cus.beat, cus.city, cus.balance ? `owes ₹ ${inr(cus.balance, 2)}` : ''].filter(Boolean).join(' · ')}</p>
    {cus.phone && <a className="m-btn wide" href={`tel:${cus.phone}`}>Call {cus.phone}</a>}
    <button className="m-btn p wide" disabled={busy || !!open} onClick={checkIn}>{open ? 'Loading…' : 'Check In'}</button>
  </Card>;
  const done = k.ordered > 0 || k.sold > 0 || k.collected > 0;
  return <Card sn="MBT1-2" push title={k.customer} right={<button className="m-link" onClick={close}>Back</button>}>
    <p className="m-sub">In at {new Date(k.check_in_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}{k.lat ? ' · location saved' : ''}</p>
    {k.ordered > 0 && <Row a="Ordered" b={'₹ ' + inr(k.ordered, 2)} />}{k.sold > 0 && <Row a="Sold" b={'₹ ' + inr(k.sold, 2)} />}{k.collected > 0 && <Row a="Collected" b={'₹ ' + inr(k.collected, 2)} />}
    {(k.bills || []).length > 0 && <p className="m-sub">Bills due: {k.bills.map((b: any) => `${b.bill} ₹ ${inr(b.pending, 2)}`).join(' · ')}</p>}
    {!mode && <div className="m-btns"><button className="m-btn" onClick={() => setMode('order')}>Order</button>{(!van || stock.length > 0) && <button className="m-btn" onClick={() => setMode('sell')}>Sell</button>}<button className="m-btn" onClick={() => setMode('collect')}>Collect</button></div>}
    {(mode === 'sell' || mode === 'order') && <>
      {lines.map((l, i) => <div key={i} className="m-two"><L label={`Item ${i + 1}`}><input list="m-items" value={l.item} onChange={e => set(i, 'item', e.target.value)} /></L>
        <L label="Qty"><input inputMode="decimal" value={l.qty} onChange={e => set(i, 'qty', e.target.value)} /></L><L label="Rate"><input inputMode="decimal" value={l.rate} onChange={e => set(i, 'rate', e.target.value)} /></L></div>)}
      <datalist id="m-items">{(mode === 'sell' && van ? (items.data || []).filter(i => stock.some((x: any) => x.item_id === i.id)) : items.data || []).map(i => <option key={i.id} value={i.name} />)}</datalist>
      <button className="m-btn wide" onClick={() => setLines([...lines, blank()])}>Add Item</button>
      <div className="m-btns"><button className="m-btn" onClick={() => setMode('')}>Back</button><button className="m-btn p" disabled={busy} onClick={() => run(async () => refresh(await send('POST', `/api/van/calls/${k.id}/${mode}`, { lines: body() })), mode === 'sell' ? 'Invoice made' : 'Order taken')}>{mode === 'sell' ? 'Make Invoice' : 'Save Order'}</button></div></>}
    {mode === 'collect' && <>
      <div className="m-two"><L label="Amount (₹)"><input inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} /></L><L label="How"><select value={pay} onChange={e => setPay(e.target.value)}><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="upi">UPI</option></select></L></div>
      {pay !== 'cash' && <L label={pay === 'upi' ? 'UPI reference' : 'Cheque number'}><input value={ref} onChange={e => setRef(e.target.value)} /></L>}
      <div className="m-btns"><button className="m-btn" onClick={() => setMode('')}>Back</button><button className="m-btn p" disabled={busy} onClick={() => run(async () => refresh(await send('POST', `/api/van/calls/${k.id}/collect`, { amount: Number(amt), mode: pay, ref_no: ref })), 'Money received')}>Save Receipt</button></div></>}
    {!mode && <>
      {!done && <L label="No order because"><select value={why} onChange={e => setWhy(e.target.value)}><option value="">Choose…</option>{Object.entries(reasons).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></L>}
      <L label="Note"><input value={note} onChange={e => setNote(e.target.value)} /></L>
      <button className="m-btn p wide" disabled={busy} onClick={async () => { const r = await run(() => send('POST', `/api/van/calls/${k.id}/checkout`, { reason: why, note }), 'Checked out'); if (r) close(); }}>Check Out</button></>}
  </Card>;
}

/* ---------- Phone settings: notifications, install, entries waiting ---------- */
function PhoneCard({ toast }: { toast: (t: string) => void }) {
  const [st, setSt] = useState<PushState | null>(null); const [busy, setBusy] = useState(false);
  const inst = useInstall();
  useEffect(() => { pushState().then(setSt).catch(() => setSt('unsupported')); }, []);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast(ok); } catch (e: any) { toast(e.message); } finally { setBusy(false); setSt(await pushState().catch(() => 'unsupported' as PushState)); } };
  return <Card title="This Phone">
    <Row a="Notifications" b={st === 'on' ? <span className="m-chip m-approved">on</span> : st === 'off' ? <span className="m-chip">off</span> : undefined}
      sub={st === 'on' ? 'You hear when leave, claims or entries wait for you, and when yours are decided.' : st === 'off' ? 'Hear when something needs you, even with the app closed.'
        : st === 'denied' ? 'Blocked for Numera. Allow notifications in the phone\'s settings for this site.' : st === 'needs-install' ? 'On iPhone, add Numera to the Home Screen first, then turn them on there.'
        : st === 'unsupported' ? 'This browser cannot show notifications.' : ''} />
    {st === 'off' && <button className="m-btn p wide" disabled={busy} onClick={() => run(pushOn, 'Notifications are on')}>Turn On Notifications</button>}
    {st === 'on' && <div className="m-btns"><button className="m-btn" disabled={busy} onClick={() => run(pushOff, 'Notifications are off')}>Turn Off</button><button className="m-btn" disabled={busy} onClick={() => run(pushTest, 'Test sent')}>Send a Test</button></div>}
    {inst.kind === 'prompt' && <button className="m-btn wide" onClick={inst.install}>Install Numera as an App</button>}
    {inst.kind === 'ios' && <p className="m-sub">To use Numera like an app: tap Share, then Add to Home Screen.</p>}
  </Card>;
}

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
/** Entries kept on the phone without signal: what they are, and the server's reason if one was refused. */
function Waiting({ jobs, toast, close }: { jobs: Job[]; toast: (t: string) => void; close: () => void }) {
  const online = useOnline();
  return <div className="m-push"><Card title="Waiting to Send" right={<button className="m-link" onClick={close}>Close</button>}>
    {!jobs.length ? <Empty>Everything has been sent.</Empty> : jobs.map(j => <div key={j.id} className="m-item">
      <Row a={j.label} sub={<>{ago(j.at)}{j.done.length ? ` · ${j.done.length} of ${j.steps.length} parts sent` : ''}{j.error && <span className="m-due"> · {j.error}</span>}</>} />
      <div className="m-btns"><button className="m-btn" onClick={() => { if (confirm('Remove this entry from the phone? It will not be saved.')) removeJob(j.id); }}>Remove</button>
        <button className="m-btn p" disabled={!online} onClick={() => retryJob(j).then(r => toast(r.sent ? 'Sent' : r.failed ? 'Not saved: see the reason' : 'Still no signal'))}>Send Now</button></div>
    </div>)}
    {!online && <p className="m-sub">No signal now. These go by themselves when it is back.</p>}
  </Card></div>;
}

/* ---------- Company choice and the frame ---------- */
function ChooseCompany({ toast }: { toast: (t: string) => void }) {
  const cs = useLoad<any[]>('/api/companies');
  return <Card title="Choose Company">{(cs.data || []).map(c => <Row key={c.id} a={c.name} b="›" onClick={() => send('POST', '/api/session/company', { company_id: c.id }).then(clearFigures).then(() => location.reload()).catch(e => toast(e.message))} />)}</Card>;
}

/* Tab icons: simple line drawings in the text colour (currentColor). */
/* ---------- Drive (FLT-09): the driver's vehicle, papers, daily check, trip, fuel, defects and advance ---------- */
const dataUrl = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('Could not read the photo')); r.readAsDataURL(f); });
const docNote = (k: any) => !k ? undefined : k.status === 'expired' ? `expired ${-k.days} day${k.days === -1 ? '' : 's'} ago` : k.status === 'due' ? `ends in ${k.days} day${k.days === 1 ? '' : 's'}` : undefined;
function Drive({ toast }: { toast: (t: string) => void }) {
  const d = useLoad<any>('/api/fleet-driver/me'); const [view, setView] = useState(''); const [busy, setBusy] = useState(false);
  const [f, setF] = useState<any>({}); const [chk, setChk] = useState<Record<string, { ok: boolean; note: string }>>({}); const [photo, setPhoto] = useState<File | null>(null);
  const x = d.data; const v = x?.vehicle; const trip = x?.trip;
  const open = (k: string, init: any = {}) => { setF(init); setPhoto(null); setView(k); };
  const close = () => { setView(''); d.reload(); };
  const run = async (label: string, url: string, body: any, ok: string) => { setBusy(true);
    try { const r = await saveOrKeep(label, [{ method: 'POST', url, body }]); toast(r?.[0] ? ok : KEPT); close(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const back = <button className="m-link" onClick={() => setView('')}>Close</button>;
  if (d.err) return <Card title="Drive"><Empty>{d.err}</Empty></Card>;
  if (!x) return null;
  if (!x.driver) return <Card title="Drive"><Empty>Your login is not linked to a driver. The office links it in Fleet › Drivers (FDV1).</Empty></Card>;
  if (view === 'check') { const list: string[] = x.checklist; const all = list.every(i => chk[i]);
    return <Card sn="MDV1-1" push title="Daily Vehicle Check" right={back}>
      {list.map(i => <div key={i} className="m-item"><Row a={i} b={<span className="m-btns"><button className={'m-btn' + (chk[i]?.ok === true ? ' p' : '')} onClick={() => setChk({ ...chk, [i]: { ok: true, note: '' } })}>OK</button>
          <button className={'m-btn' + (chk[i]?.ok === false ? ' p' : '')} onClick={() => setChk({ ...chk, [i]: { ok: false, note: chk[i]?.note || '' } })}>Not OK</button></span>} />
        {chk[i]?.ok === false && <L label="What is wrong"><input value={chk[i].note} onChange={e => setChk({ ...chk, [i]: { ok: false, note: e.target.value } })} /></L>}</div>)}
      <L label="Odometer (km)"><input inputMode="decimal" value={f.odometer || ''} onChange={e => setF({ ...f, odometer: e.target.value })} /></L>
      <button className="m-btn p wide" disabled={busy || !all} onClick={() => run('Vehicle check', '/api/fleet-driver/inspection', { odometer: f.odometer, items: list.map(i => ({ item: i, ok: chk[i].ok, note: chk[i].note })) }, 'Check saved')}>Save Check</button>
    </Card>; }
  if (view === 'start') return <Card sn="MDV1-2" push title="Start Trip" right={back}>
    <div className="m-two"><L label="From"><input value={f.from_place || ''} onChange={e => setF({ ...f, from_place: e.target.value })} /></L><L label="To"><input value={f.to_place || ''} onChange={e => setF({ ...f, to_place: e.target.value })} /></L></div>
    <L label="Purpose"><input value={f.purpose || ''} onChange={e => setF({ ...f, purpose: e.target.value })} /></L>
    <L label="Odometer now (km)"><input inputMode="decimal" value={f.start_odo ?? ''} onChange={e => setF({ ...f, start_odo: e.target.value })} /></L>
    <button className="m-btn p wide" disabled={busy} onClick={() => run('Start trip', '/api/fleet-driver/trip/start', { ...f, start_odo: Number(f.start_odo) }, 'Trip started')}>Start Trip</button>
  </Card>;
  if (view === 'exp') return <Card sn="MDV1-3" push title="Trip Expense" right={back}>
    <L label="For"><select value={f.head || 'toll'} onChange={e => setF({ ...f, head: e.target.value })}>{Object.entries(x.heads as Record<string, string>).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></L>
    <L label="Amount (₹)"><input inputMode="decimal" value={f.amount || ''} onChange={e => setF({ ...f, amount: e.target.value })} /></L>
    <L label="Note"><input value={f.note || ''} onChange={e => setF({ ...f, note: e.target.value })} /></L>
    <button className="m-btn p wide" disabled={busy} onClick={() => run('Trip expense', '/api/fleet-driver/trip/expense', { head: f.head || 'toll', amount: Number(f.amount), note: f.note }, 'Expense added')}>Add Expense</button>
  </Card>;
  if (view === 'end') return <Card sn="MDV1-4" push title={`End Trip ${trip?.number || ''}`} right={back}>
    <p className="m-sub">Started at {trip?.start_odo} km · you spent ₹ {inr(trip?.spent, 2)} on this trip</p>
    <L label="Odometer now (km)"><input inputMode="decimal" value={f.end_odo ?? ''} onChange={e => setF({ ...f, end_odo: e.target.value })} /></L>
    <L label="Note"><input value={f.note || ''} onChange={e => setF({ ...f, note: e.target.value })} /></L>
    <button className="m-btn p wide" disabled={busy} onClick={() => run('End trip', '/api/fleet-driver/trip/end', { end_odo: Number(f.end_odo), note: f.note }, 'Trip ended')}>End Trip</button>
  </Card>;
  if (view === 'fuel') return <Card sn="MDV1-5" push title="Fuel Fill" right={back}>
    <div className="m-two"><L label="Odometer (km)"><input inputMode="decimal" value={f.odometer || ''} onChange={e => setF({ ...f, odometer: e.target.value })} /></L><L label={v?.fuel === 'cng' ? 'Kg' : 'Litres'}><input inputMode="decimal" value={f.litres || ''} onChange={e => setF({ ...f, litres: e.target.value })} /></L></div>
    <div className="m-two"><L label="Amount (₹)"><input inputMode="decimal" value={f.amount || ''} onChange={e => setF({ ...f, amount: e.target.value })} /></L>
      <L label="Paid by"><select value={f.pay_mode || 'driver'} onChange={e => setF({ ...f, pay_mode: e.target.value })}><option value="driver">Me (cash)</option><option value="card">Fuel card</option><option value="credit">Pump credit</option></select></L></div>
    <L label="Station"><input value={f.station || ''} onChange={e => setF({ ...f, station: e.target.value })} /></L>
    <label className="m-check"><input type="checkbox" checked={f.full_tank !== false} onChange={e => setF({ ...f, full_tank: e.target.checked })} /> Tank filled full</label>
    <label className="m-btn m-file">{photo ? 'Bill: ' + photo.name : 'Add Bill Photo'}<input type="file" accept="image/*" capture="environment" onChange={e => setPhoto(e.target.files?.[0] || null)} /></label>
    <button className="m-btn p wide" disabled={busy} onClick={async () => run('Fuel fill', '/api/fleet-driver/fuel', { ...f, full_tank: f.full_tank !== false, photo: photo ? await dataUrl(photo) : undefined }, 'Fuel saved')}>Save Fuel</button>
  </Card>;
  if (view === 'defect') return <Card sn="MDV1-6" push title="Report a Problem" right={back}>
    <L label="What is wrong"><input value={f.description || ''} onChange={e => setF({ ...f, description: e.target.value })} /></L>
    <L label="How bad"><select value={f.severity || 'low'} onChange={e => setF({ ...f, severity: e.target.value })}><option value="low">Can wait</option><option value="high">Needs repair soon</option><option value="unsafe">Not safe to drive</option></select></L>
    <label className="m-btn m-file">{photo ? 'Photo: ' + photo.name : 'Add Photo'}<input type="file" accept="image/*" capture="environment" onChange={e => setPhoto(e.target.files?.[0] || null)} /></label>
    <button className="m-btn p wide" disabled={busy} onClick={async () => run('Defect', '/api/fleet-driver/defect', { description: f.description, severity: f.severity || 'low', photo: photo ? await dataUrl(photo) : undefined }, 'Problem reported')}>Report</button>
  </Card>;
  const bad = (x.docs as any[]).filter(k => ['expired', 'due'].includes(k.status));
  return <>
    <Card title={v ? `${v.reg} · ${v.kind[0].toUpperCase() + v.kind.slice(1)}` : x.driver.name}>
      {!v ? <Empty>No vehicle is given to you now. Ask the office.</Empty> : <>
        <Row a="Odometer" b={`${inr(v.odometer)} km`} />
        <Row a="Today's check" b={x.inspected_today ? <Chip s={x.inspected_today === 'ok' ? 'done' : 'issues'} /> : 'not done'} onClick={() => { setChk({}); open('check', { odometer: v.odometer }); }} />
        <Row a="My advance account" b={'₹ ' + inr(Math.abs(x.balance), 2)} sub={x.balance >= 0 ? 'with you, to account for' : 'the company owes you'} />
      </>}
    </Card>
    {v && <Card title={trip ? `Trip ${trip.number}` : 'Trip'}>
      {trip ? <><p className="m-sub">{[trip.from_place, trip.to_place].filter(Boolean).join(' to ')} · since {ddmmyyyy(trip.start_on)} · spent ₹ {inr(trip.spent, 2)}</p>
        <div className="m-btns"><button className="m-btn" onClick={() => open('exp', { head: 'toll' })}>Add Expense</button><button className="m-btn p" onClick={() => open('end', { end_odo: v.odometer })}>End Trip</button></div></>
        : <button className="m-btn p wide" onClick={() => open('start', { start_odo: v.odometer })}>Start Trip</button>}
    </Card>}
    {v && <div className="m-btns"><button className="m-btn" onClick={() => open('fuel', { odometer: '', pay_mode: 'driver' })}>Fuel</button><button className="m-btn" onClick={() => open('defect', { severity: 'low' })}>Report a Problem</button></div>}
    <Card title="Papers">
      {x.driver.licence_expiry && <Row a="My driving licence" b={ddmmyyyy(x.driver.licence_expiry)} sub={docNote(x.driver.licence)} />}
      {(x.docs as any[]).map((k, i) => <Row key={i} a={k.name} b={k.valid_to ? ddmmyyyy(k.valid_to) : ''} sub={docNote(k)} />)}
      {bad.length > 0 && <p className="m-sub">{bad.length} paper{bad.length > 1 ? 's' : ''} need renewing: tell the office.</p>}
    </Card>
    {(x.defects as any[]).length > 0 && <Card title="Open problems">{x.defects.map((k: any, i: number) => <Row key={i} a={k.description} b={<Chip s={k.severity} />} sub={k.status === 'job' ? 'in the workshop' : 'reported'} />)}</Card>}
    {(x.fills as any[]).length > 0 && <Card title="Last fuel fills">{x.fills.map((k: any, i: number) => <Row key={i} a={ddmmyyyy(k.date)} b={'₹ ' + inr(k.amount, 2)} sub={`${k.litres} l${k.flags?.length ? ' · ' + k.flags.join(', ') : ''}`} />)}</Card>}
  </>;
}

const I = (d: string) => <svg className="m-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const ICONS: Record<string, ReactNode> = {
  home: I('M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10'), hire: I('M1 16V6h13v10M14 9h4l4 4v3h-8M5.5 19a2 2 0 100-4 2 2 0 000 4M17.5 19a2 2 0 100-4 2 2 0 000 4'), approve: I('M4 12l5 5L20 6'), add: I('M12 5v14M5 12h14'), leads: I('M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3 3 0 100-6 3 3 0 000 6M21 19v-1a4 4 0 00-3-3.9M16 4.1a3 3 0 010 5.8'),
  drive: I('M5 17h14M6 17l1.5-5h9L18 17M7 12l1.5-4h7L17 12M7.5 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3M16.5 20a1.5 1.5 0 100-3 1.5 1.5 0 000 3'),
  beat: I('M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5'), stock: I('M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8'), gate: I('M4 21V4h11v17M15 6h5v15M11 12h.01M2 21h20'), ask: I('M21 12a8 8 0 01-11.6 7.1L4 21l1.9-5.4A8 8 0 1121 12z'), me: I('M20 21v-1a5 5 0 00-5-5H9a5 5 0 00-5 5v1M12 11a4 4 0 100-8 4 4 0 000 8'),
};

const PULL = 64;   // how far to pull down before letting go refreshes

// Screen numbers of the phone app's tabs (docs/screen-numbers.md)
const SN: Record<string, string> = { home: 'MHM1', approve: 'MAP1', add: 'MAD1', beat: 'MBT1', drive: 'MDV1', leads: 'MLD1', stock: 'MST1', gate: 'MGT1', hire: 'MHR1', ask: 'MAK1', me: 'MME1' };
export function MobileApp({ me, tab, onSignOut, app }: { me: Me; tab?: string; onSignOut: () => void; app?: AppDef }) {
  const { msg, toast } = useToast();
  const role = me.role || '';
  const go = (t: string) => { location.hash = '#/m/' + t; };
  setPhoneUser(me); OFF = (me as any)?.modules_off || [];
  const home = useLoad<any>('/api/me/home');
  const drv = useLoad<any>(on('fleet') && !OFFICE.includes(role) ? '/api/fleet-driver/me' : null);
  const online = useOnline(); const jobs = useQueue(); const [showQ, setShowQ] = useState(false);
  const [gen, setGen] = useState(0);                       // bumping it draws the screen again: every list loads afresh
  // BUG-29: staff who manage a team (any role, the employee role included) get Approve for their team's leave and claims.
  const teamWaiting = (home.data?.waiting?.leaves || 0) + (home.data?.waiting?.claims || 0) + (home.data?.waiting?.approvals || 0) + (home.data?.waiting?.attendance || 0) > 0;
  const entries = role !== 'guard';
  const signOut = async () => {
    if (jobs.length && !confirm(`${jobs.length} entr${jobs.length === 1 ? 'y has' : 'ies have'} not been sent yet. Signing out removes ${jobs.length === 1 ? 'it' : 'them'} from the phone. Sign out?`)) return;
    await pushOff().catch(() => {}); await forgetPhone(); onSignOut();
  };
  const all: Tab[] = [
    { key: 'home', label: 'Home', icon: ICONS.home, view: () => <Home me={me} go={go} /> },
    ...(OFFICE.includes(role) || ['purchase', 'sales'].includes(role) || teamWaiting ? [{ key: 'approve', label: 'Approve', icon: ICONS.approve, view: () => <Approve toast={toast} office={['owner', 'accountant'].includes(role)} entries={entries} /> }] : []),
    ...(['owner', 'accountant'].includes(role) ? [{ key: 'add', label: 'Add', icon: ICONS.add, view: () => <Add toast={toast} role={role} /> }] : []),
    // SAL-31: salesmen work their beat (the quick sale is inside it when the login is not linked to a salesman)
    ...(role === 'sales' && on('fieldsales') ? [{ key: 'beat', label: 'Beat', icon: ICONS.beat, view: () => <Beat toast={toast} /> }] : []),
    // FLT-09: a login linked to a driver gets Drive, whatever its role
    ...(on('fleet') && drv.data?.driver ? [{ key: 'drive', label: 'Drive', icon: ICONS.drive, view: () => <Drive toast={toast} /> }] : []),
    ...((role === 'sales' || role === 'owner') && on('crm') ? [{ key: 'leads', label: 'Leads', icon: ICONS.leads, view: () => <Leads toast={toast} /> }] : []),
    ...(['store', 'purchase'].includes(role) && on('inventory') ? [{ key: 'stock', label: 'Stock', icon: ICONS.stock, view: () => <Stock /> }] : []),
    // RNT-08: the rental yard and its drivers send and take back goods on hire
    ...(role === 'store' && on('rental') ? [{ key: 'hire', label: 'Hire', icon: ICONS.hire, view: () => <Hire toast={toast} /> }] : []),
    ...(role === 'guard' && on('gate') ? [{ key: 'gate', label: 'Gate', icon: ICONS.gate, view: () => <Gate toast={toast} /> }] : []),
    ...(OFFICE.includes(role) ? [{ key: 'ask', label: 'Ask', icon: ICONS.ask, view: () => <Ask /> }] : []),
    { key: 'me', label: 'Me', icon: ICONS.me, view: () => <MeTab me={me} toast={toast} onSignOut={signOut} /> },
  ];
  // Keep the bottom bar to five tabs: the owner's leads stay on the full screens.
  // A driver who also has other tabs keeps Drive: Ask, then Leads, give way to stay at five.
  // APP-01: an app link (/app/gate/ ...) shows only that app's tabs
  const inApp = app?.tabs ? all.filter(t => app.tabs!.includes(t.key)) : all;
  const missing = !!app?.main && !inApp.some(t => t.key === app.main);
  let tabs = role === 'owner' && !app?.tabs ? inApp.filter(t => t.key !== 'leads') : inApp;
  for (const k of ['ask', 'leads', 'stock']) if (tabs.length > 5) tabs = tabs.filter(t => t.key !== k);
  const cur = tabs.find(t => t.key === tab) || tabs[0];
  const idx = tabs.indexOf(cur);
  const needCo = /company/i.test(home.err || '');

  // Screens slide in from the side of the tab they come from.
  const prev = useRef(idx); const dir = idx > prev.current ? 'r' : idx < prev.current ? 'l' : '';
  useEffect(() => { prev.current = idx; }, [idx]);

  // Splash: once each time the app is opened, until the first figures are in (at most 1.5 s).
  const [splash, setSplash] = useState(() => !sessionStorage.getItem('nm_m_open'));
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!splash) return; sessionStorage.setItem('nm_m_open', '1');
    const t0 = Date.now(); const end = () => { setLeaving(true); setTimeout(() => setSplash(false), 260); };
    const t = setTimeout(end, Math.max(0, (home.data || home.err ? 500 : 1500) - (Date.now() - t0)));
    return () => clearTimeout(t);
  }, [splash, !!(home.data || home.err)]);

  const refresh = () => { buzz(10); setGen(g => g + 1); home.reload(); flushQueue().catch(() => {}); };
  useEffect(() => startQueue(r => { toast(r.sent ? `${r.sent} waiting entr${r.sent === 1 ? 'y' : 'ies'} sent${r.failed ? `, ${r.failed} not saved` : ''}` : `${r.failed} waiting entr${r.failed === 1 ? 'y was' : 'ies were'} not saved: see Waiting to Send`); setGen(g => g + 1); home.reload(); }), []);

  // Pull down at the top to refresh; swipe left or right to change tab.
  const [pull, setPull] = useState(0); const pullRef = useRef(0);
  const touch = useRef<{ x: number; y: number; t: number; pull: boolean; swipe: boolean } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = mainRef.current; if (!el) return;
    const skip = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select, .m-seg, .m-noswipe, [contenteditable]');
    const start = (e: TouchEvent) => { if (e.touches.length !== 1) { touch.current = null; return; } const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY, t: Date.now(), pull: scrollY <= 0 && !skip(e.target), swipe: !skip(e.target) }; };
    const move = (e: TouchEvent) => {
      const s = touch.current; if (!s) return; const p = e.touches[0]; const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (s.pull && dy > 0 && Math.abs(dy) > Math.abs(dx)) { if (e.cancelable) e.preventDefault(); const d = Math.min(PULL * 1.6, dy * 0.5); if ((pullRef.current < PULL) !== (d < PULL) && d >= PULL) buzz(6); pullRef.current = d; setPull(d); }
      else if (Math.abs(dy) > 10) s.pull = false;
      if (Math.abs(dy) > 30) s.swipe = false;
    };
    const end = (e: TouchEvent) => {
      const s = touch.current; touch.current = null; if (!s) return;
      if (pullRef.current) { const d = pullRef.current; pullRef.current = 0; setPull(0); if (d >= PULL) refresh(); return; }
      const p = e.changedTouches[0]; const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (s.swipe && Math.abs(dx) > 70 && Math.abs(dy) < 40 && Date.now() - s.t < 600) {
        const next = tabs[idx + (dx < 0 ? 1 : -1)]; if (next) { buzz(); go(next.key); }
      }
    };
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [idx, tabs.length]);

  // Keyboard: Alt+Left/Right change tab anywhere; Left/Right/Home/End on the tab bar; Alt+R refreshes.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const onBar = (e.target as Element)?.closest?.('.m-tabs');
      let to = -1;
      if ((e.altKey || onBar) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) to = idx + (e.key === 'ArrowRight' ? 1 : -1);
      else if (onBar && e.key === 'Home') to = 0; else if (onBar && e.key === 'End') to = tabs.length - 1;
      else if (e.altKey && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); refresh(); return; }
      if (to < 0 || to >= tabs.length) return;
      e.preventDefault(); go(tabs[to].key);
      if (onBar) setTimeout(() => (document.querySelectorAll('.m-tabs button')[to] as HTMLElement)?.focus(), 0);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [idx, tabs.length]);

  useEffect(() => { document.documentElement.classList.add('m-on'); return () => document.documentElement.classList.remove('m-on'); }, []);
  useEffect(() => { scrollTo(0, 0); setShowQ(false); }, [cur.key]);
  const stale = home.stale && !online;
  return <div className="m-app">
    {splash && <div className={'m-splash' + (leaving ? ' out' : '')} aria-hidden="true"><img src="/icon.svg" alt="" className="m-splash-logo" /><div className="m-splash-name">{app?.name || 'Numera'}</div>{home.data?.company && <div className="m-splash-co">{home.data.company}</div>}</div>}
    <header className="m-top"><span className="m-logo">N</span><span className="m-co">{home.data?.company || 'Numera'}</span>
      {!online && <span className="m-chip m-off">offline</span>}
      {!!jobs.length && <button className="m-chip m-wait" onClick={() => setShowQ(v => !v)} aria-label={`${jobs.length} entries waiting to send`}>{jobs.length} waiting</button>}
      <span className="m-role">{role.replace('_', ' ')}</span><span className="m-sn" title="Screen number">{needCo ? 'MCO1' : SN[cur.key]}</span></header>
    <div className="m-pull" style={{ height: pull, opacity: Math.min(1, pull / PULL) }} aria-hidden="true">
      <span className={'m-spin' + (pull >= PULL ? ' ready' : '')} style={{ transform: `rotate(${pull * 4}deg)` }} /></div>
    {missing && cur.key === 'home' && <div className="m-stale">This is the {app!.name} app. Your sign-in ({role.replace('_', ' ') || 'no role'}) does not have its {app!.main} screen: ask the office to give you access.</div>}
    {stale && <div className="m-stale">No signal · figures from {ago(home.stale!)}</div>}
    <main ref={mainRef} key={cur.key + ':' + gen + ':' + showQ} className={'m-main' + (dir ? ' m-in-' + dir : '')}>
      {showQ ? <Waiting jobs={jobs} toast={toast} close={() => setShowQ(false)} /> : needCo ? <ChooseCompany toast={toast} /> : cur.view()}</main>
    <nav className="m-tabs" role="tablist">{tabs.map(t =>
      <button key={t.key} role="tab" aria-selected={t.key === cur.key} tabIndex={t.key === cur.key ? 0 : -1} className={t.key === cur.key ? 'on' : ''} onClick={() => { if (t.key === cur.key) refresh(); else { buzz(); go(t.key); } }}>
        {t.icon}<span>{t.label}</span>{t.key === 'approve' && (home.data?.waiting?.approvals || 0) + (home.data?.waiting?.leaves || 0) + (home.data?.waiting?.claims || 0) > 0 && <i className="m-dot" />}</button>)}</nav>
    {msg && <div className="m-toast" role="status">{msg}</div>}
  </div>;
}

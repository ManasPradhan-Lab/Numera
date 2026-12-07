// EDN-02 phone app: one app for every role, inside the web app at #/m (installable as a home-screen app).
// Each role gets the tabs it works in: office roles see the day's figures and approve, record money and ask;
// sales see leads, store sees stock, the guard keeps the gate; everyone has Me (leave, payslips, claims).
import { useEffect, useState, type ReactNode } from 'react';
import { api, inr } from '../lib/api';
import { send, useLoad, ddmmyyyy } from '../lib/ui';

type Me = { name: string; email: string; role: string | null };
type Tab = { key: string; label: string; view: () => ReactNode };
const OFFICE = ['owner', 'accountant', 'ca_reviewer'];
const monthName = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t); }, [msg]);
  return { msg, toast: setMsg };
}
// sn: screen number of a form (docs/screen-numbers.md), shown before its title.
const Card = ({ title, children, right, sn }: { title?: string; children: ReactNode; right?: ReactNode; sn?: string }) =>
  <section className="m-card">{title && <h2 data-snf={sn}>{title}{right && <span className="m-right">{right}</span>}</h2>}{children}</section>;
const Empty = ({ children }: { children: ReactNode }) => <p className="m-empty">{children}</p>;
const Row = ({ a, b, sub, onClick }: { a: ReactNode; b?: ReactNode; sub?: ReactNode; onClick?: () => void }) =>
  <div className={'m-row' + (onClick ? ' m-tap' : '')} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? e => { if (e.key === 'Enter') onClick(); } : undefined}>
    <div><div className="m-a">{a}</div>{sub && <div className="m-sub">{sub}</div>}</div>{b !== undefined && <div className="m-b">{b}</div>}
  </div>;
const Chip = ({ s }: { s: string }) => <span className={'m-chip m-' + s}>{s.replace('_', ' ')}</span>;
const L = ({ label, children }: { label: string; children: ReactNode }) => <label className="m-field"><span>{label}</span>{children}</label>;

/* ---------- Home ---------- */
function Home({ me, go }: { me: Me; go: (t: string) => void }) {
  const h = useLoad<any>('/api/me/home');
  const office = OFFICE.includes(me.role || '');
  const d = useLoad<any>(office ? '/api/dashboard' : null);
  const w = h.data?.waiting || {};
  const items = [
    w.approvals ? { n: w.approvals, t: 'entries to approve', tab: 'approve' } : null,
    w.leaves ? { n: w.leaves, t: 'leave requests from your team', tab: 'approve' } : null,
    w.claims ? { n: w.claims, t: 'expense claims to approve', tab: 'approve' } : null,
    w.visitors ? { n: w.visitors, t: 'visitors inside now', tab: 'gate' } : null,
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
function Approve({ toast, office, entries = true }: { toast: (t: string) => void; office: boolean; entries?: boolean }) {
  const a = useLoad<any[]>(entries ? '/api/approvals/mine' : null);
  const l = useLoad<any>('/api/me/leaves');
  const c = useLoad<any[]>('/api/claims?status=submitted');
  const act = async (url: string, body: any, done: () => void, ok: string) => {
    let b = body;
    if (body && body.ask) { const note = prompt('Reason for rejecting'); if (!note) return; b = { ...body, ask: undefined, note }; }
    try { await send('POST', url, b); toast(ok); done(); } catch (e: any) { toast(e.message); }
  };
  const btns = (yes: () => void, no: () => void) => <div className="m-btns"><button className="m-btn" onClick={no}>Reject</button><button className="m-btn p" onClick={yes}>Approve</button></div>;
  const claims = (c.data || []).filter(x => x.mine_to_approve || office);
  return <>
    {entries && <Card title="Entries">
      {a.err ? <Empty>{a.err}</Empty> : !a.data ? null : !a.data.length ? <Empty>No entries waiting.</Empty> : a.data.map(q =>
        <div key={q.id} className="m-item"><Row a={`${q.type_name || q.doc_type} ${q.party ? '· ' + q.party : ''}`} b={'₹ ' + inr(q.amount, 2)} sub={`${ddmmyyyy(q.doc_date)} · by ${q.requested_by_name || ''}`} />
          {btns(() => act(`/api/approvals/${q.id}/decide`, { decision: 'approve' }, a.reload, 'Approved'), () => act(`/api/approvals/${q.id}/decide`, { decision: 'reject', ask: 1 }, a.reload, 'Rejected'))}</div>)}
    </Card>}
    <Card title="Team leave">
      {!l.data ? null : !l.data.team.length ? <Empty>No leave requests waiting.</Empty> : l.data.team.map((r: any) =>
        <div key={r.id} className="m-item"><Row a={`${r.employee} · ${r.type_name}`} b={`${r.days} d`} sub={`${ddmmyyyy(r.from_date)}${r.to_date !== r.from_date ? ' to ' + ddmmyyyy(r.to_date) : ''}${r.reason ? ' · ' + r.reason : ''}`} />
          {btns(() => act(`/api/hr/leaves/${r.id}/approve`, {}, l.reload, 'Leave approved'), () => act(`/api/hr/leaves/${r.id}/reject`, { ask: 1 }, l.reload, 'Leave rejected'))}</div>)}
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
    try { const r = await send('POST', '/api/vouchers', { type: kind, date: f.date, narration: f.note || null, status: 'posted', lines }); toast(`${kind === 'receipt' ? 'Receipt' : 'Payment'} ${r.number || ''} saved`); setF({ ...f, party: '', amount: '', note: '' }); }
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
  const save = async () => { setBusy(true); try { const r = await send('POST', '/api/invoices', body()); toast(`Invoice ${r.number} saved`); setParty(''); setLines([blank()]); setTotal(null); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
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
  const create = async () => { try { await send('POST', '/api/leads', n); toast('Lead added'); setAdd(false); setN({ name: '', firm: '', phone: '', need: '' }); l.reload(); } catch (e: any) { toast(e.message); } };
  const log = async () => { try { await send('POST', `/api/leads/${open.id}/activity`, { kind: act.kind, text: act.text, next_follow_up: act.next || undefined }); toast('Saved'); setOpen(null); setAct({ kind: 'call', text: '', next: '' }); l.reload(); } catch (e: any) { toast(e.message); } };
  if (open) return <Card title={open.name} right={<button className="m-link" onClick={() => setOpen(null)}>Close</button>}>
    <p className="m-sub">{[open.firm, open.city, open.need].filter(Boolean).join(' · ')}</p>
    {open.phone && <a className="m-btn wide" href={'tel:' + open.phone}>Call {open.phone}</a>}
    <L label="What Happened"><select value={act.kind} onChange={e => setAct({ ...act, kind: e.target.value })}>{['call', 'visit', 'whatsapp', 'email', 'meeting', 'note'].map(k => <option key={k} value={k}>{k}</option>)}</select></L>
    <L label="Notes"><textarea rows={3} value={act.text} onChange={e => setAct({ ...act, text: e.target.value })} /></L>
    <L label="Next Follow-Up"><input type="date" value={act.next} onChange={e => setAct({ ...act, next: e.target.value })} /></L>
    <button className="m-btn p wide" onClick={log}>Save</button>
  </Card>;
  return <>
    {add ? <Card title="New Lead" right={<button className="m-link" onClick={() => setAdd(false)}>Close</button>}>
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
  const call = async (url: string, body: any, ok: string) => { try { const r = await send('POST', url, body); toast(ok + (r?.pass_no ? ' · pass ' + r.pass_no : '')); v.reload(); return true; } catch (e: any) { toast(e.message); return false; } };
  return <>
    {add ? <Card title="New Entry" right={<button className="m-link" onClick={() => setAdd(false)}>Close</button>}>
      <L label="Kind"><select value={n.kind} onChange={e => setN({ ...n, kind: e.target.value })}><option value="visitor">Visitor</option><option value="vehicle">Vehicle</option><option value="material_in">Material In</option><option value="material_out">Material Out</option></select></L>
      <L label="Name"><input value={n.name} onChange={e => setN({ ...n, name: e.target.value })} /></L>
      <L label="Phone"><input inputMode="tel" value={n.phone} onChange={e => setN({ ...n, phone: e.target.value })} /></L>
      <L label="From (Company)"><input value={n.from_company} onChange={e => setN({ ...n, from_company: e.target.value })} /></L>
      <L label="To Meet"><input value={n.host_name} onChange={e => setN({ ...n, host_name: e.target.value })} /></L>
      <L label="Purpose"><input value={n.purpose} onChange={e => setN({ ...n, purpose: e.target.value })} /></L>
      {n.kind !== 'visitor' && <L label="Vehicle No."><input value={n.vehicle_no} onChange={e => setN({ ...n, vehicle_no: e.target.value.toUpperCase() })} /></L>}
      <button className="m-btn p wide" onClick={async () => { if (await call('/api/visitors', n, 'Checked in')) { setAdd(false); setN({ ...n, name: '', phone: '', from_company: '', purpose: '', host_name: '', vehicle_no: '' }); } }}>Check In</button>
    </Card> : <button className="m-btn p wide" onClick={() => setAdd(true)}>New Visitor or Vehicle</button>}
    <Card title={`Inside Now (${inside.length})`}>{v.err ? <Empty>{v.err}</Empty> : !inside.length ? <Empty>Nobody is inside.</Empty> : inside.map((x: any) =>
      <div key={x.id} className="m-item"><Row a={x.name} b={x.pass_no} sub={[x.from_company, x.host && 'to meet ' + x.host, x.vehicle_no].filter(Boolean).join(' · ')} />
        <div className="m-btns"><button className="m-btn" onClick={() => call('/api/visitors/out', { id: x.id }, 'Checked out')}>Check Out</button></div></div>)}</Card>
    {!!expected.length && <Card title="Expected Today">{expected.map((x: any) =>
      <div key={x.id} className="m-item"><Row a={x.name} sub={[x.from_company, x.host && 'to meet ' + x.host].filter(Boolean).join(' · ')} />
        <div className="m-btns"><button className="m-btn" onClick={() => call(`/api/visitors/${x.id}/in`, {}, 'Checked in')}>Arrived</button></div></div>)}</Card>}
  </>;
}

/* ---------- Me: leave, payslips, claims ---------- */
function MeTab({ me, toast, onSignOut }: { me: Me; toast: (t: string) => void; onSignOut: () => void }) {
  const e = useLoad<any>('/api/me/employee'); const lv = useLoad<any>('/api/me/leaves'); const ps = useLoad<any[]>('/api/me/payslips');
  const cl = useLoad<any[]>(e.data?.employee ? '/api/claims' : null);
  const [view, setView] = useState<'' | 'leave' | 'slip' | 'claim'>(''); const [slip, setSlip] = useState<any>(null);
  const [lf, setLf] = useState({ type: '', from_date: today(), to_date: today(), half_day: false, reason: '' });
  const emp = e.data?.employee; const bal: any[] = e.data?.leave || [];
  const mine = (cl.data || []).filter(x => x.code === emp?.code);
  const applyLeave = async () => { try { await send('POST', '/api/hr/leaves', { ...lf, type: lf.type || bal[0]?.code }); toast('Leave applied'); setView(''); lv.reload(); e.reload(); } catch (x: any) { toast(x.message); } };
  const cancel = async (id: string) => { try { await send('POST', `/api/hr/leaves/${id}/cancel`, {}); toast('Request cancelled'); lv.reload(); e.reload(); } catch (x: any) { toast(x.message); } };
  const openSlip = async (id: string) => { try { setSlip(await api(`/api/me/payslips/${id}`)); setView('slip'); } catch (x: any) { toast(x.message); } };

  if (view === 'leave') return <Card sn="MME1-1" title="Apply for Leave" right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <L label="Leave Type"><select value={lf.type || bal[0]?.code} onChange={x => setLf({ ...lf, type: x.target.value })}>{bal.map(b => <option key={b.code} value={b.code}>{b.name}{b.paid !== false ? ` (${Math.max(b.balance - b.pending, 0)} left)` : ''}</option>)}</select></L>
    <L label="From"><input type="date" value={lf.from_date} onChange={x => setLf({ ...lf, from_date: x.target.value, to_date: x.target.value > lf.to_date ? x.target.value : lf.to_date })} /></L>
    <L label="To"><input type="date" value={lf.to_date} onChange={x => setLf({ ...lf, to_date: x.target.value })} /></L>
    <label className="m-check"><input type="checkbox" checked={lf.half_day} onChange={x => setLf({ ...lf, half_day: x.target.checked, to_date: lf.from_date })} /> Half day</label>
    <L label="Reason"><input value={lf.reason} onChange={x => setLf({ ...lf, reason: x.target.value })} /></L>
    <button className="m-btn p wide" onClick={applyLeave}>Apply</button>
  </Card>;
  if (view === 'slip' && slip) return <Card sn="MME1-2" title={`Payslip · ${slip.month_name}`} right={<button className="m-link" onClick={() => setView('')}>Close</button>}>
    <p className="m-sub">{slip.name} · {slip.code}{slip.designation ? ' · ' + slip.designation : ''} · paid days {slip.paid_days} of {slip.month_days}</p>
    {(slip.lines || []).filter((x: any) => x.kind !== 'employer' && x.amount).map((x: any, i: number) =>
      <Row key={i} a={x.name} b={(x.kind === 'deduction' ? '− ' : '') + inr(x.amount, 2)} />)}
    <Row a="Gross" b={inr(slip.gross, 2)} /><Row a="Deductions" b={inr(slip.deductions, 2)} />
    <div className="m-total"><span>Net Pay</span><span>₹ {inr(slip.net, 2)}</span></div>
    {slip.bank && <p className="m-sub">Paid to {slip.bank.name || 'bank'} account {slip.bank.acno}</p>}
  </Card>;
  if (view === 'claim') return <ClaimForm toast={toast} close={() => { setView(''); cl.reload(); }} />;

  return <>
    <Card title={me.name}><p className="m-sub">{emp ? [emp.code, emp.designation, emp.department, emp.manager && 'reports to ' + emp.manager].filter(Boolean).join(' · ') : me.email}</p></Card>
    {emp ? <>
      <Card title="Leave" right={<button className="m-link" onClick={() => setView('leave')}>Apply</button>}>
        {bal.filter(b => b.paid !== false).map(b => <Row key={b.code} a={b.name} b={`${b.balance} days`} sub={b.pending ? `${b.pending} waiting for approval` : undefined} />)}
        {(lv.data?.mine || []).slice(0, 6).map((r: any) => <div key={r.id} className="m-item"><Row a={`${r.type_name} · ${r.days} d`} b={<Chip s={r.status} />} sub={ddmmyyyy(r.from_date) + (r.to_date !== r.from_date ? ' to ' + ddmmyyyy(r.to_date) : '')} />
          {r.status === 'pending' && <div className="m-btns"><button className="m-btn" onClick={() => cancel(r.id)}>Cancel Request</button></div>}</div>)}
      </Card>
      <Card title="Payslips">{!ps.data ? null : !ps.data.length ? <Empty>No payslips yet.</Empty> : ps.data.map(s => <Row key={s.id} a={s.month_name} b={'₹ ' + inr(s.net, 2)} onClick={() => openSlip(s.id)} />)}</Card>
      <Card title="Expense Claims" right={<button className="m-link" onClick={() => setView('claim')}>New</button>}>
        {!cl.data ? null : !mine.length ? <Empty>No claims yet.</Empty> : mine.slice(0, 10).map(x => <Row key={x.id} a={x.title} b={<Chip s={x.status} />} sub={`${x.number} · ₹ ${inr(x.total, 2)}`} />)}
      </Card>
    </> : e.data && <Card><Empty>Your login is not linked to an employee record, so leave, payslips and claims are not shown. Ask the office to link it.</Empty></Card>}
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
      const x = await send('POST', '/api/claims', { title, pay_mode: 'bank', lines: lines.map(l => ({ date: l.date, ledger_id: l.ledger_id || heads.data?.[0]?.id, amount: Number(l.amount), note: l.note })) });
      for (const [i, l] of lines.entries()) if (l.file) await send('POST', `/api/claims/${x.id}/receipts`, { line_no: i + 1, name: l.file.name, mime: l.file.type || 'image/jpeg', data: await fileData(l.file) });
      if (submit) await send('POST', `/api/claims/${x.id}/submit`, {});
      toast(submit ? `Claim ${x.number} sent for approval` : `Claim ${x.number} saved`); close();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return <Card sn="MME1-3" title="New Expense Claim" right={<button className="m-link" onClick={close}>Close</button>}>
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

/* ---------- Company choice and the frame ---------- */
function ChooseCompany({ toast }: { toast: (t: string) => void }) {
  const cs = useLoad<any[]>('/api/companies');
  return <Card title="Choose Company">{(cs.data || []).map(c => <Row key={c.id} a={c.name} b="›" onClick={() => send('POST', '/api/session/company', { company_id: c.id }).then(() => location.reload()).catch(e => toast(e.message))} />)}</Card>;
}

// Screen numbers of the phone app's tabs (docs/screen-numbers.md)
const SN: Record<string, string> = { home: 'MHM1', approve: 'MAP1', add: 'MAD1', leads: 'MLD1', stock: 'MST1', gate: 'MGT1', ask: 'MAK1', me: 'MME1' };
export function MobileApp({ me, tab, onSignOut }: { me: Me; tab?: string; onSignOut: () => void }) {
  const { msg, toast } = useToast();
  const role = me.role || '';
  const go = (t: string) => { location.hash = '#/m/' + t; };
  const home = useLoad<any>('/api/me/home');
  // BUG-29: staff who manage a team (any role, the employee role included) get Approve for their team's leave and claims.
  const teamWaiting = (home.data?.waiting?.leaves || 0) + (home.data?.waiting?.claims || 0) > 0;
  const entries = !['employee', 'guard'].includes(role);
  const all: Tab[] = [
    { key: 'home', label: 'Home', view: () => <Home me={me} go={go} /> },
    ...(OFFICE.includes(role) || ['purchase', 'sales'].includes(role) || teamWaiting ? [{ key: 'approve', label: 'Approve', view: () => <Approve toast={toast} office={['owner', 'accountant'].includes(role)} entries={entries} /> }] : []),
    ...(['owner', 'accountant', 'sales'].includes(role) ? [{ key: 'add', label: 'Add', view: () => <Add toast={toast} role={role} /> }] : []),
    ...(role === 'sales' || role === 'owner' ? [{ key: 'leads', label: 'Leads', view: () => <Leads toast={toast} /> }] : []),
    ...(['store', 'purchase'].includes(role) ? [{ key: 'stock', label: 'Stock', view: () => <Stock /> }] : []),
    ...(role === 'guard' ? [{ key: 'gate', label: 'Gate', view: () => <Gate toast={toast} /> }] : []),
    ...(OFFICE.includes(role) ? [{ key: 'ask', label: 'Ask', view: () => <Ask /> }] : []),
    { key: 'me', label: 'Me', view: () => <MeTab me={me} toast={toast} onSignOut={onSignOut} /> },
  ];
  // Keep the bottom bar to five tabs: the owner's leads stay on the full screens.
  const tabs = role === 'owner' ? all.filter(t => t.key !== 'leads') : all;
  const cur = tabs.find(t => t.key === tab) || tabs[0];
  const needCo = /company/i.test(home.err || '');
  useEffect(() => { document.documentElement.classList.add('m-on'); return () => document.documentElement.classList.remove('m-on'); }, []);
  return <div className="m-app">
    <header className="m-top"><span className="m-logo">N</span><span className="m-co">{home.data?.company || 'Numera'}</span><span className="m-role">{role.replace('_', ' ')}</span><span className="m-sn" title="Screen number">{needCo ? 'MCO1' : SN[cur.key]}</span></header>
    <main className="m-main">{needCo ? <ChooseCompany toast={toast} /> : cur.view()}</main>
    <nav className="m-tabs" role="tablist">{tabs.map(t =>
      <button key={t.key} role="tab" aria-selected={t.key === cur.key} className={t.key === cur.key ? 'on' : ''} onClick={() => go(t.key)}>{t.label}</button>)}</nav>
    {msg && <div className="m-toast" role="status">{msg}</div>}
  </div>;
}

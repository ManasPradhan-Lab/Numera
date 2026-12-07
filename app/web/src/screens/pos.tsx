// POS1 Counter Billing (POS-01 fast billing, POS-02 barcode scan, POS-04 offline) and POS2 Shifts and Day-end (POS-03).
// The catalogue is kept in this browser so search and scanning work without the server; bills made while offline wait
// in this browser with an id of their own and are sent when the connection is back (sending twice makes one bill).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CACHE = 'numera.pos.setup', QUEUE = 'numera.pos.queue';
const TABS: Record<string, string> = { POS1: 'Counter Billing', POS2: 'Shifts and Day-end' };
type Line = { item_id: string; name: string; uqc: string; qty: number; rate: number; discount_pct: number };
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
const offline = (e: any) => e instanceof TypeError;   // fetch could not reach the server

export function Pos({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'POS1';
  const [setup, setSetup] = useState<any>(() => load(CACHE, null));
  const [queue, setQueue] = useState<any[]>(() => load(QUEUE, []));
  const [online, setOnline] = useState(true);
  const refresh = () => fetch('/api/pos/setup').then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load'))).then(s => { setSetup(s); localStorage.setItem(CACHE, JSON.stringify(s)); setOnline(true); })
    .catch(e => { if (offline(e)) setOnline(false); });
  useEffect(() => { refresh(); }, []);
  useEffect(() => { localStorage.setItem(QUEUE, JSON.stringify(queue)); }, [queue]);
  const sync = async () => {
    let left = [...queue]; let sent = 0;
    for (const b of queue) { try { await send('POST', '/api/pos/bills', b); left = left.filter(x => x.offline_id !== b.offline_id); sent++; } catch (e: any) { if (offline(e)) { setOnline(false); break; } toast(`Offline bill not accepted: ${e.message}`); break; } }
    setQueue(left); if (sent) { toast(`${sent} offline bill${sent > 1 ? 's' : ''} sent`); setOnline(true); refresh(); }
  };
  useEffect(() => { const on = () => { setOnline(true); sync(); }; window.addEventListener('online', on); return () => window.removeEventListener('online', on); });

  const [counterId, setCounterId] = useState<string>('');
  const counter = setup?.counters?.find((k: any) => k.id === counterId) ?? setup?.counters?.[0];
  const shift = counter?.shift;

  return <div>
    <div className="path">Sales › POS › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'POS1' ? 'Scan a barcode or type a name or code and press Enter. Each bill is a sales invoice with a receipt for each way it is paid, so stock, GST and the cash book follow on their own.'
      : 'Open a shift with the cash in the drawer, take money in or out with a reason, and close with a count of notes and coins. A shortage or excess is booked to Cash Short and Excess.'}</p></div>
      <div className="tools rp-bar">{setup?.counters?.length > 1 && <select className="in" value={counter?.id} onChange={e => setCounterId(e.target.value)}>{setup.counters.map((k: any) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>}
        <span className={'pill ' + (online ? 'ok' : 'warn')}>{online ? 'Online' : 'Offline: bills are kept here'}</span>
        {queue.length > 0 && <button className="btn" onClick={sync}>Send {queue.length} Offline Bill{queue.length > 1 ? 's' : ''}</button>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {!setup && <div className="cd empty">Loading…</div>}
    {setup && !shift && <OpenShift counter={counter} toast={toast} done={refresh} />}
    {setup && shift && t === 'POS1' && <Counter setup={setup} counter={counter} shift={shift} toast={toast} online={online} setOnline={setOnline} queue={queue} setQueue={setQueue} />}
    {setup && t === 'POS2' && <Shifts setup={setup} counter={counter} shift={shift} toast={toast} done={refresh} />}
  </div>;
}

function OpenShift({ counter, toast, done }: any) {
  const [cash, setCash] = useState(''); const [err, setErr] = useState('');
  const open = async () => { try { const r = await send('POST', '/api/pos/shifts/open', { counter_id: counter.id, opening_cash: Number(cash || 0) }); toast(`Shift ${r.number} opened`); done(); } catch (e: any) { setErr(e.message); } };
  return <div className="cd"><h2 data-sn="1">Open a Shift on {counter?.name}</h2><div className="fg">
    <label className="fld"><span>Cash in the Drawer ₹</span><input className="in num" inputMode="decimal" autoFocus value={cash} onChange={e => setCash(e.target.value)} /></label></div>
    {err && <ul className="errs"><li>{err}</li></ul>}<div className="foot"><span className="r"></span><button className="btn p" onClick={open}>Open Shift</button></div></div>;
}

/** UX-14: a pay-out goes to an expense or a supplier, a pay-in comes from income or a customer; never P&L A/c, tax, bank or capital. Common petty heads first. */
const moveLedgers = (all: any[], kind: string) => all.filter(l => l.system_code !== 'pl' && (kind === 'pay_out' ? (l.nature === 'E' || l.group_code === 'sc') : (l.nature === 'I' || l.group_code === 'sd')))
  .sort((a, b) => { const top = (l: any) => /staff welfare|misc|general|office|tea|conveyance|courier|repairs/i.test(l.name) ? 0 : l.nature === (kind === 'pay_out' ? 'E' : 'I') ? 1 : 2; return top(a) - top(b) || a.name.localeCompare(b.name); });

function Counter({ setup, counter, shift, toast, online, setOnline, queue, setQueue }: any) {
  const [q, setQ] = useState(''); const [lines, setLines] = useState<Line[]>([]); const [hint, setHint] = useState('');
  const [pay, setPay] = useState({ cash: '', upi: '', card: '', ref: '' }); const [cust, setCust] = useState(''); const [err, setErr] = useState('');
  const [last, setLast] = useState<any>(null); const box = useRef<HTMLInputElement>(null);
  const items: any[] = setup.items;
  const found = useMemo(() => { const s = q.trim().toLowerCase(); if (!s) return [];
    return items.filter(i => i.name.toLowerCase().includes(s) || (i.code || '').toLowerCase() === s || i.barcodes.includes(q.trim())).slice(0, 8); }, [q, items]);
  const add = (i: any, qty = 1) => { setLines(ls => { const k = ls.findIndex(l => l.item_id === i.id); if (k >= 0) return ls.map((l, j) => j === k ? { ...l, qty: l.qty + qty } : l);
    return [...ls, { item_id: i.id, name: i.name, uqc: i.uqc, qty, rate: i.rate, discount_pct: 0 }]; }); setQ(''); setHint(''); box.current?.focus(); };
  const enter = () => {
    const s = q.trim(); if (!s) return;
    const m = s.match(/^(\d+(?:\.\d+)?)\s*[x*]\s*(.+)$/i);   // "3*8901234500011" or "3x soap": quantity first
    const code = m ? m[2].trim() : s; const qty = m ? Number(m[1]) : 1;
    const hit = items.find(i => i.barcodes.includes(code) || (i.code || '').toLowerCase() === code.toLowerCase()) ?? (found.length === 1 ? found[0] : null);
    if (hit) add(hit, qty); else setHint(found.length ? 'Pick one of the items below' : `Nothing matches “${code}”`);
  };
  const upd = (k: number, x: Partial<Line>) => setLines(ls => ls.map((l, j) => j === k ? { ...l, ...x } : l));
  const net = (l: Line) => Math.round(l.qty * l.rate * (1 - l.discount_pct / 100) * 100) / 100;
  const sub = lines.reduce((a, l) => a + net(l), 0);   // before GST; the bill total with GST comes from the invoice preview
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => { setTotal(null); if (!lines.length || !online) return; const h = setTimeout(() => send('POST', '/api/invoices/preview', { kind: 'sales', date: shift.date, party_id: cust || counter.walkin_ledger_id,
    lines: lines.map(l => ({ item_id: l.item_id, qty: l.qty, rate: l.rate, discount_pct: l.discount_pct })) }).then((r: any) => setTotal(r.doc?.totals?.total ?? null)).catch(() => {}), 250); return () => clearTimeout(h); }, [lines, cust, online]);
  const due = total ?? sub;
  const paid = ['cash', 'upi', 'card'].reduce((a, k) => a + Number((pay as any)[k] || 0), 0);
  const bill = () => ({ shift_id: shift.id, customer_id: cust || undefined, lines: lines.map(l => ({ item_id: l.item_id, qty: l.qty, rate: l.rate, discount_pct: l.discount_pct })),
    payments: [{ mode: 'upi', amount: Number(pay.upi || 0), ref: pay.ref }, { mode: 'card', amount: Number(pay.card || 0), ref: pay.ref }, { mode: 'cash', amount: Number(pay.cash || 0) }], cash_exact: !paid });
  const clear = () => { setLines([]); setPay({ cash: '', upi: '', card: '', ref: '' }); setCust(''); setErr(''); box.current?.focus(); };
  const save = async () => {
    const b = { ...bill(), offline_id: crypto.randomUUID?.() ?? String(Date.now()) + Math.random(), made_at: new Date().toISOString() };
    try { const r = await send('POST', '/api/pos/bills', b); setLast(r); setOnline(true); toast(`${r.number}: ₹${f2(r.total)}${r.change ? `, change ₹${f2(r.change)}` : ''}`); clear(); }
    catch (e: any) { if (offline(e)) { setOnline(false); setQueue([...queue, b]); setLast({ number: 'Kept offline', total: due, change: Math.max(0, paid - due) }); toast('Server not reachable: bill kept here, it will be sent when online'); clear(); } else setErr(e.message); }
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'F9' && lines.length) { e.preventDefault(); save(); } if (e.key === 'Escape') clear(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  const customers = setup.ledgers.filter((l: any) => l.code === 'sd' && !/walk-in/i.test(l.name));

  return <div className="ent pos">
    <div className="col view">
      <div className="cd"><div className="pos-scan"><input ref={box} className="in" autoFocus placeholder="Scan barcode, or type name / code (3*code for 3)" value={q} onChange={e => { setQ(e.target.value); setHint(''); }} onKeyDown={e => e.key === 'Enter' && enter()} /></div>
        {hint && <p className="note cd-pad">{hint}</p>}
        {found.length > 0 && <ul className="ls">{found.map(i => <li key={i.id}><button onClick={() => add(i)}><span className="code">{i.code || ''}</span><span>{i.name}<small>₹{f2(i.rate)} · {i.stock == null ? 'service' : `${i.stock} ${i.uqc} in stock`}</small></span></button></li>)}</ul>}
      </div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate ₹</th><th className="num">Disc %</th><th className="num">Amount ₹</th><th></th></tr></thead>
        <tbody>{lines.length ? lines.map((l, k) => <tr key={l.item_id}><td><b>{l.name}</b></td><td><input className="in num" inputMode="decimal" value={l.qty} onChange={e => upd(k, { qty: Number(e.target.value) || 0 })} /></td>
          <td><input className="in num" inputMode="decimal" value={l.rate} onChange={e => upd(k, { rate: Number(e.target.value) || 0 })} /></td><td><input className="in num" inputMode="decimal" value={l.discount_pct || ''} onChange={e => upd(k, { discount_pct: Number(e.target.value) || 0 })} /></td>
          <td className="num">{f2(net(l))}</td><td className="row-act"><button className="btn t" onClick={() => setLines(lines.filter((_, j) => j !== k))}>Remove</button></td></tr>)
          : <tr><td colSpan={6} className="empty">Scan or search to add items.</td></tr>}</tbody></table></div></div>
    </div>
    <div className="col view">
      <div className="cd"><div className="pos-total"><span>{total == null ? 'Before GST' : 'To pay'}</span><b>₹{f2(due)}</b></div>
        {paid > due && <p className="note cd-pad">Change ₹{f2(paid - due)}</p>}
        <div className="fg">
          <label className="fld"><span>Cash ₹</span><input className="in num" inputMode="decimal" placeholder={f2(due)} value={pay.cash} onChange={e => setPay({ ...pay, cash: e.target.value })} /></label>
          <label className="fld"><span>UPI ₹</span><input className="in num" inputMode="decimal" value={pay.upi} onChange={e => setPay({ ...pay, upi: e.target.value })} /></label>
          <label className="fld"><span>Card ₹</span><input className="in num" inputMode="decimal" value={pay.card} onChange={e => setPay({ ...pay, card: e.target.value })} /></label>
          <label className="fld"><span>UPI / Card Reference</span><input className="in" value={pay.ref} onChange={e => setPay({ ...pay, ref: e.target.value })} /></label>
          <label className="fld"><span>Customer (for credit)</span><select className="in" value={cust} onChange={e => setCust(e.target.value)}><option value="">Walk-in</option>{customers.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        </div>
        {err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><button className="btn" onClick={clear}>Clear (Esc)</button><span className="r"></span><button className="btn p" disabled={!lines.length} onClick={save}>Save Bill (F9)</button></div></div>
      {last && <div className="cd"><dl className="kv"><dt>Last bill</dt><dd>{last.number}</dd><dt>Total</dt><dd>₹{f2(last.total)}</dd>{last.change > 0 && <><dt>Change to give</dt><dd><b>₹{f2(last.change)}</b></dd></>}
        {last.on_credit > 0 && <><dt>On credit</dt><dd>₹{f2(last.on_credit)}</dd></>}</dl></div>}
      <div className="cd"><dl className="kv"><dt>Counter</dt><dd>{counter.name}</dd><dt>Shift</dt><dd>{shift.number}</dd><dt>Opened</dt><dd>{ddmmyyyy(shift.date)}</dd>{!online && <><dt>Waiting to send</dt><dd>{queue.length}</dd></>}</dl></div>
    </div>
  </div>;
}

function Shifts({ setup, counter, shift, toast, done }: any) {
  const { data: list, reload } = useLoad<any[]>('/api/pos/shifts');
  const [sel, setSel] = useState<string | null>(null);
  const id = sel ?? shift?.id ?? null;
  const { data: r, reload: reR } = useLoad<any>(id ? `/api/pos/shifts/${id}/report` : null);
  const [den, setDen] = useState<Record<string, string>>({}); const [notes, setNotes] = useState(''); const [err, setErr] = useState('');
  const [mv, setMv] = useState({ kind: 'pay_out', amount: '', note: '', ledger_id: '' });
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const counted = setup.notes.reduce((a: number, n: number) => a + n * Number(den[n] || 0), 0);
  const close = async () => { try { await send('POST', `/api/pos/shifts/${id}/close`, { denominations: den, notes }); toast('Shift closed'); setDen({}); setNotes(''); setErr(''); reload(); reR(); done(); } catch (e: any) { setErr(e.message); } };
  const move = async () => { try { const x = await send('POST', `/api/pos/shifts/${id}/cash`, { ...mv, amount: Number(mv.amount) }); toast(`${x.voucher} saved`); setMv({ ...mv, amount: '', note: '' }); setErr(''); reR(); } catch (e: any) { setErr(e.message); } };
  return <div className="ent">
    <div className="col view">
      {r && <div className="cd"><h2 data-sn="2">{r.shift.status === 'open' ? 'Shift Report (X)' : 'Day-end Report (Z)'} · {r.shift.number} · {r.shift.counter}</h2>
        <div className="rp-cards"><div className="cd"><span>Bills</span><b>{r.bills}</b></div><div className="cd"><span>Sales</span><b>₹{f2(r.sales)}</b></div><div className="cd"><span>Average bill</span><b>₹{f2(r.average)}</b></div></div>
        <dl className="kv"><dt>Cash</dt><dd>{f2(r.by_mode.cash)}</dd><dt>UPI</dt><dd>{f2(r.by_mode.upi)}</dd><dt>Card</dt><dd>{f2(r.by_mode.card)}</dd><dt>On credit</dt><dd>{f2(r.by_mode.credit)}</dd>
          <dt>Taxable value</dt><dd>{f2(r.taxable)}</dd><dt>GST</dt><dd>{f2(r.tax)}</dd>
          <dt>Opening cash</dt><dd>{f2(r.shift.opening_cash)}</dd><dt>Paid in</dt><dd>{f2(r.pay_in)}</dd><dt>Paid out</dt><dd>{f2(r.pay_out)}</dd><dt><b>Cash expected</b></dt><dd><b>{f2(r.expected)}</b></dd>
          {r.shift.counted_cash != null && <><dt>Cash counted</dt><dd>{f2(r.shift.counted_cash)}</dd><dt>Difference</dt><dd className={r.shift.difference < 0 ? 'neg-t' : ''}>{f2(r.shift.difference)}</dd></>}</dl>
        {r.items.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Taxable ₹</th><th className="num">GST ₹</th></tr></thead>
          <tbody>{r.items.map((x: any) => <tr key={x.item}><td>{x.item}</td><td className="num">{x.qty} {x.uqc}</td><td className="num">{f2(x.taxable)}</td><td className="num">{f2(x.tax)}</td></tr>)}</tbody></table></div>}
        {r.shift.status === 'open' && <>
          <h2 data-sn="3">Money In or Out of the Drawer</h2><div className="fg">
            <label className="fld"><span>Kind</span><select className="in" value={mv.kind} onChange={e => setMv({ ...mv, kind: e.target.value })}><option value="pay_out">Paid out</option><option value="pay_in">Paid in</option></select></label>
            <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="decimal" value={mv.amount} onChange={e => setMv({ ...mv, amount: e.target.value })} /></label>
            <label className="fld"><span>For</span><input className="in" value={mv.note} onChange={e => setMv({ ...mv, note: e.target.value })} /></label>
            <label className="fld"><span>Ledger</span><select className="in" value={mv.ledger_id} onChange={e => setMv({ ...mv, ledger_id: e.target.value })}><option value="">Choose…</option>{moveLedgers(ledgers || [], mv.kind).map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={move}>Save</button></div>
          <h2 data-sn="4">Close the Shift: Count the Drawer</h2><div className="fg">{setup.notes.map((n: number) => <label key={n} className="fld"><span>₹{n} ×</span><input className="in num" inputMode="numeric" value={den[n] || ''} onChange={e => setDen({ ...den, [n]: e.target.value })} /></label>)}
            <label className="fld"><span>Note (needed if short or over by more than ₹100)</span><input className="in" value={notes} onChange={e => setNotes(e.target.value)} /></label></div>
          <p className="note cd-pad">Counted ₹{f2(counted)} · expected ₹{f2(r.expected)} · {counted - r.expected === 0 ? 'matches' : counted < r.expected ? `short ₹${f2(r.expected - counted)}` : `over ₹${f2(counted - r.expected)}`}</p>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn p" onClick={close}>Close Shift</button></div></>}
      </div>}
      {!r && <div className="cd empty">No shift open on {counter?.name}. Open one on Counter Billing.</div>}
    </div>
    <div className="col view"><div className="cd"><h2 data-sn="5">Shifts</h2><ul className="ls">{list?.length ? list.map(s => <li key={s.id}><button onClick={() => setSel(s.id)}><span className="code">{s.number}</span>
      <span>{s.counter} · ₹{f2(s.sales)}<small>{ddmmyyyy(s.date)} · {s.bills} {s.bills === 1 ? 'bill' : 'bills'} · <span className={'pill ' + (s.status === 'open' ? 'info' : s.difference ? 'warn' : 'ok')}>{s.status === 'open' ? 'Open' : s.difference ? `Closed, ${s.difference < 0 ? 'short' : 'over'} ₹${f2(Math.abs(s.difference))}` : 'Closed'}</span></small></span></button></li>)
      : <li className="note">None yet.</li>}</ul></div></div>
  </div>;
}

// RI01 Recurring Invoices: a sales invoice template raised every month, quarter, half-year or year. Due invoices are raised every hour, or now with one click.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, unknownItems, DateInput } from '../lib/ui';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FREQ: Record<string, string> = { monthly: 'Monthly', quarterly: 'Quarterly', half_yearly: 'Half-yearly', yearly: 'Yearly' };
type L = { item: string; qty: string; rate: string };
const blank = (): L => ({ item: '', qty: '1', rate: '' });

export function Recurring({ toast, go }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/recurring');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers'); const { data: items } = useLoad<any[]>('/api/items');
  const [f, setF] = useState({ name: '', party: '', frequency: 'monthly', day: '1', start: today(), end: '', narration: '' });
  const [lines, setLines] = useState<L[]>([blank()]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const parties = useMemo(() => (ledgers || []).filter(l => l.is_active && l.group_name === 'Sundry Debtors'), [ledgers]);
  const P = parties.find(p => p.name.toLowerCase() === f.party.trim().toLowerCase());
  const itemBy = (n: string) => items?.find(i => i.name.toLowerCase() === n.trim().toLowerCase());
  const setLine = (i: number, p: Partial<L>) => setLines(ls => { const n = ls.map((l, k) => k === i ? { ...l, ...p } : l);
    if (p.item !== undefined) { const it = itemBy(p.item); if (it && !n[i].rate) n[i].rate = String(it.sale_rate ?? ''); }
    if (i === n.length - 1 && n[i].item) n.push(blank()); return n; });
  const used = lines.map(l => ({ l, it: itemBy(l.item) })).filter(x => x.it);
  const save = async () => { try { unknownItems(lines.map(l => l.item), itemBy);
    const r: any = await send('POST', '/api/recurring', { name: f.name, party_id: P?.id, frequency: f.frequency, day: Number(f.day), start_date: f.start, end_date: f.end || null,
      template: { narration: f.narration, lines: used.map(({ l, it }) => ({ item_id: it.id, qty: Number(l.qty), rate: Number(l.rate) })) } });
    toast(r?.warning ? `Schedule ${f.name} saved. ${r.warning}` : `Schedule ${f.name} saved`); setF({ ...f, name: '', party: '', narration: '' }); setLines([blank()]); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const status = async (x: any, st: string) => { try { await send('POST', `/api/recurring/${x.id}/status`, { status: st }); reload(); } catch (e: any) { toast(e.message); } };
  const run = async () => { setBusy(true); try { const r = await send('POST', '/api/recurring/run', {}); toast(`${r.raised.length} invoice${r.raised.length === 1 ? '' : 's'} raised${r.failed.length ? ` · ${r.failed.length} could not be raised` : ''}`); reload(); } catch (e: any) { toast(e.message); } setBusy(false); };
  const due = (list || []).filter(x => x.status === 'active' && x.next_date && x.next_date <= today()).length;
  const ready = !!f.name.trim() && !!P && used.length > 0 && used.every(x => Number(x.l.qty) > 0 && Number(x.l.rate) >= 0);
  return <div>
    <div className="path">Sales › Documents › <b>Recurring Invoices</b></div>
    <div className="ph"><div><h1>Recurring Invoices</h1><p>Rent, maintenance contracts, subscriptions: set the invoice once and it is raised on its day every month, quarter or year. Due invoices are raised every hour; one that cannot be raised (for example stock short) is shown and tried again.</p></div>
      <div className="tools"><button className="btn p" disabled={!due || busy} onClick={run}>Raise Due Now{due ? ` (${due})` : ''}</button></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">New Schedule</h2><div className="fg">
          <label className="fld"><span>Name <i>*</i></span><input className="in" maxLength={100} placeholder="e.g. Shop rent, AMC Patil" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
          <label className="fld"><span>Customer <i>*</i></span><input className="in" list="nm-ri-parties" value={f.party} onChange={e => setF({ ...f, party: e.target.value })} autoComplete="off" /></label>
          <label className="fld"><span>Every</span><select className="in" value={f.frequency} onChange={e => setF({ ...f, frequency: e.target.value })}>{Object.entries(FREQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="fld"><span>On Day</span><input className="in num" inputMode="numeric" value={f.day} onChange={e => setF({ ...f, day: e.target.value })} title="1 to 28" /></label>
          <label className="fld"><span>Start <i>*</i></span><DateInput className="in" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></label>
          <label className="fld"><span>End</span><DateInput className="in" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} title="Blank: until stopped" /></label>
          <label className="fld fl w"><span>Narration</span><input className="in" maxLength={500} value={f.narration} onChange={e => setF({ ...f, narration: e.target.value })} /></label>
        </div>
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Item or Service</th><th className="num">Qty</th><th className="num">Rate ₹</th><th className="num">Amount ₹</th><th></th></tr></thead>
            <tbody>{lines.map((l, i) => <tr key={i}><td>{i + 1}</td>
              <td className="lg"><input className="in" list="nm-ri-items" value={l.item} onChange={e => setLine(i, { item: e.target.value })} autoComplete="off" aria-label={`Item, line ${i + 1}`} /></td>
              <td className="amt"><input className="in num" inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} aria-label={`Quantity, line ${i + 1}`} /></td>
              <td className="amt"><input className="in num" inputMode="decimal" value={l.rate} onChange={e => setLine(i, { rate: e.target.value })} aria-label={`Rate, line ${i + 1}`} /></td>
              <td className="num">{itemBy(l.item) ? f2(Number(l.qty) * Number(l.rate)) : ''}</td>
              <td className="x">{lines.length > 1 && <button className="del" onClick={() => setLines(lines.filter((_, k) => k !== i))} title="Remove line">✕</button>}</td></tr>)}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="note">GST, place of supply and due date are worked out on each invoice as usual.</span><span className="r"></span><button className="btn p" disabled={!ready} onClick={save}>Save Schedule</button></div></div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="2">Schedules</h2>{list?.length ? list.map(x => <div key={x.id} className="ri">
          <div className="ri-h"><b>{x.name}</b><span className={'pill ' + (x.status === 'active' ? 'ok' : x.status === 'paused' ? 'warn' : 'info')}>{x.status === 'active' ? 'Active' : x.status === 'paused' ? 'Paused' : 'Ended'}</span></div>
          <small>{x.party} · {FREQ[x.frequency]} on day {x.day}{x.status === 'active' && x.next_date ? ` · next ${ddmmyyyy(x.next_date)}` : ''}{x.end_date ? ` · until ${ddmmyyyy(x.end_date)}` : ''}</small>
          <ul className="ri-runs">{(x.runs || []).slice(0, 4).map((r: any, k: number) => <li key={k}>{ddmmyyyy(r.for_date)} · {r.error ? <span className="neg-t">{r.error}</span> : <button className="lnk" onClick={() => openInvoicePrint(r.voucher_id, go)}>{r.number}</button>}{r.total ? ` · ₹${f2(r.total)}` : ''}</li>)}</ul>
          {x.status !== 'ended' && <div className="row">{x.status === 'active' ? <button className="btn t" onClick={() => status(x, 'paused')}>Pause</button> : <button className="btn t" onClick={() => status(x, 'active')}>Resume</button>}<button className="btn t" onClick={() => status(x, 'ended')}>End</button></div>}
        </div>) : <p className="note">None yet.</p>}</div>
      </div>
    </div>
    <datalist id="nm-ri-parties">{parties.map(l => <option key={l.id} value={l.name} />)}</datalist>
    <datalist id="nm-ri-items">{items?.filter(i => i.is_active).map(i => <option key={i.id} value={i.name}>{i.code || ''}</option>)}</datalist>
  </div>;
}

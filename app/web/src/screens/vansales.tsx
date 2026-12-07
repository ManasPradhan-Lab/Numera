// VAN1 Salesmen and Vans, VAN2 Van Load and Day-end, VAN3 Beat Calls (SAL-31): link each salesman to a login and a van,
// set the visiting order of each beat, load the van in the morning, unload and take the cash at day end, and see every
// call with its order, sale, collection or reason, with strike rate by salesman.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { VAN1: 'Salesmen and Vans', VAN2: 'Van Load and Day-end', VAN3: 'Beat Calls' };
const rs = (n: number) => (n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const OUT: Record<string, [string, string]> = { productive: ['Order or sale', 'ok'], collection: ['Collection only', 'info'], no_order: ['No order', 'warn'], closed: ['Shop closed', 'mute'] };
const time = (t: string | null) => t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';

export function VanSalesScreens({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'VAN1';
  const men = useLoad<any[]>('/api/van/salesmen');
  const { data: users } = useLoad<any[]>(t === 'VAN1' ? '/api/van/users' : null);
  const { data: gds } = useLoad<any[]>('/api/godowns');
  const beats = useLoad<any[]>(t === 'VAN1' ? '/api/beats' : null);
  const [edit, setEdit] = useState<any>(null); const [order, setOrder] = useState<any>(null); const [msg, setMsg] = useState('');
  // VAN2
  const days = useLoad<any[]>(t === 'VAN2' ? '/api/van/days' : null); const { data: items } = useLoad<any[]>(t === 'VAN2' ? '/api/items' : null);
  const { data: leds } = useLoad<any[]>(t === 'VAN2' ? '/api/ledgers' : null); const money = (leds ?? []).filter(l => ['cash', 'bank'].includes(l.group_code) && !/^Cash with /.test(l.name));
  const [load, setLoad] = useState<any>(null); const [open, setOpen] = useState<any>(null); const [close, setClose] = useState<any>(null);
  // VAN3
  const [from, setFrom] = useState(today()); const [to, setTo] = useState(today()); const [sm, setSm] = useState('');
  const calls = useLoad<any[]>(t === 'VAN3' ? `/api/van/calls?from=${from}&to=${to}${sm ? '&salesman_id=' + sm : ''}` : null);
  const perf = useLoad<any>(t === 'VAN3' ? `/api/van/performance?from=${from}&to=${to}` : null);

  const saveLink = async () => { setMsg(''); try { await send('PUT', `/api/van/salesmen/${edit.id}`, { user_id: edit.user_id || null, van_godown_id: edit.van_godown_id || null }); toast(`${edit.name} saved`); setEdit(null); men.reload(); } catch (e: any) { setMsg(e.message); } };
  const move = (i: number, d: number) => { const c = [...order.customers]; const j = i + d; if (j < 0 || j >= c.length) return; [c[i], c[j]] = [c[j], c[i]]; setOrder({ ...order, customers: c }); };
  const saveOrder = async () => { setMsg(''); try { await send('PUT', `/api/van/beats/${order.id}/sequence`, { customer_ids: order.customers.map((c: any) => c.id) }); toast(`Visiting order of ${order.name} saved`); setOrder(null); beats.reload(); } catch (e: any) { setMsg(e.message); } };
  const show = async (id: string) => { setMsg(''); setLoad(null); setClose(null); try { setOpen(await send('GET', '/api/van/days/' + id)); } catch (e: any) { toast(e.message); } };
  const saveLoad = async () => { setMsg(''); try { const d = await send('POST', '/api/van/days', { ...load, lines: load.lines.filter((l: any) => l.item_id && Number(l.qty) > 0) }); toast(`${d.number}: van loaded`); setLoad(null); days.reload(); setOpen(d); } catch (e: any) { setMsg(e.message); } };
  const saveClose = async () => { setMsg(''); try { const d = await send('POST', `/api/van/days/${open.id}/close`, close); toast(`${d.number} closed`); setClose(null); setOpen(d); days.reload(); men.reload(); } catch (e: any) { setMsg(e.message); } };
  const L = (i: number, k: string, v: any) => setLoad({ ...load, lines: load.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
  const vans = (men.data ?? []).filter(m => m.van_godown_id);

  return <div>
    <div className="path">Sales › Field Sales › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'VAN1' ? 'Link each salesman to their login (they then see their beat on the phone) and give a van its own godown. Set the order in which a beat\'s outlets are visited; the phone lists them in that order. Cash collected sits in "Cash with <salesman>" until handed over.'
      : t === 'VAN2' ? 'Morning: load the van from a godown (a stock transfer). During the day the salesman sells from the van on the phone. Day-end: what is left goes back, the cash is handed over, and any shortage stays on the salesman\'s cash account.'
      : 'Every outlet call: check-in and check-out time, where it was, what was ordered, sold and collected, or why nothing was ordered. Strike rate = outlets with an order or sale ÷ outlets visited; coverage = outlets visited ÷ outlets planned on the beats.'}</p></div>
      <div className="tools rp-bar">
        {t === 'VAN2' && <button className="btn p" disabled={!vans.length} title={vans.length ? '' : 'Give a salesman a van first (VAN1)'} onClick={() => { setMsg(''); setOpen(null); setLoad({ salesman_id: vans[0]?.id, day: today(), from_godown_id: '', lines: [{ item_id: '', qty: '' }] }); }}>Load a Van</button>}
        {t === 'VAN3' && <><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} />
          <select className="in" value={sm} onChange={e => setSm(e.target.value)}><option value="">All salesmen</option>{(men.data ?? []).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <button className="btn" disabled={!calls.data} onClick={() => calls.data && csv('Beat calls', [['Date', 'Salesman', 'Beat', 'Outlet', 'In', 'Out', 'Result', 'Reason', 'Ordered', 'Sold', 'Collected'], ...calls.data.map(c => [ddmmyyyy(c.call_date), c.salesman, c.beat ?? '', c.customer, time(c.check_in_at), time(c.check_out_at), c.outcome ? OUT[c.outcome][0] : 'Open', c.reason ? perf.data?.reasons?.[c.reason] ?? c.reason : '', c.ordered, c.sold, c.collected])])}>Export</button></>}
      </div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'VAN1' && <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Salesmen</h2><div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th>Login</th><th>Van</th><th className="num">Beats</th><th className="num">Cash in hand</th></tr></thead>
        <tbody>{men.data?.length ? men.data.map(m => <tr key={m.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setEdit({ ...m })} onClick={() => { setMsg(''); setOrder(null); setEdit({ ...m }); }}><td><b>{m.name}</b></td><td>{m.user_name ?? <small>not linked</small>}</td><td>{m.van ?? ''}</td><td className="num">{m.beats}</td><td className="num">{m.cash_in_hand ? rs(m.cash_in_hand) : ''}</td></tr>)
          : <tr><td colSpan={5} className="empty">{men.data ? <>No salesmen yet. Add them in <a onClick={() => go('SM01')}>Salesmen and Beats (SM01)</a>.</> : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Beats and Visiting Order</h2><div className="tw"><table className="rp"><thead><tr><th>Beat</th><th>Salesman</th><th>Days</th><th className="num">Outlets</th></tr></thead>
        <tbody>{beats.data?.length ? beats.data.map(b => <tr key={b.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setOrder({ ...b })} onClick={() => { setMsg(''); setEdit(null); setOrder({ ...b }); }}><td><b>{b.name}</b></td><td>{b.salesman ?? ''}</td><td>{b.days.join(', ')}</td><td className="num">{b.customers.length}</td></tr>)
          : <tr><td colSpan={4} className="empty">{beats.data ? 'No beats yet (SM01).' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {edit && <div className="col view"><div className="cd"><h2 data-sn="3">{edit.name}</h2><div className="fg">
        <label className="fld"><span>Login (sees the beat on the phone)</span><select className="in" autoFocus value={edit.user_id ?? ''} onChange={e => setEdit({ ...edit, user_id: e.target.value })}><option value="">Not linked</option>{(users ?? []).map(u => <option key={u.id} value={u.id}>{u.name} ({u.email}, {u.role})</option>)}</select></label>
        <label className="fld"><span>Van (its own godown)</span><select className="in" value={edit.van_godown_id ?? ''} onChange={e => setEdit({ ...edit, van_godown_id: e.target.value })}><option value="">No van</option>{(gds ?? []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setEdit(null)}>Close</button><button className="btn p" onClick={saveLink}>Save</button></div></div></div>}
      {order && <div className="col view"><div className="cd"><h2 data-sn="4">Visiting Order · {order.name}</h2>
        <div className="tw"><table className="rp"><thead><tr><th className="num">#</th><th>Outlet</th><th></th></tr></thead>
          <tbody>{order.customers.map((c: any, i: number) => <tr key={c.id}><td className="num">{i + 1}</td><td>{c.name}</td><td className="row-act"><button className="btn t" disabled={!i} onClick={() => move(i, -1)}>Up</button><button className="btn t" disabled={i === order.customers.length - 1} onClick={() => move(i, 1)}>Down</button></td></tr>)}</tbody></table></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setOrder(null)}>Close</button><button className="btn p" onClick={saveOrder}>Save Order</button></div></div></div>}
    </div>}

    {t === 'VAN2' && <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Van day</th><th>Salesman</th><th>Day</th><th className="num">Cash handed</th><th className="num">Short</th><th>Status</th></tr></thead>
      <tbody>{days.data?.length ? days.data.map(d => <tr key={d.id} className="click" tabIndex={0} onKeyDown={e => e.key === 'Enter' && show(d.id)} onClick={() => show(d.id)}><td><b>{d.number}</b><small>{d.loads || 0} load{d.loads === 1 ? '' : 's'}</small></td><td>{d.salesman}</td><td>{ddmmyyyy(d.day)}</td>
        <td className="num">{d.status === 'closed' ? rs(d.cash_handed) : ''}</td><td className="num">{d.short ? rs(d.short) : ''}</td><td><span className={'pill ' + (d.status === 'open' ? 'info' : 'ok')}>{d.status === 'open' ? 'On the road' : 'Closed'}</span></td></tr>)
        : <tr><td colSpan={6} className="empty">{days.data ? 'No van days yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {load && <div className="col view"><div className="cd"><h2 data-sn="1">Load a Van</h2><div className="fg">
        <label className="fld"><span>Salesman</span><select className="in" autoFocus value={load.salesman_id} onChange={e => setLoad({ ...load, salesman_id: e.target.value })}>{vans.map(m => <option key={m.id} value={m.id}>{m.name} · {m.van}</option>)}</select></label>
        <label className="fld"><span>Day</span><DateInput className="in" value={load.day} onChange={e => setLoad({ ...load, day: e.target.value })} /></label>
        <label className="fld"><span>From godown</span><select className="in" value={load.from_godown_id} onChange={e => setLoad({ ...load, from_godown_id: e.target.value })}><option value="">Choose…</option>{(gds ?? []).filter(g => !vans.some(v => v.van_godown_id === g.id)).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Quantity</th><th></th></tr></thead>
          <tbody>{load.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" value={l.item_id} onChange={e => L(i, 'item_id', e.target.value)}><option value="">Choose…</option>{(items ?? []).filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
            <td><input className="in num" inputMode="decimal" value={l.qty} onChange={e => L(i, 'qty', e.target.value)} /></td>
            <td className="row-act">{load.lines.length > 1 && <button className="btn t" onClick={() => setLoad({ ...load, lines: load.lines.filter((_: any, j: number) => j !== i) })}>Remove</button>}</td></tr>)}</tbody></table></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><button className="btn t" onClick={() => setLoad({ ...load, lines: [...load.lines, { item_id: '', qty: '' }] })}>Add Line</button><span className="r"></span><button className="btn" onClick={() => setLoad(null)}>Close</button><button className="btn p" onClick={saveLoad}>Load</button></div></div></div>}
      {open && <div className="col view"><div className="cd"><h2 data-sn="2">{open.number} · {open.salesman} · {ddmmyyyy(open.day)}</h2>
        <dl className="kv"><dt>Van</dt><dd>{open.van}</dd><dt>Calls</dt><dd>{open.calls.n} ({open.calls.productive} with an order or sale)</dd><dt>Collected today</dt><dd>₹{rs(open.cash.collected_today)} in cash or cheque</dd>
          <dt>Cash with salesman</dt><dd>₹{rs(open.cash.in_hand)}</dd>{open.status === 'closed' && <><dt>Handed over</dt><dd>₹{rs(open.cash_handed)}{open.settle_voucher ? ` (${open.settle_voucher})` : ''}{open.short ? `, short ₹${rs(open.short)}` : ''}</dd></>}</dl>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Loaded</th><th className="num">Sold</th><th className="num">Returned</th><th className="num">In van</th></tr></thead>
          <tbody>{open.items.length ? open.items.map((x: any) => <tr key={x.item_id}><td>{x.name}</td><td className="num">{rs(x.loaded)}</td><td className="num">{rs(x.sold)}</td><td className="num">{rs(x.returned)}</td><td className="num">{rs(x.in_van)} {x.uqc}</td></tr>)
            : <tr><td colSpan={5} className="empty">Nothing loaded.</td></tr>}</tbody></table></div>
        {close && <div className="fg"><label className="fld"><span>Cash handed over ₹</span><input className="in num" autoFocus inputMode="decimal" value={close.cash_handed} onChange={e => setClose({ ...close, cash_handed: e.target.value })} /></label>
          <label className="fld"><span>Into</span><select className="in" value={close.to_ledger_id} onChange={e => setClose({ ...close, to_ledger_id: e.target.value })}><option value="">Choose…</option>{money.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="fld"><span>Goods back to</span><select className="in" value={close.to_godown_id} onChange={e => setClose({ ...close, to_godown_id: e.target.value })}>{(gds ?? []).filter(g => g.id !== open.van_godown_id).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>Note</span><input className="in" value={close.note} onChange={e => setClose({ ...close, note: e.target.value })} /></label></div>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setOpen(null); setClose(null); }}>Close</button>
          {open.status === 'open' && !close && <button className="btn" onClick={() => { setLoad({ salesman_id: open.salesman_id, day: open.day, from_godown_id: open.from_godown_id ?? '', lines: [{ item_id: '', qty: '' }] }); setOpen(null); }}>Load More</button>}
          {open.status === 'open' && (close ? <button className="btn p" onClick={saveClose}>Unload and Close Day</button> : <button className="btn p" onClick={() => setClose({ cash_handed: String(open.cash.in_hand || ''), to_ledger_id: money[0]?.id ?? '', to_godown_id: open.from_godown_id ?? '', note: '' })}>Day-end</button>)}</div></div></div>}
    </div>}

    {t === 'VAN3' && <>
      <div className="cd"><h2 data-sn="1">By Salesman</h2><div className="tw"><table className="rp"><thead><tr><th>Salesman</th><th className="num">Planned</th><th className="num">Visited</th><th className="num">Coverage</th><th className="num">Productive</th><th className="num">Strike rate</th><th className="num">Ordered</th><th className="num">Sold</th><th className="num">Collected</th><th className="num">Minutes a call</th></tr></thead>
        <tbody>{perf.data?.rows?.length ? perf.data.rows.map((r: any) => <tr key={r.id}><td><b>{r.name}</b>{Object.keys(r.reasons).length > 0 && <small>{Object.entries(r.reasons).map(([k, n]) => `${perf.data.reasons[k] ?? k} ${n}`).join(' · ')}</small>}</td>
          <td className="num">{r.planned}</td><td className="num">{r.visited}</td><td className="num">{r.coverage}%</td><td className="num">{r.productive}</td><td className="num">{r.strike}%</td><td className="num">{rs(r.ordered)}</td><td className="num">{rs(r.sold)}</td><td className="num">{rs(r.collected)}</td><td className="num">{r.avg_minutes || ''}</td></tr>)
          : <tr><td colSpan={10} className="empty">{perf.err || (perf.data ? 'No salesmen.' : 'Loading…')}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Calls</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Salesman</th><th>Outlet</th><th>In – out</th><th>Result</th><th className="num">Ordered</th><th className="num">Sold</th><th className="num">Collected</th><th>Where</th></tr></thead>
        <tbody>{calls.data?.length ? calls.data.map(c => <tr key={c.id}><td>{ddmmyyyy(c.call_date)}</td><td>{c.salesman}{c.beat && <small>{c.beat}</small>}</td><td>{c.customer}</td><td>{time(c.check_in_at)}{c.check_out_at ? ' – ' + time(c.check_out_at) : ''}</td>
          <td>{c.outcome ? <span className={'pill ' + OUT[c.outcome][1]}>{OUT[c.outcome][0]}</span> : <span className="pill info">At the outlet</span>}{c.reason && <small>{perf.data?.reasons?.[c.reason] ?? c.reason}</small>}</td>
          <td className="num">{c.ordered ? rs(c.ordered) : ''}</td><td className="num">{c.sold ? rs(c.sold) : ''}</td><td className="num">{c.collected ? rs(c.collected) : ''}</td>
          <td>{c.lat != null ? <a href={`https://www.google.com/maps?q=${c.lat},${c.lng}`} target="_blank" rel="noreferrer">Map</a> : ''}</td></tr>)
          : <tr><td colSpan={9} className="empty">{calls.err || (calls.data ? 'No calls in these dates.' : 'Loading…')}</td></tr>}</tbody></table></div></div>
    </>}
  </div>;
}

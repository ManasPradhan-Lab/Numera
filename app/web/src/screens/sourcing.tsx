// SRC-01..03 Sourcing: RFQ1 Requests for Quotation, QCS1 Quote Comparison (award), RCT1 Rate Contracts (with buying-above check), VCN1 Vendor Contracts;
// and RfqQuote, the supplier's own page for quoting (private link, no sign-in).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { RFQ1: 'Requests for Quotation', QCS1: 'Quote Comparison', RCT1: 'Rate Contracts', VCN1: 'Vendor Contracts' };
const STATE: Record<string, [string, string]> = { open: ['Open', 'warn'], awarded: ['Awarded', 'ok'], cancelled: ['Cancelled', 'mute'], invited: ['Asked', 'mute'], quoted: ['Quoted', 'ok'], declined: ['Declined', 'bad'],
  active: ['In force', 'ok'], upcoming: ['Starts later', 'mute'], expiring: ['Ending soon', 'warn'], notice: ['Give notice now', 'bad'], expired: ['Expired', 'bad'], renewed: ['Renewed', 'mute'], ended: ['Ended', 'mute'] };
const KIND: Record<string, string> = { supply: 'Supply', service: 'Service', amc: 'AMC', lease: 'Lease / rent', job_work: 'Job work', other: 'Other' };
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const f2 = (n: number | null) => n == null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const linkFor = (t: string) => `${location.origin}${location.pathname}#/rfq/${t}`;
const useSuppliers = () => { const { data } = useLoad<any[]>('/api/ledgers'); return (data ?? []).filter(l => l.group_code === 'sc' || ['supplier', 'both'].includes(l.party_type)); };

export function SourcingScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'RFQ1';
  return <div>
    <div className="path">Purchase › Sourcing › <b>{TABS[t]}</b></div>
    {t === 'RFQ1' && <Rfqs {...c} />}{t === 'QCS1' && <Comparison {...c} />}{t === 'RCT1' && <Contracts {...c} />}{t === 'VCN1' && <VendorContracts {...c} />}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/sourcing/summary'); if (!s) return null;
  return <section className="kp">{[['RFQs Open', s.rfq_open], ['Past Quote Date', s.rfq_past_due], ['Rate Contracts Ending', s.rate_expiring], ['Contracts Needing Notice', s.contracts_notice]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}
const Links = ({ links, toast }: { links: any[]; toast: (m: string) => void }) => <div className="tw"><table className="rp"><tbody>{links.map(l => <tr key={l.ledger_id}><td>{l.name}</td><td className="mono"><small>{linkFor(l.token)}</small></td>
  <td><button className="btn" onClick={() => navigator.clipboard?.writeText(linkFor(l.token)).then(() => toast('Link copied'), () => toast('Copy the link by hand'))}>Copy Link</button></td></tr>)}</tbody></table></div>;

// ---------- RFQ1 ----------
function Rfqs({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/sourcing/rfqs'); const { data: items } = useLoad<any[]>('/api/items'); const sups = useSuppliers();
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [links, setLinks] = useState<any[] | null>(null);
  const set = (k: string, v: any) => setF({ ...f, [k]: v }); const lset = (i: number, k: string, v: any) => set('lines', f.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l));
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/sourcing/rfqs', f); toast(`${r.number} made: send each supplier their link`); setF(null); setLinks(r.links); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('RFQs', [['RFQ', 'Date', 'Quotes by', 'Title', 'Items', 'Suppliers', 'Quoted', 'Status', 'Awarded to', 'Order'], ...list.map(r => [r.number, r.date, r.due_on, r.title, r.items, r.vendors, r.quoted, r.status, r.awarded_name ?? '', r.order_no ?? ''])]);
  return <>
    <div className="ph"><div><h1>Requests for Quotation</h1><p>Ask several suppliers to quote for the same items. Each supplier gets a private link where they enter rates, delivery days, freight and credit terms themselves (no sign-in); you can also enter a quote received by mail or phone. Compare and award on Quote Comparison.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setLinks(null); setF({ title: '', date: today(), due_on: plus(7), terms: '', lines: [{ item_id: '', qty: '', spec: '' }], vendors: [] }); }}>New RFQ</button></div></div>
    <Tabs t="RFQ1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>RFQ</th><th>Title</th><th>Quotes By</th><th className="num">Items</th><th className="num">Quoted</th><th>Status</th><th>Order</th></tr></thead>
      <tbody>{list?.length ? list.map(r => <tr key={r.id} className="click" onClick={() => go('QCS1')}><td className="mono">{r.number}<small>{ddmmyyyy(r.date)}</small></td><td>{r.title}</td><td>{ddmmyyyy(r.due_on)}</td><td className="num">{r.items}</td><td className="num">{r.quoted} of {r.vendors}</td>
        <td><Pill s={r.status} />{r.awarded_name ? <small>{r.awarded_name}</small> : null}</td><td className="mono">{r.order_no ?? ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No RFQs yet. Start one with New RFQ.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {links && !f && <div className="col view"><div className="cd"><h2 data-sn="1">Send These Links</h2><p className="note">Each link is private to one supplier. Send it by mail or WhatsApp; the supplier's quote appears here when they submit it.</p><Links links={links} toast={toast} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setLinks(null)}>Close</button></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New RFQ</h2><div className="fg">
        <label className="fld wide"><span>Title</span><input className="in" autoFocus value={f.title} placeholder="Packing cartons for Q4" onChange={e => set('title', e.target.value)} /></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => set('date', e.target.value)} /></label>
        <label className="fld"><span>Quotes Wanted By</span><DateInput className="in" value={f.due_on} onChange={e => set('due_on', e.target.value)} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th>Specification</th></tr></thead>
          <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" aria-label="item" value={l.item_id} onChange={e => lset(i, 'item_id', e.target.value)}><option value="">Choose…</option>{(items ?? []).filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
            <td><input className="in" aria-label="qty" value={l.qty} onChange={e => lset(i, 'qty', e.target.value)} /></td><td><input className="in" aria-label="spec" value={l.spec} onChange={e => lset(i, 'spec', e.target.value)} /></td></tr>)}</tbody></table></div>
        <button className="btn" onClick={() => set('lines', [...f.lines, { item_id: '', qty: '', spec: '' }])}>Add Item</button>
        <div className="fg"><label className="fld wide"><span>Terms for Suppliers</span><input className="in" value={f.terms} placeholder="Delivery at our works, rates ex-GST, 30 days credit preferred" onChange={e => set('terms', e.target.value)} /></label></div>
        <h2 data-sn="3">Suppliers to Ask</h2><div className="fg">{sups.map(s => <label key={s.id} className="chkl"><input type="checkbox" checked={f.vendors.includes(s.id)} onChange={e => set('vendors', e.target.checked ? [...f.vendors, s.id] : f.vendors.filter((x: string) => x !== s.id))} /><span>{s.name}</span></label>)}</div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Make RFQ</button></div></div></div>}</div>
  </>;
}

// ---------- QCS1 ----------
function Comparison({ go, toast }: Ctx) {
  const { data: list, reload: rl } = useLoad<any[]>('/api/sourcing/rfqs'); const sups = useSuppliers();
  const [sel, setSel] = useState(''); const pick = sel || list?.find(r => r.status === 'open')?.id || list?.[0]?.id || '';
  const { data: r, reload } = useLoad<any>(pick ? '/api/sourcing/rfqs/' + pick : null);
  const [q, setQ] = useState<any>(null); const [aw, setAw] = useState<any>({ ledger_id: '', note: '', contract_to: '', date: today() }); const [add, setAdd] = useState(''); const [links, setLinks] = useState<any[] | null>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<string>) => { setMsg(''); try { toast(await fn()); setQ(null); reload(); rl(); } catch (x: any) { setMsg(x.message); } };
  const cmp = r?.comparison; const best = cmp?.best;
  return <>
    <div className="ph"><div><h1>Quote Comparison</h1><p>The quotes for an RFQ side by side: rate for each item (lowest in bold), basic value, freight and other charges, landed cost, and the effective cost after the credit period (money at {12}% a year). Ranked on effective cost. Award to one supplier to make the purchase order at their rates; choosing anyone but the lowest needs a reason, kept with the RFQ.</p></div>
      <div className="tools rp-bar"><select className="in" value={pick} onChange={e => { setSel(e.target.value); setQ(null); setLinks(null); }}>{(list ?? []).map(x => <option key={x.id} value={x.id}>{x.number} {x.title}</option>)}</select></div></div>
    <Tabs t="QCS1" go={go} />
    {!list?.length && list && <div className="cd empty">No RFQs yet. Make one on Requests for Quotation.</div>}
    {r && <><div className="cd"><h2 data-sn="1">{r.number} {r.title} <Pill s={r.status} /></h2><p className="note">Quotes by {ddmmyyyy(r.due_on)}{r.terms ? ' · ' + r.terms : ''}{r.order_no ? ` · order ${r.order_no} to ${r.awarded_name}` : ''}{r.award_note ? ` · reason: ${r.award_note}` : ''}</p>
      <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th>{cmp.rows.map((v: any) => <th key={v.id} className="num">{v.name}{v.rank ? <small>L{v.rank}</small> : null}</th>)}</tr></thead>
        <tbody>{r.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}<small>{l.spec}</small></td><td className="num">{l.qty} {l.uqc}</td>{cmp.rows.map((v: any) => <td key={v.id} className="num">{v.lines[i] == null ? '—' : v.lines[i] === cmp.lowest[i] ? <b>{f2(v.lines[i])}</b> : f2(v.lines[i])}</td>)}</tr>)}
          {[['Basic value', 'basic'], ['Landed (with freight and charges)', 'landed'], ['Effective after credit', 'effective']].map(([n, k]) => <tr key={k} className={k === 'effective' ? 'tot' : ''}><td colSpan={2}>{n}</td>{cmp.rows.map((v: any) => <td key={v.id} className="num">{v[k] == null ? '' : v.id === best && k === 'effective' ? <b>{f2(v[k])}</b> : f2(v[k])}</td>)}</tr>)}
          <tr><td colSpan={2}>Freight · credit days · valid until</td>{r.vendors.map((v: any) => <td key={v.id} className="num">{v.status === 'quoted' ? `${f2(v.quote.freight || 0)} · ${v.quote.payment_days || 0} d${v.quote.valid_until ? ' · ' + ddmmyyyy(v.quote.valid_until) : ''}` : ''}</td>)}</tr>
          <tr><td colSpan={2}>Status</td>{r.vendors.map((v: any) => <td key={v.id} className="num"><Pill s={v.status} />{v.quoted_at ? <small>{v.quoted_by === 'staff' ? 'entered by us' : 'online'} {v.quoted_at.slice(0, 10).split('-').reverse().join('-')}</small> : v.views ? <small>opened {v.views}×</small> : null}</td>)}</tr></tbody></table></div>
      {r.vendors.some((v: any) => v.quote?.note) && <ul className="na-points">{r.vendors.filter((v: any) => v.quote?.note).map((v: any) => <li key={v.id}><b>{v.name}:</b> {v.quote.note}</li>)}</ul>}</div>
      {r.status === 'open' && <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="2">Award</h2><div className="fg">
        <label className="fld"><span>Supplier</span><select className="in" value={aw.ledger_id} onChange={e => setAw({ ...aw, ledger_id: e.target.value })}><option value="">Choose…</option>{r.vendors.filter((v: any) => v.status === 'quoted').map((v: any) => <option key={v.id} value={v.ledger_id}>{v.name}{v.id === best ? ' (lowest)' : ''}</option>)}</select></label>
        <label className="fld"><span>Order Date</span><DateInput className="in" value={aw.date} onChange={e => setAw({ ...aw, date: e.target.value })} /></label>
        <label className="fld"><span>Also Fix Rates Until (rate contract)</span><DateInput className="in" value={aw.contract_to} onChange={e => setAw({ ...aw, contract_to: e.target.value })} /></label>
        <label className="fld wide"><span>Reason (needed if not the lowest)</span><input className="in" value={aw.note} onChange={e => setAw({ ...aw, note: e.target.value })} /></label></div><Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => run(async () => { await send('POST', `/api/sourcing/rfqs/${r.id}/cancel`, {}); return 'RFQ cancelled'; })}>Cancel RFQ</button><span className="r"></span>
          <button className="btn p" disabled={!aw.ledger_id} onClick={() => run(async () => { const x = await send('POST', `/api/sourcing/rfqs/${r.id}/award`, aw); return `Purchase order ${x.order} made${x.contract ? ` and rate contract ${x.contract}` : ''}`; })}>Award and Make Order</button></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="3">Suppliers</h2><div className="tw"><table className="rp"><tbody>{r.vendors.map((v: any) => <tr key={v.id}><td>{v.name}</td><td><Pill s={v.status} /></td>
          <td><button className="btn" onClick={() => { setMsg(''); setQ({ vid: v.id, name: v.name, lines: r.lines.map((_: any, i: number) => ({ rate: v.quote?.lines?.[i]?.rate ?? '', lead_days: v.quote?.lines?.[i]?.lead_days ?? '' })), freight: v.quote?.freight ?? '', other: v.quote?.other ?? '', payment_days: v.quote?.payment_days ?? '', valid_until: v.quote?.valid_until ?? '', note: v.quote?.note ?? '' }); }}>Enter Quote</button>
            <button className="btn" onClick={() => run(async () => { const x = await send('POST', `/api/sourcing/rfqs/${r.id}/vendors/${v.id}/link`, {}); setLinks([{ ledger_id: v.ledger_id, name: v.name, token: x.token }]); return 'New link made; the old one no longer works'; })}>New Link</button></td></tr>)}</tbody></table></div>
          <div className="fg"><label className="fld"><span>Ask Another Supplier</span><select className="in" value={add} onChange={e => setAdd(e.target.value)}><option value="">Choose…</option>{sups.filter(s => !r.vendors.some((v: any) => v.ledger_id === s.id)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <div className="fld"><span>&nbsp;</span><button className="btn" disabled={!add} onClick={() => run(async () => { const x = await send('POST', `/api/sourcing/rfqs/${r.id}/vendors`, { ledger_id: add }); setLinks([x]); setAdd(''); return `${x.name} added`; })}>Add</button></div></div>
          {links && <Links links={links} toast={toast} />}
          {q && <><h2 data-sn="4">Quote from {q.name}</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Rate</th><th className="num">Delivery Days</th></tr></thead>
            <tbody>{r.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}</td>{['rate', 'lead_days'].map(k => <td key={k}><input className="in" aria-label={k} value={q.lines[i][k]} onChange={e => setQ({ ...q, lines: q.lines.map((x: any, j: number) => j === i ? { ...x, [k]: e.target.value } : x) })} /></td>)}</tr>)}</tbody></table></div>
            <div className="fg">{[['freight', 'Freight (₹)'], ['other', 'Other Charges (₹)'], ['payment_days', 'Credit Days']].map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in" inputMode="decimal" value={q[k]} onChange={e => setQ({ ...q, [k]: e.target.value })} /></label>)}
              <label className="fld"><span>Valid Until</span><DateInput className="in" value={q.valid_until} onChange={e => setQ({ ...q, valid_until: e.target.value })} /></label></div>
            <div className="foot"><span className="r"></span><button className="btn" onClick={() => setQ(null)}>Close</button><button className="btn" onClick={() => run(async () => { await send('PUT', `/api/sourcing/rfqs/${r.id}/vendors/${q.vid}/quote`, q); return 'Quote entered'; })}>Save Quote</button></div></>}</div></div></div>}</>}
  </>;
}

// ---------- RCT1 ----------
function Contracts({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/sourcing/contracts'); const { data: items } = useLoad<any[]>('/api/items'); const sups = useSuppliers();
  const [from, setFrom] = useState(today().slice(0, 8) + '01'); const [to, setTo] = useState(today()); const { data: lk } = useLoad<any>(`/api/sourcing/leakage?from=${from}&to=${to}`);
  const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [o, setO] = useState<any>({}); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v }); const lset = (i: number, k: string, v: any) => set('lines', f.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l));
  const run = async (fn: () => Promise<string>) => { setMsg(''); try { toast(await fn()); setF(null); setCur(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('Rate contracts', [['Contract', 'Supplier', 'From', 'To', 'Item', 'Rate', 'Max qty', 'Status'], ...list.flatMap(k => k.lines.map((l: any) => [k.number, k.supplier, k.from_date, k.to_date, l.item, l.rate, l.max_qty ?? '', k.state]))]);
  return <>
    <div className="ph"><div><h1>Rate Contracts</h1><p>Rates agreed with a supplier for a period, made here or when an RFQ is awarded. Order under a contract to get its rates, within any quantity limit. Below, purchase orders and bills of the period priced above the contract rate in force, with the extra paid.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF({ ledger_id: sups[0]?.id ?? '', from_date: today(), to_date: plus(180), note: '', lines: [{ item_id: '', rate: '', max_qty: '' }] }); }}>New Rate Contract</button></div></div>
    <Tabs t="RCT1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Contract</th><th>Supplier</th><th>Period</th><th>Items and Rates</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setF(null); setCur(k); setO({ date: today(), qty: {} }); }}><td className="mono">{k.number}{k.rfq ? <small>{k.rfq}</small> : null}</td><td>{k.supplier}</td><td>{ddmmyyyy(k.from_date)} to {ddmmyyyy(k.to_date)}</td>
        <td>{k.lines.map((l: any) => `${l.item} ₹${f2(l.rate)}`).join(', ')}</td><td><Pill s={k.state} />{k.state === 'expiring' ? <small>{k.days_left} days left</small> : null}</td></tr>)
        : <tr><td colSpan={5} className="empty">{list ? 'No rate contracts yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="1">Bought Above Contract Rate</h2><div className="fg"><label className="fld"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Supplier</th><th>Item</th><th className="num">Qty</th><th className="num">Rate Paid</th><th className="num">Contract Rate</th><th className="num">Extra</th></tr></thead>
          <tbody>{lk?.rows?.length ? lk.rows.map((x: any, i: number) => <tr key={i}><td>{x.doc} {x.number}<small>{ddmmyyyy(x.date)}</small></td><td>{x.supplier}</td><td>{x.item}</td><td className="num">{x.qty}</td><td className="num">{f2(x.rate)}</td><td className="num">{f2(x.contract_rate)}<small>{x.contract}</small></td><td className="num"><b>{amt(x.extra)}</b></td></tr>)
            : <tr><td colSpan={7} className="empty">{lk ? 'Nothing bought above a contract rate in the period.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Rate Contract</h2><div className="fg">
        <label className="fld"><span>Supplier</span><select className="in" autoFocus value={f.ledger_id} onChange={e => set('ledger_id', e.target.value)}>{sups.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => set('from_date', e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={f.to_date} onChange={e => set('to_date', e.target.value)} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Agreed Rate</th><th className="num">Max Qty (optional)</th></tr></thead>
          <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" aria-label="item" value={l.item_id} onChange={e => lset(i, 'item_id', e.target.value)}><option value="">Choose…</option>{(items ?? []).filter(x => !x.is_service).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
            <td><input className="in" aria-label="rate" value={l.rate} onChange={e => lset(i, 'rate', e.target.value)} /></td><td><input className="in" aria-label="max qty" value={l.max_qty} onChange={e => lset(i, 'max_qty', e.target.value)} /></td></tr>)}</tbody></table></div>
        <button className="btn" onClick={() => set('lines', [...f.lines, { item_id: '', rate: '', max_qty: '' }])}>Add Item</button><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/sourcing/contracts', f); return `${r.number} saved`; })}>Save</button></div></div></div>}
      {cur && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{cur.number} <small>{cur.supplier} · {ddmmyyyy(cur.from_date)} to {ddmmyyyy(cur.to_date)}</small></h2>
        <div className="fg"><label className="fld"><span>Order Date</span><DateInput className="in" value={o.date} onChange={e => setO({ ...o, date: e.target.value })} /></label></div>
        <div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Rate</th><th className="num">Max Qty</th><th className="num">Order Qty</th></tr></thead>
          <tbody>{cur.lines.map((l: any) => <tr key={l.item_id}><td>{l.item}</td><td className="num">{f2(l.rate)}</td><td className="num">{l.max_qty ?? ''}</td><td><input className="in" aria-label="order qty" value={o.qty[l.item_id] ?? ''} onChange={e => setO({ ...o, qty: { ...o.qty, [l.item_id]: e.target.value } })} /></td></tr>)}</tbody></table></div><Err msg={msg} />
        <div className="foot">{cur.status === 'active' && <button className="btn" onClick={() => run(async () => { await send('POST', `/api/sourcing/contracts/${cur.id}/cancel`, {}); return 'Contract cancelled'; })}>Cancel Contract</button>}<span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.status === 'active' && <button className="btn p" onClick={() => run(async () => { const r = await send('POST', `/api/sourcing/contracts/${cur.id}/order`, { date: o.date, lines: Object.entries(o.qty).map(([item_id, qty]) => ({ item_id, qty })) }); return `Purchase order ${r.order} made`; })}>Make Purchase Order</button>}</div></div></div>}</div>
  </>;
}

// ---------- VCN1 ----------
function VendorContracts({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/sourcing/vendor-contracts'); const sups = useSuppliers();
  const [f, setF] = useState<any>(null); const [rn, setRn] = useState<any>(null); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const run = async (fn: () => Promise<string>) => { setMsg(''); try { toast(await fn()); setF(null); setRn(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('Vendor contracts', [['Supplier', 'Title', 'Kind', 'From', 'To', 'Value', 'Notice days', 'Notice by', 'Auto renew', 'Status'], ...list.map(k => [k.supplier, k.title, KIND[k.kind], k.from_date, k.to_date, k.value ?? '', k.notice_days, k.notice_by, k.auto_renew ? 'yes' : 'no', k.state])]);
  return <>
    <div className="ph"><div><h1>Vendor Contracts</h1><p>Supply, service, AMC, lease and job-work agreements with their end dates and notice periods. A contract turns to "Give notice now" when the notice period has started, so it can be renewed on better terms or ended in time. Renew carries it on from the day after it ends.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setRn(null); setF({ ledger_id: sups[0]?.id ?? '', title: '', kind: 'supply', from_date: today(), to_date: plus(365), value: '', notice_days: 30, auto_renew: false, note: '' }); }}>New Contract</button></div></div>
    <Tabs t="VCN1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Contract</th><th>Period</th><th className="num">Value</th><th>Notice By</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setRn(null); setF({ ...k, value: k.value ?? '', note: k.note ?? '' }); }}><td>{k.supplier}</td><td>{k.title}<small>{KIND[k.kind]}{k.auto_renew ? ' · renews itself' : ''}</small></td>
        <td>{ddmmyyyy(k.from_date)} to {ddmmyyyy(k.to_date)}</td><td className="num">{k.value != null ? amt(k.value) : ''}</td><td>{k.status === 'active' ? ddmmyyyy(k.notice_by) : ''}</td><td><Pill s={k.state} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No vendor contracts yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.title : 'New Contract'}</h2><div className="fg">
        <label className="fld"><span>Supplier</span><select className="in" autoFocus value={f.ledger_id} onChange={e => set('ledger_id', e.target.value)}>{sups.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld"><span>What It Is For</span><input className="in" value={f.title} onChange={e => set('title', e.target.value)} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => set('from_date', e.target.value)} /></label><label className="fld"><span>To</span><DateInput className="in" value={f.to_date} onChange={e => set('to_date', e.target.value)} /></label>
        <label className="fld"><span>Value (₹)</span><input className="in" inputMode="decimal" value={f.value} onChange={e => set('value', e.target.value)} /></label>
        <label className="fld"><span>Notice Period (days)</span><input className="in" inputMode="numeric" value={f.notice_days} onChange={e => set('notice_days', e.target.value)} /></label>
        <label className="chkl"><input type="checkbox" checked={!!f.auto_renew} onChange={e => set('auto_renew', e.target.checked)} /><span>Renews itself unless ended</span></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => set('note', e.target.value)} /></label></div>
        {f.id && f.status === 'active' && <div className="fg"><label className="fld"><span>Renew Until</span><DateInput className="in" value={rn?.to_date ?? ''} onChange={e => setRn({ ...rn, to_date: e.target.value })} /></label>
          <label className="fld"><span>New Value (₹)</span><input className="in" inputMode="decimal" value={rn?.value ?? ''} onChange={e => setRn({ ...rn, value: e.target.value })} /></label>
          <div className="fld"><span>&nbsp;</span><button className="btn" disabled={!rn?.to_date} onClick={() => run(async () => { await send('POST', `/api/sourcing/vendor-contracts/${f.id}/renew`, rn); return 'Contract renewed'; })}>Renew</button></div></div>}
        <Err msg={msg} />
        <div className="foot">{f.id && f.status === 'active' && <button className="btn" onClick={() => run(async () => { await send('POST', `/api/sourcing/vendor-contracts/${f.id}/end`, {}); return 'Contract ended'; })}>End Contract</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          {(!f.id || f.status === 'active') && <button className="btn p" onClick={() => run(async () => { await send(f.id ? 'PUT' : 'POST', '/api/sourcing/vendor-contracts' + (f.id ? '/' + f.id : ''), f); return 'Contract saved'; })}>Save</button>}</div></div></div>}</div>
  </>;
}

// ---------- the supplier's quote page ----------
const pget = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not open'); return j; };
const ppost = async (url: string, body: any) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not send'); return j; };
export function RfqQuote({ token }: { token: string }) {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [q, setQ] = useState<any>(null); const [msg, setMsg] = useState(''); const [done, setDone] = useState('');
  const load = () => pget('/api/portal/rfq/' + token).then(x => { setD(x); setQ({ lines: x.lines.map((_: any, i: number) => ({ rate: x.quote?.lines?.[i]?.rate ?? '', lead_days: x.quote?.lines?.[i]?.lead_days ?? '', note: x.quote?.lines?.[i]?.note ?? '' })), freight: x.quote?.freight ?? '', other: x.quote?.other ?? '', payment_days: x.quote?.payment_days ?? '', valid_until: x.quote?.valid_until ?? '', note: x.quote?.note ?? '' }); }, e => setErr(e.message));
  useEffect(() => { load(); }, [token]);
  const sendIt = async (body: any) => { setMsg(''); try { const r = await ppost('/api/portal/rfq/' + token, body); setDone(r.status === 'declined' ? 'Thank you. We have noted that you will not quote this time.' : 'Thank you. Your quote has reached us; you can change it until the closing date.'); load(); } catch (x: any) { setMsg(x.message); } };
  if (err) return <div className="pt-wrap"><div className="cd empty">{err}</div></div>;
  if (!d || !q) return null;
  const total = d.lines.reduce((a: number, l: any, i: number) => a + (+q.lines[i].rate || 0) * l.qty, 0) + (+q.freight || 0) + (+q.other || 0);
  return <div className="pt-wrap" style={{ '--sn': '"SQT1"' } as React.CSSProperties}>
    <div className="pt-head"><div><span>Request for quotation {d.number}</span><h1>{d.title}</h1><p>from {d.company} to {d.supplier} · quotes wanted by {ddmmyyyy(d.due_on)}</p></div></div>
    {d.awarded != null && <div className="cd"><p className="note">{d.awarded ? 'This order was awarded to you. The purchase order will reach you separately.' : 'This request is closed. Thank you for quoting.'}</p></div>}
    {d.terms && <div className="cd"><h2 data-sn="1">Terms</h2><p>{d.terms}</p></div>}
    <div className="cd"><h2 data-sn="2">Your Rates (before GST)</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate a Unit</th><th className="num">Delivery Days</th><th>Remarks</th></tr></thead>
      <tbody>{d.lines.map((l: any, i: number) => <tr key={i}><td>{l.item}<small>{l.spec}</small></td><td className="num">{l.qty} {l.uqc}</td>
        {['rate', 'lead_days', 'note'].map(k => <td key={k}><input className="in" aria-label={k} disabled={!d.open} value={q.lines[i][k]} onChange={e => setQ({ ...q, lines: q.lines.map((x: any, j: number) => j === i ? { ...x, [k]: e.target.value } : x) })} /></td>)}</tr>)}</tbody></table></div>
      <div className="fg">{[['freight', 'Freight (₹)'], ['other', 'Other Charges (₹)'], ['payment_days', 'Credit Days Offered']].map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in" inputMode="decimal" disabled={!d.open} value={q[k]} onChange={e => setQ({ ...q, [k]: e.target.value })} /></label>)}
        <label className="fld"><span>Quote Valid Until</span><DateInput className="in" disabled={!d.open} value={q.valid_until} onChange={e => setQ({ ...q, valid_until: e.target.value })} /></label>
        <label className="fld wide"><span>Remarks</span><input className="in" disabled={!d.open} value={q.note} onChange={e => setQ({ ...q, note: e.target.value })} /></label></div>
      <p className="note">Total with freight and charges: ₹{f2(total)}{d.status === 'quoted' ? ' · your quote is with us' : d.status === 'declined' ? ' · you declined' : ''}</p>
      {done && <p className="note">{done}</p>}<Err msg={msg} />
      {d.open && <div className="foot"><button className="btn" onClick={() => sendIt({ decline: true, note: q.note })}>Cannot Quote</button><span className="r"></span><button className="btn p" onClick={() => sendIt(q)}>Send Quote</button></div>}</div>
  </div>;
}

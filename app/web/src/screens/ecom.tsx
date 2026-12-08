// ECM-01..10 eCommerce: EDB1 dashboard, ECH1 channels and sync, ESK1 listings and SKU mapping, EST1 stock to channels, EOR1 channel
// orders, ERT1 returns and RTO, ESE1 settlements, ERC1 payment reconciliation, ETC1 TCS and TDS reconciliation.
// One screen key 'ecom'; each menu code is a tab. Every row opens with Enter, every form saves with its button (Tab to reach it).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  EDB1: ['Overview', 'eCommerce Dashboard'], ECH1: ['Channels', 'Channels and Sync'], ESK1: ['Channels', 'Listings and SKU Mapping'], EST1: ['Channels', 'Stock to Channels'],
  EOR1: ['Orders', 'Channel Orders'], ERT1: ['Orders', 'Returns and RTO'], ESE1: ['Payments', 'Settlements'], ERC1: ['Payments', 'Payment Reconciliation'], ETC1: ['Tax', 'TCS and TDS Reconciliation'] };
const STATE: Record<string, [string, string]> = { new: ['New', 'mute'], shipped: ['Shipped', 'warn'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'mute'], returned: ['Returned', 'bad'], rto: ['RTO', 'bad'],
  expected: ['Expected', 'warn'], received: ['Received', 'ok'], credited: ['Credited', 'ok'], draft: ['Not in Books', 'warn'], posted: ['In Books', 'ok'], settled: ['Settled', 'ok'], short: ['Short Paid', 'bad'],
  unsettled: ['Awaiting Payout', 'mute'], overdue: ['Payout Overdue', 'bad'], refunded: ['Refunded', 'mute'], matched: ['Matched', 'ok'], differs: ['Differs', 'warn'], not_on_portal: ['Not on Portal', 'warn'], ok: ['OK', 'ok'],
  pending: ['To Accept', 'warn'], accepted: ['Accepted', 'ok'], rejected: ['Rejected', 'bad'], claimed: ['Claimed', 'ok'], none: ['—', 'mute'], raised: ['Claim Raised', 'warn'], approved: ['Approved', 'warn'], paid: ['Paid', 'ok'],
  test: ['Test Mode', 'warn'], upload: ['Report Upload', 'mute'], live: ['Live API', 'ok'] };
const KIND_LINE: Record<string, string> = { sale: 'Sale', refund: 'Refund', commission: 'Commission', fixed_fee: 'Fixed / Closing Fee', shipping: 'Shipping Fee', other_fee: 'Other Fees', tcs: 'TCS (GST s.52)', tds: 'TDS (s.393(1))', reimbursement: 'Reimbursement / Claim', adjustment: 'Adjustment' };
const COND: Record<string, string> = { good: 'Good: back to stock', damaged: 'Damaged', wrong: 'Wrong item came back', missing: 'Missing (not in the parcel)' };
const today = () => new Date().toLocaleDateString('en-CA');
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + Math.round(n).toLocaleString('en-IN');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const mon = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const enter = (fn: () => void) => ({ tabIndex: 0, onKeyDown: (e: any) => { if (e.key === 'Enter') fn(); }, onClick: fn, className: 'click' });
const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsText(f); });
const useLists = () => useLoad<any>('/api/ecom/lists').data;
const ChannelPick = ({ value, onChange, all, L }: { value: string; onChange: (v: string) => void; all?: boolean; L: any }) =>
  <select className="in" value={value} onChange={e => onChange(e.target.value)} aria-label="Channel">{all && <option value="">All channels</option>}{!all && !value && <option value="">Choose the channel</option>}{(L?.channels ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;

export function EcomScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'EDB1';
  return <div><div className="path">eCommerce › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'EDB1' && <EcDash {...c} />}{t === 'ECH1' && <EcChannels {...c} />}{t === 'ESK1' && <EcListings {...c} />}{t === 'EST1' && <EcStock {...c} />}{t === 'EOR1' && <EcOrders {...c} />}
    {t === 'ERT1' && <EcReturns {...c} />}{t === 'ESE1' && <EcSettlements {...c} />}{t === 'ERC1' && <EcRecon {...c} />}{t === 'ETC1' && <EcTax {...c} />}</div>;
}

// ---------- EDB1 ----------
function EcDash({ go }: Ctx) {
  const [p, setP] = useState({ from: ago(29), to: today() });
  const { data: d } = useLoad<any>(`/api/ecom/dashboard?from=${p.from}&to=${p.to}`);
  if (!d) return <p className="empty">Loading…</p>;
  const T = d.totals;
  const tiles: [string, any, string, string?][] = [['Orders', T.orders, 'EOR1'], ['Sales (GMV)', rs(T.gmv), 'EOR1'], ['Cancelled', T.cancelled, 'EOR1'], ['Returned / RTO', T.returned, 'ERT1', T.returned ? 'neg-t' : ''],
    ['Channel Fees', rs(T.fees), 'ESE1'], ['Payouts Received', rs(T.payout), 'ESE1'], ['Not Yet Invoiced', T.unposted, 'EOR1', T.unposted ? 'neg-t' : ''], ['SKUs Not Mapped', T.unmapped, 'ESK1', T.unmapped ? 'neg-t' : ''],
    ['Payouts Not in Books', `${d.draft_payouts.n}${d.draft_payouts.amt ? ' · ' + rs(d.draft_payouts.amt) : ''}`, 'ESE1'], ['Payout Overdue', `${d.overdue.n}${d.overdue.amt ? ' · ' + rs(d.overdue.amt) : ''}`, 'ERC1', d.overdue.n ? 'neg-t' : ''],
    ['Returns Expected', d.returns.expected, 'ERT1'], ['Claims Open', `${d.returns.claims}${d.returns.claim_amt ? ' · ' + rs(d.returns.claim_amt) : ''}`, 'ERT1']];
  return <>
    <Head title="eCommerce Dashboard" text="Orders, payouts, fees and returns across every channel, and what needs doing today.">
      <DateInput className="in" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} aria-label="From" /><DateInput className="in" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} aria-label="To" /></Head>
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...enter(() => go(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">By Channel</h2><div className="tw"><table className="rp"><thead><tr><th>Channel</th><th>Mode</th><th className="num">Orders</th><th className="num">GMV</th><th className="num">Fees %</th><th className="num">Returns %</th><th className="num">Payout</th><th>Last Sync</th></tr></thead>
      <tbody>{d.channels.length ? d.channels.map((x: any) => <tr key={x.id}><td>{x.name}<small>{x.kind_name}</small></td><td><Pill s={x.mode} /></td><td className="num">{x.orders}</td><td className="num">{amt(x.gmv)}</td><td className="num">{x.fee_pct ?? ''}</td><td className="num">{x.return_pct ?? ''}</td><td className="num">{amt(x.payout)}</td><td>{x.last_sync ? ddmmyyyy(x.last_sync.slice(0, 10)) + x.last_sync.slice(10) : 'never'}</td></tr>)
        : <tr><td colSpan={8} className="empty">No channels yet. Add Amazon, Flipkart, Meesho, Shopify or WooCommerce on Channels and Sync (ECH1).</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Orders by Day</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th className="num">Orders</th><th className="num">GMV</th></tr></thead>
        <tbody>{d.daily.map((x: any) => <tr key={x.d}><td>{ddmmyyyy(x.d)}</td><td className="num">{x.orders}</td><td className="num">{amt(x.gmv)}</td></tr>)}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Profit by SKU</h2><div className="tw"><table className="rp"><thead><tr><th>SKU</th><th className="num">Units</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Fees</th><th className="num">Profit</th><th className="num">Margin %</th></tr></thead>
        <tbody>{d.sku.length ? d.sku.map((x: any) => <tr key={x.sku + x.channel}><td className="mono">{x.sku}<small>{x.item} · {x.channel}{x.returns ? ` · ${x.returns} back` : ''}</small></td><td className="num">{x.qty}</td><td className="num">{amt(x.revenue)}</td><td className="num">{amt(x.cost)}</td><td className="num">{amt(x.fees)}</td>
          <td className={'num' + (x.profit < 0 ? ' neg-t' : '')}>{amt(x.profit)}</td><td className="num">{x.margin ?? ''}</td></tr>) : <tr><td colSpan={7} className="empty">No sales in this period.</td></tr>}</tbody></table></div>
        <p className="note">Revenue is before GST; cost is the item's purchase rate; fees are the channel's commission, fixed and shipping fees from payouts, shared over the order's lines.</p></div></div></div>
  </>;
}

// ---------- ECH1 ----------
const blankCh = (k = 'amazon') => ({ kind: k, name: '', mode: 'test', seller_id: '', store_url: '', operator_gstin: '', operator_tan: '', ledger_id: '', bank_ledger_id: '', godown_id: '', buffer_pct: '', buffer_qty: '', commission_pct: '', fixed_fee: '', settle_days: '15', auto_sync: false, auto_post: false, active: true, keys: {} as Record<string, string> });
function EcChannels({ toast, go }: Ctx) {
  const { data: chs, reload } = useLoad<any[]>('/api/ecom/channels'); const L = useLists(); const { data: log, reload: rl } = useLoad<any[]>('/api/ecom/log');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  const kind = L?.kinds?.find((k: any) => k.id === f?.kind);
  const save = async () => { setMsg(''); try { await (f.id ? send('PUT', '/api/ecom/channels/' + f.id, f) : send('POST', '/api/ecom/channels', f)); toast('Channel saved'); setF(null); reload(); rl(); } catch (e: any) { setMsg(e.message); } };
  const act = async (ch: any, what: 'sync' | 'check') => { setBusy(ch.id + what); setMsg(''); try { const r = await send('POST', `/api/ecom/channels/${ch.id}/${what}`);
    toast(what === 'check' ? r.message : `${ch.name}: ${r.orders} new orders, ${r.returns} returns, ${r.settlements} payouts, ${r.stock} stock updates${r.unmapped?.length ? `; ${r.unmapped.length} SKUs to map` : ''}`); reload(); rl(); } catch (e: any) { setMsg(e.message); } setBusy(''); };
  const edit = (x: any) => { setMsg(''); setF({ ...blankCh(), ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? ''])), keys: { ...x.keys } }); };
  return <>
    <Head title="Channels and Sync" text="Each marketplace or web store you sell on, how it connects (test mode, report upload or live API), its ledgers, stock buffer, rate card and the operator's GSTIN and TAN for TCS and TDS.">
      <button className="btn" onClick={() => go('ESK1')}>Map SKUs</button><button className="btn p" onClick={() => { setMsg(''); setF(blankCh()); }}>New Channel</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Channels</h2><div className="tw"><table className="rp"><thead><tr><th>Channel</th><th>Mode</th><th>Operator GSTIN</th><th className="num">SKUs</th><th className="num">Orders (30 Days)</th><th>Last Sync</th><th></th></tr></thead>
      <tbody>{chs?.length ? chs.map(x => <tr key={x.id}><td {...enter(() => edit(x))}>{x.name}<small>{x.kind_name}{x.active ? '' : ' · off'}{x.auto_sync ? ' · auto-sync hourly' : ''}</small></td><td><Pill s={x.mode} /></td><td className="mono">{x.operator_gstin ?? (x.marketplace ? <span className="pill warn">not set</span> : '—')}</td>
        <td className="num">{x.skus}{x.unmapped ? <small className="neg-t">{x.unmapped} to map</small> : null}</td><td className="num">{x.orders_30}</td><td>{x.last_sync_at ? new Date(x.last_sync_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }) : 'never'}</td>
        <td><button className="btn" disabled={!!busy} onClick={() => act(x, 'check')}>Check</button>{x.mode !== 'upload' && <button className="btn p" disabled={!!busy} onClick={() => act(x, 'sync')}>{busy === x.id + 'sync' ? 'Syncing…' : 'Sync'}</button>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{chs ? 'No channels yet. Add the first one: test mode works straight away with sample orders from your own items.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <p className="note">Test mode makes repeatable sample orders, returns and payouts from the SKUs you map, so the whole flow can be tried before connecting a real seller account. Live APIs (Amazon SP-API, Flipkart, Shopify, WooCommerce) need the channel's developer app approved; until then use report upload.</p></div>
      <div className="cd"><h2 data-sn="2">Sync Log</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Channel</th><th>What</th><th>Result</th></tr></thead>
        <tbody>{(log ?? []).slice(0, 30).map(l => <tr key={l.id}><td>{new Date(l.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}</td><td>{l.channel ?? ''}</td><td>{l.what}</td><td className={l.ok ? '' : 'neg-t'}>{l.message}</td></tr>)}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.name : 'New Channel'}</h2><div className="fg">
        {!f.id && <label className="fld"><span>Channel</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{(L?.kinds ?? []).map((k: any) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>}
        <label className="fld"><span>Name</span><input className="in" autoFocus={!!f.id} value={f.name} placeholder={kind?.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Connect by</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="test">Test mode (sample data)</option><option value="upload">Report upload (CSV)</option><option value="live">Live API</option></select></label>
        <label className="fld"><span>Seller / Store ID</span><input className="in mono" value={f.seller_id} onChange={e => setF({ ...f, seller_id: e.target.value })} /></label>
        {['shopify', 'woocommerce'].includes(f.kind) && <label className="fld"><span>Store Address</span><input className="in" value={f.store_url} placeholder="https://" onChange={e => setF({ ...f, store_url: e.target.value })} /></label>}
        {kind?.marketplace && <label className="fld"><span>Operator GSTIN (TCS)</span><input className="in mono" value={f.operator_gstin} placeholder="27AAICA3918J1ZE" onChange={e => setF({ ...f, operator_gstin: e.target.value.toUpperCase() })} /></label>}
        {kind?.marketplace && <label className="fld"><span>Operator TAN (TDS)</span><input className="in mono" value={f.operator_tan} onChange={e => setF({ ...f, operator_tan: e.target.value.toUpperCase() })} /></label>}
        <label className="fld"><span>Receivable Ledger</span><select className="in" value={f.ledger_id} onChange={e => setF({ ...f, ledger_id: e.target.value })}><option value="">Make one for this channel</option>{(L?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Payouts Go To</span><select className="in" value={f.bank_ledger_id} onChange={e => setF({ ...f, bank_ledger_id: e.target.value })}><option value="">—</option>{(L?.money ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Ships From (Godown)</span><select className="in" value={f.godown_id} onChange={e => setF({ ...f, godown_id: e.target.value })}><option value="">Our godowns</option>{(L?.godowns ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Stock Buffer %</span><input className="in" value={f.buffer_pct} onChange={e => setF({ ...f, buffer_pct: e.target.value })} /></label>
        <label className="fld"><span>Buffer Units</span><input className="in" value={f.buffer_qty} onChange={e => setF({ ...f, buffer_qty: e.target.value })} /></label>
        <label className="fld"><span>Commission %</span><input className="in" value={f.commission_pct} onChange={e => setF({ ...f, commission_pct: e.target.value })} /></label>
        <label className="fld"><span>Fixed Fee per Order (₹)</span><input className="in" value={f.fixed_fee} onChange={e => setF({ ...f, fixed_fee: e.target.value })} /></label>
        <label className="fld"><span>Payout Within (Days)</span><input className="in" value={f.settle_days} onChange={e => setF({ ...f, settle_days: e.target.value })} /></label>
        {(kind?.keys ?? []).map((k: string) => <label key={k} className="fld"><span>{k.replace(/_/g, ' ')}</span><input className="in mono" type="password" value={f.keys?.[k] === 'set' ? '' : f.keys?.[k] ?? ''} placeholder={f.keys?.[k] === 'set' ? 'saved' : ''} onChange={e => setF({ ...f, keys: { ...f.keys, [k]: e.target.value } })} /></label>)}
        <label className="chkl"><input type="checkbox" checked={f.auto_sync} onChange={e => setF({ ...f, auto_sync: e.target.checked })} /><span>Sync every hour</span></label>
        <label className="chkl"><input type="checkbox" checked={f.auto_post} onChange={e => setF({ ...f, auto_post: e.target.checked })} /><span>Invoice shipped orders on each sync</span></label>
        {f.id && <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>Active</span></label>}</div>
        {kind && <p className="note">{kind.api}.{kind.marketplace ? ' The operator collects TCS of 0.5% (CGST s.52) and TDS of 0.1% (s.393(1), earlier 194-O) on your sales: give its GSTIN and TAN to reconcile them on ETC1.' : ' A web store is not an e-commerce operator for TCS: payouts are the payment gateway\'s.'}</p>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- ESK1 ----------
function EcListings({ toast }: Ctx) {
  const L = useLists(); const [ch, setCh] = useState(''); const [show, setShow] = useState('');
  const { data: ls, reload } = useLoad<any[]>(`/api/ecom/listings?${ch ? 'channel_id=' + ch + '&' : ''}${show ? 'show=' + show : ''}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [paste, setPaste] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const items = L?.items ?? [];
  const importRows = () => { const lines = paste.split(/\r?\n/).filter(Boolean); const head = lines[0]?.toLowerCase().split(/,|\t/) ?? [];
    const ix = (re: RegExp) => head.findIndex(h => re.test(h)); const si = ix(/sku/), ti = ix(/title|name|product/), pi = ix(/price|mrp|selling/);
    const rows = lines.slice(1).map(l => { const c = l.split(/,|\t/); return { sku: c[si >= 0 ? si : 0], title: ti >= 0 ? c[ti] : '', price: pi >= 0 ? c[pi] : '' }; });
    return run(() => send('POST', '/api/ecom/listings/import', { channel_id: ch, rows }), r => `${r.added} SKUs added from ${r.rows} rows`); };
  return <>
    <Head title="Listings and SKU Mapping" text="Each channel SKU tied to the item it sells: a single item, a pack of n, or a combo of several items. Orders can be invoiced only when every SKU on them is mapped.">
      <ChannelPick value={ch} onChange={setCh} all L={L} /><select className="in" value={show} onChange={e => setShow(e.target.value)} aria-label="Show"><option value="">All SKUs</option><option value="unmapped">Not mapped</option><option value="mapped">Mapped</option></select>
      <button className="btn" onClick={() => run(() => send('POST', '/api/ecom/listings/automap', { channel_id: ch || null }), r => `${r.mapped} SKUs mapped by item code or name`)}>Auto-map</button>
      <button className="btn" disabled={!ls} onClick={() => ls && csv('Channel SKUs', [['Channel', 'SKU', 'Title', 'Item', 'Pack', 'Price', 'Active'], ...ls.map(l => [l.channel, l.sku, l.title, l.item ?? (l.combo ? 'Combo' : ''), l.pack_qty, l.price, l.active ? 'Yes' : 'No'])])}>Export</button>
      <button className="btn p" disabled={!ch} title={ch ? '' : 'Choose the channel first'} onClick={() => { setMsg(''); setF({ channel_id: ch, sku: '', title: '', item_id: '', pack_qty: '1', price: '', combo: [], active: true, isCombo: false }); }}>New SKU</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Channel SKUs</h2><div className="tw"><table className="rp"><thead><tr><th>SKU</th><th>Channel</th><th>Sells</th><th className="num">Pack</th><th className="num">Price</th><th className="num">Order Lines</th></tr></thead>
      <tbody>{ls?.length ? ls.map(l => <tr key={l.id} {...enter(() => { setMsg(''); setF({ ...l, item_id: l.item_id ?? '', price: l.price ?? '', combo: l.combo ?? [], isCombo: !!l.combo }); })}><td className="mono">{l.sku}<small>{l.title}{l.active ? '' : ' · off'}</small></td><td>{l.channel}</td>
        <td>{l.item ? l.item : l.combo ? <span className="pill ok">Combo of {l.combo.length}</span> : <span className="pill bad">Not mapped</span>}</td><td className="num">{l.pack_qty !== 1 ? l.pack_qty : ''}</td><td className="num">{amt(l.price)}</td><td className="num">{l.sold_lines || ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ls ? 'No SKUs. They come in with orders, or add them here, or paste the channel listing report.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {ch && <div className="cd"><h2 data-sn="2">Paste Listing Report</h2><textarea className="in" rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'sku,title,price\nMUG-01,Ceramic Mug 350ml,354'} aria-label="Listing report" />
        <div className="foot"><span className="r"></span><button className="btn" disabled={!paste.trim()} onClick={importRows}>Add SKUs</button></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.sku : 'New SKU'}</h2><div className="fg">
        {!f.id && <label className="fld"><span>Channel SKU</span><input className="in mono" autoFocus value={f.sku} onChange={e => setF({ ...f, sku: e.target.value })} /></label>}
        <label className="fld wide"><span>Title on Channel</span><input className="in" autoFocus={!!f.id} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.isCombo} onChange={e => setF({ ...f, isCombo: e.target.checked, combo: e.target.checked && !f.combo.length ? [{ item_id: '', qty: 1 }, { item_id: '', qty: 1 }] : f.combo })} /><span>Combo of several items</span></label>
        {!f.isCombo && <label className="fld"><span>Item</span><select className="in" value={f.item_id} onChange={e => setF({ ...f, item_id: e.target.value })}><option value="">Not mapped</option>{items.map((x: any) => <option key={x.id} value={x.id}>{x.code ? `${x.code} ${x.name}` : x.name}</option>)}</select></label>}
        {!f.isCombo && <label className="fld"><span>Units in One Pack</span><input className="in" value={f.pack_qty} onChange={e => setF({ ...f, pack_qty: e.target.value })} /></label>}
        {f.isCombo && f.combo.map((x: any, k: number) => <div key={k} className="fg wide"><label className="fld"><span>Item {k + 1}</span><select className="in" value={x.item_id} onChange={e => setF({ ...f, combo: f.combo.map((y: any, j: number) => j === k ? { ...y, item_id: e.target.value } : y) })}><option value="">—</option>{items.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
          <label className="fld"><span>Units</span><input className="in" value={x.qty} onChange={e => setF({ ...f, combo: f.combo.map((y: any, j: number) => j === k ? { ...y, qty: e.target.value } : y) })} /></label></div>)}
        {f.isCombo && <button className="btn" onClick={() => setF({ ...f, combo: [...f.combo, { item_id: '', qty: 1 }] })}>Add Item</button>}
        <label className="fld"><span>Selling Price (with GST)</span><input className="in" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>Active (stock is sent for it)</span></label></div>
        <p className="note">A combo's price is shared between its items by their sale rates when the order is invoiced, each at its own GST rate.</p>
        <Err msg={msg} /><div className="foot">{f.id && !f.sold_lines && <button className="btn" onClick={() => run(() => send('DELETE', '/api/ecom/listings/' + f.id), () => 'SKU removed')}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          <button className="btn p" onClick={() => { const b = { ...f, item_id: f.isCombo ? null : f.item_id || null, combo: f.isCombo ? f.combo.filter((x: any) => x.item_id) : null }; run(() => f.id ? send('PUT', '/api/ecom/listings/' + f.id, b) : send('POST', '/api/ecom/listings', b), () => 'SKU saved'); }}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- EST1 ----------
function EcStock({ toast }: Ctx) {
  const L = useLists(); const [ch, setCh] = useState(''); const cid = ch || L?.channels?.[0]?.id || '';
  const { data: d, reload } = useLoad<any>(cid ? '/api/ecom/stock?channel_id=' + cid : null); const [msg, setMsg] = useState('');
  const push = async () => { setMsg(''); try { const r = await send('POST', '/api/ecom/stock/push', { channel_id: cid }); toast(`${r.pushed} SKU quantities sent`);
    if (d?.channel?.mode === 'upload') csv(`Stock for ${d.channel.name}`, [['sku', 'quantity'], ...r.rows.map((x: any) => [x.sku, x.qty])]); reload(); } catch (e: any) { setMsg(e.message); } };
  const rows = d?.rows ?? [];
  return <>
    <Head title="Stock to Channels" text="What each channel may sell: stock on hand, less units on orders not yet invoiced, less the channel's buffer, in whole packs. One stock pool, so the same units are never sold twice.">
      <ChannelPick value={cid} onChange={setCh} L={L} /><button className="btn p" disabled={!cid} onClick={push}>{d?.channel?.mode === 'upload' ? 'Download Stock File' : 'Send Stock'}</button></Head>
    <Err msg={msg} />
    <div className="cd"><h2 data-sn="1">{d?.channel?.name ?? 'Stock'}{d ? ` · buffer ${d.channel.buffer_pct}% + ${d.channel.buffer_qty} units` : ''}</h2><div className="tw"><table className="rp"><thead><tr><th>SKU</th><th>Item</th><th className="num">On Hand</th><th className="num">On Open Orders</th><th className="num">Can Sell</th><th className="num">Last Sent</th><th>Sent At</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id}><td className="mono">{r.sku}<small>{r.title}</small></td><td>{r.item ?? (r.mapped ? 'Combo' : <span className="pill bad">Not mapped</span>)}{r.pack_qty !== 1 && r.item ? <small>pack of {r.pack_qty}</small> : null}</td>
        <td className="num">{r.on_hand ?? ''}</td><td className="num">{r.reserved || ''}</td><td className="num"><b>{r.available}</b></td><td className={'num' + (r.changed ? ' neg-t' : '')}>{r.pushed_qty ?? '—'}</td><td>{r.pushed_at ? new Date(r.pushed_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }) : ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{cid ? (d ? 'No SKUs on this channel yet.' : 'Loading…') : 'Add a channel first.'}</td></tr>}</tbody></table></div>
      <p className="note">Red "Last Sent" means the channel shows a different quantity from what you can sell now: send stock again.</p></div>
  </>;
}

// ---------- EOR1 ----------
function EcOrders({ toast }: Ctx) {
  const L = useLists(); const [q, setQ] = useState({ channel_id: '', status: '', from: ago(30), to: today(), q: '' });
  const url = `/api/ecom/orders?from=${q.from}&to=${q.to}${q.channel_id ? '&channel_id=' + q.channel_id : ''}${q.status ? '&status=' + q.status : ''}${q.q ? '&q=' + encodeURIComponent(q.q) : ''}`;
  const { data: os, reload } = useLoad<any[]>(url); const [sel, setSel] = useState<string | null>(null); const { data: o, reload: r1 } = useLoad<any>(sel ? '/api/ecom/orders/' + sel : null);
  const [msg, setMsg] = useState(''); const [up, setUp] = useState<any>(null); const [busy, setBusy] = useState(false); const [rt, setRt] = useState<any>(null);
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); setBusy(true); try { const r = await fn(); toast(m(r)); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const unposted = (os ?? []).filter(x => !x.invoice_id && ['shipped', 'delivered', 'returned'].includes(x.status)).length;
  return <>
    <Head title="Channel Orders" text="Orders from every channel. Shipped and delivered orders become GST sales invoices to the channel's receivable, with the buyer's state as the place of supply; cancelled and undelivered (RTO) orders are not sales.">
      <ChannelPick value={q.channel_id} onChange={v => setQ({ ...q, channel_id: v })} all L={L} />
      <select className="in" value={q.status} onChange={e => setQ({ ...q, status: e.target.value })} aria-label="Status"><option value="">Every status</option><option value="unposted">Not invoiced</option>{['new', 'shipped', 'delivered', 'cancelled', 'returned', 'rto'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}</select>
      <DateInput className="in" value={q.from} onChange={e => setQ({ ...q, from: e.target.value })} aria-label="From" /><DateInput className="in" value={q.to} onChange={e => setQ({ ...q, to: e.target.value })} aria-label="To" />
      <input className="in" placeholder="Order no. or buyer" value={q.q} onChange={e => setQ({ ...q, q: e.target.value })} aria-label="Search" />
      <button className="btn" onClick={() => { setMsg(''); setUp({ channel_id: q.channel_id, csv: '' }); }}>Upload Report</button>
      <button className="btn" disabled={!os} onClick={() => os && csv('Channel orders', [['Channel', 'Order', 'Date', 'Status', 'Buyer', 'State', 'Items', 'Total', 'Taxable', 'GST', 'Invoice'], ...os.map(x => [x.channel, x.order_no, x.date, x.status, x.buyer, x.state, x.items, x.total, x.taxable, x.tax, x.invoice])])}>Export</button>
      <button className="btn p" disabled={busy || !unposted} onClick={() => run(() => send('POST', '/api/ecom/orders/post', { channel_id: q.channel_id || null, upto: q.to }), r => `${r.posted} invoices made${r.failed.length ? `; ${r.failed.length} could not be invoiced` : ''}`)}>Invoice {unposted || ''} Orders</button></Head>
    <Err msg={!sel && !up ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Channel</th><th>Date</th><th>Ship To</th><th>Items</th><th className="num">Total</th><th>Status</th><th>Invoice</th></tr></thead>
      <tbody>{os?.length ? os.map(x => <tr key={x.id} {...enter(() => { setUp(null); setRt(null); setMsg(''); setSel(x.id); })}><td className="mono">{x.order_no}<small>{x.buyer ?? ''}</small></td><td>{x.channel}</td><td>{ddmmyyyy(x.date)}</td><td>{x.state ?? ''}<small>{x.ship_city ?? ''}</small></td>
        <td>{x.items}{x.unmapped ? <small className="neg-t">{x.unmapped} SKU not mapped</small> : null}</td><td className="num">{amt(x.total)}</td><td><Pill s={x.status} /></td><td className="mono">{x.invoice ?? ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{os ? 'No orders in this period. Sync a test-mode channel or upload an order report.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {up && <div className="col view"><div className="cd"><h2 data-sn="2">Upload Order Report</h2><div className="fg"><label className="fld"><span>Channel</span><ChannelPick value={up.channel_id} onChange={v => setUp({ ...up, channel_id: v })} L={L} /></label>
        <label className="fld wide"><span>CSV File</span><input className="in" type="file" accept=".csv,.txt,.tsv" onChange={async e => { const f = e.target.files?.[0]; if (f) setUp({ ...up, csv: await readFile(f) }); }} /></label>
        <label className="fld wide"><span>Or Paste</span><textarea className="in" rows={6} value={up.csv} onChange={e => setUp({ ...up, csv: e.target.value })} placeholder={'order_no,order_date,status,sku,qty,amount,ship_state\n402-1234567-1234567,2026-12-01,Shipped,MUG-01,1,354,Karnataka'} /></label></div>
        <p className="note">Reads Amazon "All Orders", Flipkart and Meesho order reports, Shopify and WooCommerce order exports, or the plain columns above (one row per order line; amount includes GST).</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setUp(null)}>Close</button><button className="btn p" disabled={busy || !up.channel_id || !up.csv} onClick={async () => { const r = await run(() => send('POST', '/api/ecom/orders/import', up), r => `${r.added} new orders, ${r.updated} updated${r.unmapped.length ? `; map ${r.unmapped.length} SKUs on ESK1` : ''}`); if (r) setUp(null); }}>Upload</button></div></div></div>}
      {sel && o && !up && <div className="col view"><div className="cd"><h2 data-sn="3">{o.channel} · {o.order_no}</h2>
        <p className="note">{ddmmyyyy(o.date)} · {o.buyer ?? 'buyer not given'} · {o.ship_city ? o.ship_city + ', ' : ''}{o.state ?? ''} · {o.fulfilment === 'channel' ? 'shipped by the channel' : 'shipped by us'} · <Pill s={o.status} />{o.invoice ? <> · invoice <b className="mono">{o.invoice}</b></> : null}</p>
        <div className="tw"><table className="rp"><thead><tr><th>SKU</th><th className="num">Qty</th><th className="num">Amount</th><th className="num">GST</th></tr></thead>
          <tbody>{o.lines.map((l: any) => <tr key={l.line_no}><td className="mono">{l.sku}<small>{l.item ?? (l.combo ? 'Combo' : 'Not mapped')}</small></td><td className="num">{l.qty}</td><td className="num">{amt(l.amount)}<small>{l.taxable != null ? `taxable ${amt(l.taxable)}` : ''}</small></td><td className="num">{amt(l.tax)}<small>{l.gst_rate != null ? l.gst_rate + '%' : ''}</small></td></tr>)}
            <tr className="tot"><td colSpan={2}>Total</td><td className="num">{amt(o.total)}</td><td className="num">{amt(o.tax)}</td></tr></tbody></table></div>
        {o.payments.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Payout</th><th>Date</th><th>Line</th><th className="num">Amount</th></tr></thead><tbody>{o.payments.map((p: any, k: number) => <tr key={k}><td className="mono">{p.ref}</td><td>{ddmmyyyy(p.date)}</td><td>{KIND_LINE[p.kind]}</td><td className="num">{amt(p.amount)}</td></tr>)}</tbody></table></div>}
        {o.returns.length > 0 && <p className="note">Returns: {o.returns.map((r: any) => `${r.number} (${STATE[r.status][0]}${r.credit_note ? ', ' + r.credit_note : ''})`).join(', ')}</p>}
        {rt && <div className="fg"><label className="fld"><span>Kind</span><select className="in" autoFocus value={rt.kind} onChange={e => setRt({ ...rt, kind: e.target.value })}><option value="customer">Customer return</option><option value="rto">RTO (not delivered)</option></select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={rt.date} onChange={e => setRt({ ...rt, date: e.target.value })} /></label><label className="fld wide"><span>Reason</span><input className="in" value={rt.reason} onChange={e => setRt({ ...rt, reason: e.target.value })} /></label>
          {o.lines.map((l: any) => <label key={l.line_no} className="fld"><span>{l.sku} (of {l.qty})</span><input className="in" value={rt.lines[l.line_no] ?? ''} onChange={e => setRt({ ...rt, lines: { ...rt.lines, [l.line_no]: e.target.value } })} /></label>)}</div>}
        <Err msg={msg} />
        <div className="foot">{!o.invoice && ['new', 'shipped'].includes(o.status) && <button className="btn" disabled={busy} onClick={() => run(() => send('PUT', `/api/ecom/orders/${o.id}/status`, { status: 'cancelled' }), () => 'Order cancelled')}>Cancel Order</button>}
          {o.status === 'new' && <button className="btn" disabled={busy} onClick={() => run(() => send('PUT', `/api/ecom/orders/${o.id}/status`, { status: 'shipped' }), () => 'Marked shipped')}>Mark Shipped</button>}
          {!rt && !['cancelled', 'new'].includes(o.status) && <button className="btn" onClick={() => setRt({ kind: o.invoice ? 'customer' : 'rto', date: today(), reason: '', lines: Object.fromEntries(o.lines.map((l: any) => [l.line_no, String(l.qty)])) })}>Record Return</button>}
          {rt && <button className="btn p" disabled={busy} onClick={async () => { const r = await run(() => send('POST', '/api/ecom/returns', { order_id: o.id, kind: rt.kind, date: rt.date, reason: rt.reason, lines: Object.entries(rt.lines).map(([k, v]) => ({ line_no: +k, qty: Number(v) || 0 })) }), r => `Return ${r.number} expected: receive it on ERT1`); if (r) setRt(null); }}>Save Return</button>}
          <span className="r"></span><button className="btn" onClick={() => { setSel(null); setRt(null); }}>Close</button>
          {!o.invoice && ['shipped', 'delivered', 'returned'].includes(o.status) && <button className="btn p" disabled={busy} onClick={() => run(() => send('POST', `/api/ecom/orders/${o.id}/post`), r => `Invoice ${r.invoice} made`)}>Make Invoice</button>}</div></div></div>}</div>
  </>;
}

// ---------- ERT1 ----------
function EcReturns({ toast }: Ctx) {
  const L = useLists(); const [ch, setCh] = useState(''); const [st, setSt] = useState('');
  const { data: rs0, reload } = useLoad<any[]>(`/api/ecom/returns?${ch ? 'channel_id=' + ch + '&' : ''}${st ? 'status=' + st : ''}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); setBusy(true); try { const r = await fn(); toast(m(r)); setF(null); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return <>
    <Head title="Returns and RTO" text="Customer returns and parcels that came back undelivered (RTO). On receipt, good units go back to stock through a credit note; damaged, wrong or missing ones are written off and claimed from the channel (SAFE-T, Flipkart Protect).">
      <ChannelPick value={ch} onChange={setCh} all L={L} /><select className="in" value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option value="">All</option><option value="expected">Expected</option><option value="credited">Credited</option><option value="received">Received</option><option value="claims">Open claims</option></select>
      <button className="btn" disabled={!rs0} onClick={() => rs0 && csv('Returns', [['Return', 'Kind', 'Channel', 'Order', 'Date', 'Status', 'Credit Note', 'Claim', 'Claim Status'], ...rs0.map(r => [r.number, r.kind, r.channel, r.order_no, r.date, r.status, r.credit_note, r.claim_amount, r.claim_status])])}>Export</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Returns</h2><div className="tw"><table className="rp"><thead><tr><th>Return</th><th>Order</th><th>Date</th><th>Status</th><th>Credit Note</th><th className="num">Claim</th><th>Claim Status</th></tr></thead>
      <tbody>{rs0?.length ? rs0.map(r => <tr key={r.id} {...enter(() => { setMsg(''); setF({ ...r, date: today(), cond: Object.fromEntries(r.lines.map((l: any) => [l.line_no, l.condition ?? 'good'])), claim_ref: r.claim_ref ?? '' }); })}>
        <td className="mono">{r.number}<small>{r.kind === 'rto' ? 'RTO' : 'Customer'}{r.reason ? ' · ' + r.reason : ''}</small></td><td className="mono">{r.order_no}<small>{r.channel}</small></td><td>{ddmmyyyy(r.date)}</td><td><Pill s={r.status} /></td><td className="mono">{r.credit_note ?? ''}</td><td className="num">{amt(r.claim_amount)}</td><td><Pill s={r.claim_status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{rs0 ? 'No returns. Record one from the order on Channel Orders (EOR1); test-mode syncs bring some too.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.number} · {f.order_no}</h2>
        {f.status === 'expected' ? <><div className="fg"><label className="fld"><span>Received On</span><DateInput className="in" autoFocus value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          {f.lines.map((l: any) => <label key={l.line_no} className="fld"><span>Line {l.line_no}: {l.qty} unit{l.qty > 1 ? 's' : ''}</span><select className="in" value={f.cond[l.line_no]} onChange={e => setF({ ...f, cond: { ...f.cond, [l.line_no]: e.target.value } })}>{Object.entries(COND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>)}</div>
          <p className="note">{f.invoiced || f.kind === 'customer' ? 'A credit note is made against the order\'s invoice (GST reversed, units back in stock).' : 'This order was never invoiced, so nothing goes to the books.'}</p></>
          : <><p className="note">Received {ddmmyyyy(f.received_on)}{f.credit_note ? `, credit note ${f.credit_note}` : ''}. {f.lines.map((l: any) => `Line ${l.line_no}: ${l.qty} ${COND[l.condition ?? 'good'].toLowerCase()}`).join('; ')}.</p>
            <div className="fg"><label className="fld"><span>Claim Status</span><select className="in" autoFocus value={f.claim_status} onChange={e => setF({ ...f, claim_status: e.target.value })}>{['none', 'raised', 'approved', 'paid', 'rejected'].map(s => <option key={s} value={s}>{s === 'none' ? 'No claim' : STATE[s][0]}</option>)}</select></label>
              <label className="fld"><span>Claim Amount</span><input className="in" value={f.claim_amount} onChange={e => setF({ ...f, claim_amount: e.target.value })} /></label>
              <label className="fld"><span>Claim Ref.</span><input className="in mono" value={f.claim_ref} onChange={e => setF({ ...f, claim_ref: e.target.value })} /></label></div>
            <p className="note">The channel pays an approved claim in a payout as a reimbursement line; it is booked as income when the payout is posted.</p></>}
        <Err msg={msg} /><div className="foot">{f.status === 'expected' && <button className="btn" disabled={busy} onClick={() => run(() => send('POST', `/api/ecom/returns/${f.id}/cancel`), () => 'Return cancelled')}>Cancel Return</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          {f.status === 'expected' ? <button className="btn p" disabled={busy} onClick={() => run(() => send('POST', `/api/ecom/returns/${f.id}/receive`, { date: f.date, lines: Object.entries(f.cond).map(([k, v]) => ({ line_no: +k, condition: v })) }), r => r.credit_note ? `Credit note ${r.credit_note} made${r.claim ? `; claim ₹${r.claim} raised` : ''}` : 'Return received')}>Receive</button>
            : <button className="btn p" disabled={busy} onClick={() => run(() => send('PUT', `/api/ecom/returns/${f.id}/claim`, f), () => 'Claim saved')}>Save Claim</button>}</div></div></div>}</div>
  </>;
}

// ---------- ESE1 ----------
function EcSettlements({ toast }: Ctx) {
  const L = useLists(); const [ch, setCh] = useState('');
  const { data: ss, reload } = useLoad<any[]>(`/api/ecom/settlements${ch ? '?channel_id=' + ch : ''}`); const [sel, setSel] = useState<string | null>(null); const [bank, setBank] = useState('');
  const { data: s, reload: r1 } = useLoad<any>(sel ? `/api/ecom/settlements/${sel}${bank ? '?bank_ledger_id=' + bank : ''}` : null);
  const [up, setUp] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); setBusy(true); try { const r = await fn(); toast(m(r)); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  return <>
    <Head title="Settlements" text="Payout reports from each channel: every line matched to its order (sale, refund, commission, fixed and shipping fees, TCS, TDS, reimbursements) and posted as one journal: bank, fees with GST input credit, TCS and TDS receivable, against the channel's receivable.">
      <ChannelPick value={ch} onChange={setCh} all L={L} /><button className="btn" onClick={() => run(() => send('POST', '/api/ecom/settlements/rematch'), r => `${r.matched} lines matched to orders`)}>Match Again</button>
      <button className="btn p" onClick={() => { setSel(null); setMsg(''); setUp({ channel_id: ch, csv: '', ref: '', payout: '' }); }}>Upload Payout Report</button></Head>
    <Err msg={!sel && !up ? msg : ''} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Payouts</h2><div className="tw"><table className="rp"><thead><tr><th>Payout</th><th>Channel</th><th>Date</th><th className="num">Orders</th><th className="num">Amount</th><th>Status</th><th>Journal</th></tr></thead>
      <tbody>{ss?.length ? ss.map(x => <tr key={x.id} {...enter(() => { setUp(null); setMsg(''); setBank(''); setSel(x.id); })}><td className="mono">{x.ref}<small>{x.source === 'test' ? 'test mode' : x.source}{x.period_from ? ` · ${ddmmyyyy(x.period_from)} to ${ddmmyyyy(x.period_to)}` : ''}</small></td><td>{x.channel}</td><td>{ddmmyyyy(x.date)}</td>
        <td className="num">{x.orders}{x.unmatched ? <small className="neg-t">{x.unmatched} not found</small> : null}</td><td className="num">{amt(x.payout)}{Math.abs(x.payout - x.lines_total) > 0.5 ? <small className="neg-t">lines {amt(x.lines_total)}</small> : null}</td><td><Pill s={x.status} /></td><td className="mono">{x.voucher ?? ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{ss ? 'No payouts yet. Upload a payout report, or sync a test-mode channel (payouts come for orders a week old).' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {up && <div className="col view"><div className="cd"><h2 data-sn="2">Upload Payout Report</h2><div className="fg"><label className="fld"><span>Channel</span><ChannelPick value={up.channel_id} onChange={v => setUp({ ...up, channel_id: v })} L={L} /></label>
        <label className="fld"><span>Payout Ref. (if not in file)</span><input className="in mono" value={up.ref} onChange={e => setUp({ ...up, ref: e.target.value })} /></label>
        <label className="fld"><span>Amount Paid (if known)</span><input className="in" value={up.payout} onChange={e => setUp({ ...up, payout: e.target.value })} /></label>
        <label className="fld wide"><span>CSV File</span><input className="in" type="file" accept=".csv,.txt,.tsv" onChange={async e => { const f = e.target.files?.[0]; if (f) setUp({ ...up, csv: await readFile(f) }); }} /></label>
        <label className="fld wide"><span>Or Paste</span><textarea className="in" rows={6} value={up.csv} onChange={e => setUp({ ...up, csv: e.target.value })} placeholder={'settlement_ref,date,order_no,kind,amount,gst\nNEFT123,2026-12-05,OD100,sale,1062,0\nNEFT123,2026-12-05,OD100,commission,-150,22.88'} /></label></div>
        <p className="note">Reads the Amazon settlement flat file, Flipkart and Meesho payment reports, or the plain columns above (signed amounts: + paid to you, − kept by the channel). Line kinds are worked out from the channel's words.</p>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setUp(null)}>Close</button><button className="btn p" disabled={busy || !up.channel_id || !up.csv} onClick={async () => { const r = await run(() => send('POST', '/api/ecom/settlements/import', up), r => `${r.added} payouts added${r.duplicates.length ? `; ${r.duplicates.length} already in` : ''}`); if (r) setUp(null); }}>Upload</button></div></div></div>}
      {sel && s && !up && <div className="col view"><div className="cd"><h2 data-sn="3">{s.channel} · {s.ref}</h2>
        <div className="tw"><table className="rp"><tbody>{Object.entries(s.by_kind).filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>{KIND_LINE[k]}</td><td className="num">{amt(v as number)}</td></tr>)}<tr className="tot"><td>Paid</td><td className="num">{amt(s.payout)}</td></tr></tbody></table></div>
        {s.status === 'draft' && <div className="fg"><label className="fld"><span>Bank Account</span><select className="in" autoFocus value={bank || s.bank_ledger_id || ''} onChange={e => setBank(e.target.value)}><option value="">Choose</option>{(L?.money ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>}
        {s.preview && <><div className="tw"><table className="rp"><thead><tr><th>Journal: Ledger</th><th className="num">Amount</th></tr></thead><tbody>{s.preview.lines.map((l: any, k: number) => <tr key={k}><td>{l.ledger}<small>{l.narration}</small></td><td className="num">{amt(l.dr || l.cr)} {l.dr ? 'Dr' : 'Cr'}</td></tr>)}</tbody></table></div>
          {s.preview.diff ? <p className="note neg-t">The amount paid differs from the report lines by {amt(s.preview.diff)}: it goes to Marketplace Settlement Differences.</p> : null}</>}
        <details><summary>Lines ({s.lines.length})</summary><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Line</th><th className="num">Amount</th><th className="num">GST in Fee</th></tr></thead>
          <tbody>{s.lines.map((l: any) => <tr key={l.id}><td className="mono">{l.order_no ?? ''}{l.order_no && !l.order_id ? <small className="neg-t">order not found</small> : null}</td><td>{KIND_LINE[l.kind]}<small>{l.note}</small></td><td className="num">{amt(l.amount)}</td><td className="num">{amt(l.gst)}</td></tr>)}</tbody></table></div></details>
        <Err msg={msg} /><div className="foot">{s.status === 'draft' && <button className="btn" disabled={busy} onClick={async () => { const r = await run(() => send('DELETE', '/api/ecom/settlements/' + s.id), () => 'Payout removed'); if (r) setSel(null); }}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {s.status === 'draft' && <button className="btn p" disabled={busy || !(bank || s.bank_ledger_id)} onClick={() => run(() => send('POST', `/api/ecom/settlements/${s.id}/post`, { bank_ledger_id: bank || s.bank_ledger_id }), r => `Journal ${r.voucher} made`)}>Post to Books</button>}</div></div></div>}</div>
  </>;
}

// ---------- ERC1 ----------
function EcRecon({ go }: Ctx) {
  const L = useLists(); const [q, setQ] = useState({ channel_id: '', from: ago(60), to: today(), status: '' });
  const { data: d } = useLoad<any>(`/api/ecom/recon?from=${q.from}&to=${q.to}${q.channel_id ? '&channel_id=' + q.channel_id : ''}`);
  const rows = (d?.rows ?? []).filter((r: any) => !q.status || r.status === q.status || (q.status === 'fees' && r.fee_over > 0)); const S = d?.summary;
  return <>
    <Head title="Payment Reconciliation" text="Every order against what the channel paid for it: settled, short paid, waiting, or overdue past the channel's payout days; fees charged above the rate card; payout lines whose order is not in Numera.">
      <ChannelPick value={q.channel_id} onChange={v => setQ({ ...q, channel_id: v })} all L={L} /><DateInput className="in" value={q.from} onChange={e => setQ({ ...q, from: e.target.value })} aria-label="From" /><DateInput className="in" value={q.to} onChange={e => setQ({ ...q, to: e.target.value })} aria-label="To" />
      <select className="in" value={q.status} onChange={e => setQ({ ...q, status: e.target.value })} aria-label="Show"><option value="">Every order</option>{['short', 'overdue', 'unsettled', 'settled', 'refunded'].map(s => <option key={s} value={s}>{STATE[s][0]}</option>)}<option value="fees">Fees above rate card</option></select>
      <button className="btn" disabled={!d} onClick={() => d && csv('Payment reconciliation', [['Channel', 'Order', 'Date', 'Order Total', 'Sale Paid', 'Refund', 'Fees', 'TCS', 'TDS', 'Other', 'Net', 'Status', 'Short', 'Fee Above Rate Card'], ...rows.map((r: any) => [r.channel, r.order_no, r.order_date, r.total, r.sale, r.refund, r.fees, r.tcs, r.tds, r.reimb, r.net, r.status, r.short, r.fee_over])])}>Export</button></Head>
    {S && <section className="kp">{([['Orders', S.orders, ''], ['Settled', S.settled, 'settled'], ['Short Paid', `${S.short} · ${rs(S.short_amount)}`, 'short'], ['Awaiting Payout', `${S.unsettled} · ${rs(S.unsettled_amount)}`, 'unsettled'],
      ['Payout Overdue', `${S.overdue} · ${rs(S.overdue_amount)}`, 'overdue'], ['Fees Above Rate Card', `${S.fee_flags} · ${rs(S.fee_over)}`, 'fees']] as [string, any, string][]).map(([l, v, k]) => <div key={l} {...enter(() => setQ({ ...q, status: k }))} role="button"><small>{l}</small><b className={['short', 'overdue', 'fees'].includes(k) && parseInt(String(v)) ? 'neg-t' : ''}>{v}</b></div>)}</section>}
    <div className="cd"><h2 data-sn="1">Orders and Payouts</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Date</th><th className="num">Order Total</th><th className="num">Sale Paid</th><th className="num">Fees</th><th className="num">TCS + TDS</th><th className="num">Net Received</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.slice(0, 500).map((r: any) => <tr key={r.id}><td className="mono">{r.order_no}<small>{r.channel}{r.invoice ? ' · ' + r.invoice : ''}</small></td><td>{ddmmyyyy(r.order_date)}<small>{r.age} days</small></td><td className="num">{amt(r.total)}</td><td className="num">{amt(r.sale + r.refund)}</td>
        <td className="num">{amt(-r.fees)}{r.fee_over > 0 ? <small className="neg-t">{amt(r.fee_over)} above card</small> : null}</td><td className="num">{amt(-(r.tcs + r.tds))}</td><td className="num">{amt(r.net)}</td><td><Pill s={r.status} />{r.short ? <small className="neg-t">short {amt(r.short)}</small> : null}</td></tr>)
        : <tr><td colSpan={8} className="empty">{d ? 'Nothing to show for this choice.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
    {d?.unmatched?.length > 0 && <div className="cd"><h2 data-sn="2">Payout Lines Without an Order</h2><div className="tw"><table className="rp"><thead><tr><th>Payout</th><th>Channel</th><th>Order No.</th><th>Line</th><th className="num">Amount</th></tr></thead>
      <tbody>{d.unmatched.map((u: any, k: number) => <tr key={k}><td className="mono">{u.ref}</td><td>{u.channel}</td><td className="mono">{u.order_no}</td><td>{KIND_LINE[u.kind]}</td><td className="num">{amt(u.amount)}</td></tr>)}</tbody></table></div>
      <p className="note">Upload the order report that has these orders on Channel Orders, then use Match Again on <a href="#" onClick={e => { e.preventDefault(); go('ESE1'); }}>Settlements</a>.</p></div>}
  </>;
}

// ---------- ETC1 ----------
function EcTax({ toast }: Ctx) {
  const [p, setP] = useState({ from: ago(180).slice(0, 8) + '01', to: today() }); const { data: d, reload } = useLoad<any>(`/api/ecom/tax?from=${p.from}&to=${p.to}`);
  const [up, setUp] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [tab, setTab] = useState('tcs');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); setBusy(true); try { const r = await fn(); toast(m(r)); reload(); return r; } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const T = d?.totals;
  return <>
    <Head title="TCS and TDS Reconciliation" text="GST TCS (CGST s.52: 0.5% of net taxable sales through each operator) and income-tax TDS (s.393(1), earlier 194-O: 0.1%) worked out from your own orders and returns, against what each operator kept in its payouts and what the GST portal and Form 26AS show.">
      <DateInput className="in" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} aria-label="From" /><DateInput className="in" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} aria-label="To" />
      <button className="btn" disabled={!d} onClick={() => d && csv('TCS and TDS reconciliation', [['Channel', 'Month', 'Sales', 'Returns', 'Net', 'TCS Due', 'TCS Kept', 'TCS on Portal', 'TCS Status', 'TDS Due', 'TDS Kept', 'TDS in 26AS', 'TDS Status'],
        ...d.rows.map((r: any) => [r.channel, r.month.slice(0, 7), r.sales, r.returns, r.net, r.tcs.due, r.tcs.kept, r.tcs.portal, r.tcs.status, r.tds.due, r.tds.kept, r.tds.portal, r.tds.status])])}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setUp({ kind: 'gst_tcs', csv: '' }); }}>Upload Portal / 26AS File</button></Head>
    <Err msg={!up ? msg : ''} />
    {T && <section className="kp">{([['Net Sales through Operators', rs(T.net)], ['TCS Due', rs(T.tcs_due)], ['TCS Kept in Payouts', rs(T.tcs_kept)], ['TCS on GST Portal', rs(T.tcs_portal)], ['TDS Due', rs(T.tds_due)], ['TDS Kept', rs(T.tds_kept)], ['TDS in 26AS', rs(T.tds_portal)]] as [string, string][]).map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="tabs"><button data-sn="T1" className={tab === 'tcs' ? 'on' : ''} onClick={() => setTab('tcs')}>GST TCS (s.52)</button><button data-sn="T2" className={tab === 'tds' ? 'on' : ''} onClick={() => setTab('tds')}>TDS (s.393(1))</button><button data-sn="T3" className={tab === 't14' ? 'on' : ''} onClick={() => setTab('t14')}>GSTR-1 Table 14</button></div>
    <div className="ent"><div className="col view">
      {tab !== 't14' && <div className="cd"><h2 data-sn="1">{tab === 'tcs' ? 'TCS by Operator and Month' : 'TDS by Operator and Month'}</h2><div className="tw"><table className="rp"><thead><tr><th>Channel</th><th>Month</th><th className="num">Net Value</th><th className="num">Due</th><th className="num">Kept in Payouts</th><th className="num">{tab === 'tcs' ? 'On Portal' : 'In 26AS'}</th><th>Status</th><th></th></tr></thead>
        <tbody>{d?.rows?.length ? d.rows.map((r: any) => { const x = r[tab]; return <tr key={r.channel_id + r.month}><td>{r.channel}<small className="mono">{tab === 'tcs' ? r.operator_gstin ?? 'GSTIN not set' : r.operator_tan ?? 'TAN not set'}</small></td><td>{mon(r.month)}</td>
          <td className="num">{amt(tab === 'tcs' ? r.net : r.sales)}{tab === 'tcs' && r.returns ? <small>returns {amt(r.returns)}</small> : null}</td><td className="num">{amt(x.due)}</td><td className="num">{amt(x.kept)}</td><td className="num">{x.portal == null ? '—' : amt(x.portal)}</td><td><Pill s={x.status} />{x.credit_status ? <Pill s={x.credit_status} /> : null}</td>
          <td>{x.credit_id && x.credit_status === 'pending' && <button className="btn" disabled={busy} onClick={() => run(() => send('PUT', '/api/ecom/tax/credits/' + x.credit_id, { status: 'accepted' }), () => 'Marked accepted')}>Accepted on Portal</button>}
            {tab === 'tcs' && x.credit_id && x.credit_status === 'accepted' && <button className="btn p" disabled={busy} onClick={() => run(() => send('POST', `/api/ecom/tax/credits/${x.credit_id}/claim`, { date: today() }), r => `Journal ${r.voucher}: TCS moved to the electronic cash ledger`)}>Claim to Cash Ledger</button>}
            {x.voucher ? <span className="mono">{x.voucher}</span> : null}</td></tr>; })
          : <tr><td colSpan={8} className="empty">{d ? 'No sales through marketplaces in this period.' : 'Loading…'}</td></tr>}</tbody></table></div>
        <p className="note">{tab === 'tcs' ? 'Net value = invoiced sales less returns credited in the month (GST left out). A month with more returns than sales has no TCS. Accept the credit on the GST portal ("TCS and TDS credit received"), then claim it here: the journal moves it from TCS receivable to the electronic cash ledger.' : 'TDS is on the gross sales value without GST (CBDT Circular 17/2020). It is claimed in the income-tax return against Form 26AS; Numera keeps it in TDS Receivable until then.'}</p></div>}
      {tab === 't14' && <div className="cd"><h2 data-sn="2">Supplies through e-Commerce Operators (GSTR-1 Table 14)</h2><div className="tw"><table className="rp"><thead><tr><th>Operator GSTIN</th><th>Channels</th><th className="num">Net Value</th><th className="num">Tax</th></tr></thead>
        <tbody>{(d?.table14 ?? []).map((x: any) => <tr key={x.operator_gstin}><td className="mono">{x.operator_gstin}</td><td>{x.channels}</td><td className="num">{amt(x.net)}</td><td className="num">{amt(x.tax)}</td></tr>)}</tbody></table></div>
        <p className="note">Your supplies made through each operator that collects TCS, for Table 14 of GSTR-1. Supplies on which the operator itself pays tax under section 9(5) are not in Numera's channel orders.</p></div>}</div>
      {up && <div className="col view"><div className="cd"><h2 data-sn="3">Upload Portal or 26AS File</h2><div className="fg"><label className="fld"><span>What</span><select className="in" autoFocus value={up.kind} onChange={e => setUp({ ...up, kind: e.target.value })}><option value="gst_tcs">GST TCS credit (GST portal)</option><option value="it_tds">TDS (Form 26AS / AIS)</option></select></label>
        <label className="fld wide"><span>CSV File</span><input className="in" type="file" accept=".csv,.txt,.tsv" onChange={async e => { const f = e.target.files?.[0]; if (f) setUp({ ...up, csv: await readFile(f) }); }} /></label>
        <label className="fld wide"><span>Or Paste</span><textarea className="in" rows={5} value={up.csv} onChange={e => setUp({ ...up, csv: e.target.value })} placeholder={up.kind === 'gst_tcs' ? 'GSTIN of e-commerce operator,Tax period,Net value,IGST,CGST,SGST\n29AACCF0683K1ZE,112026,1376.19,6.88,0,0' : 'TAN of deductor,Transaction date,Amount paid,TDS deposited\nMUMA12345B,2026-11-15,900,0.90'} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setUp(null)}>Close</button><button className="btn p" disabled={busy || !up.csv} onClick={async () => { const r = await run(() => send('POST', '/api/ecom/tax/credits/import', up), r => `${r.added} months added${r.skipped.length ? `; ${r.skipped.length} rows skipped` : ''}`); if (r) setUp(null); }}>Upload</button></div></div></div>}</div>
  </>;
}

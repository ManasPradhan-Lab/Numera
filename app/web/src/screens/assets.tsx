// FA01 Asset Register, FAC1 Asset Classes, DEP1 Depreciation Run, FAS1 Fixed Asset Schedule, ITB1 Income-tax Depreciation (FA-01/02).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { inr, plain, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { FA01: 'Asset Register', FAC1: 'Asset Classes', DEP1: 'Depreciation Run', FAS1: 'Fixed Asset Schedule', ITB1: 'Income-tax Depreciation' };
const today = () => new Date().toLocaleDateString('en-CA');
const yearOf = (d: string) => +d.slice(5, 7) >= 4 ? +d.slice(0, 4) : +d.slice(0, 4) - 1;
const HOW: Record<string, string> = { bank: 'Paid from bank or cash', party: 'Bought on credit from a supplier', existing: 'Already entered (purchase bill or voucher)', opening: 'Owned before the books started (opening)' };

export function AssetScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'FA01';
  return <div>
    <div className="path no-print">Accounting › Fixed Assets › <b>{TABS[t]}</b></div>
    {t === 'FA01' && <Register {...c} />}{t === 'FAC1' && <Classes {...c} />}{t === 'DEP1' && <Depreciation {...c} />}{t === 'FAS1' && <Schedule {...c} />}{t === 'ITB1' && <TaxBlocks {...c} />}
  </div>;
}
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd no-print"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

const BLANK = { name: '', class_id: '', bought_on: today(), put_to_use: '', cost: '', residual: '', life_years: '', location: '', serial_no: '', supplier: '', custodian_id: '', how: 'bank', ledger_id: '', voucher_number: '', opening_dep: '', note: '' };

function Register({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/assets'); const { data: classes } = useLoad<any[]>('/api/assets/classes');
  const { data: leds } = useLoad<any[]>('/api/ledgers'); const { data: emps } = useLoad<any[]>('/api/hr/employees');
  const [f, setF] = useState<any>(null); const [open, setOpen] = useState<any>(null); const [msg, setMsg] = useState('');
  const [mv, setMv] = useState({ date: today(), to_location: '', to_custodian: '' }); const [ds, setDs] = useState<any>(null);
  const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code)), parties = (leds ?? []).filter(l => ['sc', 'cl'].includes(l.group_code));
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const show = async (id: string) => { setMsg(''); setF(null); setDs(null); try { const a = await send('GET', '/api/assets/' + id); setOpen(a); setMv({ date: today(), to_location: a.location || '', to_custodian: a.custodian_id || '' }); } catch (e: any) { toast(e.message); } };
  const save = async () => { setMsg('');
    try { const r = await send('POST', '/api/assets', { ...f, put_to_use: f.put_to_use || undefined, custodian_id: f.custodian_id || undefined,
        pay: { mode: f.how, ledger_id: f.ledger_id || undefined, voucher_number: f.voucher_number || undefined } });
      toast(`${r.code} added${r.voucher ? ' · entry ' + r.voucher : ''}`); setF(null); reload(); show(r.id); } catch (e: any) { setMsg(e.message); } };
  const move = async () => { setMsg(''); try { await send('POST', `/api/assets/${open.id}/move`, mv); toast('Moved'); reload(); show(open.id); } catch (e: any) { setMsg(e.message); } };
  const remove = async () => { const why = window.prompt(`Remove ${open.code} ${open.name} from the register? It was entered by mistake because:`); if (!why) return; setMsg('');
    try { await send('DELETE', `/api/assets/${open.id}?reason=${encodeURIComponent(why)}`); toast(`${open.code} removed: cancel its purchase entry if that was wrong too`); setOpen(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const dispose = async () => { setMsg(''); try { const r = await send('POST', `/api/assets/${open.id}/dispose`, ds); toast(`${r.voucher} entered: ${r.profit >= 0 ? 'profit' : 'loss'} ₹${plain(Math.abs(r.profit))}`); reload(); show(open.id); } catch (e: any) { setMsg(e.message); } };
  const exp = () => data && csv('Asset register', [['Code', 'Asset', 'Class', 'Location', 'With', 'Put to use', 'Cost', 'Depreciation', 'Book value', 'Status'], ...data.rows.map((r: any) => [r.code, r.name, r.class, r.location, r.custodian, r.put_to_use, r.cost, r.acc_dep, r.book_value, r.status === 'active' ? 'In use' : 'Sold or scrapped'])]);
  const k = classes?.find(x => x.id === f?.class_id);
  return <>
    <div className="ph"><div><h1>Asset Register</h1><p>{data ? <>{data.totals.count} assets in use · cost ₹{inr(data.totals.cost)} · depreciation ₹{inr(data.totals.acc_dep)} · book value ₹{inr(data.totals.book_value)}</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn p" onClick={() => { setMsg(''); setOpen(null); setF({ ...BLANK, class_id: classes?.[0]?.id || '' }); }}>New Asset</button></div></div>
    <Tabs t="FA01" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Asset</th><th>Class</th><th>Where</th><th>Put to use</th><th className="num">Cost ₹</th><th className="num">Depreciation ₹</th><th className="num">Book value ₹</th></tr></thead>
      <tbody>{data?.rows.length ? data.rows.map((r: any) => <tr key={r.id} className={'click' + (r.status !== 'active' ? ' mute' : '')} onClick={() => show(r.id)}><td><b className="code">{r.code}</b> {r.name}{r.serial_no && <small>Sr. {r.serial_no}</small>}</td><td>{r.class}</td>
        <td>{r.location}{r.custodian && <small>with {r.custodian}</small>}</td><td>{ddmmyyyy(r.put_to_use)}</td><td className="num">{plain(r.cost)}</td><td className="num">{plain(r.acc_dep)}</td><td className="num">{r.status === 'active' ? plain(r.book_value) : <span className="pill mute">Sold</span>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{data ? 'No assets yet. Add the first with New Asset.' : 'Loading…'}</td></tr>}</tbody>
      {data?.rows.length > 0 && <tfoot><tr className="tot"><td colSpan={4}>In use</td><td className="num">{inr(data.totals.cost)}</td><td className="num">{inr(data.totals.acc_dep)}</td><td className="num">{inr(data.totals.book_value)}</td></tr></tfoot>}</table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Asset</h2><div className="fg">
        <label className="fld"><span>Asset name *</span><input className="in" value={f.name} onChange={set('name')} placeholder="Dell Latitude laptop" /></label>
        <label className="fld"><span>Class *</span><select className="in" value={f.class_id} onChange={set('class_id')}>{(classes ?? []).map(x => <option key={x.id} value={x.id}>{x.name}{x.life_years ? ` (${x.life_years} yrs)` : ''}</option>)}</select></label>
        <label className="fld"><span>Bought on *</span><DateInput className="in" value={f.bought_on} onChange={set('bought_on')} /></label>
        <label className="fld"><span>Put to use (blank = same day)</span><DateInput className="in" value={f.put_to_use} onChange={set('put_to_use')} /></label>
        <label className="fld"><span>Cost ₹ * (without GST credit taken)</span><input className="in num" inputMode="decimal" value={f.cost} onChange={set('cost')} /></label>
        <label className="fld"><span>Residual value ₹ (blank = {k?.residual_pct ?? 5}%)</span><input className="in num" inputMode="decimal" value={f.residual} onChange={set('residual')} /></label>
        <label className="fld"><span>Useful life, years (blank = {k?.life_years ?? 'class'})</span><input className="in num" inputMode="decimal" value={f.life_years} onChange={set('life_years')} /></label>
        <label className="fld"><span>Location</span><input className="in" value={f.location} onChange={set('location')} placeholder="Head office" /></label>
        <label className="fld"><span>With (employee)</span><select className="in" value={f.custodian_id} onChange={set('custodian_id')}><option value="">Nobody</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Serial no.</span><input className="in" value={f.serial_no} onChange={set('serial_no')} /></label>
        <label className="fld"><span>Supplier</span><input className="in" value={f.supplier} onChange={set('supplier')} /></label>
        <label className="fld"><span>How bought</span><select className="in" value={f.how} onChange={set('how')}>{Object.entries(HOW).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {f.how === 'bank' && <label className="fld"><span>Paid from *</span><select className="in" value={f.ledger_id} onChange={set('ledger_id')}><option value="">Choose…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
        {f.how === 'party' && <label className="fld"><span>Supplier ledger *</span><select className="in" value={f.ledger_id} onChange={set('ledger_id')}><option value="">Choose…</option>{parties.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
        {f.how === 'existing' && <label className="fld"><span>Entry number *</span><input className="in" value={f.voucher_number} onChange={set('voucher_number')} placeholder="PI/0012" /></label>}
        {f.how === 'opening' && <label className="fld"><span>Depreciation till the books started ₹</span><input className="in num" inputMode="decimal" value={f.opening_dep} onChange={set('opening_dep')} /></label>}
      </div>
        <p className="note cd-pad">{f.how === 'bank' || f.how === 'party' ? 'A payment or journal is entered: the asset ledger of the class is debited.' : f.how === 'existing' ? 'The asset is linked to the entry that already recorded it; no new entry.' : 'No entry: the cost and depreciation are already in the opening balances of the class ledgers.'}</p>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Asset</button></div></div></div>}
      {open && <div className="col view"><div className="cd"><h2 data-sn="2">{open.code} · {open.name}</h2>
        <dl className="kv"><dt>Class</dt><dd>{open.class} · {open.life ? `${open.life} years, ${open.method === 'wdv' ? 'written-down value' : 'straight line'}` : 'not depreciated'}</dd>
          <dt>Status</dt><dd>{open.status === 'active' ? <span className="pill ok">In use</span> : <span className="pill mute">{open.sale_value ? 'Sold' : 'Scrapped'} on {ddmmyyyy(open.disposed_on)}</span>}</dd>
          <dt>Bought</dt><dd>{ddmmyyyy(open.bought_on)}{open.supplier ? ' from ' + open.supplier : ''}{open.voucher ? ` · ${open.voucher}` : ' · opening'}</dd><dt>Put to use</dt><dd>{ddmmyyyy(open.put_to_use)}</dd>
          <dt>Where</dt><dd>{open.location || '—'}{open.custodian ? ` · with ${open.custodian}` : ''}</dd>{open.serial_no && <><dt>Serial no.</dt><dd>{open.serial_no}</dd></>}
          <dt>Cost</dt><dd>₹{inr(open.cost)} (residual ₹{inr(open.residual)})</dd><dt>Depreciation</dt><dd>₹{inr(open.acc_dep)}{open.opening_dep ? ` (₹${inr(open.opening_dep)} before the books)` : ''}</dd>
          <dt>Book value</dt><dd><b>₹{inr(open.book_value)}</b></dd>{open.disposal_voucher && <><dt>Sale entry</dt><dd>{open.disposal_voucher}{open.sale_value ? ` · ₹${inr(open.sale_value)}` : ''}</dd></>}</dl>
        {open.runs.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Period</th><th>Entry</th><th className="num">Depreciation ₹</th></tr></thead>
          <tbody>{open.runs.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date_from)} to {ddmmyyyy(r.date_to)}</td><td>{r.voucher}</td><td className="num">{plain(r.amount)}</td></tr>)}</tbody></table></div>}
        {open.moves.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Moved on</th><th>From</th><th>To</th></tr></thead>
          <tbody>{open.moves.map((m: any, i: number) => <tr key={i}><td>{ddmmyyyy(m.date)}</td><td>{m.from_location}{m.from_custodian && <small>{m.from_custodian}</small>}</td><td>{m.to_location}{m.to_custodian && <small>{m.to_custodian}</small>}</td></tr>)}</tbody></table></div>}
        {open.status === 'active' && !ds && <><h3 className="cd-pad">Move</h3><div className="fg">
          <label className="fld"><span>Date</span><DateInput className="in" value={mv.date} onChange={e => setMv({ ...mv, date: e.target.value })} /></label>
          <label className="fld"><span>To location</span><input className="in" value={mv.to_location} onChange={e => setMv({ ...mv, to_location: e.target.value })} /></label>
          <label className="fld"><span>With</span><select className="in" value={mv.to_custodian} onChange={e => setMv({ ...mv, to_custodian: e.target.value })}><option value="">Nobody</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label></div></>}
        {ds && <><h3 className="cd-pad">Sell or Scrap</h3><div className="fg">
          <label className="fld"><span>Date</span><DateInput className="in" value={ds.date} onChange={e => setDs({ ...ds, date: e.target.value })} /></label>
          <label className="fld"><span>Sale value ₹ (0 = scrapped)</span><input className="in num" inputMode="decimal" value={ds.sale_value} onChange={e => setDs({ ...ds, sale_value: e.target.value })} /></label>
          {Number(ds.sale_value) > 0 && <label className="fld"><span>Money received in</span><select className="in" value={ds.ledger_id} onChange={e => setDs({ ...ds, ledger_id: e.target.value })}><option value="">Choose…</option>{[...banks, ...(leds ?? []).filter(l => l.group_code === 'sd')].map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}</div>
          <p className="note cd-pad">Depreciation up to the day before is added, the cost and depreciation leave the books, and the difference goes to Profit or Loss on Sale of Assets. Sale to a customer with GST: raise the sales invoice separately and choose the customer here.</p></>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => { setOpen(null); setDs(null); }}>Close</button>
          {open.status === 'active' && (ds ? <><button className="btn" onClick={() => setDs(null)}>Back</button><button className="btn p" onClick={dispose}>Enter Sale</button></>
            : <><button className="btn" onClick={remove}>Remove</button><button className="btn" onClick={() => setDs({ date: today(), sale_value: '', ledger_id: '' })}>Sell or Scrap</button><button className="btn p" onClick={move}>Save Move</button></>)}</div></div></div>}
    </div>
  </>;
}

function Classes({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/assets/classes'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async () => { setMsg(''); try { await send('POST', '/api/assets/classes', f); toast('Class saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="ph"><div><h1>Asset Classes</h1><p>Useful lives from Schedule II of the Companies Act 2013 (residual value 5%) and the Income-tax block rates. Change them where your auditor has assessed a different life.</p></div>
      <div className="tools"><button className="btn p" onClick={() => { setMsg(''); setF({ name: '', code: '', life_years: '', method: 'slm', residual_pct: 5, it_rate: '' }); }}>New Class</button></div></div>
    <Tabs t="FAC1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Class</th><th className="num">Life (years)</th><th>Method</th><th className="num">Residual %</th><th className="num">Income-tax rate %</th><th className="num">Assets</th></tr></thead>
      <tbody>{data?.map(k => <tr key={k.id} className="click" onClick={() => { setMsg(''); setF({ ...k, life_years: k.life_years ?? '', it_rate: k.it_rate ?? '' }); }}><td><b className="code">{k.code}</b> {k.name}{k.ledger && <small>{k.ledger}</small>}</td>
        <td className="num">{k.life_years ?? 'Not depreciated'}</td><td>{k.method === 'wdv' ? 'Written-down value' : 'Straight line'}</td><td className="num">{k.residual_pct}</td><td className="num">{k.it_rate ?? '—'}</td><td className="num">{k.assets || ''}</td></tr>)}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Class'}</h2><div className="fg">
        <label className="fld"><span>Name *</span><input className="in" value={f.name} onChange={set('name')} /></label>
        {!f.id && <label className="fld"><span>Code (blank = from name)</span><input className="in" value={f.code} onChange={set('code')} maxLength={8} /></label>}
        <label className="fld"><span>Useful life, years (blank = not depreciated)</span><input className="in num" inputMode="decimal" value={f.life_years} onChange={set('life_years')} /></label>
        <label className="fld"><span>Method</span><select className="in" value={f.method} onChange={set('method')}><option value="slm">Straight line</option><option value="wdv">Written-down value</option></select></label>
        <label className="fld"><span>Residual value %</span><input className="in num" inputMode="decimal" value={f.residual_pct} onChange={set('residual_pct')} /></label>
        <label className="fld"><span>Income-tax block rate %</span><input className="in num" inputMode="decimal" value={f.it_rate} onChange={set('it_rate')} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Class</button></div></div></div>}
    </div>
  </>;
}

function Depreciation({ go, toast }: Ctx) {
  const [to, setTo] = useState(today()); const { data, reload } = useLoad<any>('/api/assets/depreciation?to=' + to); const [msg, setMsg] = useState('');
  const p = data?.preview; const latest = data?.runs.find((r: any) => r.status === 'posted');
  const post = async () => { setMsg(''); try { const r = await send('POST', '/api/assets/depreciation', { to }); toast(`${r.voucher} posted: ₹${plain(r.amount)} on ${r.assets} assets`); reload(); } catch (e: any) { setMsg(e.message); } };
  const cancel = async (id: string) => { setMsg(''); try { await send('POST', `/api/assets/depreciation/${id}/cancel`, {}); toast('Run cancelled'); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="ph"><div><h1>Depreciation Run</h1><p>Companies Act depreciation by the day from the last run, as one journal: Depreciation debited, each class's accumulated depreciation credited. Run it monthly, quarterly or at year end.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Work out to</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div></div>
    <Tabs t="DEP1" go={go} />
    <div className="cd"><h2 data-sn="1">{p ? <>From {ddmmyyyy(p.from)} to {ddmmyyyy(p.to)} · ₹{inr(p.total)}</> : 'This period'}</h2>
      {data?.error && <p className="note cd-pad">{data.error}</p>}
      {p && <div className="tw"><table className="rp"><thead><tr><th>Asset</th><th>Method</th><th className="num">Cost ₹</th><th className="num">Depreciation so far ₹</th><th className="num">This run ₹</th></tr></thead>
        <tbody>{p.rows.length ? p.rows.map((r: any) => <tr key={r.asset_id}><td><b className="code">{r.code}</b> {r.name}</td><td>{r.method === 'wdv' ? 'WDV' : 'Straight line'}, {r.life} yrs</td><td className="num">{plain(r.cost)}</td><td className="num">{plain(r.acc_before)}</td><td className="num">{plain(r.amount)}</td></tr>)
          : <tr><td colSpan={5} className="empty">No depreciation for this period.</td></tr>}</tbody>
        {p.rows.length > 0 && <tfoot><tr className="tot"><td colSpan={4}>Total</td><td className="num">{inr(p.total)}</td></tr></tfoot>}</table></div>}
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="r"></span><button className="btn p" onClick={post} disabled={!p?.total}>Post Depreciation</button></div></div>
    <div className="cd"><h2 data-sn="2">Runs</h2><div className="tw"><table className="rp"><thead><tr><th>Period</th><th>Entry</th><th className="num">Assets</th><th className="num">Amount ₹</th><th>Status</th><th></th></tr></thead>
      <tbody>{data?.runs.length ? data.runs.map((r: any) => <tr key={r.id} className={r.status === 'cancelled' ? 'mute' : ''}><td>{ddmmyyyy(r.date_from)} to {ddmmyyyy(r.date_to)}</td><td>{r.voucher}</td><td className="num">{r.assets}</td><td className="num">{plain(r.amount)}</td>
        <td><span className={'pill ' + (r.status === 'posted' ? 'ok' : 'mute')}>{r.status === 'posted' ? 'Posted' : 'Cancelled'}</span></td><td className="row-act">{latest?.id === r.id && <button className="btn t" onClick={() => cancel(r.id)}>Cancel</button>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{data ? 'No runs yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

function Schedule({ go }: Ctx) {
  const y = yearOf(today()); const [p, setP] = useState({ from: `${y}-04-01`, to: `${y + 1}-03-31` });
  const { data } = useLoad<any>(`/api/assets/schedule?from=${p.from}&to=${p.to}`);
  const cols: [string, string][] = [['gross_open', 'Opening'], ['additions', 'Additions'], ['deletions', 'Deletions'], ['gross_close', 'Closing'], ['dep_open', 'Opening'], ['dep_year', 'For the period'], ['dep_deleted', 'On deletions'], ['dep_close', 'Closing'], ['net_open', 'Opening'], ['net_close', 'Closing']];
  const exp = () => data && csv('Fixed asset schedule', [['Class', ...cols.map(c => c[1])], ...[...data.rows, data.total].map((r: any) => [r.class, ...cols.map(c => r[c[0]])])]);
  return <>
    <div className="ph"><div><h1>Fixed Asset Schedule</h1><p>Gross block, depreciation and net block by class, for the notes to the accounts (Schedule III). {data && <>{ddmmyyyy(data.from)} to {ddmmyyyy(data.to)}</>}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><DateInput className="in" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label>
        <label className="rp-d"><span>To</span><DateInput className="in" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label><button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></div></div>
    <Tabs t="FAS1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th rowSpan={2}>Class</th><th colSpan={4} className="c">Gross block ₹</th><th colSpan={4} className="c">Depreciation ₹</th><th colSpan={2} className="c">Net block ₹</th></tr>
      <tr>{cols.map(([k, n]) => <th key={k} className="num">{n}</th>)}</tr></thead>
      <tbody>{data?.rows.length ? data.rows.map((r: any) => <tr key={r.code}><td>{r.class}</td>{cols.map(([k]) => <td key={k} className="num">{plain(r[k])}</td>)}</tr>)
        : <tr><td colSpan={11} className="empty">{data ? 'No assets in this period.' : 'Loading…'}</td></tr>}</tbody>
      {data?.rows.length > 0 && <tfoot><tr className="tot"><td>Total</td>{cols.map(([k]) => <td key={k} className="num">{inr(data.total[k])}</td>)}</tr></tfoot>}</table></div></div>
  </>;
}

function TaxBlocks({ go, toast }: Ctx) {
  const [y, setY] = useState(yearOf(today())); const { data, reload } = useLoad<any>('/api/assets/itblock?year=' + y); const [ed, setEd] = useState<Record<string, string>>({});
  const saveOpen = async (rate: number) => { const v = ed[rate]; if (v === undefined) return;
    try { await send('PUT', '/api/assets/itblock/opening', { year: y, rate, wdv: v }); toast(`Opening WDV for the ${rate}% block saved`); setEd({ ...ed, [rate]: undefined as any }); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => data && csv('Income-tax depreciation ' + data.year, [['Rate %', 'Opening WDV', 'Additions 180 days or more', 'Additions under 180 days', 'Sales', 'Depreciation', 'Closing WDV', 'Short-term gain', 'Short-term loss'], ...data.blocks.map((b: any) => [b.rate, b.opening, b.additions_full, b.additions_half, b.sales, b.depreciation, b.closing, b.short_term_gain, b.short_term_loss])]);
  return <>
    <div className="ph"><div><h1>Income-tax Depreciation</h1><p>Block of assets by rate, tax year {data?.year ?? ''}: written-down value at the start, additions (half the rate when put to use for less than 180 days in the year), sale money, depreciation and closing value. Enter the opening value from last year's return or tax audit report.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Tax year</span><select className="in" value={y} onChange={e => setY(+e.target.value)}>{[0, 1, 2, 3].map(i => yearOf(today()) - i).map(v => <option key={v} value={v}>{v}-{String(v + 1).slice(2)}</option>)}</select></label>
        <button className="btn" onClick={exp} disabled={!data}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></div></div>
    <Tabs t="ITB1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th className="num">Rate</th><th className="num">Opening WDV ₹</th><th className="num">Added, 180 days or more ₹</th><th className="num">Added, under 180 days ₹</th><th className="num">Sales ₹</th><th className="num">Depreciation ₹</th><th className="num">Closing WDV ₹</th><th>Note</th></tr></thead>
      <tbody>{data?.blocks.length ? data.blocks.map((b: any) => <tr key={b.rate}><td className="num">{b.rate}%</td>
        <td className="num"><input className="in num" aria-label={`Opening WDV ${b.rate}%`} inputMode="decimal" value={ed[b.rate] ?? String(b.opening || '')} onChange={e => setEd({ ...ed, [b.rate]: e.target.value })} onBlur={() => saveOpen(b.rate)} style={{ width: 130 }} />{!b.opening_entered && <small>{b.opening ? 'carried from last year' : ''}</small>}</td>
        <td className="num">{plain(b.additions_full)}</td><td className="num">{plain(b.additions_half)}</td><td className="num">{plain(b.sales)}</td><td className="num">{plain(b.depreciation)}</td><td className="num">{plain(b.closing)}</td>
        <td>{b.short_term_gain ? `Short-term capital gain ₹${plain(b.short_term_gain)}` : b.short_term_loss ? `Block ended: short-term capital loss ₹${plain(b.short_term_loss)}` : ''}</td></tr>)
        : <tr><td colSpan={8} className="empty">{data ? 'No assets with an income-tax rate yet.' : 'Loading…'}</td></tr>}</tbody>
      {data?.blocks.length > 0 && <tfoot><tr className="tot"><td>Total</td><td className="num">{inr(data.total.opening)}</td><td className="num">{inr(data.total.additions_full)}</td><td className="num">{inr(data.total.additions_half)}</td><td className="num">{inr(data.total.sales)}</td><td className="num">{inr(data.total.depreciation)}</td><td className="num">{inr(data.total.closing)}</td><td /></tr></tfoot>}</table></div></div>
  </>;
}

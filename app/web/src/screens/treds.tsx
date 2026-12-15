// TRD-01..07 TReDS invoice discounting (Finance › TReDS): TRD1 dashboard, TRP1 platforms and parties, TRS1 invoices on TReDS
// (factoring units we raise, bids, financing), TRB1 supplier units to accept and pay. One screen key 'treds'; each menu code is a
// tab. Rows open with Enter as well as a click.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { TRD1: 'TReDS Dashboard', TRP1: 'TReDS Platforms and Parties', TRS1: 'Invoices on TReDS', TRB1: 'Supplier Units to Pay' };
const ST: Record<string, string> = { draft: 'mute', uploaded: 'info', accepted: 'info', financed: 'ok', settled: 'ok', rejected: 'bad', expired: 'bad', cancelled: 'mute' };
const Pill = ({ u }: { u: any }) => <span className={'pill ' + (ST[u.status] ?? 'mute')}>{u.status_name ?? u.status}</span>;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '—' : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pc = (n: number | null | undefined) => n == null ? '—' : n.toFixed(2) + '%';
const today = () => new Date().toLocaleDateString('en-CA');
const row = (fn: () => void, on = false) => ({ className: on ? 'on click' : 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const In = ({ label, v, set, wide, ...p }: any) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p} /></label>;
const Dt = ({ label, v, set }: any) => <label className="fld"><span>{label}</span><DateInput className="in" value={v || ''} onChange={e => set(e.target.value)} /></label>;
const Sel = ({ label, v, set, opts, none, ...p }: any) => <label className="fld"><span>{label}</span><select className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p}>{none !== undefined && <option value="">{none}</option>}
  {opts.map((o: any) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
const useMeta = () => useLoad<any>('/api/trd/meta').data;

export function TredsScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'TRD1';
  return <div><div className="path">Finance › TReDS › <b>{TITLES[t]}</b></div>
    {t === 'TRD1' && <Dash {...c} />}{t === 'TRP1' && <Platforms {...c} />}{t === 'TRS1' && <Units {...c} side="sell" />}{t === 'TRB1' && <Units {...c} side="buy" />}</div>;
}

// ---------- TRD1 ----------
function Dash({ go }: Ctx) {
  const { data: d, err } = useLoad<any>('/api/trd/dashboard');
  if (err) return <p className="empty">{err}</p>; if (!d) return <p className="empty">Loading…</p>;
  const tiles: [string, any, string, string?][] = [['Awaiting Buyer Acceptance', rs(d.sell.waiting), 'TRS1'], ['Open for Bids', rs(d.sell.open_for_bids), 'TRS1'], ['Discounted This Year', rs(d.sell.financed_fy), 'TRS1'],
    ['Cost of Discounting', rs(d.sell.cost_fy), 'TRS1'], ['Effective Rate', pc(d.sell.effective), 'TRS1'], ['Saved Against Cash Credit', rs(d.sell.saving_vs_cc), 'TRS1'],
    ['Supplier Units to Accept', d.buy.waiting, 'TRB1', d.buy.msme_late ? 'neg-t' : ''], ['To Pay in 30 Days', rs(d.buy.due_30), 'TRB1', d.buy.overdue.length ? 'neg-t' : '']];
  return <>
    <Head title="TReDS Dashboard" text={`Receivables put on TReDS and what discounting them cost against the cash credit${d.cc_rate != null ? ` (${d.cc_rate}% a year)` : ''}, supplier units waiting for our acceptance, dues to pay the platforms, and open invoices worth discounting.`} />
    {d.mandate.must && !d.mandate.registered_as_buyer && <ul className="errs"><li>Sales {ddmmyyyy(d.mandate.from)} to {ddmmyyyy(d.mandate.to)} were {rs(d.mandate.turnover)}, over the {rs(d.mandate.limit)} limit: the company must register on a TReDS platform as a buyer.</li></ul>}
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => go(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent lic"><div className="col view"><div className="cd"><h2 data-sn="1">Invoices Worth Discounting</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Invoice</th><th>Due</th><th className="num">Open</th><th className="num">Est. Cost</th><th className="num">Against CC</th></tr></thead>
      <tbody>{d.suggest.length ? d.suggest.map((x: any) => <tr key={x.party_ledger_id + x.bill} {...row(() => go('TRS1'))}><td>{x.party}</td><td>{x.bill}<small>{ddmmyyyy(x.date)}</small></td><td>{ddmmyyyy(x.due)}<small>{x.days} days</small></td>
        <td className="num">{rs(x.pending)}</td><td className="num">{rs(x.est_cost)}</td><td className={'num' + (x.vs_cc && x.vs_cc.saving < 0 ? ' neg-t' : '')}>{x.vs_cc ? (x.vs_cc.saving >= 0 ? 'saves ' : 'costs ') + rs(Math.abs(x.vs_cc.saving)) : '—'}</td></tr>)
        : <tr><td colSpan={6} className="empty">No open invoices of customers that are on a TReDS platform with 15 days or more to run.</td></tr>}</tbody></table></div>
        <p className="note cd-pad">Estimated at the company's usual TReDS rate (9% a year until a unit is financed) plus platform charges and GST. Against CC compares with the interest the cash credit would cost for the same days.</p></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Dues to the Platforms</h2><div className="tw"><table className="rp"><tbody>{d.dues.length ? d.dues.map((u: any) => <tr key={u.id} {...row(() => go('TRB1'))}><td>{ddmmyyyy(u.due_date)}<small className={u.days < 0 ? 'neg-t' : ''}>{u.days < 0 ? `${-u.days} days overdue` : `in ${u.days} days`}</small></td><td>{u.party}<small>{u.number} · {u.platform_name}</small></td><td className="num">{rs(u.amount)}</td></tr>)
        : <tr><td className="empty">Nothing due to a TReDS platform.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="3">Supplier Units Waiting</h2><div className="tw"><table className="rp"><tbody>{d.waiting.length ? d.waiting.map((u: any) => <tr key={u.id} {...row(() => go('TRB1'))}><td>{u.party}<small>{u.number}{u.msme ? ` · MSME: ${u.msme.left < 0 ? -u.msme.left + ' days past 45' : u.msme.left + ' days left'}` : ''}</small></td><td className="num">{rs(u.amount)}</td></tr>)
          : <tr><td className="empty">No supplier unit waiting for acceptance.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- TRP1 ----------
function Platforms({ toast }: Ctx) {
  const M = useMeta(); const { data: ps, reload } = useLoad<any[]>('/api/trd/platforms'); const { data: xs, reload: reloadX } = useLoad<any[]>('/api/trd/parties');
  const [f, setF] = useState<any>(null); const [p, setP] = useState<any>(null); const [s, setS] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { const r = await fn(); toast(m); reload(); reloadX(); return r; } catch (e: any) { setMsg(e.message); } };
  const opts = Object.entries(M?.platforms ?? {}).map(([k, v]: any) => [k, `${v.name} (${v.by})`]);
  return <>
    <Head title="TReDS Platforms and Parties" text="The company's registrations on RXIL, M1xchange, Invoicemart, C2treds and DTX with the platform charges and designated bank, and the customers and suppliers who are on each platform with their limits.">
      <button className="btn p" onClick={() => { setMsg(''); setP(null); setS(null); setF({ role: 'seller', status: 'active' }); }}>Add a Registration</button>
      <button className="btn" onClick={() => { setMsg(''); setF(null); setS(null); setP({ side: 'buyer', max_days: 90 }); }}>Add a Party</button>
      <button className="btn" onClick={() => { setMsg(''); setF(null); setP(null); setS({ ...(M?.settings ?? {}) }); }}>Ledgers</button></Head>
    <Err msg={!f && !p && !s ? msg : ''} />
    <div className={'ent' + (f || p || s ? ' lic' : ' solo')}><div className="col view">
      <div className="cd"><h2 data-sn="1">Registrations</h2><div className="tw"><table className="rp"><thead><tr><th>Platform</th><th>As</th><th>Reg. No.</th><th>Bank</th><th className="num">Charges</th><th>Renew On</th><th className="num">Live Units</th></tr></thead>
        <tbody>{(ps ?? []).length ? ps!.map(x => <tr key={x.id} {...row(() => { setP(null); setS(null); setF({ ...x }); }, f?.id === x.id)}><td>{x.name}<small>{x.by}{x.status !== 'active' ? ' · ' + x.status : ''}</small></td><td>{x.role}</td><td>{x.reg_no ?? ''}</td><td>{x.bank ?? '—'}</td>
          <td className="num">{x.fee_pct ? x.fee_pct + '%' : ''}{x.fee_min ? <small>min {rs(x.fee_min)}</small> : null}</td><td>{ddmmyyyy(x.renew_on)}</td><td className="num">{x.live_units || ''}</td></tr>)
          : <tr><td colSpan={7} className="empty">{ps ? 'Not registered on a TReDS platform yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Parties on TReDS</h2><div className="tw"><table className="rp"><thead><tr><th>Party</th><th>Is Our</th><th>Platform</th><th>Code</th><th className="num">Limit</th><th className="num">In Units</th><th className="num">Days</th><th></th></tr></thead>
        <tbody>{(xs ?? []).length ? xs!.map(x => <tr key={x.id}><td>{x.name}{x.msme_type ? <small>MSME: {x.msme_type}</small> : null}</td><td>{x.side === 'buyer' ? 'Customer' : 'Supplier'}</td><td>{x.platform_name}</td><td>{x.code ?? ''}</td>
          <td className="num">{rs(x.limit_amount)}</td><td className="num">{x.live ? rs(x.live) : ''}</td><td className="num">{x.max_days}</td>
          <td><button className="btn sm" onClick={() => run(() => send('DELETE', '/api/trd/parties/' + x.id), 'Party removed')}>Remove</button></td></tr>)
          : <tr><td colSpan={8} className="empty">No customers or suppliers on TReDS yet.</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.name : 'Add a Registration'}</h2><Err msg={msg} /><div className="fg">
        {!f.id && <Sel label="Platform *" v={f.platform} set={(v: string) => setF({ ...f, platform: v })} opts={opts} none="— Choose —" autoFocus />}
        <Sel label="Registered As" v={f.role} set={(v: string) => setF({ ...f, role: v })} opts={[['seller', 'Seller (MSME)'], ['buyer', 'Buyer'], ['both', 'Both']]} />
        <In label="Registration No." v={f.reg_no} set={(v: string) => setF({ ...f, reg_no: v })} /><Dt label="Registered On" v={f.registered_on} set={(v: string) => setF({ ...f, registered_on: v })} />
        <Sel label="Designated Bank" v={f.bank_ledger_id} set={(v: string) => setF({ ...f, bank_ledger_id: v })} opts={M?.banks ?? []} none="— Choose —" />
        <In label="Charges per Unit (%)" v={f.fee_pct} set={(v: string) => setF({ ...f, fee_pct: v })} className="in num" /><In label="Minimum Charge (₹)" v={f.fee_min} set={(v: string) => setF({ ...f, fee_min: v })} className="in num" />
        <In label="Annual Fee (₹)" v={f.annual_fee} set={(v: string) => setF({ ...f, annual_fee: v })} className="in num" /><Dt label="Renew On" v={f.renew_on} set={(v: string) => setF({ ...f, renew_on: v })} />
        <Sel label="Status" v={f.status} set={(v: string) => setF({ ...f, status: v })} opts={[['applied', 'Applied'], ['active', 'Active'], ['suspended', 'Suspended'], ['closed', 'Closed']]} /></div>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { f.id ? await send('PUT', '/api/trd/platforms/' + f.id, f) : await send('POST', '/api/trd/platforms', f); setF(null); }, 'Registration saved')}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div></div>}
      {p && <div className="col view"><div className="cd"><h2 data-sn="4">Add a Party</h2><Err msg={msg} /><div className="fg">
        <Sel label="Is Our" v={p.side} set={(v: string) => setP({ ...p, side: v, ledger_id: '' })} opts={[['buyer', 'Customer (we raise units on them)'], ['supplier', 'Supplier (they raise units on us)']]} autoFocus />
        <Sel label="Party *" v={p.ledger_id} set={(v: string) => setP({ ...p, ledger_id: v })} opts={p.side === 'buyer' ? M?.customers ?? [] : M?.suppliers ?? []} none="— Choose —" />
        <Sel label="Platform *" v={p.platform_id} set={(v: string) => setP({ ...p, platform_id: v })} opts={(ps ?? []).map(x => [x.id, x.name])} none="— Choose —" />
        <In label="Their Code on the Platform" v={p.code} set={(v: string) => setP({ ...p, code: v })} /><In label="Limit (₹)" v={p.limit_amount} set={(v: string) => setP({ ...p, limit_amount: v })} className="in num" />
        <In label="Longest Credit (days)" v={p.max_days} set={(v: string) => setP({ ...p, max_days: v })} className="in num" /></div>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { await send('POST', '/api/trd/parties', p); setP(null); }, 'Party added')}>Save</button><button className="btn" onClick={() => setP(null)}>Close</button></div></div></div>}
      {s && <div className="col view"><div className="cd"><h2 data-sn="5">TReDS Ledgers</h2><Err msg={msg} /><p className="note">Left blank, Numera makes Discount on TReDS (finance cost), TReDS Platform Charges, GST on TReDS Charges and TReDS Dues Payable.</p><div className="fg">
        {([['discount_ledger_id', 'Discount'], ['charges_ledger_id', 'Platform Charges'], ['gst_ledger_id', 'GST on Charges'], ['payable_ledger_id', 'Dues Payable']] as const).map(([k, l]) =>
          <Sel key={k} label={l} v={s[k]} set={(v: string) => setS({ ...s, [k]: v })} opts={M?.ledgers ?? []} none="Numera's own" />)}
        <In label="GST on Charges (%)" v={s.gst_on_fee} set={(v: string) => setS({ ...s, gst_on_fee: v })} className="in num" /><In label="Buyer Mandate Turnover (₹)" v={s.mandate_turnover} set={(v: string) => setS({ ...s, mandate_turnover: v })} className="in num" /></div>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { await send('PUT', '/api/trd/settings', s); setS(null); }, 'Settings saved')}>Save</button><button className="btn" onClick={() => setS(null)}>Close</button></div></div></div>}
    </div></>;
}

// ---------- TRS1 / TRB1 ----------
function Units({ toast, side }: Ctx & { side: 'sell' | 'buy' }) {
  const M = useMeta(); const { data: us, reload } = useLoad<any[]>('/api/trd/units?side=' + side);
  const { data: ps } = useLoad<any[]>('/api/trd/platforms'); const { data: xs } = useLoad<any[]>('/api/trd/parties');
  const [sel, setSel] = useState<string | null>(null); const [n, setN] = useState<any>(null); const [bills, setBills] = useState<any[] | null>(null); const [msg, setMsg] = useState(''); const [q, setQ] = useState('live');
  const { data: u, reload: reloadU } = useLoad<any>(sel ? '/api/trd/units/' + sel : null);
  const [act, setAct] = useState<any>({});
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); reloadU(); setAct({}); return r; } catch (e: any) { setMsg(e.message); } };
  const ps2 = side === 'sell' ? 'buyer' : 'supplier';
  const parties = (xs ?? []).filter(x => x.side === ps2 && (!n?.platform_id || x.platform_id === n.platform_id));
  const loadBills = async (party: string) => { setN({ ...n, party_ledger_id: party }); setBills(null); if (!party) return; try { setBills((await send('GET', `/api/trd/bills?side=${ps2}&party=${party}`)).map((b: any) => ({ ...b, pick: false, amount: b.free }))); } catch (e: any) { setMsg(e.message); } };
  const list = (us ?? []).filter(x => q === 'all' || (q === 'live' ? ['draft', 'uploaded', 'accepted', 'financed'].includes(x.status) : x.status === q));
  const sell = side === 'sell';
  return <>
    <Head title={TITLES[sell ? 'TRS1' : 'TRB1']} text={sell ? 'Factoring units made from open sales invoices of customers on TReDS: upload, buyer acceptance, financier bids ranked by cost, and financing posted without recourse (bank, discount, charges and GST against the customer\'s invoices).'
      : 'Units our suppliers raised on us: accept within 45 days for MSMEs, move their bills to TReDS Dues Payable when financed, and pay the platform from the designated account on the due date.'}>
      <Sel label="Show" v={q} set={setQ} opts={[['live', 'Live'], ['all', 'All'], ['settled', 'Settled'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']]} />
      <ExportMenu run={() => csv(sell ? 'Invoices on TReDS' : 'Supplier units on TReDS', [['Unit', 'Platform', 'Ref', 'Party', 'Amount', 'Invoice Date', 'Due', 'Status', 'Financier', 'Rate', 'Net'], ...list.map(x => [x.number, x.platform_name, x.platform_ref ?? '', x.party, x.amount, x.invoice_date, x.due_date, x.status_name, x.financier ?? '', x.rate ?? '', x.net ?? ''])])} disabled={!us} />
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setBills(null); setN({}); }}>{sell ? 'New Unit' : 'Record a Supplier Unit'}</button></Head>
    <Err msg={!n && !sel ? msg : ''} />
    <div className={'ent' + (n || sel ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Units</h2><div className="tw"><table className="rp"><thead><tr><th>Unit</th><th>{sell ? 'Customer' : 'Supplier'}</th><th className="num">Amount</th><th>Due</th><th>Status</th><th className="num">{sell ? 'Net Received' : 'Bids'}</th></tr></thead>
      <tbody>{list.length ? list.map(x => <tr key={x.id} {...row(() => { setN(null); setMsg(''); setAct({}); setSel(x.id); }, sel === x.id)}><td>{x.number}<small>{x.platform_name}{x.platform_ref ? ' · ' + x.platform_ref : ''}</small></td>
        <td>{x.party}{x.msme && <small className={x.msme.left != null && x.msme.left < 0 ? 'neg-t' : ''}>MSME: {x.msme.left < 0 ? `${-x.msme.left} days past 45` : `${x.msme.left} days left`}</small>}</td><td className="num">{rs(x.amount)}</td>
        <td>{ddmmyyyy(x.due_date)}{['financed', 'accepted', 'uploaded'].includes(x.status) && <small className={x.days_to_due < 0 ? 'neg-t' : ''}>{x.days_to_due < 0 ? `${-x.days_to_due} days past` : `${x.days_to_due} days`}</small>}</td><td><Pill u={x} /></td>
        <td className="num">{sell ? (x.net ? rs(x.net) : x.open_bids ? x.open_bids + ' bids' : '') : ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{us ? 'No units here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {n && <div className="col view"><div className="cd"><h2 data-sn="2">{sell ? 'New Unit' : 'Record a Supplier Unit'}</h2><Err msg={msg} /><div className="fg">
        <Sel label="Platform *" v={n.platform_id} set={(v: string) => { setN({ platform_id: v }); setBills(null); }} opts={(ps ?? []).filter(x => x.status === 'active' && (sell ? x.role !== 'buyer' : x.role !== 'seller')).map(x => [x.id, x.name])} none="— Choose —" autoFocus />
        <Sel label={(sell ? 'Customer' : 'Supplier') + ' *'} v={n.party_ledger_id} set={loadBills} opts={parties.map(x => [x.ledger_id, x.name])} none="— Choose —" />
        <In label={sell ? 'Platform Unit Id (once uploaded)' : 'Platform Unit Id'} v={n.platform_ref} set={(v: string) => setN({ ...n, platform_ref: v })} /><Dt label="Due Date (blank: from the bills)" v={n.due_date} set={(v: string) => setN({ ...n, due_date: v })} /></div>
        {bills && <div className="tw"><table className="rp"><thead><tr><th></th><th>Bill</th><th>Date</th><th>Due</th><th className="num">Open</th><th className="num">In Unit</th></tr></thead>
          <tbody>{bills.length ? bills.map((b, k) => <tr key={b.bill}><td><input type="checkbox" checked={b.pick} onChange={e => setBills(bills.map((y, j) => j === k ? { ...y, pick: e.target.checked } : y))} /></td><td>{b.bill}</td><td>{ddmmyyyy(b.date)}</td><td>{ddmmyyyy(b.due)}</td><td className="num">{rs(b.free)}</td>
            <td className="num"><input className="in num" value={b.amount} onChange={e => setBills(bills.map((y, j) => j === k ? { ...y, amount: e.target.value, pick: true } : y))} /></td></tr>)
            : <tr><td colSpan={6} className="empty">No open bills of this party outside other units.</td></tr>}</tbody></table></div>}
        <div className="acts"><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/trd/units', { ...n, side, bills: (bills ?? []).filter(b => b.pick).map(b => ({ bill: b.bill, amount: +b.amount })) }); setN(null); setSel(r.id); return r; }, (r: any) => `Unit of ${rs(r.amount)} made, due ${ddmmyyyy(r.due_date)}`)}>Save</button>
          <button className="btn" onClick={() => setN(null)}>Close</button></div></div></div>}
      {sel && u && <div className="col view"><div className="cd"><h2 data-sn="3">{u.number} <Pill u={u} /></h2><Err msg={msg} />
        <dl className="kv"><dt>Platform</dt><dd>{u.platform_name}{u.platform_ref ? ' · ' + u.platform_ref : ''}</dd><dt>{sell ? 'Customer' : 'Supplier'}</dt><dd>{u.party}</dd><dt>Amount</dt><dd>{rs(u.amount)}</dd>
          <dt>Invoice Date / Due</dt><dd>{ddmmyyyy(u.invoice_date)} / {ddmmyyyy(u.due_date)}</dd>{u.msme && <><dt>MSME 45 days</dt><dd className={u.msme.left < 0 ? 'neg-t' : ''}>{u.msme.by ? 'by ' + ddmmyyyy(u.msme.by) : ''} {u.accepted_on ? (u.msme.late ? `· accepted late, after ${u.msme.days} days` : `· accepted in ${u.msme.days} days`) : `· ${u.msme.left} days left`}</dd></>}
          {u.financier && <><dt>Financed</dt><dd>{ddmmyyyy(u.financed_on)} by {u.financier}{u.rate ? ` at ${u.rate}%` : ''}</dd></>}{u.net != null && <><dt>Received</dt><dd>{rs(u.net)} (discount {rs(u.discount)}, charges {rs(u.charges)} + GST {rs(u.charges_gst)})</dd></>}
          {u.voucher && <><dt>Voucher</dt><dd>{u.voucher}{u.paid_voucher ? ' · paid ' + u.paid_voucher : ''}</dd></>}{u.reason && <><dt>Reason</dt><dd>{u.reason}</dd></>}</dl>
        <div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Date</th><th className="num">Amount</th></tr></thead><tbody>{u.bills.map((b: any) => <tr key={b.bill}><td>{b.bill}</td><td>{ddmmyyyy(b.date)}</td><td className="num">{rs(b.amount)}</td></tr>)}</tbody></table></div>
        {sell && ['accepted', 'financed', 'settled'].includes(u.status) && <><h2 data-sn="4">Bids</h2><div className="tw"><table className="rp"><thead><tr><th>Financier</th><th className="num">Rate</th><th className="num">Cost</th><th className="num">Net</th><th>Status</th><th></th></tr></thead>
          <tbody>{u.bids.length ? u.bids.map((b: any) => <tr key={b.id} className={u.best?.id === b.id ? 'on' : ''}><td>{b.financier}{b.valid_to ? <small>valid to {ddmmyyyy(b.valid_to)}</small> : null}</td><td className="num">{pc(b.rate)}</td><td className="num">{rs(b.cost)}</td><td className="num">{rs(b.net)}</td><td>{b.status}{u.best?.id === b.id ? ' · best' : ''}</td>
            <td>{u.status === 'accepted' && b.status === 'open' && <><button className="btn sm p" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/finance`, { bid_id: b.id, date: act.date || today() }), (r: any) => `Financed: ${rs(r.net)} received, voucher ${r.voucher}`)}>Accept</button> <button className="btn sm" onClick={() => run(() => send('DELETE', '/api/trd/bids/' + b.id), 'Bid withdrawn')}>Withdraw</button></>}</td></tr>)
            : <tr><td colSpan={6} className="empty">No bids yet.</td></tr>}</tbody></table></div>
          {u.best && <p className="note">Best bid: effective {pc(u.best.effective)} a year after charges{u.best.vs_cc ? `; the cash credit at ${u.cc_rate}% would cost ${rs(u.best.vs_cc.cc_cost)} for ${u.days} days, so TReDS ${u.best.vs_cc.saving >= 0 ? 'saves' : 'costs'} ${rs(Math.abs(u.best.vs_cc.saving))}` : ''}.</p>}
          {u.status === 'accepted' && <div className="fg"><In label="Financier" v={act.financier} set={(v: string) => setAct({ ...act, financier: v })} /><In label="Rate (% a year)" v={act.rate} set={(v: string) => setAct({ ...act, rate: v })} className="in num" />
            <In label="Fee (₹)" v={act.fee} set={(v: string) => setAct({ ...act, fee: v })} className="in num" /><Dt label="Valid To" v={act.valid_to} set={(v: string) => setAct({ ...act, valid_to: v })} />
            <button className="btn" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/bids`, act), 'Bid added')}>Add Bid</button></div>}</>}
        <div className="fg">{['draft', 'uploaded', 'accepted'].includes(u.status) && <Dt label="Date" v={act.date} set={(v: string) => setAct({ ...act, date: v })} />}
          {u.status === 'draft' && <In label="Platform Unit Id *" v={act.platform_ref} set={(v: string) => setAct({ ...act, platform_ref: v })} />}
          {['uploaded', 'draft'].includes(u.status) && <In label="Reason (if rejected or cancelled)" v={act.reason} set={(v: string) => setAct({ ...act, reason: v })} wide />}
          {!sell && u.status === 'accepted' && <><In label="Financier" v={act.financier} set={(v: string) => setAct({ ...act, financier: v })} /><In label="Rate (%)" v={act.rate} set={(v: string) => setAct({ ...act, rate: v })} className="in num" /></>}
          {u.status === 'financed' && !sell && <><Dt label="Paid On" v={act.date} set={(v: string) => setAct({ ...act, date: v })} /><Sel label="From Bank" v={act.bank_ledger_id} set={(v: string) => setAct({ ...act, bank_ledger_id: v })} opts={M?.banks ?? []} none="Designated bank" />
            <In label="Platform Charges (₹)" v={act.charges} set={(v: string) => setAct({ ...act, charges: v })} className="in num" /></>}</div>
        <div className="acts">
          {u.status === 'draft' && <button className="btn p" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/status`, { status: 'uploaded', ...act }), 'Marked uploaded')}>Uploaded</button>}
          {u.status === 'uploaded' && <button className="btn p" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/status`, { status: 'accepted', ...act }), 'Marked accepted')}>{sell ? 'Buyer Accepted' : 'We Accepted'}</button>}
          {u.status === 'uploaded' && <button className="btn" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/status`, { status: 'rejected', ...act }), 'Marked rejected')}>Rejected</button>}
          {!sell && u.status === 'accepted' && <button className="btn p" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/finance`, act), (r: any) => `Bills moved to TReDS dues: ${r.voucher}`)}>Financed</button>}
          {u.status === 'accepted' && <button className="btn" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/status`, { status: 'expired', ...act }), 'Marked expired')}>Expired</button>}
          {u.status === 'financed' && <button className="btn p" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/settle`, act), sell ? 'Marked settled' : (r: any) => `Paid: ${r.voucher}`)}>{sell ? 'Buyer Paid the Financier' : 'Pay the Platform'}</button>}
          {['draft', 'uploaded', 'accepted'].includes(u.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/trd/units/${u.id}/status`, { status: 'cancelled', ...act }), 'Cancelled')}>Cancel Unit</button>}
          {u.status === 'draft' && <button className="btn" onClick={() => run(async () => { await send('DELETE', '/api/trd/units/' + u.id); setSel(null); }, 'Draft deleted')}>Delete</button>}
          <button className="btn" onClick={() => setSel(null)}>Close</button></div></div></div>}
    </div></>;
}

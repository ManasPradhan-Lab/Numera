// GEM-01..10 Government tenders: GTD1 dashboard, GTR1 reports, GTF1 tender finder, GTB1 bids, GTK1 results and competitors,
// GTE1 EMD and bid security, GTP1 performance security, GTO1 GeM orders and contracts, GTC1 CRAC and payments,
// GTL1 bid document library, GTS1 tender profile and settings.
// One screen key 'tenders'; each menu code is a tab. Rows open with Enter as well as a click (keyboard-first, see lib/keys.ts).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  GTD1: ['Overview', 'Tenders Dashboard'], GTR1: ['Overview', 'Tender Reports'], GTF1: ['Bidding', 'Tender Finder'], GTB1: ['Bidding', 'Bids'], GTK1: ['Bidding', 'Results and Competitors'],
  GTE1: ['Bank Security', 'EMD and Bid Security'], GTP1: ['Bank Security', 'Performance Security'], GTO1: ['Orders and Payments', 'GeM Orders and Contracts'], GTC1: ['Orders and Payments', 'CRAC and Payments'],
  GTL1: ['Setup', 'Bid Document Library'], GTS1: ['Setup', 'Tender Profile and Settings'] };
const SRC: Record<string, string> = { gem: 'GeM', cppp: 'CPPP (eprocure)', state: 'State e-Procurement', psu: 'PSU Portal', defence: 'Defence', railways: 'Railways (IREPS)', private: 'Private', other: 'Other' };
const ST: Record<string, [string, string]> = { new: ['New', 'warn'], evaluating: ['Evaluating', 'mute'], no_go: ['No-Go', 'mute'], preparing: ['Preparing', 'warn'], submitted: ['Submitted', 'ok'], tech_open: ['Technical Opened', 'ok'],
  fin_open: ['Financial Opened', 'ok'], ra: ['Reverse Auction', 'warn'], won: ['Won', 'ok'], lost: ['Lost', 'bad'], cancelled: ['Cancelled', 'mute'],
  held: ['Held', 'warn'], exempt: ['Exempt', 'ok'], refunded: ['Refunded', 'ok'], forfeited: ['Forfeited', 'bad'], adjusted: ['Adjusted', 'ok'], released: ['Released', 'ok'], invoked: ['Invoked', 'bad'],
  open: ['Open', 'warn'], delivered: ['Delivered', 'ok'], closed: ['Closed', 'mute'],
  to_deliver: ['To Deliver', 'mute'], crac_pending: ['CRAC Pending', 'warn'], crac_overdue: ['CRAC Overdue', 'bad'], pay_pending: ['Payment Pending', 'warn'], pay_overdue: ['Payment Overdue', 'bad'], paid: ['Paid', 'ok'],
  match: ['May Match L1', 'ok'], outside: ['Outside Band', 'bad'], l1: ['We Are L1', 'ok'], na: ['Not Applicable', 'mute'] };
const MODE: Record<string, string> = { online: 'Online / NEFT', dd: 'Demand Draft', bg: 'Bank Guarantee', fdr: 'FDR (pledged)', exempt: 'Exempt (MSE / Startup)', declaration: 'Bid Security Declaration', epbg: 'GeM ePBG' };
const DOCK: Record<string, string> = { gst: 'GST Certificate', pan: 'PAN', udyam: 'Udyam (MSE)', startup: 'DPIIT Startup', iso: 'ISO Certificate', turnover_ca: 'CA Turnover Certificate', itr: 'Income-tax Return', balance_sheet: 'Balance Sheet',
  experience: 'Experience / Past Order', oem_auth: 'OEM Authorisation', bis: 'BIS Licence', mii_cert: 'Make in India Certificate', bank_solvency: 'Bank Solvency', power_of_attorney: 'Power of Attorney', other: 'Other' };
const LOSS: Record<string, string> = { price: 'Price (not L1)', technical: 'Technically rejected', eligibility: 'Eligibility', late: 'Late / not submitted', cancelled_by_buyer: 'Cancelled by buyer', other: 'Other' };
const OKIND: Record<string, string> = { gem: 'GeM Contract', loa: 'Letter of Award', work_order: 'Work Order', po: 'Purchase Order', rate_contract: 'Rate Contract' };
const Pill = ({ s }: { s: string }) => { const [n, k] = ST[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '' : '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const dt = (s?: string | null) => s ? ddmmyyyy(s.slice(0, 10)) + (s.length > 10 ? ' ' + s.slice(11, 16) : '') : '';
const today = () => new Date().toLocaleDateString('en-CA');
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
/** A clickable row that also opens with Enter. */
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const useLists = () => useLoad<any>('/api/tenders/lists').data;
const pick = (k: string) => { try { return sessionStorage.getItem('gt.' + k) || ''; } catch { return ''; } };
const keep = (k: string, v: string) => { try { sessionStorage.setItem('gt.' + k, v); } catch { /* private mode */ } };
/** Date box that hands back the ISO date string. */
const DI = ({ value, onChange, ...p }: any) => <DateInput value={value ?? ''} onChange={(e: any) => onChange(e.target.value)} {...p} />;
const In = ({ label, v, set, wide, ...p }: any) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p} /></label>;
function useRun(toast: (t: string) => void, after: () => void) {
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); after(); return r; } catch (e: any) { setMsg(e.message); } };
  return { msg, setMsg, run };
}

export function TenderScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'GTD1';
  return <div><div className="path">Tenders › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'GTD1' && <GtDashboard {...c} />}{t === 'GTR1' && <GtReports {...c} />}{t === 'GTF1' && <GtFinder {...c} />}{t === 'GTB1' && <GtBids {...c} />}{t === 'GTK1' && <GtCompetitors {...c} />}
    {t === 'GTE1' && <GtSecurity {...c} kind="emd" />}{t === 'GTP1' && <GtSecurity {...c} kind="pbg" />}{t === 'GTO1' && <GtOrders {...c} />}{t === 'GTC1' && <GtPayments {...c} />}
    {t === 'GTL1' && <GtLibrary {...c} />}{t === 'GTS1' && <GtSettings {...c} />}</div>;
}

// ---------- GTD1 ----------
function GtDashboard({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/tenders/dashboard');
  if (!d) return <p className="empty">Loading…</p>;
  const open = (code: string, k?: string, v?: string) => { if (k) keep(k, v ?? ''); go(code); };
  const p = d.payments ?? {}, e = d.emd ?? {};
  const tiles: [string, any, string, string?][] = [['Open Bids', d.open, 'GTB1'], ['Bids Due in 7 Days', d.due.length, 'GTB1', d.due.length ? 'neg-t' : ''], ['Submitted, Awaiting Result', rs(d.pipeline), 'GTB1'], ['Win Rate', d.win_rate == null ? '—' : d.win_rate + '%', 'GTR1'],
    ['EMD Blocked', rs(e.held ?? 0), 'GTE1'], ['EMD to Get Back', d.emd_refund_due.length, 'GTE1', d.emd_refund_due.length ? 'neg-t' : ''], ['CRAC Overdue', rs(p.crac_overdue ?? 0), 'GTC1', p.crac_overdue ? 'neg-t' : ''],
    ['Payment Overdue after CRAC', rs(p.pay_overdue ?? 0), 'GTC1', p.pay_overdue ? 'neg-t' : ''], ['New Matching Tenders', d.fresh.length, 'GTF1'], ['Documents Expiring (30 Days)', d.docs.length, 'GTL1', d.docs.some((x: any) => x.days_left < 0) ? 'neg-t' : '']];
  return <>
    <Head title="Tenders Dashboard" text="Government business at a glance: bids due, money blocked as EMD, deliveries waiting for CRAC and payments due from government buyers." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => open(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Bids Due This Week</h2><div className="tw"><table className="rp"><thead><tr><th>Tender</th><th>Buyer</th><th>Stage</th><th>Due</th><th className="num">Checklist Left</th></tr></thead>
      <tbody>{d.due.length ? d.due.map((x: any) => <tr key={x.id} {...row(() => open('GTB1', 'bid', x.id))}><td className="mono">{x.number}<small>{x.title}</small></td><td>{x.buyer_org}</td><td><Pill s={x.status} /></td><td className={x.days_left < 2 ? 'neg-t' : ''}>{dt(x.due_at)}</td><td className="num">{x.checks_left || ''}</td></tr>)
        : <tr><td colSpan={5} className="empty">Nothing due this week.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">New Tenders Matching Your Watch-lists</h2><div className="tw"><table className="rp"><tbody>{d.fresh.length ? d.fresh.map((x: any) => <tr key={x.id} {...row(() => open('GTB1', 'bid', x.id))}><td className="mono">{x.number}</td><td>{x.title}<small>{x.buyer_org}</small></td><td className="num">{x.watch_score}</td><td>{x.watch_hits.join(', ')}</td></tr>)
        : <tr><td className="empty">No new matches. Add tenders in the Tender Finder.</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Government Money Waiting</h2><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Buyer</th><th>Stage</th><th className="num">Amount</th><th className="num">Days Late</th></tr></thead>
        <tbody>{[...d.crac_late, ...d.pay_late].length ? [...d.crac_late, ...d.pay_late].map((x: any) => <tr key={x.id} {...row(() => open('GTC1'))}><td className="mono">{x.invoice_no}<small>{x.consignee ?? ''}</small></td><td>{x.buyer_org}</td><td><Pill s={x.stage} /></td><td className="num">{rs(x.amount)}</td><td className="num neg-t">{x.late}</td></tr>)
          : <tr><td colSpan={5} className="empty">No CRAC or payment overdue.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="4">Bid Documents to Renew</h2><div className="tw"><table className="rp"><tbody>{d.docs.length ? d.docs.map((x: any) => <tr key={x.id} {...row(() => open('GTL1'))}><td>{x.title}<small>{DOCK[x.kind]}</small></td><td className={x.days_left < 0 ? 'neg-t' : ''}>{ddmmyyyy(x.valid_to)}</td><td className="num">{x.days_left < 0 ? 'Expired' : x.days_left + ' days'}</td></tr>)
          : <tr><td className="empty">All documents are valid for 30 days or more.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- GTR1 ----------
function GtReports(_: Ctx) {
  const { data: r } = useLoad<any>('/api/tenders/reports'); const [by, setBy] = useState('by_buyer');
  const NAMES: Record<string, string> = { by_buyer: 'Buyer', by_category: 'Category', by_band: 'Value Band', by_source: 'Portal' };
  const rows = r?.[by] ?? [];
  const exp = () => csv('Tender win rate', [[NAMES[by], 'Won', 'Lost', 'Open', 'Win Rate %', 'Won Value', 'Bid Value'], ...rows.map((x: any) => [by === 'by_source' ? SRC[x.k] ?? x.k : x.k, x.won, x.lost, x.open, x.win_rate ?? '', x.won_value, x.bid_value])]);
  return <>
    <Head title="Tender Reports" text="Win rate and value by buyer, category, value band and portal; why bids were lost; month by month results."><button className="btn" onClick={exp} disabled={!r}>Export</button></Head>
    <div className="tabs">{Object.entries(NAMES).map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>By {n}</button>)}</div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Win Rate by {NAMES[by]}</h2><div className="tw"><table className="rp"><thead><tr><th>{NAMES[by]}</th><th className="num">Won</th><th className="num">Lost</th><th className="num">Open</th><th className="num">Win Rate</th><th className="num">Won Value</th><th className="num">Bid Value</th></tr></thead>
      <tbody>{rows.length ? rows.map((x: any) => <tr key={x.k}><td>{by === 'by_source' ? SRC[x.k] ?? x.k : x.k}</td><td className="num">{x.won}</td><td className="num">{x.lost}</td><td className="num">{x.open}</td><td className="num">{x.win_rate == null ? '—' : x.win_rate + '%'}</td><td className="num">{rs(x.won_value)}</td><td className="num">{rs(x.bid_value)}</td></tr>)
        : <tr><td colSpan={7} className="empty">{r ? 'No bids submitted yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Why Bids Were Lost</h2><div className="tw"><table className="rp"><tbody>{(r?.loss ?? []).length ? r.loss.map((x: any) => <tr key={x.k}><td>{LOSS[x.k] ?? x.k}</td><td className="num">{x.n}</td></tr>) : <tr><td className="empty">No lost bids.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="3">Month by Month</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Won</th><th className="num">Lost</th><th className="num">Won Value</th></tr></thead><tbody>{(r?.months ?? []).map((x: any) => <tr key={x.m}><td>{x.m}</td><td className="num">{x.won}</td><td className="num">{x.lost}</td><td className="num">{rs(x.won_value)}</td></tr>)}</tbody></table></div></div></div></div>
  </>;
}

// ---------- GTF1 ----------
const blankTender = () => ({ source: 'gem', portal: '', ref_no: '', title: '', buyer_org: '', buyer_office: '', state: '', category: '', value_est: '', emd_amount: '', emd_exempt_ok: true, pbg_pct: '', tender_fee: '', bid_type: 'two_bid',
  mse_pref: true, mii_applies: true, startup_relax: false, min_turnover: '', min_experience: '', published_on: '', prebid_at: '', query_by: '', due_at: '', opening_at: '', url: '', description: '', owner_id: '' });
function TenderForm({ f, setF, L }: { f: any; setF: (x: any) => void; L: any }) {
  const s = (k: string) => (v: any) => setF({ ...f, [k]: v });
  return <div className="fg">
    <label className="fld"><span>Portal</span><select className="in" autoFocus value={f.source} onChange={e => setF({ ...f, source: e.target.value })}>{Object.entries(SRC).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
    <In label="Bid / Tender No. on the Portal" v={f.ref_no} set={s('ref_no')} placeholder="GEM/2026/B/1234567" />
    <In label="Title" v={f.title} set={s('title')} wide />
    <In label="Buyer (Ministry / Department / PSU)" v={f.buyer_org} set={s('buyer_org')} /><In label="Buyer Office" v={f.buyer_office} set={s('buyer_office')} />
    <label className="fld"><span>State</span><select className="in" value={f.state ?? ''} onChange={e => setF({ ...f, state: e.target.value })}><option value="">—</option>{(L?.states ?? []).map((x: any) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
    <In label="Category" v={f.category} set={s('category')} /><In label="Estimated Value (₹)" v={f.value_est} set={s('value_est')} /><In label="EMD (₹)" v={f.emd_amount} set={s('emd_amount')} />
    <label className="chkl"><input type="checkbox" checked={!!f.emd_exempt_ok} onChange={e => setF({ ...f, emd_exempt_ok: e.target.checked })} /><span>EMD exemption allowed for MSE / Startup</span></label>
    <In label="Performance Security %" v={f.pbg_pct} set={s('pbg_pct')} /><In label="Tender Fee (₹)" v={f.tender_fee} set={s('tender_fee')} />
    <label className="fld"><span>Bid Type</span><select className="in" value={f.bid_type} onChange={e => setF({ ...f, bid_type: e.target.value })}><option value="two_bid">Two bid (technical + financial)</option><option value="single">Single bid</option><option value="ra">Bid with reverse auction</option><option value="l1">L1 purchase (GeM)</option><option value="direct">Direct purchase</option></select></label>
    <In label="Average Turnover Asked (₹)" v={f.min_turnover} set={s('min_turnover')} /><In label="Experience Asked (Years)" v={f.min_experience} set={s('min_experience')} />
    <label className="chkl"><input type="checkbox" checked={!!f.mse_pref} onChange={e => setF({ ...f, mse_pref: e.target.checked })} /><span>MSE purchase preference applies</span></label>
    <label className="chkl"><input type="checkbox" checked={!!f.mii_applies} onChange={e => setF({ ...f, mii_applies: e.target.checked })} /><span>Make in India preference applies</span></label>
    <label className="chkl"><input type="checkbox" checked={!!f.startup_relax} onChange={e => setF({ ...f, startup_relax: e.target.checked })} /><span>Turnover / experience relaxed for startups</span></label>
    <label className="fld"><span>Published On</span><DI value={f.published_on ?? ''} onChange={s('published_on')} /></label>
    <In label="Pre-bid Meeting (date and time)" v={f.prebid_at} set={s('prebid_at')} placeholder="2026-12-20T11:00" /><label className="fld"><span>Queries By</span><DI value={f.query_by ?? ''} onChange={s('query_by')} /></label>
    <In label="Bid Due (date and time)" v={f.due_at} set={s('due_at')} placeholder="2026-12-20T15:00" /><In label="Bid Opening (date and time)" v={f.opening_at} set={s('opening_at')} placeholder="2026-12-20T15:30" />
    <label className="fld"><span>Owner</span><select className="in" value={f.owner_id ?? ''} onChange={e => setF({ ...f, owner_id: e.target.value })}><option value="">Me</option>{(L?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <In label="Link to the Tender" v={f.url} set={s('url')} wide /><In label="Description / Items" v={f.description} set={s('description')} wide />
  </div>;
}
function GtFinder({ toast, go }: Ctx) {
  const [scope, setScope] = useState('new'); const [q, setQ] = useState('');
  const { data: ts, reload } = useLoad<any[]>(`/api/tenders?scope=${scope}&q=${encodeURIComponent(q)}`); const { data: ws, reload: rw } = useLoad<any[]>('/api/tenders/watch'); const L = useLists();
  const [f, setF] = useState<any>(null); const [paste, setPaste] = useState<string | null>(null); const [w, setW] = useState<any>(null); const [res, setRes] = useState<any>(null);
  const { msg, setMsg, run } = useRun(toast, () => { reload(); rw(); });
  const parse = (text: string) => { const lines = text.split(/\r?\n/).filter(l => l.trim()); if (lines.length < 2) return []; const sep = lines[0].includes('\t') ? '\t' : ','; const h = lines[0].split(sep).map(x => x.trim());
    return lines.slice(1).map(l => { const c = l.split(sep); return Object.fromEntries(h.map((k, i) => [k, (c[i] ?? '').trim()])); }); };
  const exp = () => ts && csv('Tenders', [['Number', 'Portal', 'Bid No.', 'Title', 'Buyer', 'Value', 'EMD', 'Due', 'Score', 'Watch-lists', 'Stage'], ...ts.map(t => [t.number, SRC[t.source], t.ref_no ?? '', t.title, t.buyer_org ?? '', t.value_est ?? '', t.emd_amount, dt(t.due_at), t.watch_score, (t.watch_hits || []).join(' '), ST[t.status]?.[0]])]);
  return <>
    <Head title="Tender Finder" text="Tenders from GeM, CPPP, state and PSU portals: type one in, or paste a list copied from the portal or Excel. Each is scored against your watch-lists so the right ones come to the top.">
      <button className="btn" onClick={exp} disabled={!ts}>Export</button><button className="btn" onClick={() => run(() => send('POST', '/api/tenders/rescore'), (r: any) => `${r.scored} tenders scored again`)}>Score Again</button>
      <button className="btn" onClick={() => { setF(null); setW(null); setRes(null); setPaste(''); }}>Paste List</button><button className="btn p" onClick={() => { setPaste(null); setW(null); setMsg(''); setF(blankTender()); }}>New Tender</button></Head>
    <div className="tabs">{[['new', 'New'], ['open', 'Open'], ['due7', 'Due in 7 Days'], ['all', 'All']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{n}</button>)}</div>
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Title, buyer, bid number, category" /></label></div>
    <div className={'ent' + (f || paste != null || w ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Tenders</h2><div className="tw"><table className="rp"><thead><tr><th>Tender</th><th>Buyer</th><th className="num">Value</th><th>Due</th><th className="num">Match</th><th>Stage</th></tr></thead>
      <tbody>{ts?.length ? ts.map(t => <tr key={t.id} {...row(() => { keep('bid', t.id); go('GTB1'); })}><td><span className="mono">{t.number}</span> · {SRC[t.source]}<small>{t.title}{t.ref_no ? ` · ${t.ref_no}` : ''}</small></td><td>{t.buyer_org}</td>
        <td className="num">{rs(t.value_est)}{t.emd_amount ? <small>EMD {rs(t.emd_amount)}</small> : null}</td><td className={t.days_left != null && t.days_left < 3 ? 'neg-t' : ''}>{dt(t.due_at)}</td><td className="num">{t.watch_score || ''}<small>{(t.watch_hits || []).join(', ')}</small></td><td><Pill s={t.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{ts ? 'No tenders here. Add one or paste a list.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Watch-lists</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Keywords</th><th>States</th><th>Portals</th><th className="num">Matches</th></tr></thead>
        <tbody>{(ws ?? []).map(x => <tr key={x.id} {...row(() => { setF(null); setPaste(null); setMsg(''); setW({ ...x, keywords: x.keywords.join(', '), states: x.states.join(', '), sources: x.sources.join(', ') }); })}><td>{x.name}{!x.active && <small>Off</small>}</td><td>{x.keywords.join(', ')}</td><td>{x.states.join(', ')}</td><td>{x.sources.map((s: string) => SRC[s]).join(', ')}</td><td className="num">{x.matches}</td></tr>)}
          <tr><td colSpan={5}><button className="btn" onClick={() => { setF(null); setPaste(null); setMsg(''); setW({ name: '', keywords: '', states: '', sources: '', min_value: '', max_value: '', active: true }); }}>New Watch-list</button></td></tr></tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">New Tender</h2><TenderForm f={f} setF={setF} L={L} /><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/tenders', f).then(r => { setF(null); return r; }), (r: any) => `${r.number} added`)}>Save</button></div></div></div>}
      {paste != null && <div className="col view"><div className="cd"><h2 data-sn="4">Paste a List of Tenders</h2>
        <p className="note">Copy rows with their header line from the portal's search results or from Excel. Columns are read by name: Bid No, Title, Department, State Code, Category, Value, EMD, Due Date, Opening Date, Link, Portal. Rows already entered are skipped.</p>
        <textarea className="in" rows={10} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'Bid No\tTitle\tDepartment\tValue\tEMD\tDue Date'} />
        {res && <p className="note">{res.added} added, {res.skipped} already there{res.errors.length ? `, ${res.errors.length} not read: ${res.errors.slice(0, 3).join('; ')}` : ''}.</p>}<Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPaste(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/tenders/import', { rows: parse(paste) }).then(r => { setRes(r); return r; }), (r: any) => `${r.added} tenders added`)}>Add Tenders</button></div></div></div>}
      {w && <div className="col view"><div className="cd"><h2 data-sn="5">{w.id ? w.name : 'New Watch-list'}</h2><div className="fg">
        <In label="Name" v={w.name} set={(v: string) => setW({ ...w, name: v })} autoFocus /><In label="Keywords (comma between)" v={w.keywords} set={(v: string) => setW({ ...w, keywords: v })} wide />
        <In label="State Codes (e.g. 07, 27)" v={w.states} set={(v: string) => setW({ ...w, states: v })} /><In label="Portals (gem, cppp, state, psu...)" v={w.sources} set={(v: string) => setW({ ...w, sources: v })} />
        <In label="Lowest Value (₹)" v={w.min_value} set={(v: string) => setW({ ...w, min_value: v })} /><In label="Highest Value (₹)" v={w.max_value} set={(v: string) => setW({ ...w, max_value: v })} />
        <label className="chkl"><input type="checkbox" checked={!!w.active} onChange={e => setW({ ...w, active: e.target.checked })} /><span>In use</span></label></div><Err msg={msg} />
        <div className="foot">{w.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/tenders/watch/' + w.id).then(() => setW(null)), 'Watch-list removed')}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setW(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => (w.id ? send('PUT', '/api/tenders/watch/' + w.id, w) : send('POST', '/api/tenders/watch', w)).then(() => setW(null)), 'Watch-list saved. Press Score Again to re-rank open tenders')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- GTB1 ----------
function GtBids({ toast, go }: Ctx) {
  const [q, setQ] = useState(''); const [scope, setScope] = useState('open');
  const { data: ts, reload } = useLoad<any[]>(`/api/tenders?scope=${scope}&q=${encodeURIComponent(q)}`); const L = useLists();
  const [sel, setSel] = useState<string | null>(pick('bid') || null); useEffect(() => { keep('bid', ''); }, []);
  const { data: t, reload: r1 } = useLoad<any>(sel ? '/api/tenders/' + sel : null);
  const [tab, setTab] = useState('T4'); const [f, setF] = useState<any>(null); const [x, setX] = useState<any>({});
  const { msg, setMsg, run } = useRun(toast, () => { reload(); r1(); });
  useEffect(() => { setX({}); setMsg(''); setF(null); }, [sel]);
  const NEXT: Record<string, [string, string][]> = { new: [['evaluating', 'Evaluate'], ['preparing', 'Go: Prepare Bid'], ['no_go', 'No-Go']], evaluating: [['preparing', 'Go: Prepare Bid'], ['no_go', 'No-Go']], no_go: [['evaluating', 'Look Again']],
    preparing: [['submitted', 'Mark Submitted'], ['no_go', 'Drop']], submitted: [['tech_open', 'Technical Opened']], tech_open: [['fin_open', 'Financial Opened']], cancelled: [['evaluating', 'Look Again']] };
  const exp = () => ts && csv('Bids', [['Number', 'Bid No.', 'Title', 'Buyer', 'Due', 'Stage', 'Our Price', 'Rank', 'EMD'], ...ts.map(b => [b.number, b.ref_no ?? '', b.title, b.buyer_org ?? '', dt(b.due_at), ST[b.status]?.[0], b.quoted ?? '', b.our_rank ?? '', b.emd_status ?? ''])]);
  return <>
    <Head title="Bids" text="Each tender you are bidding for: stage, key dates and corrigenda, go/no-go, document checklist from the library, eligibility, price build-up, results and reverse auction."><button className="btn" onClick={exp} disabled={!ts}>Export</button></Head>
    <div className="tabs">{[['open', 'Open'], ['due7', 'Due in 7 Days'], ['all', 'All']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{n}</button>)}</div>
    <div className="fg"><label className="fld"><span>Search</span><input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Title, buyer, bid number" /></label></div>
    <div className={'ent' + (sel && t ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Bids</h2><div className="tw"><table className="rp"><thead><tr><th>Tender</th><th>Buyer</th><th>Due</th><th>Stage</th><th>EMD</th><th className="num">Left</th></tr></thead>
      <tbody>{ts?.length ? ts.map(b => <tr key={b.id} {...row(() => setSel(b.id))}><td className="mono">{b.number}<small>{b.title}</small></td><td>{b.buyer_org}</td><td className={b.days_left != null && b.days_left < 3 && ['new', 'evaluating', 'preparing'].includes(b.status) ? 'neg-t' : ''}>{dt(b.due_at)}</td>
        <td><Pill s={b.status} />{b.our_rank ? <small>L{b.our_rank}</small> : null}</td><td>{b.emd_status ? <Pill s={b.emd_status} /> : b.emd_amount ? rs(b.emd_amount) : ''}</td><td className="num">{b.checks_left || ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ts ? 'No bids here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && t && <div className="col view"><div className="cd"><h2 data-sn="2">{t.number} · {t.title}</h2>
        <p className="note"><Pill s={t.status} /> {SRC[t.source]}{t.ref_no ? ` · ${t.ref_no}` : ''} · {t.buyer_org ?? ''}{t.value_est ? ` · est. ${rs(t.value_est)}` : ''} · due {dt(t.due_at)}{t.days_left != null && t.days_left >= 0 ? ` (${t.days_left} days)` : ''}{t.owner ? ` · ${t.owner}` : ''}
          {t.url ? <> · <a href={t.url} target="_blank" rel="noreferrer">Open on portal</a></> : null}</p>
        <div className="tabs">{[['T4', 'Details and Dates'], ['T5', 'Go / No-Go'], ['T6', 'Checklist and Eligibility'], ['T7', 'Price'], ['T8', 'Results']].map(([k, n], i) => <button key={k} data-sn={'T' + (i + 4)} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
        {tab === 'T4' && (f ? <><TenderForm f={f} setF={setF} L={L} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/tenders/' + t.id, f).then(() => setF(null)), 'Tender saved')}>Save</button></div></> : <>
          <div className="tw"><table className="rp"><tbody>
            <tr><td>EMD</td><td>{rs(t.emd_amount)} · <b>{t.emd_rule.reason}</b>{t.securities.filter((s: any) => s.kind === 'emd').map((s: any) => <span key={s.id}> <Pill s={s.status} /></span>)}</td></tr>
            <tr><td>Performance Security</td><td>{t.pbg_pct ? t.pbg_pct + '% of the order' : '—'}</td></tr><tr><td>Bid Type</td><td>{t.bid_type.replace('_', ' ')}{t.mse_pref ? ' · MSE preference' : ''}{t.mii_applies ? ' · Make in India' : ''}{t.startup_relax ? ' · startup relaxation' : ''}</td></tr>
            <tr><td>Pre-bid · Queries · Opening</td><td>{dt(t.prebid_at) || '—'} · {ddmmyyyy(t.query_by) || '—'} · {dt(t.opening_at) || '—'}</td></tr>
            {t.description && <tr><td>Items</td><td>{t.description}</td></tr>}</tbody></table></div>
          <h3 className="sub">Corrigenda</h3><div className="tw"><table className="rp"><tbody>{t.corrigenda.map((k: any) => <tr key={k.id}><td>{ddmmyyyy(k.on_date)}</td><td>{k.what}</td><td>{k.new_due ? `Due ${dt(k.old_due)} → ${dt(k.new_due)}` : ''}</td></tr>)}
            <tr><td colSpan={2}><input className="in" placeholder="What the corrigendum changes" value={x.what ?? ''} onChange={e => setX({ ...x, what: e.target.value })} /></td><td><input className="in" placeholder="New due (2026-12-20T15:00)" value={x.new_due ?? ''} onChange={e => setX({ ...x, new_due: e.target.value })} />
              <button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/corrigenda`, { what: x.what, new_due: x.new_due }).then(() => setX({})), 'Corrigendum noted')}>Add</button></td></tr></tbody></table></div>
          <h3 className="sub">Tasks</h3><div className="tw"><table className="rp"><tbody>{t.tasks.map((k: any) => <tr key={k.id}><td><input type="checkbox" checked={k.done} onChange={e => run(() => send('PUT', '/api/tenders/tasks/' + k.id, { done: e.target.checked }), e.target.checked ? 'Done' : 'Opened again')} /></td><td>{k.title}</td><td>{k.assignee ?? ''}</td><td>{ddmmyyyy(k.due_on)}</td></tr>)}
            <tr><td></td><td><input className="in" placeholder="Task" value={x.task ?? ''} onChange={e => setX({ ...x, task: e.target.value })} /></td><td><select className="in" value={x.assignee_id ?? ''} onChange={e => setX({ ...x, assignee_id: e.target.value })}><option value="">—</option>{(L?.users ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></td>
              <td><DI value={x.task_due ?? ''} onChange={(v: string) => setX({ ...x, task_due: v })} /><button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/tasks`, { title: x.task, assignee_id: x.assignee_id, due_on: x.task_due }).then(() => setX({})), 'Task added')}>Add</button></td></tr></tbody></table></div>
          <Err msg={msg} />
          <div className="foot">{(NEXT[t.status] ?? []).map(([to, n]) => <button key={to} className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/stage`, { to }), n)}>{n}</button>)}
            {['submitted', 'tech_open', 'fin_open', 'ra'].includes(t.status) && <><button className="btn" onClick={() => go('GTO1')}>Won: Record Order</button><button className="btn" onClick={() => setTab('T8')}>Lost</button></>}
            {['preparing', 'new', 'evaluating'].includes(t.status) && t.emd_amount > 0 && !t.securities.some((s: any) => s.kind === 'emd') && <button className="btn" onClick={() => { keep('emd_tender', t.id); go('GTE1'); }}>Record EMD</button>}
            <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={() => setF({ ...blankTender(), ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v ?? ''])) })}>Edit</button></div></>)}
        {tab === 'T5' && <GoNoGo t={t} run={run} msg={msg} />}
        {tab === 'T6' && <Checklist t={t} L={L} run={run} msg={msg} />}
        {tab === 'T7' && <Price t={t} run={run} msg={msg} />}
        {tab === 'T8' && <Results t={t} L={L} run={run} msg={msg} />}
      </div></div>}</div>
  </>;
}
function GoNoGo({ t, run, msg }: any) {
  const [m, setM] = useState<any[]>(t.go_marks?.length ? t.go_marks : t.go.criteria.map((c: any) => ({ ...c, mark: 3 }))); const [note, setNote] = useState(t.go_note ?? '');
  const w = m.reduce((a, x) => a + Number(x.weight || 0), 0); const pct = w ? Math.round(m.reduce((a, x) => a + Number(x.weight || 0) * Number(x.mark || 0), 0) / (w * 5) * 100) : 0;
  return <><div className="tw"><table className="rp"><thead><tr><th>Criterion</th><th className="num">Weight (0-5)</th><th className="num">Mark (0-5)</th></tr></thead><tbody>
    {m.map((x, i) => <tr key={i}><td><input className="in" value={x.name} onChange={e => setM(m.map((y, j) => j === i ? { ...y, name: e.target.value } : y))} /></td><td className="num"><input className="in num" value={x.weight} onChange={e => setM(m.map((y, j) => j === i ? { ...y, weight: e.target.value } : y))} /></td>
      <td className="num"><input className="in num" value={x.mark} onChange={e => setM(m.map((y, j) => j === i ? { ...y, mark: e.target.value } : y))} /></td></tr>)}
    <tr><td><b>Score</b></td><td></td><td className="num"><b className={pct >= 60 ? '' : 'neg-t'}>{pct}% · {pct >= 60 ? 'Go' : 'No-Go'}</b></td></tr></tbody></table></div>
    <In label="Note" v={note} set={setNote} wide /><Err msg={msg} />
    <div className="foot"><span className="r"></span><button className="btn p" onClick={() => run(() => send('PUT', `/api/tenders/${t.id}/go`, { marks: m, note }), (r: any) => `Score ${r.pct}%: ${r.go ? 'go' : 'no-go'}`)}>Save Score</button></div></>;
}
function Checklist({ t, L, run, msg }: any) {
  const [ls, setLs] = useState<any[]>(t.checklist); useEffect(() => setLs(t.checklist), [t]);
  const set = (i: number, k: string, v: any) => setLs(ls.map((x, j) => j === i ? { ...x, [k]: v } : x));
  return <><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>From the Library</th><th>Needed</th><th>Ready</th><th></th></tr></thead><tbody>
    {ls.map((k, i) => <tr key={i}><td><input className="in" value={k.title} onChange={e => set(i, 'title', e.target.value)} /></td>
      <td><select className="in" value={k.doc_id ?? ''} onChange={e => set(i, 'doc_id', e.target.value)}><option value="">—</option>{(L?.docs ?? []).map((d: any) => <option key={d.id} value={d.id}>{d.title}{d.valid_to ? ` (to ${ddmmyyyy(d.valid_to)})` : ''}</option>)}</select></td>
      <td><input type="checkbox" checked={k.required} onChange={e => set(i, 'required', e.target.checked)} /></td><td><input type="checkbox" checked={k.done} onChange={e => set(i, 'done', e.target.checked)} /></td>
      <td><button className="btn" onClick={() => setLs(ls.filter((_, j) => j !== i))}>Remove</button></td></tr>)}
    <tr><td colSpan={5}><button className="btn" onClick={() => setLs([...ls, { title: '', required: true, done: false }])}>Add Line</button>{!t.checklist.length && <button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/checklist/standard`), (r: any) => `${r.lines} standard lines added from the library`)}>Standard List from Library</button>}</td></tr></tbody></table></div>
    <h3 className="sub">Eligibility {t.eligibility.ok ? <span className="pill ok">All Met</span> : <span className="pill bad">Gaps</span>}</h3>
    <div className="tw"><table className="rp"><tbody>{t.eligibility.checks.map((c: any, i: number) => <tr key={i}><td>{c.check}</td><td><span className={'pill ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? 'OK' : 'Gap'}</span></td><td>{c.note}</td></tr>)}
      {!t.eligibility.checks.length && <tr><td className="empty">No eligibility conditions entered on this tender.</td></tr>}</tbody></table></div><Err msg={msg} />
    <div className="foot"><span className="r"></span><button className="btn p" onClick={() => run(() => send('PUT', `/api/tenders/${t.id}/checklist`, { lines: ls }), 'Checklist saved')}>Save Checklist</button></div></>;
}
function Price({ t, run, msg }: any) {
  const p0 = t.price?.lines ? t.price : { lines: [{ text: '', qty: '', unit_cost: '' }], margin_pct: '', freight: '', other: '', gst_rate: 18 };
  const [p, setP] = useState<any>(p0); const [quoted, setQuoted] = useState<any>(t.quoted ?? '');
  const cost = p.lines.reduce((a: number, l: any) => a + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0) + (Number(p.freight) || 0) + (Number(p.other) || 0);
  const basic = cost * (1 + (Number(p.margin_pct) || 0) / 100); const qv = Number(quoted) || basic;
  const set = (i: number, k: string, v: any) => setP({ ...p, lines: p.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
  return <><div className="tw"><table className="rp"><thead><tr><th>Item / Cost Head</th><th className="num">Qty</th><th className="num">Unit Cost</th><th className="num">Amount</th><th></th></tr></thead><tbody>
    {p.lines.map((l: any, i: number) => <tr key={i}><td><input className="in" value={l.text} onChange={e => set(i, 'text', e.target.value)} /></td><td className="num"><input className="in num" value={l.qty} onChange={e => set(i, 'qty', e.target.value)} /></td>
      <td className="num"><input className="in num" value={l.unit_cost} onChange={e => set(i, 'unit_cost', e.target.value)} /></td><td className="num">{rs((Number(l.qty) || 0) * (Number(l.unit_cost) || 0))}</td><td><button className="btn" onClick={() => setP({ ...p, lines: p.lines.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}
    <tr><td colSpan={5}><button className="btn" onClick={() => setP({ ...p, lines: [...p.lines, { text: '', qty: '', unit_cost: '' }] })}>Add Line</button></td></tr></tbody></table></div>
    <div className="fg"><In label="Freight (₹)" v={p.freight} set={(v: string) => setP({ ...p, freight: v })} /><In label="Other Costs (₹)" v={p.other} set={(v: string) => setP({ ...p, other: v })} /><In label="Margin %" v={p.margin_pct} set={(v: string) => setP({ ...p, margin_pct: v })} />
      <label className="fld"><span>GST Rate</span><select className="in" value={p.gst_rate} onChange={e => setP({ ...p, gst_rate: Number(e.target.value) })}>{[0, 5, 12, 18, 28, 40].map(r => <option key={r} value={r}>{r}%</option>)}</select></label>
      <In label="Our Quoted Price before GST (blank = cost + margin)" v={quoted} set={setQuoted} /></div>
    <div className="tw"><table className="rp"><tbody><tr><td>Cost (break-even)</td><td className="num">{rs(Math.round(cost * 100) / 100)}</td></tr><tr><td>Cost + margin</td><td className="num">{rs(Math.round(basic * 100) / 100)}</td></tr>
      <tr><td><b>Quoted</b> (margin {cost ? Math.round((qv - cost) / cost * 1000) / 10 : 0}%)</td><td className="num"><b>{rs(Math.round(qv * 100) / 100)}</b></td></tr><tr><td>With GST</td><td className="num">{rs(Math.round(qv * (1 + p.gst_rate / 100) * 100) / 100)}</td></tr>
      {t.l1_value ? <tr><td>L1 in the result</td><td className="num">{rs(t.l1_value)}</td></tr> : null}</tbody></table></div><Err msg={msg} />
    <div className="foot"><span className="r"></span><button className="btn p" onClick={() => run(() => send('PUT', `/api/tenders/${t.id}/price`, { ...p, quoted }), (r: any) => `Price saved: ${rs(r.quoted)} (${r.quoted_margin}% margin)`)}>Save Price</button></div></>;
}
function Results({ t, L, run, msg }: any) {
  const [bs, setBs] = useState<any[]>(t.bidders.length ? t.bidders : [{ is_us: true, name: 'Us', quoted: t.quoted ?? '', tech_ok: true }]); useEffect(() => { if (t.bidders.length) setBs(t.bidders); }, [t]);
  const [ra, setRa] = useState<any>({}); const [out, setOut] = useState<any>({ loss_reason: 'price' });
  const set = (i: number, k: string, v: any) => setBs(bs.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const can = ['submitted', 'tech_open', 'fin_open', 'ra'].includes(t.status);
  return <>
    <div className="tw"><table className="rp"><thead><tr><th>Bidder</th><th className="num">Quoted (before GST)</th><th>Technically OK</th><th>MSE</th><th className="num">Rank</th><th></th></tr></thead><tbody>
      {bs.map((b, i) => <tr key={i}><td>{b.is_us ? <b>Us</b> : <><input className="in" list="gt-comp" value={b.name ?? ''} onChange={e => set(i, 'name', e.target.value)} /></>}</td>
        <td className="num"><input className="in num" value={b.quoted ?? ''} onChange={e => set(i, 'quoted', e.target.value)} /></td><td><input type="checkbox" checked={b.tech_ok !== false} onChange={e => set(i, 'tech_ok', e.target.checked)} /></td>
        <td>{b.is_us ? (t.profile.mse ? 'Yes' : 'No') : <input type="checkbox" checked={!!b.mse} onChange={e => set(i, 'mse', e.target.checked)} />}</td><td className="num">{b.rank ? 'L' + b.rank : ''}</td>
        <td>{!b.is_us && <button className="btn" onClick={() => setBs(bs.filter((_, j) => j !== i))}>Remove</button>}</td></tr>)}
      <tr><td colSpan={6}><button className="btn" onClick={() => setBs([...bs, { name: '', quoted: '', tech_ok: true }])}>Add Bidder</button></td></tr></tbody></table></div>
    <datalist id="gt-comp">{(L?.competitors ?? []).map((k: any) => <option key={k.id} value={k.name} />)}</datalist>
    {t.preference && <p className="note">{t.preference.mse && <>MSE preference: <Pill s={t.preference.mse.status} /> {t.preference.mse.note}. </>}{t.preference.mii && <>Make in India: <Pill s={t.preference.mii.status} /> {t.preference.mii.note}.</>}</p>}
    <div className="foot"><span className="r"></span><button className="btn p" disabled={!can && !['won', 'lost'].includes(t.status)} onClick={() => run(() => send('PUT', `/api/tenders/${t.id}/results`, { bidders: bs }), (r: any) => r.our_rank ? `We are L${r.our_rank}` : 'Results saved')}>Save Results</button></div>
    {(t.bid_type === 'ra' || t.ra.length > 0) && <><h3 className="sub">Reverse Auction Rounds</h3><div className="tw"><table className="rp"><thead><tr><th>Round</th><th className="num">Our Price</th><th className="num">L1 Price</th><th className="num">Our Rank</th></tr></thead><tbody>
      {t.ra.map((r: any) => <tr key={r.round}><td>{r.round}</td><td className="num">{rs(r.our_price)}</td><td className="num">{rs(r.l1_price)}</td><td className="num">{r.our_rank ? 'L' + r.our_rank : ''}</td></tr>)}
      {can && <tr><td>Next</td><td className="num"><input className="in num" value={ra.our_price ?? ''} onChange={e => setRa({ ...ra, our_price: e.target.value })} /></td><td className="num"><input className="in num" value={ra.l1_price ?? ''} onChange={e => setRa({ ...ra, l1_price: e.target.value })} /></td>
        <td className="num"><input className="in num" value={ra.our_rank ?? ''} onChange={e => setRa({ ...ra, our_rank: e.target.value })} /><button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/ra`, ra).then(() => setRa({})), (r: any) => `Round ${r.round} saved`)}>Add Round</button></td></tr>}</tbody></table></div></>}
    {can && <><h3 className="sub">Result</h3><div className="fg"><label className="fld"><span>Reason if Lost</span><select className="in" value={out.loss_reason} onChange={e => setOut({ ...out, loss_reason: e.target.value })}>{Object.entries(LOSS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <In label="Note" v={out.note} set={(v: string) => setOut({ ...out, note: v })} /></div>
      <div className="foot"><button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/outcome`, { status: 'lost', ...out }), 'Marked lost: get the EMD back in GTE1')}>Mark Lost</button><button className="btn" onClick={() => run(() => send('POST', `/api/tenders/${t.id}/outcome`, { status: 'won', note: out.note }), 'Marked won: record the order in GTO1')}>Mark Won</button></div></>}
    {t.status === 'lost' && <p className="note">Lost: {LOSS[t.loss_reason] ?? ''}{t.result_note ? ` · ${t.result_note}` : ''}</p>}<Err msg={msg} /></>;
}

// ---------- GTK1 ----------
function GtCompetitors({ toast }: Ctx) {
  const { data: ks, reload } = useLoad<any[]>('/api/tenders/competitors'); const [f, setF] = useState<any>(null); const { msg, run } = useRun(toast, reload);
  const exp = () => ks && csv('Competitors', [['Name', 'GSTIN', 'MSE', 'Bids Met', 'Times L1', 'Average vs Our Price %'], ...ks.map(k => [k.name, k.gstin ?? '', k.mse ? 'Yes' : 'No', k.bids, k.l1, k.vs_us_pct ?? ''])]);
  return <>
    <Head title="Results and Competitors" text="Everyone who bid against you, from the results you enter on each bid: how often they meet you, how often they are L1 and how far their prices sit from yours."><button className="btn" onClick={exp} disabled={!ks}>Export</button><button className="btn p" onClick={() => setF({ name: '', gstin: '', mse: false, note: '' })}>New Competitor</button></Head>
    <div className={'ent' + (f ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Competitors</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>MSE</th><th className="num">Bids Met</th><th className="num">Times L1</th><th className="num">Price vs Ours</th></tr></thead>
      <tbody>{ks?.length ? ks.map(k => <tr key={k.id} {...row(() => setF({ ...k, gstin: k.gstin ?? '', note: k.note ?? '' }))}><td>{k.name}<small>{k.gstin ?? ''}</small></td><td>{k.mse ? 'Yes' : ''}</td><td className="num">{k.bids}</td><td className="num">{k.l1}</td><td className="num">{k.vs_us_pct == null ? '' : (k.vs_us_pct > 0 ? '+' : '') + k.vs_us_pct + '%'}</td></tr>)
        : <tr><td colSpan={5} className="empty">{ks ? 'No competitors yet: they are added when you enter bid results.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Competitor'}</h2><div className="fg"><In label="Name" v={f.name} set={(v: string) => setF({ ...f, name: v })} autoFocus /><In label="GSTIN" v={f.gstin} set={(v: string) => setF({ ...f, gstin: v })} />
        <label className="chkl"><input type="checkbox" checked={!!f.mse} onChange={e => setF({ ...f, mse: e.target.checked })} /><span>Micro or small enterprise</span></label><In label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} wide /></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => (f.id ? send('PUT', '/api/tenders/competitors/' + f.id, f) : send('POST', '/api/tenders/competitors', f)).then(() => setF(null)), 'Saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- GTE1 / GTP1 ----------
function GtSecurity({ toast, kind }: Ctx & { kind: 'emd' | 'pbg' }) {
  const { data: d, reload } = useLoad<any>('/api/tenders/security?kind=' + kind); const L = useLists();
  const { data: bids } = useLoad<any[]>(kind === 'emd' ? '/api/tenders?scope=open' : null); const { data: orders } = useLoad<any[]>(kind === 'pbg' ? '/api/tenders/orders?status=open' : null);
  const pre = pick('emd_tender'); useEffect(() => { keep('emd_tender', ''); }, []);
  const [f, setF] = useState<any>(pre && kind === 'emd' ? { kind, tender_id: pre, mode: 'online', paid_on: today() } : null); const [cl, setCl] = useState<any>(null);
  const { msg, setMsg, run } = useRun(toast, reload);
  const emd = kind === 'emd'; const rows = d?.rows ?? [];
  const exp = () => csv(emd ? 'EMD register' : 'Performance security', [[emd ? 'Tender' : 'Order', 'Buyer', 'Mode', 'Ref', 'Amount', 'Given On', 'Valid To', 'Status', 'Voucher'], ...rows.map((r: any) => [emd ? r.tender_number : r.order_no, r.buyer ?? '', MODE[r.mode], r.ref_no ?? '', r.amount, ddmmyyyy(r.paid_on), ddmmyyyy(r.valid_to), ST[r.status]?.[0], r.voucher ?? r.bg_number ?? ''])]);
  return <>
    <Head title={emd ? 'EMD and Bid Security' : 'Performance Security'} text={emd ? 'Earnest money for each bid: paid online, by DD, FDR or bank guarantee, or exempt as a Udyam MSE or DPIIT startup. Payments are booked to "EMD and Security Deposits"; refunds and forfeits are booked back; guarantees are kept in Treasury.' : 'Performance bank guarantees (PBG, GeM ePBG) and security deposits for orders won: amount, validity, claim period, release or invocation. Guarantees are kept in Treasury with margin money and commission.'}>
      <button className="btn" onClick={exp} disabled={!d}>Export</button><button className="btn p" onClick={() => { setCl(null); setMsg(''); setF({ kind, mode: emd ? 'online' : 'bg', paid_on: today() }); }}>{emd ? 'Record EMD' : 'Record Performance Security'}</button></Head>
    {d && <section className="kp"><div><small>Held Now</small><b>{rs(d.totals.held)}</b></div><div><small>Count Held</small><b>{d.totals.held_count}</b></div>{emd && <div><small>To Get Back</small><b className={d.totals.refund_due ? 'neg-t' : ''}>{d.totals.refund_due}</b></div>}<div><small>Expiring in 30 Days</small><b>{d.totals.expiring}</b></div></section>}
    <div className={'ent' + (f || cl ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">{emd ? 'EMD Register' : 'Performance Security Register'}</h2><div className="tw"><table className="rp"><thead><tr><th>{emd ? 'Tender' : 'Order'}</th><th>Mode</th><th className="num">Amount</th><th>Valid To</th><th>Status</th><th>Books</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} {...row(() => { setF(null); setMsg(''); setCl({ ...r, action: emd ? (r.refund_due ? 'refund' : 'adjust') : 'release', date: today() }); })}>
        <td className="mono">{emd ? r.tender_number : r.order_no}<small>{r.buyer ?? ''}{r.tender_ref ? ` · ${r.tender_ref}` : ''}</small></td><td>{MODE[r.mode]}{r.ref_no ? <small>{r.ref_no}</small> : null}</td><td className="num">{rs(r.amount)}</td>
        <td className={r.days_left != null && r.days_left < 30 ? 'neg-t' : ''}>{ddmmyyyy(r.valid_to)}</td><td><Pill s={r.status} />{r.refund_due ? <span className="pill bad">Get Back</span> : null}{r.exempt_reason ? <small>{r.exempt_reason}</small> : null}</td>
        <td className="mono">{r.voucher ?? (r.bg_number ? 'BG in Treasury' : '')}{r.close_voucher ? <small>{r.close_voucher}</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{d ? 'Nothing recorded yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{emd ? 'Record EMD' : 'Record Performance Security'}</h2><div className="fg">
        {emd ? <label className="fld wide"><span>Tender</span><select className="in" autoFocus value={f.tender_id ?? ''} onChange={e => setF({ ...f, tender_id: e.target.value })}><option value="">Choose</option>{(bids ?? []).map(b => <option key={b.id} value={b.id}>{b.number} · {b.title.slice(0, 60)} · EMD {rs(b.emd_amount)}</option>)}</select></label>
          : <label className="fld wide"><span>Order</span><select className="in" autoFocus value={f.order_id ?? ''} onChange={e => setF({ ...f, order_id: e.target.value })}><option value="">Choose</option>{(orders ?? []).map(o => <option key={o.id} value={o.id}>{o.order_no} · {o.buyer_org} · {o.pbg_pct}% of {rs(o.value)}</option>)}</select></label>}
        <label className="fld"><span>How Given</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{Object.entries(MODE).filter(([k]) => emd ? k !== 'epbg' : !['exempt', 'declaration'].includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {!['exempt', 'declaration'].includes(f.mode) && <>
          <In label="Amount (blank = as on the tender / order)" v={f.amount} set={(v: string) => setF({ ...f, amount: v })} />
          <label className="fld"><span>Bank Account</span><select className="in" value={f.bank_ledger_id ?? ''} onChange={e => setF({ ...f, bank_ledger_id: e.target.value })}><option value="">Choose</option>{(L?.banks ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <In label={['bg', 'epbg'].includes(f.mode) ? 'Guarantee No.' : 'UTR / DD / FDR No.'} v={f.ref_no} set={(v: string) => setF({ ...f, ref_no: v })} />
          <label className="fld"><span>Given On</span><DI value={f.paid_on ?? ''} onChange={(v: string) => setF({ ...f, paid_on: v })} /></label>
          <label className="fld"><span>Valid To</span><DI value={f.valid_to ?? ''} onChange={(v: string) => setF({ ...f, valid_to: v })} /></label>
          {['bg', 'epbg'].includes(f.mode) && <><label className="fld"><span>Claim Period Until</span><DI value={f.claim_until ?? ''} onChange={(v: string) => setF({ ...f, claim_until: v })} /></label>
            <In label="Bank Margin %" v={f.margin_pct} set={(v: string) => setF({ ...f, margin_pct: v })} /><In label="Bank Commission (₹)" v={f.commission} set={(v: string) => setF({ ...f, commission: v })} /></>}</>}
        <In label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} wide /></div>
        <p className="note">{f.mode === 'exempt' ? 'Checked against your tender profile (Udyam micro/small enterprise or DPIIT startup) and whether the tender allows exemption.' : ['bg', 'epbg'].includes(f.mode) ? 'The guarantee is made in Treasury (LCs and Guarantees) when Treasury is on: margin money and commission are booked there.' : f.mode === 'declaration' ? 'A bid security declaration: nothing is paid; the bidder may be suspended if it withdraws.' : 'A payment voucher is made: EMD and Security Deposits Dr, bank Cr.'}</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/tenders/security', f).then(r => { setF(null); return r; }), (r: any) => r.status === 'exempt' ? 'Exemption recorded' : `Recorded${r.voucher ? ': voucher ' + r.voucher : r.bg ? ': guarantee added in Treasury' : ''}`)}>Save</button></div></div></div>}
      {cl && <div className="col view"><div className="cd"><h2 data-sn="3">{emd ? cl.tender_number : cl.order_no} · {MODE[cl.mode]} {rs(cl.amount)}</h2>
        <p className="note"><Pill s={cl.status} /> given {ddmmyyyy(cl.paid_on)}{cl.valid_to ? ` · valid to ${ddmmyyyy(cl.valid_to)}` : ''}{cl.bank ? ` · ${cl.bank}` : ''}{cl.voucher ? ` · voucher ${cl.voucher}` : ''}{cl.bg_number ? ` · Treasury guarantee ${cl.bg_number} (${cl.bg_status})` : ''}</p>
        {cl.status === 'held' ? <><div className="fg"><label className="fld"><span>What Happened</span><select className="in" autoFocus value={cl.action} onChange={e => setCl({ ...cl, action: e.target.value })}>
          {(emd ? [['refund', 'Refunded to us'], ['adjust', 'Adjusted into performance security (won)'], ['forfeit', 'Forfeited by the buyer']] : [['release', 'Released after the warranty'], ['invoke', 'Invoked by the buyer']]).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Date</span><DI value={cl.date} onChange={(v: string) => setCl({ ...cl, date: v })} /></label>
          {['forfeit', 'invoke'].includes(cl.action) && <In label="Amount Kept (blank = all)" v={cl.amount_kept} set={(v: string) => setCl({ ...cl, amount_kept: v })} />}</div><Err msg={msg} />
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCl(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', `/api/tenders/security/${cl.id}/close`, { action: cl.action, date: cl.date, amount: cl.amount_kept }).then(r => { setCl(null); return r; }), (r: any) => `Done${r.voucher ? ': voucher ' + r.voucher : ''}`)}>Save</button></div></>
          : <div className="foot"><span className="r"></span><button className="btn p" onClick={() => setCl(null)}>Close</button></div>}</div></div>}</div>
  </>;
}

// ---------- GTO1 ----------
const blankOrder = () => ({ tender_id: '', kind: 'gem', order_no: '', order_date: today(), buyer_org: '', buyer_ledger_id: '', deliver_by: '', pbg_pct: '', note: '', lines: [{ item_id: '', description: '', qty: '', rate: '', gst_rate: 18 }], consignees: [{ name: '', state: '', deliver_by: '', value: '' }] });
function GtOrders({ toast, go }: Ctx) {
  const [st, setSt] = useState('open'); const { data: os, reload } = useLoad<any[]>('/api/tenders/orders' + (st ? '?status=' + st : '')); const L = useLists();
  const { data: won } = useLoad<any[]>('/api/tenders?scope=all'); const [sel, setSel] = useState<string | null>(null); const { data: o, reload: r1 } = useLoad<any>(sel ? '/api/tenders/orders/' + sel : null);
  const { data: invs } = useLoad<any[]>(sel ? `/api/tenders/orders/${sel}/invoices` : null);
  const [f, setF] = useState<any>(null); const [dv, setDv] = useState<any>(null); const { msg, setMsg, run } = useRun(toast, () => { reload(); r1(); });
  const setL = (k: 'lines' | 'consignees', i: number, key: string, v: any) => setF({ ...f, [k]: f[k].map((x: any, j: number) => j === i ? { ...x, [key]: v } : x) });
  const exp = () => os && csv('Government orders', [['Order', 'Kind', 'Date', 'Buyer', 'Value', 'Deliver By', 'Invoiced', 'Paid', 'CRAC Pending', 'PBG', 'Sales Order', 'Status'], ...os.map(x => [x.order_no, OKIND[x.kind], ddmmyyyy(x.order_date), x.buyer_org, x.value, ddmmyyyy(x.deliver_by), x.invoiced, x.paid, x.crac_pending, x.pbg_status ?? '', x.sales_order ?? '', x.status])]);
  return <>
    <Head title="GeM Orders and Contracts" text="Orders won: GeM contracts, letters of award, work orders and rate contracts with their consignees and delivery dates. Make the sales order in one step, add each consignee invoice and follow it to CRAC and payment.">
      <button className="btn" onClick={exp} disabled={!os}>Export</button><button className="btn p" onClick={() => { setSel(null); setMsg(''); setF(blankOrder()); }}>New Order</button></Head>
    <div className="tabs">{[['open', 'Open'], ['delivered', 'Delivered'], ['closed', 'Closed'], ['', 'All']].map(([k, n], i) => <button key={n} data-sn={'T' + (i + 1)} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{n}</button>)}</div>
    <div className={'ent' + (f || (sel && o) ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Orders</h2><div className="tw"><table className="rp"><thead><tr><th>Order</th><th>Buyer</th><th className="num">Value</th><th>Deliver By</th><th className="num">Paid</th><th>Status</th></tr></thead>
      <tbody>{os?.length ? os.map(x => <tr key={x.id} {...row(() => { setF(null); setDv(null); setMsg(''); setSel(x.id); })}><td className="mono">{x.order_no}<small>{OKIND[x.kind]}{x.tender_number ? ` · ${x.tender_number}` : ''}</small></td><td>{x.buyer_org}<small>{x.consignees} consignee{x.consignees === 1 ? '' : 's'}</small></td>
        <td className="num">{rs(x.value)}</td><td className={x.late ? 'neg-t' : ''}>{ddmmyyyy(x.deliver_by)}</td><td className="num">{rs(x.paid)}<small>of {rs(x.invoiced)} invoiced</small></td><td><Pill s={x.status} />{x.crac_pending ? <small>{x.crac_pending} CRAC pending</small> : null}</td></tr>)
        : <tr><td colSpan={6} className="empty">{os ? 'No orders here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Order</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(OKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <In label="Contract / Order No." v={f.order_no} set={(v: string) => setF({ ...f, order_no: v })} placeholder="GEMC-5116877..." />
        <label className="fld"><span>From Tender</span><select className="in" value={f.tender_id} onChange={e => { const t = (won ?? []).find(x => x.id === e.target.value); setF({ ...f, tender_id: e.target.value, buyer_org: t?.buyer_org ?? f.buyer_org }); }}><option value="">—</option>{(won ?? []).filter(t => ['submitted', 'tech_open', 'fin_open', 'ra', 'won'].includes(t.status)).map(t => <option key={t.id} value={t.id}>{t.number} · {t.title.slice(0, 50)}</option>)}</select></label>
        <label className="fld"><span>Order Date</span><DI value={f.order_date} onChange={(v: string) => setF({ ...f, order_date: v })} /></label>
        <In label="Buyer" v={f.buyer_org} set={(v: string) => setF({ ...f, buyer_org: v })} />
        <label className="fld"><span>Customer Ledger</span><select className="in" value={f.buyer_ledger_id} onChange={e => setF({ ...f, buyer_ledger_id: e.target.value })}><option value="">—</option>{(L?.customers ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="fld"><span>Deliver By</span><DI value={f.deliver_by} onChange={(v: string) => setF({ ...f, deliver_by: v })} /></label>
        <In label="Performance Security % (blank = from tender)" v={f.pbg_pct} set={(v: string) => setF({ ...f, pbg_pct: v })} /></div>
        <h3 className="sub">Items</h3><div className="tw"><table className="rp"><thead><tr><th>Stock Item</th><th>Description</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST %</th><th></th></tr></thead><tbody>
          {f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" value={l.item_id} onChange={e => { const it = (L?.items ?? []).find((x: any) => x.id === e.target.value); setF({ ...f, lines: f.lines.map((x: any, j: number) => j === i ? { ...x, item_id: e.target.value, description: x.description || it?.name || '', gst_rate: it?.gst_rate ?? x.gst_rate } : x) }); }}><option value="">—</option>{(L?.items ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
            <td><input className="in" value={l.description} onChange={e => setL('lines', i, 'description', e.target.value)} /></td><td className="num"><input className="in num" value={l.qty} onChange={e => setL('lines', i, 'qty', e.target.value)} /></td>
            <td className="num"><input className="in num" value={l.rate} onChange={e => setL('lines', i, 'rate', e.target.value)} /></td><td className="num"><input className="in num" value={l.gst_rate} onChange={e => setL('lines', i, 'gst_rate', e.target.value)} /></td>
            <td><button className="btn" onClick={() => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}
          <tr><td colSpan={6}><button className="btn" onClick={() => setF({ ...f, lines: [...f.lines, { item_id: '', description: '', qty: '', rate: '', gst_rate: 18 }] })}>Add Item</button></td></tr></tbody></table></div>
        <h3 className="sub">Consignees</h3><div className="tw"><table className="rp"><thead><tr><th>Consignee</th><th>State</th><th>Deliver By</th><th className="num">Value</th><th></th></tr></thead><tbody>
          {f.consignees.map((g: any, i: number) => <tr key={i}><td><input className="in" value={g.name} onChange={e => setL('consignees', i, 'name', e.target.value)} /></td>
            <td><select className="in" value={g.state} onChange={e => setL('consignees', i, 'state', e.target.value)}><option value="">—</option>{(L?.states ?? []).map((x: any) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></td>
            <td><DI value={g.deliver_by} onChange={(v: string) => setL('consignees', i, 'deliver_by', v)} /></td><td className="num"><input className="in num" value={g.value} onChange={e => setL('consignees', i, 'value', e.target.value)} /></td>
            <td><button className="btn" onClick={() => setF({ ...f, consignees: f.consignees.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>)}
          <tr><td colSpan={5}><button className="btn" onClick={() => setF({ ...f, consignees: [...f.consignees, { name: '', state: '', deliver_by: '', value: '' }] })}>Add Consignee</button></td></tr></tbody></table></div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/tenders/orders', f).then(r => { setF(null); setSel(r.id); return r; }), (r: any) => `Order saved: ${rs(r.value)}${r.pbg_due ? `, performance security ${rs(r.pbg_due)} due` : ''}`)}>Save</button></div></div></div>}
      {sel && o && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{o.order_no} · {o.buyer_org}</h2>
        <p className="note"><Pill s={o.status} /> {OKIND[o.kind]} of {ddmmyyyy(o.order_date)} · {rs(o.value)} before GST · deliver by {ddmmyyyy(o.deliver_by) || '—'}{o.tender_number ? ` · tender ${o.tender_number}` : ''}{o.sales_order ? ` · sales order ${o.sales_order}` : ''}{o.buyer_ledger ? ` · ${o.buyer_ledger}` : ''}</p>
        <p className="note">Performance security {o.pbg_pct}% = {rs(o.pbg_due)}: {o.pbg.length ? o.pbg.map((p: any) => `${MODE[p.mode]} ${rs(p.amount)} (${ST[p.status]?.[0]})`).join(', ') : <b>not given yet</b>}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST</th></tr></thead><tbody>{o.lines.map((l: any) => <tr key={l.line_no}><td>{l.description}{l.item && l.item !== l.description ? <small>{l.item}</small> : null}</td><td className="num">{l.qty}</td><td className="num">{rs(l.rate)}</td><td className="num">{l.gst_rate}%</td></tr>)}</tbody></table></div>
        <h3 className="sub">Consignee Invoices</h3><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Consignee</th><th className="num">Amount</th><th>Delivered</th><th>Stage</th><th className="num">LD</th></tr></thead><tbody>
          {o.deliveries.map((d: any) => <tr key={d.id} {...row(() => go('GTC1'))}><td className="mono">{d.invoice_no}<small>{ddmmyyyy(d.invoice_date)}</small></td><td>{d.consignee ?? ''}</td><td className="num">{rs(d.amount)}</td><td>{ddmmyyyy(d.delivered_on)}{d.late_days ? <small className="neg-t">{d.late_days} days late</small> : null}</td><td><Pill s={d.stage} /></td><td className="num">{d.ld_suggested ? rs(d.ld_suggested) : ''}</td></tr>)}
          {!o.deliveries.length && <tr><td colSpan={6} className="empty">No invoices yet.</td></tr>}</tbody></table></div>
        {dv && <div className="fg"><label className="fld"><span>Consignee</span><select className="in" autoFocus value={dv.consignee_id ?? ''} onChange={e => setDv({ ...dv, consignee_id: e.target.value })}><option value="">—</option>{o.consignees.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="fld"><span>Sales Invoice</span><select className="in" value={dv.voucher_id ?? ''} onChange={e => setDv({ ...dv, voucher_id: e.target.value })}><option value="">Type it below</option>{(invs ?? []).map(v => <option key={v.id} value={v.id}>{v.number} · {ddmmyyyy(v.date)} · {rs(v.total)}</option>)}</select></label>
          {!dv.voucher_id && <><In label="Invoice No." v={dv.invoice_no} set={(v: string) => setDv({ ...dv, invoice_no: v })} /><label className="fld"><span>Invoice Date</span><DI value={dv.invoice_date ?? ''} onChange={(v: string) => setDv({ ...dv, invoice_date: v })} /></label>
            <In label="Invoice Total with GST" v={dv.amount} set={(v: string) => setDv({ ...dv, amount: v })} /><In label="Taxable Value" v={dv.taxable} set={(v: string) => setDv({ ...dv, taxable: v })} /></>}
          <label className="fld"><span>Delivered On</span><DI value={dv.delivered_on ?? ''} onChange={(v: string) => setDv({ ...dv, delivered_on: v })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{!o.sales_order && <button className="btn" onClick={() => run(() => send('POST', `/api/tenders/orders/${o.id}/sales-order`), (r: any) => `Sales order ${r.number} made`)}>Make Sales Order</button>}
          {!o.pbg.some((p: any) => p.status === 'held') && o.pbg_pct > 0 && <button className="btn" onClick={() => go('GTP1')}>Give Performance Security</button>}
          {o.status === 'open' && <button className="btn" onClick={() => run(() => send('POST', `/api/tenders/orders/${o.id}/status`, { status: 'delivered' }), 'Marked delivered')}>All Delivered</button>}
          {o.status === 'delivered' && <button className="btn" onClick={() => run(() => send('POST', `/api/tenders/orders/${o.id}/status`, { status: 'closed' }), 'Order closed')}>Close Order</button>}
          <span className="r"></span><button className="btn" onClick={() => { setSel(null); setDv(null); }}>Close</button>
          {dv ? <button className="btn p" onClick={() => run(() => send('POST', '/api/tenders/deliveries', { ...dv, order_id: o.id }).then(() => setDv(null)), 'Invoice added')}>Save Invoice</button> : <button className="btn p" onClick={() => setDv({ invoice_date: today() })}>Add Invoice</button>}</div></div></div>}</div>
  </>;
}

// ---------- GTC1 ----------
function GtPayments({ toast }: Ctx) {
  const [st, setSt] = useState('open'); const { data: d, reload } = useLoad<any>('/api/tenders/payments?stage=' + st); const L = useLists();
  const [sel, setSel] = useState<any>(null); const { msg, setMsg, run } = useRun(toast, reload);
  const rows = d?.rows ?? []; const T = d?.totals ?? {};
  const exp = () => csv('CRAC and payments', [['Invoice', 'Date', 'Order', 'Buyer', 'Consignee', 'Amount', 'Delivered', 'CRAC Due', 'CRAC On', 'Payment Due', 'Paid On', 'Received', 'GST TDS', 'IT TDS', 'LD', 'Stage', 'Days Late', 'MSMED Interest'],
    ...rows.map((r: any) => [r.invoice_no, ddmmyyyy(r.invoice_date), r.order_no, r.buyer_org, r.consignee ?? '', r.amount, ddmmyyyy(r.delivered_on), ddmmyyyy(r.crac_due), ddmmyyyy(r.crac_on), ddmmyyyy(r.pay_due), ddmmyyyy(r.paid_on), r.paid_amount ?? '', r.gst_tds, r.it_tds, r.ld, ST[r.stage]?.[0], r.late, r.msmed_interest])]);
  const open = (r: any) => { setMsg(''); setSel({ ...r, x_delivered: r.delivered_on ?? '', x_crac: r.crac_on ?? '', x_crac_no: r.crac_no ?? '', paid_on: today(), gst_tds: r.gst_tds_suggested || '', it_tds: '', ld: r.ld_suggested || '', other_ded: '', paid_amount: '', bank_ledger_id: '', ref_no: '' }); };
  const net = sel ? Math.round((sel.amount - (Number(sel.gst_tds) || 0) - (Number(sel.it_tds) || 0) - (Number(sel.ld) || 0) - (Number(sel.other_ded) || 0)) * 100) / 100 : 0;
  return <>
    <Head title="CRAC and Payments" text="Every consignee invoice on its way to money: delivered, CRAC due within the set days, payment due after CRAC, deductions (GST TDS 2%, income-tax TDS, LD) and the receipt in the books. Micro and small units see the MSMED Act interest they can claim after 45 days."><button className="btn" onClick={exp} disabled={!d}>Export</button></Head>
    {d && <section className="kp">{[['To Deliver', T.to_deliver, 'to_deliver'], ['CRAC Pending', T.crac_pending, 'crac_pending'], ['CRAC Overdue', T.crac_overdue, 'crac_overdue'], ['Payment Pending', T.pay_pending, 'pay_pending'], ['Payment Overdue', T.pay_overdue, 'pay_overdue'], ['MSMED Interest Due', T.msmed_interest, 'open']].map(([l, v, k]: any) =>
      <div key={l} {...row(() => setSt(k))} role="button"><small>{l}</small><b className={String(k).includes('overdue') && v ? 'neg-t' : ''}>{rs(v)}</b></div>)}</section>}
    <div className="tabs">{[['open', 'Open'], ['crac_overdue', 'CRAC Overdue'], ['pay_overdue', 'Payment Overdue'], ['paid', 'Paid'], ['', 'All']].map(([k, n], i) => <button key={n} data-sn={'T' + (i + 1)} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{n}</button>)}</div>
    <div className={'ent' + (sel ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Consignee Invoices</h2><div className="tw"><table className="rp"><thead><tr><th>Invoice</th><th>Buyer</th><th className="num">Amount</th><th>Delivered</th><th>CRAC</th><th>Payment Due</th><th>Stage</th></tr></thead>
      <tbody>{rows.length ? rows.map((r: any) => <tr key={r.id} {...row(() => open(r))}><td className="mono">{r.invoice_no}<small>{r.order_no}</small></td><td>{r.buyer_org}<small>{r.consignee ?? ''}</small></td><td className="num">{rs(r.amount)}</td><td>{ddmmyyyy(r.delivered_on)}</td>
        <td>{r.crac_on ? ddmmyyyy(r.crac_on) : r.crac_due ? <small>due {ddmmyyyy(r.crac_due)}</small> : ''}</td><td>{ddmmyyyy(r.pay_due)}{r.paid_on ? <small>paid {ddmmyyyy(r.paid_on)}</small> : null}</td><td><Pill s={r.stage} />{r.late && r.stage !== 'paid' ? <small className="neg-t">{r.late} days late</small> : null}</td></tr>)
        : <tr><td colSpan={7} className="empty">{d ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">By Buyer (not paid)</h2><div className="tw"><table className="rp"><thead><tr><th>Buyer</th><th className="num">To Deliver</th><th className="num">CRAC Pending</th><th className="num">CRAC Overdue</th><th className="num">Pay Pending</th><th className="num">Pay Overdue</th><th className="num">Total</th></tr></thead>
        <tbody>{(d?.by_buyer ?? []).map((b: any) => <tr key={b.buyer}><td>{b.buyer}</td><td className="num">{rs(b.to_deliver)}</td><td className="num">{rs(b.crac_pending)}</td><td className="num neg-t">{rs(b.crac_overdue)}</td><td className="num">{rs(b.pay_pending)}</td><td className="num neg-t">{rs(b.pay_overdue)}</td><td className="num"><b>{rs(b.total)}</b></td></tr>)}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="3">{sel.invoice_no} · {sel.buyer_org}</h2>
        <p className="note"><Pill s={sel.stage} /> {rs(sel.amount)} · order {sel.order_no}{sel.consignee ? ` · ${sel.consignee}` : ''}{sel.deliver_by ? ` · deliver by ${ddmmyyyy(sel.deliver_by)}` : ''}{sel.late_days ? ` · ${sel.late_days} days late, LD ${rs(sel.ld_suggested)}` : ''}{sel.msmed_interest ? ` · MSMED interest ${rs(sel.msmed_interest)} (${sel.msmed_days} days past 45)` : ''}</p>
        {!sel.paid_on ? <><h3 className="sub">Delivery and CRAC</h3><div className="fg"><label className="fld"><span>Delivered On</span><DI value={sel.x_delivered} onChange={(v: string) => setSel({ ...sel, x_delivered: v })} /></label>
          <label className="fld"><span>CRAC On</span><DI value={sel.x_crac} onChange={(v: string) => setSel({ ...sel, x_crac: v })} /></label><In label="CRAC No." v={sel.x_crac_no} set={(v: string) => setSel({ ...sel, x_crac_no: v })} />
          <label className="chkl"><input type="checkbox" checked={!!sel.auto_crac} onChange={e => setSel({ ...sel, auto_crac: e.target.checked })} /><span>Auto-CRAC by GeM</span></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => run(() => send('PUT', '/api/tenders/deliveries/' + sel.id, { delivered_on: sel.x_delivered || null, crac_on: sel.x_crac || null, crac_no: sel.x_crac_no, auto_crac: !!sel.auto_crac }).then(() => setSel(null)), 'Saved')}>Save Delivery and CRAC</button></div>
          {sel.crac_on && <><h3 className="sub">Payment Received</h3><div className="fg"><label className="fld"><span>Paid On</span><DI value={sel.paid_on} onChange={(v: string) => setSel({ ...sel, paid_on: v })} /></label>
            <label className="fld"><span>Into Bank</span><select className="in" value={sel.bank_ledger_id} onChange={e => setSel({ ...sel, bank_ledger_id: e.target.value })}><option value="">Choose</option>{(L?.banks ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <In label="GST TDS (2% of taxable)" v={sel.gst_tds} set={(v: string) => setSel({ ...sel, gst_tds: v })} /><In label="Income-tax TDS" v={sel.it_tds} set={(v: string) => setSel({ ...sel, it_tds: v })} />
            <In label="Liquidated Damages" v={sel.ld} set={(v: string) => setSel({ ...sel, ld: v })} /><In label="Other Deductions" v={sel.other_ded} set={(v: string) => setSel({ ...sel, other_ded: v })} />
            <In label={`Received (blank = ${rs(net)})`} v={sel.paid_amount} set={(v: string) => setSel({ ...sel, paid_amount: v })} /><In label="PFMS / UTR Ref." v={sel.ref_no} set={(v: string) => setSel({ ...sel, ref_no: v })} /></div></>}</>
          : <p className="note">Received {rs(sel.paid_amount)} on {ddmmyyyy(sel.paid_on)} · GST TDS {rs(sel.gst_tds)} · TDS {rs(sel.it_tds)} · LD {rs(sel.ld)}{sel.receipt ? ` · receipt ${sel.receipt}` : ''}</p>}
        <Err msg={msg} />
        <div className="foot">{sel.paid_on && <button className="btn" onClick={() => run(() => send('DELETE', `/api/tenders/deliveries/${sel.id}/payment`).then(() => setSel(null)), 'Payment undone and receipt cancelled')}>Undo Payment</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {!sel.paid_on && sel.crac_on && <button className="btn p" onClick={() => run(() => send('POST', `/api/tenders/deliveries/${sel.id}/payment`, sel).then(r => { setSel(null); return r; }), (r: any) => `Payment saved${r.voucher ? ': receipt ' + r.voucher : ''}${r.short ? `, ${rs(r.short)} still due` : ''}`)}>Save Payment</button>}</div></div></div>}</div>
  </>;
}

// ---------- GTL1 ----------
function GtLibrary({ toast }: Ctx) {
  const { data: ds, reload } = useLoad<any[]>('/api/tenders/docs'); const [f, setF] = useState<any>(null); const { msg, run } = useRun(toast, reload);
  const exp = () => ds && csv('Bid documents', [['Kind', 'Title', 'Number', 'Issued', 'Valid To', 'Days Left', 'Used In Bids'], ...ds.map(d => [DOCK[d.kind], d.title, d.number ?? '', ddmmyyyy(d.issued_on), ddmmyyyy(d.valid_to), d.days_left ?? '', d.used_in])]);
  const file = async (e: any) => { const x = e.target.files?.[0]; if (x) setF({ ...f, file: await b64(x), file_name: x.name }); };
  return <>
    <Head title="Bid Document Library" text="The papers every bid asks for, kept once with their expiry: GST, PAN, Udyam, startup, ISO, CA turnover certificate, ITRs, experience certificates, OEM authorisations. Bid checklists take them from here; you are told before one expires.">
      <button className="btn" onClick={exp} disabled={!ds}>Export</button><button className="btn p" onClick={() => setF({ kind: 'gst', title: '', number: '', issued_on: '', valid_to: '', note: '' })}>Add Document</button></Head>
    <div className={'ent' + (f ? ' gt' : '')}><div className="col view"><div className="cd"><h2 data-sn="1">Documents</h2><div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Number</th><th>Valid To</th><th className="num">Used In</th><th>File</th></tr></thead>
      <tbody>{ds?.length ? ds.map(d => <tr key={d.id} {...row(() => setF({ ...d, number: d.number ?? '', issued_on: d.issued_on ?? '', valid_to: d.valid_to ?? '', note: d.note ?? '' }))}><td>{d.title}<small>{DOCK[d.kind]}</small></td><td className="mono">{d.number ?? ''}</td>
        <td className={d.days_left != null && d.days_left < 30 ? 'neg-t' : ''}>{ddmmyyyy(d.valid_to) || 'No expiry'}{d.days_left != null && d.days_left < 0 ? <small>Expired</small> : null}</td><td className="num">{d.used_in || ''}</td>
        <td>{d.has_file ? <a href={`/api/tenders/docs/${d.id}/file`} onClick={e => e.stopPropagation()}>{d.file_name}</a> : ''}</td></tr>)
        : <tr><td colSpan={5} className="empty">{ds ? 'No documents yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.title : 'Add Document'}</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value, title: f.title || DOCK[e.target.value] })}>{Object.entries(DOCK).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <In label="Title" v={f.title} set={(v: string) => setF({ ...f, title: v })} /><In label="Number" v={f.number} set={(v: string) => setF({ ...f, number: v })} />
        <label className="fld"><span>Issued On</span><DI value={f.issued_on} onChange={(v: string) => setF({ ...f, issued_on: v })} /></label><label className="fld"><span>Valid To</span><DI value={f.valid_to} onChange={(v: string) => setF({ ...f, valid_to: v })} /></label>
        <label className="fld"><span>File (PDF or picture, up to 5 MB)</span><input className="in" type="file" onChange={file} /></label><In label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} wide /></div><Err msg={msg} />
        <div className="foot">{f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/tenders/docs/' + f.id).then(() => setF(null)), 'Document removed')}>Remove</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => (f.id ? send('PUT', '/api/tenders/docs/' + f.id, f) : send('POST', '/api/tenders/docs', f)).then(() => setF(null)), 'Document saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- GTS1 ----------
function GtSettings({ toast }: Ctx) {
  const { data: s, reload } = useLoad<any>('/api/tenders/settings'); const [f, setF] = useState<any>(null); const { msg, run } = useRun(toast, reload);
  useEffect(() => { if (s) setF({ ...s, profile: { ...s.profile }, turnover: Object.entries(s.profile.turnover ?? {}).map(([y, v]) => ({ y, v })) }); }, [s]);
  if (!f) return <p className="empty">Loading…</p>;
  const p = f.profile; const sp = (k: string) => (v: any) => setF({ ...f, profile: { ...p, [k]: v } });
  const save = () => run(() => send('PUT', '/api/tenders/settings', { ...f, profile: { ...p, turnover: Object.fromEntries(f.turnover.filter((x: any) => x.y).map((x: any) => [x.y, x.v])) } }), 'Tender profile saved');
  return <>
    <Head title="Tender Profile and Settings" text="What every bid needs to know about you: Udyam MSE status for EMD exemption and purchase preference, DPIIT startup, Make in India class, turnover and experience; and the days and rates used for CRAC, payment, LD and interest." />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Tender Profile</h2><div className="fg">
      <In label="Udyam Registration No." v={p.udyam_no} set={sp('udyam_no')} placeholder="UDYAM-MH-12-0012345" autoFocus />
      <label className="fld"><span>Enterprise Size</span><select className="in" value={p.mse ?? 'none'} onChange={e => sp('mse')(e.target.value)}><option value="micro">Micro</option><option value="small">Small</option><option value="medium">Medium</option><option value="none">Not MSME</option></select></label>
      <label className="fld"><span>Owner Category</span><select className="in" value={p.owner_class ?? 'general'} onChange={e => sp('owner_class')(e.target.value)}><option value="general">General</option><option value="sc_st">SC / ST owned</option><option value="women">Women owned</option></select></label>
      <In label="DPIIT Startup No." v={p.startup_no} set={sp('startup_no')} /><label className="fld"><span>Startup Recognised Until</span><DI value={p.startup_to ?? ''} onChange={sp('startup_to')} /></label>
      <label className="fld"><span>Make in India Class</span><select className="in" value={p.mii ?? 'none'} onChange={e => sp('mii')(e.target.value)}><option value="class1">Class-I local supplier (50%+ local content)</option><option value="class2">Class-II local supplier (20-50%)</option><option value="none">Non-local</option></select></label>
      <In label="Local Content %" v={p.local_pct} set={sp('local_pct')} /><In label="GeM Seller ID" v={p.gem_seller_id} set={sp('gem_seller_id')} /><In label="Years of Past Supply" v={p.experience_years} set={sp('experience_years')} />
      <In label="Products and Services We Bid For" v={p.products} set={sp('products')} wide /></div>
      <p className="note">{s.mse_ok ? <span className="pill ok">EMD exempt as MSE</span> : null}{s.startup_ok ? <span className="pill ok">EMD exempt as startup</span> : null}{!s.mse_ok && !s.startup_ok ? 'No EMD exemption on this profile.' : ''} Average turnover of the last three years: {rs(s.avg_turnover)}.</p>
      <h3 className="sub">Turnover by Financial Year</h3><div className="tw"><table className="rp"><tbody>{f.turnover.map((x: any, i: number) => <tr key={i}><td><input className="in" placeholder="2025-26" value={x.y} onChange={e => setF({ ...f, turnover: f.turnover.map((z: any, j: number) => j === i ? { ...z, y: e.target.value } : z) })} /></td>
        <td className="num"><input className="in num" value={x.v} onChange={e => setF({ ...f, turnover: f.turnover.map((z: any, j: number) => j === i ? { ...z, v: e.target.value } : z) })} /></td></tr>)}
        <tr><td colSpan={2}><button className="btn" onClick={() => setF({ ...f, turnover: [...f.turnover, { y: '', v: '' }] })}>Add Year</button></td></tr></tbody></table></div><Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Days and Rates</h2><div className="fg">
        <In label="CRAC Due (Days after Delivery)" v={f.crac_days} set={(v: string) => setF({ ...f, crac_days: v })} /><In label="Payment Due (Days after CRAC)" v={f.pay_days} set={(v: string) => setF({ ...f, pay_days: v })} />
        <In label="LD % per Week of Delay" v={f.ld_pct_week} set={(v: string) => setF({ ...f, ld_pct_week: v })} /><In label="LD Cap % of Value" v={f.ld_cap_pct} set={(v: string) => setF({ ...f, ld_cap_pct: v })} />
        <In label="RBI Bank Rate % (MSMED interest = 3 ×)" v={f.bank_rate} set={(v: string) => setF({ ...f, bank_rate: v })} /><In label="Default Margin % in Price Build-up" v={f.margin_pct} set={(v: string) => setF({ ...f, margin_pct: v })} /></div>
        <p className="note">GeM asks the consignee for CRAC within 10 days of delivery and the buyer to pay within 10 days of CRAC. LD on GeM is usually 0.5% per week up to 10%. Change these if your contracts say otherwise. Keep the RBI bank rate current.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div></div></div>
  </>;
}

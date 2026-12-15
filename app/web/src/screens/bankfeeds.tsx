// BFU-01..08 Bank feeds and UPI (Accounting › Bank Feeds and UPI): BFD1 dashboard, BFC1 bank connections, BFS1 feed imports,
// BFL1 feed lines, BFR1 bank rules, BFU1 UPI collections, BFV1 UPI IDs and QR, BFG1 gateway settlements, BFA1 Account
// Aggregator consents. One screen key 'bankfeeds'; each menu code is a tab. Rows open with Enter as well as a click.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { BFD1: 'Bank Feeds Dashboard', BFC1: 'Bank Connections', BFS1: 'Feed Imports', BFL1: 'Feed Lines', BFR1: 'Bank Rules', BFU1: 'UPI Collections', BFV1: 'UPI IDs and QR', BFG1: 'Gateway Settlements', BFA1: 'Account Aggregator Consents' };
const HOW: Record<string, [string, string]> = { rule: ['By Rule', 'ok'], upi: ['UPI Fitted', 'ok'], matched: ['Matched', 'ok'], settlement: ['Settlement', 'ok'], manual: ['Posted', 'ok'], open: ['Not in Books', 'warn'] };
const CST: Record<string, [string, string]> = { pending: ['Waiting for Approval', 'info'], active: ['Active', 'ok'], paused: ['Paused', 'mute'], revoked: ['Revoked', 'bad'], expired: ['Expired', 'bad'], rejected: ['Rejected', 'bad'], open: ['Not Posted', 'warn'], posted: ['Posted', 'ok'] };
const Pill = ({ s, m = CST }: { s: string; m?: Record<string, [string, string]> }) => { const [n, k] = m[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '—' : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const row = (fn: () => void, on = false) => ({ className: on ? 'on click' : 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const readText = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsText(f); });
const In = ({ label, v, set, wide, ...p }: any) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p} /></label>;
const Dt = ({ label, v, set }: any) => <label className="fld"><span>{label}</span><DateInput className="in" value={v || ''} onChange={e => set(e.target.value)} /></label>;
const Sel = ({ label, v, set, opts, none, ...p }: any) => <label className="fld"><span>{label}</span><select className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p}>{none !== undefined && <option value="">{none}</option>}
  {opts.map((o: any) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
const useMeta = () => useLoad<any>('/api/bfu/meta').data;

export function BankFeedScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'BFD1';
  return <div><div className="path">Accounting › Bank Feeds and UPI › <b>{TITLES[t]}</b></div>
    {t === 'BFD1' && <Dash {...c} />}{t === 'BFC1' && <Connections {...c} />}{t === 'BFS1' && <Imports {...c} />}{t === 'BFL1' && <Lines {...c} />}{t === 'BFR1' && <Rules {...c} />}
    {t === 'BFU1' && <Upi {...c} />}{t === 'BFV1' && <Vpas {...c} />}{t === 'BFG1' && <Settlements {...c} />}{t === 'BFA1' && <Consents {...c} />}</div>;
}

// ---------- BFD1 ----------
function Dash({ go }: Ctx) {
  const { data: d, err } = useLoad<any>('/api/bfu/dashboard');
  if (err) return <p className="empty">{err}</p>; if (!d) return <p className="empty">Loading…</p>;
  const tiles: [string, any, string, string?][] = [['Bank Balance (feeds)', rs(d.cash), 'BFC1'], ['Balance in Books', rs(d.book_cash), 'BFC1', Math.abs(d.cash - d.book_cash) >= 1 ? 'neg-t' : ''], ['Lines Not in Books', d.open_lines, 'BFL1', d.open_lines ? 'neg-t' : ''],
    ['Done Without Typing (30 days)', d.auto_rate == null ? '—' : d.auto_rate + '%', 'BFL1'], ['UPI This Month', rs(d.upi.amount), 'BFU1'], ['UPI Waiting', d.upi.n - d.upi.done, 'BFU1', d.upi.n - d.upi.done ? 'neg-t' : ''],
    ['Settlements Not Posted', d.settlements.open, 'BFG1'], ['Consents Expiring', d.consents.length, 'BFA1', d.consents.length ? 'neg-t' : '']];
  return <>
    <Head title="Bank Feeds Dashboard" text="Every bank account's balance from its feed against the books, lines still to post, how much went in by itself (matched, rules, UPI, settlements), large debits and feeds that need attention." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => go(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent lic"><div className="col view"><div className="cd"><h2 data-sn="1">Banks</h2><div className="tw"><table className="rp"><thead><tr><th>Bank</th><th className="num">Bank Says</th><th className="num">Books Say</th><th className="num">Difference</th><th className="num">To Post</th><th>Last Feed</th></tr></thead>
      <tbody>{d.banks.length ? d.banks.map((b: any) => <tr key={b.id} {...row(() => go('BFL1'))}><td>{b.bank}<small>{b.method}{b.status === 'paused' ? ' · paused' : ''}{b.low ? ' · below minimum' : ''}</small></td>
        <td className="num">{rs(b.last_balance)}<small>{ddmmyyyy(b.last_balance_on)}</small></td><td className="num">{rs(b.book)}</td><td className={'num' + (b.gap ? ' neg-t' : '')}>{b.gap ? rs(b.gap) : ''}</td>
        <td className="num">{b.open_lines || ''}</td><td>{b.last_sync ? ddmmyyyy(b.last_sync) : 'Never'}{b.stale && <small className="neg-t">not updated for 3 days</small>}{b.last_ok === false && <small className="neg-t">lines missing</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">No bank feeds yet. Connect a bank in Bank Connections.</td></tr>}</tbody></table></div>
        <p className="note cd-pad">Difference = bank balance less book balance on the feed's last date. It is explained by lines not yet posted; once all are posted it should be nil.</p></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Large Debits This Week</h2><div className="tw"><table className="rp"><tbody>{d.big.length ? d.big.map((x: any) => <tr key={x.id}><td>{ddmmyyyy(x.date)}</td><td>{x.bank}<small>{x.description}</small></td><td className="num">{rs(x.amount)}</td></tr>)
        : <tr><td className="empty">None at or above the limits set on the banks.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="3">Statements With Missing Lines</h2><div className="tw"><table className="rp"><tbody>{d.gaps.length ? d.gaps.map((g: any) => <tr key={g.id} {...row(() => go('BFS1'))}><td>{g.bank}<small>{g.file_name}</small></td><td>{(g.breaks[0] && `${ddmmyyyy(g.breaks[0].date)}: expected ${rs(g.breaks[0].expected)}, found ${rs(g.breaks[0].found)}`) || ''}</td></tr>)
          : <tr><td className="empty">Every recent statement carries its balance line to line.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- BFC1 ----------
function Connections({ toast, go }: Ctx) {
  const M = useMeta(); const { data: ks, reload } = useLoad<any[]>('/api/bfu/connections');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [imp, setImp] = useState<any>(null); const [pv, setPv] = useState<any>(null); const [res, setRes] = useState<any>(null);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  const save = () => run(async () => { const r = f.id ? await send('PUT', '/api/bfu/connections/' + f.id, f) : await send('POST', '/api/bfu/connections', f); setF(null); return r; }, f.id ? 'Feed saved' : 'Bank connected');
  const pick = async (file: File) => { setRes(null); setPv(null); const text = await readText(file); setImp({ ...imp, text, name: file.name }); await run(async () => setPv(await send('POST', `/api/bfu/connections/${imp.id}/preview`, { text })), 'Statement read'); };
  const take = () => run(async () => { const r = await send('POST', `/api/bfu/connections/${imp.id}/import`, { text: imp.text, file_name: imp.name }); setRes(r); setPv(null); return r; }, (r: any) => `${r.added} lines added, ${r.matched + r.posted} into the books`);
  return <>
    <Head title="Bank Connections" text="One feed for each bank account: a statement file from any of 24 Indian banks (CSV or copied from Excel), MT940 or CAMT.053 from corporate banking, Account Aggregator data, or lines pushed by the bank or an AA provider through an API key.">
      <button className="btn p" onClick={() => { setMsg(''); setF({ method: 'file' }); }}>Connect a Bank</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className={'ent' + (f || imp ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Feeds</h2><div className="tw"><table className="rp"><thead><tr><th>Bank Account</th><th>How</th><th className="num">Bank Balance</th><th className="num">Books</th><th className="num">To Post</th><th>Last Feed</th><th></th></tr></thead>
      <tbody>{(ks ?? []).length ? ks!.map(k => <tr key={k.id} {...row(() => { setF(null); setRes(null); setPv(null); setImp({ id: k.id, bank: k.bank }); }, imp?.id === k.id)}>
        <td>{k.bank}<small>{[k.bank_code, k.account_mask].filter(Boolean).join(' · ')}</small></td><td>{k.method_name}{k.consent && <small>Consent: {CST[k.consent]?.[0] ?? k.consent}</small>}{k.status === 'paused' && <small>Paused</small>}</td>
        <td className="num">{rs(k.last_balance)}<small>{ddmmyyyy(k.last_balance_on)}</small></td><td className="num">{rs(k.book_balance)}{k.gap ? <small className="neg-t">diff {rs(k.gap)}</small> : null}</td><td className="num">{k.open_lines || ''}</td>
        <td>{k.last_sync ?? 'Never'}</td><td><button className="btn sm" onClick={e => { e.stopPropagation(); setImp(null); setF({ ...k }); }}>Edit</button></td></tr>)
        : <tr><td colSpan={7} className="empty">{ks ? 'No bank connected yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.bank : 'Connect a Bank'}</h2><Err msg={msg} /><div className="fg">
        {!f.id && <Sel label="Bank Account (ledger) *" v={f.ledger_id} set={(v: string) => setF({ ...f, ledger_id: v })} opts={M?.ledgers ?? []} none="— Choose —" autoFocus />}
        <Sel label="How the Statement Comes In" v={f.method} set={(v: string) => setF({ ...f, method: v })} opts={Object.entries(M?.methods ?? {})} />
        <Sel label="Bank (file format)" v={f.bank_code} set={(v: string) => setF({ ...f, bank_code: v })} opts={(M?.banks ?? []).map((b: any) => [b.code, b.name])} none="Find from the file" />
        <In label="Account No. (last digits)" v={f.account_mask} set={(v: string) => setF({ ...f, account_mask: v })} placeholder="XXXX1234" />
        {f.method === 'aa' && <In label="Customer Id at the AA *" v={f.aa_handle} set={(v: string) => setF({ ...f, aa_handle: v })} placeholder="98xxxxxxxx@onemoney" />}
        <In label="Alert Below Balance (₹)" v={f.low_balance} set={(v: string) => setF({ ...f, low_balance: v })} className="in num" />
        <In label="Alert on Debit of (₹) or More" v={f.large_debit} set={(v: string) => setF({ ...f, large_debit: v })} className="in num" /></div>
        {f.method === 'api' && <p className="note cd-pad">Make an API key (Settings › API and Webhooks, read and write) for the bank or provider. It sends lines to POST /api/bfu/connections/&lt;feed id&gt;/push as {'{ rows: [...] }'} or Account Aggregator data as {'{ data: ... }'}.</p>}
        <div className="foot">{f.id && <><button className="btn" onClick={() => run(() => send('POST', `/api/bfu/connections/${f.id}/status`, { status: f.status === 'paused' ? 'active' : 'paused' }).then(() => setF(null)), 'Done')}>{f.status === 'paused' ? 'Resume' : 'Pause'}</button>
          <button className="btn" onClick={() => confirm('Remove this feed? Statement lines already in stay.') && run(() => send('DELETE', '/api/bfu/connections/' + f.id).then(() => setF(null)), 'Feed removed')}>Remove</button></>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {imp && !f && <div className="col view"><div className="cd"><h2 data-sn="3">Bring In a Statement: {imp.bank}</h2><Err msg={msg} />
        <p className="note cd-pad">Choose the file the bank gave (CSV, or Excel saved as CSV), an MT940 or CAMT.053 file, or Account Aggregator JSON. Lines already in (from a file or the feed) are skipped. After it is in, lines are matched to entries, rules post the ones they fit, and UPI credits that fit one invoice become receipts.</p>
        <div className="fg"><label className="fld wide"><span>Statement File</span><input className="in" type="file" accept=".csv,.txt,.tsv,.sta,.mt940,.940,.xml,.json" onChange={e => e.target.files?.[0] && pick(e.target.files[0])} /></label></div>
        {pv && <><div className="tw"><table className="rp"><tbody><tr><td>Format</td><td>{pv.format}</td></tr><tr><td>Lines</td><td>{pv.lines}{pv.skipped ? ` (${pv.skipped} rows without a date or amount skipped)` : ''}</td></tr>
          <tr><td>Period</td><td>{ddmmyyyy(pv.from)} to {ddmmyyyy(pv.to)}</td></tr><tr><td>Deposits / Withdrawals</td><td>{rs(pv.deposits)} / {rs(pv.withdrawals)}</td></tr>
          <tr><td>Opening / Closing</td><td>{rs(pv.opening)} / {rs(pv.closing)}</td></tr><tr><td>Balance Check</td><td>{pv.balance_ok == null ? 'No balances in the file' : pv.balance_ok ? 'Carries line to line' : <b className="neg-t">Jumps at {pv.breaks.length} place(s): lines look missing</b>}</td></tr></tbody></table></div>
          <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Narration</th><th>Mode</th><th>UPI ID / UTR</th><th className="num">Out</th><th className="num">In</th></tr></thead><tbody>
            {pv.sample.map((r: any, i: number) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.description}{r.name && <small>{r.name}</small>}</td><td>{r.mode}</td><td><small>{r.vpa}</small><small>{r.utr}</small></td><td className="num">{r.withdrawal ? rs(r.withdrawal) : ''}</td><td className="num">{r.deposit ? rs(r.deposit) : ''}</td></tr>)}</tbody></table></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPv(null)}>Cancel</button><button className="btn p" onClick={take}>Bring In {pv.lines} Lines</button></div></>}
        {res && <div className="tw"><table className="rp"><tbody><tr><td>Added</td><td>{res.added} ({res.duplicates} already in)</td></tr><tr><td>Matched to Entries</td><td>{res.matched}</td></tr><tr><td>Posted by Rules and UPI</td><td>{res.posted}</td></tr>
          <tr><td>Left to Post</td><td>{res.left ? <a href="#" onClick={e => { e.preventDefault(); go('BFL1'); }}>{res.left} in Feed Lines</a> : 'None'}</td></tr>{res.failed.length > 0 && <tr><td>Could Not Post</td><td><small>{res.failed.join('; ')}</small></td></tr>}</tbody></table></div>}
      </div></div>}</div>
  </>;
}

// ---------- BFS1 ----------
function Imports({ }: Ctx) {
  const { data: s } = useLoad<any[]>('/api/bfu/syncs');
  const exp = () => csv('Feed imports', [['When', 'Bank', 'Source', 'Format', 'File', 'From', 'To', 'Lines', 'Added', 'Already In', 'Matched', 'Posted', 'Opening', 'Closing', 'Balance Check', 'By'],
    ...(s ?? []).map(x => [x.at, x.bank, x.source, x.format, x.file_name, x.from_date, x.to_date, x.lines, x.added, x.duplicates, x.auto_matched, x.auto_posted, x.opening, x.closing, x.balance_ok == null ? '' : x.balance_ok ? 'OK' : 'Lines missing', x.by])]);
  return <><Head title="Feed Imports" text="Every statement file, Account Aggregator fetch and API push, with what it added, what was already in, what went into the books by itself, and whether the running balance carried without a gap."><ExportMenu run={exp} disabled={!s} /></Head>
    <div className="cd"><h2 data-sn="1">Imports</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Bank</th><th>Source</th><th>Period</th><th className="num">Lines</th><th className="num">Added</th><th className="num">Matched</th><th className="num">Posted</th><th>Balance Check</th></tr></thead>
      <tbody>{(s ?? []).length ? s!.map(x => <tr key={x.id}><td>{x.at}<small>{x.by}</small></td><td>{x.bank}<small>{x.file_name}</small></td><td>{x.format}</td><td>{ddmmyyyy(x.from_date)} – {ddmmyyyy(x.to_date)}</td>
        <td className="num">{x.lines}</td><td className="num">{x.added}{x.duplicates ? <small>{x.duplicates} already in</small> : null}</td><td className="num">{x.auto_matched || ''}</td><td className="num">{x.auto_posted || ''}</td>
        <td>{x.balance_ok == null ? '—' : x.balance_ok ? <span className="pill ok">OK</span> : <><span className="pill bad">Lines Missing</span>{x.breaks.slice(0, 2).map((b: any) => <small key={b.date}>{ddmmyyyy(b.date)}: expected {rs(b.expected)}, found {rs(b.found)}</small>)}</>}</td></tr>)
        : <tr><td colSpan={9} className="empty">{s ? 'Nothing brought in yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- BFL1 ----------
function Lines({ toast }: Ctx) {
  const M = useMeta(); const [bank, setBank] = useState(''); const [open, setOpen] = useState(true); const [q, setQ] = useState('');
  const { data: ls, reload } = useLoad<any[]>(`/api/bfu/lines?open=${open ? 1 : 0}${bank ? '&ledger=' + bank : ''}`);
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [msg, setMsg] = useState('');
  const rows = (ls ?? []).filter(l => !q || `${l.description} ${l.name ?? ''} ${l.vpa ?? ''} ${l.utr ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const choose = (l: any) => { setMsg(''); setSel(l); const fit = l.fits?.[0]; setF({ ledger_id: fit?.ledger_id ?? '', bill: fit?.bill ?? '', narration: '' }); };
  const post = async () => { setMsg(''); try { const r = await send('POST', `/api/bfu/lines/${sel.id}/post`, f); toast(`${r.type} ${r.number} to ${r.ledger}`); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const runAll = async () => { try { const r = await send('POST', '/api/bfu/lines/run', { ledger: bank || null }); toast(`${r.by_rule} by rules, ${r.by_upi} by UPI fit`); reload(); } catch (e: any) { toast(e.message); } };
  const mkRule = async () => { try { const r = await send('GET', '/api/bfu/rules/from-line/' + sel.id); sessionStorage.setItem('bfu.rule', JSON.stringify({ ...r, target_ledger_id: f.ledger_id })); location.hash = '#/bankfeeds/BFR1'; } catch (e: any) { setMsg(e.message); } };
  const exp = () => csv('Feed lines', [['Date', 'Bank', 'Narration', 'Mode', 'Name', 'UPI ID', 'UTR', 'Withdrawal', 'Deposit', 'In Books', 'How'], ...rows.map(l => [l.date, M?.ledgers?.find((b: any) => b.id === l.ledger_id)?.name, l.description, l.mode, l.name, l.vpa, l.utr, l.withdrawal, l.deposit, l.matched ? 'Yes' : 'No', l.how])]);
  return <><Head title="Feed Lines" text="Bank lines with the payment mode, UTR, UPI ID and name read from each narration. Post a line to a ledger (and an invoice) in one step, run the rules and UPI fitting again, or turn a line into a rule.">
    <ExportMenu run={exp} disabled={!ls} /><button className="btn" onClick={runAll}>Run Rules and UPI Fit</button></Head>
    <div className="fg"><Sel label="Bank" v={bank} set={setBank} opts={M?.ledgers ?? []} none="All banks" /><In label="Search" v={q} set={setQ} placeholder="Narration, name, UPI ID, UTR" />
      <label className="chkl"><input type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} />Only lines not in the books</label></div>
    <div className={'ent' + (sel ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Lines</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Narration</th><th>Mode</th><th className="num">Out</th><th className="num">In</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(l => <tr key={l.id} {...row(() => choose(l), sel?.id === l.id)}><td>{ddmmyyyy(l.date)}</td><td>{l.description}<small>{[l.name, l.vpa, l.utr].filter(Boolean).join(' · ')}</small></td><td>{l.mode}</td>
        <td className="num">{l.withdrawal ? rs(l.withdrawal) : ''}</td><td className="num">{l.deposit ? rs(l.deposit) : ''}</td><td><Pill s={l.matched ? (l.how || 'matched') : 'open'} m={HOW} />{!l.matched && l.fits?.[0] && <small>fits {l.fits[0].party} {l.fits[0].bill ?? ''}</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ls ? 'Every line is in the books.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{ddmmyyyy(sel.date)} · {rs(sel.deposit || sel.withdrawal)} {sel.deposit ? 'in' : 'out'}</h2><Err msg={msg} />
        <p className="note cd-pad">{sel.description}</p>
        {sel.fits?.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Could Be</th><th>Why</th></tr></thead><tbody>{sel.fits.map((x: any, i: number) => <tr key={i} {...row(() => setF({ ...f, ledger_id: x.ledger_id, bill: x.bill ?? '' }))}><td>{x.party}<small>{x.bill ?? 'on account'}</small></td><td><small>{x.why}</small></td></tr>)}</tbody></table></div>}
        {!sel.matched && <><div className="fg"><Sel label="Post To *" v={f.ledger_id} set={(v: string) => setF({ ...f, ledger_id: v })} opts={M?.parties ?? []} none="— Choose —" autoFocus />
          <In label="Against Bill (optional)" v={f.bill} set={(v: string) => setF({ ...f, bill: v })} /><In label="Narration (blank = bank's)" v={f.narration} set={(v: string) => setF({ ...f, narration: v })} wide /></div>
          <div className="foot"><button className="btn" onClick={mkRule}>Make a Rule From This</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={post} disabled={!f.ledger_id}>Post</button></div></>}
      </div></div>}</div></>;
}

// ---------- BFR1 ----------
const OPS: [string, string][] = [['contains', 'Narration contains'], ['starts', 'Narration starts with'], ['equals', 'Narration is exactly'], ['regex', 'Narration matches pattern'], ['vpa', 'UPI ID is']];
function Rules({ toast }: Ctx) {
  const M = useMeta(); const { data: rs0, reload } = useLoad<any[]>('/api/bfu/rules');
  const [f, setF] = useState<any>(() => { try { const x = sessionStorage.getItem('bfu.rule'); sessionStorage.removeItem('bfu.rule'); return x ? JSON.parse(x) : null; } catch { return null; } });
  const [msg, setMsg] = useState(''); const [t, setT] = useState<any>(null);
  const save = async () => { setMsg(''); try { f.id ? await send('PUT', '/api/bfu/rules/' + f.id, f) : await send('POST', '/api/bfu/rules', f); toast('Rule saved'); setF(null); setT(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const test = async () => { setMsg(''); try { setT(await send('POST', '/api/bfu/rules/test', f)); } catch (e: any) { setMsg(e.message); } };
  return <><Head title="Bank Rules" text="When a bank line looks like this, post it to that ledger: by words in the narration, a UPI ID, the payment mode, an amount range and money in or out. A rule can post on import without asking, or wait for Run Rules. Lower priority numbers run first.">
    <button className="btn p" onClick={() => { setMsg(''); setT(null); setF({ side: 'any', op: 'contains', priority: 100, narration: '{desc}' }); }}>New Rule</button></Head>
    <div className={'ent' + (f ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Rules</h2><div className="tw"><table className="rp"><thead><tr><th className="num">#</th><th>Rule</th><th>When</th><th>Post To</th><th>On Import</th><th className="num">Used</th></tr></thead>
      <tbody>{(rs0 ?? []).length ? rs0!.map(r => <tr key={r.id} {...row(() => { setMsg(''); setT(null); setF({ ...r }); }, f?.id === r.id)}><td className="num">{r.priority}</td><td>{r.name}{!r.active && <small>off</small>}</td>
        <td><small>{OPS.find(o => o[0] === r.op)?.[1]} "{r.value}"{r.side !== 'any' ? (r.side === 'in' ? ', money in' : ', money out') : ''}{r.mode ? ', ' + r.mode : ''}{r.bank ? ', ' + r.bank : ''}</small></td>
        <td>{r.target}</td><td>{r.auto_post ? 'Posts' : 'Waits'}</td><td className="num">{r.hits || ''}<small>{ddmmyyyy(r.last_hit)}</small></td></tr>)
        : <tr><td colSpan={6} className="empty">{rs0 ? 'No rules yet. Make one here or from a line in Feed Lines.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.name : 'New Rule'}</h2><Err msg={msg} /><div className="fg">
        <In label="Name *" v={f.name} set={(v: string) => setF({ ...f, name: v })} autoFocus /><In label="Priority" v={f.priority} set={(v: string) => setF({ ...f, priority: v })} className="in num" />
        <Sel label="When" v={f.op} set={(v: string) => setF({ ...f, op: v })} opts={OPS} /><In label="Value *" v={f.value} set={(v: string) => setF({ ...f, value: v })} />
        <Sel label="Money" v={f.side} set={(v: string) => setF({ ...f, side: v })} opts={[['any', 'In or out'], ['in', 'In (deposit)'], ['out', 'Out (withdrawal)']]} />
        <Sel label="Mode" v={f.mode} set={(v: string) => setF({ ...f, mode: v })} opts={['UPI', 'IMPS', 'NEFT', 'RTGS', 'ACH', 'CHEQUE', 'CASH', 'CARD', 'CHARGES', 'INTEREST'].map(m => [m, m])} none="Any" />
        <Sel label="Bank" v={f.bank_ledger_id} set={(v: string) => setF({ ...f, bank_ledger_id: v })} opts={M?.ledgers ?? []} none="Every bank" />
        <In label="Amount From" v={f.amount_min} set={(v: string) => setF({ ...f, amount_min: v })} className="in num" /><In label="Amount Up To" v={f.amount_max} set={(v: string) => setF({ ...f, amount_max: v })} className="in num" />
        <Sel label="Post To *" v={f.target_ledger_id} set={(v: string) => setF({ ...f, target_ledger_id: v })} opts={M?.parties ?? []} none="— Choose —" />
        <In label="Narration ({name} {vpa} {utr} {mode} {desc})" v={f.narration} set={(v: string) => setF({ ...f, narration: v })} wide />
        <label className="chkl"><input type="checkbox" checked={!!f.auto_post} onChange={e => setF({ ...f, auto_post: e.target.checked })} />Post on import without asking</label>
        {f.id && <label className="chkl"><input type="checkbox" checked={f.active !== false} onChange={e => setF({ ...f, active: e.target.checked })} />Rule is on</label>}</div>
        {t && <><p className="note cd-pad">Fits {t.hits} of {t.lines} lines not in the books ({rs(t.total)}).</p><div className="tw"><table className="rp"><tbody>{t.sample.map((x: any, i: number) => <tr key={i}><td>{ddmmyyyy(x.date)}</td><td>{x.description}<small>{x.narration}{x.taken_by ? ` · taken first by "${x.taken_by}"` : ''}</small></td><td className="num">{rs(x.amount)}</td></tr>)}</tbody></table></div></>}
        <div className="foot">{f.id && <button className="btn" onClick={async () => { if (confirm('Delete this rule?')) { await send('DELETE', '/api/bfu/rules/' + f.id); setF(null); reload(); } }}>Delete</button>}
          <button className="btn" onClick={test}>Try It</button><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div></>;
}

// ---------- BFU1 ----------
function Upi({ toast }: Ctx) {
  const [from, setFrom] = useState(today().slice(0, 8) + '01'); const [to, setTo] = useState(today());
  const { data: d, reload } = useLoad<any>(`/api/bfu/upi/collections?from=${from}&to=${to}`);
  const post = async (l: any, x: any) => { try { const r = await send('POST', `/api/bfu/lines/${l.id}/post`, { ledger_id: x.ledger_id, bill: x.bill }); toast(`Receipt ${r.number}`); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => csv('UPI collections', [['Date', 'Payer', 'UPI ID', 'RRN', 'Amount', 'In Books', 'Fits'], ...(d?.rows ?? []).map((l: any) => [l.date, l.name ?? l.party, l.vpa, l.utr, l.deposit, l.matched ? 'Yes' : 'No', l.fits?.[0] ? `${l.fits[0].party} ${l.fits[0].bill ?? ''}` : ''])]);
  return <><Head title="UPI Collections" text="Money received by UPI and IMPS, read from the bank feed: who paid (name and UPI ID), the RRN, and the invoice it fits. Lines that fit one invoice go in by themselves on import; pick the rest here with one key."><ExportMenu run={exp} disabled={!d} /></Head>
    <div className="fg"><Dt label="From" v={from} set={setFrom} /><Dt label="To" v={to} set={setTo} /></div>
    {d && <section className="kp"><div><small>Received</small><b>{rs(d.total)}</b></div><div><small>Payments</small><b>{d.rows.length}</b></div><div><small>In Books</small><b>{d.in_books}</b></div><div><small>Waiting</small><b className={d.waiting ? 'neg-t' : ''}>{d.waiting}</b></div></section>}
    <div className="cd"><h2 data-sn="1">Payments</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Payer</th><th>RRN</th><th className="num">Amount</th><th>Invoice</th><th></th></tr></thead>
      <tbody>{(d?.rows ?? []).length ? d.rows.map((l: any) => <tr key={l.id}><td>{ddmmyyyy(l.date)}</td><td>{l.name ?? l.party ?? ''}<small>{l.vpa}</small></td><td><small>{l.utr}</small></td><td className="num">{rs(l.deposit)}</td>
        <td>{l.matched ? <Pill s={l.how || 'matched'} m={HOW} /> : l.fits?.[0] ? <>{l.fits[0].party} {l.fits[0].bill ?? 'on account'}<small>{l.fits[0].why}</small></> : <small>No invoice fits</small>}</td>
        <td>{!l.matched && l.fits?.[0] && <button className="btn sm" onClick={() => post(l, l.fits[0])}>Post Receipt</button>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{d ? 'No UPI or IMPS money in this period.' : 'Loading…'}</td></tr>}</tbody></table></div></div></>;
}

// ---------- BFV1 ----------
function Vpas({ toast }: Ctx) {
  const M = useMeta(); const { data: vs, reload } = useLoad<any[]>('/api/bfu/vpas');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [qr, setQr] = useState<any>({ amount: '', ref: '', note: '' }); const [link, setLink] = useState<any>(null);
  const save = async () => { setMsg(''); try { await send('POST', '/api/bfu/vpas', f); toast('UPI ID saved'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const make = async () => { setMsg(''); try { setLink(await send('GET', `/api/bfu/upi/link?vpa=${encodeURIComponent(qr.vpa || '')}&amount=${qr.amount}&ref=${encodeURIComponent(qr.ref)}&note=${encodeURIComponent(qr.note)}`)); } catch (e: any) { setMsg(e.message); } };
  const own = (vs ?? []).filter(v => v.own);
  return <><Head title="UPI IDs and QR" text="The company's own UPI IDs (money collected into which bank) and its customers' and suppliers' UPI IDs, typed or learned when a UPI line is posted to them. Make a UPI payment QR for any amount and invoice.">
    <button className="btn" onClick={() => { setMsg(''); setF({ own: true }); }}>Add Our UPI ID</button><button className="btn p" onClick={() => { setMsg(''); setF({ own: false }); }}>Add a Party's UPI ID</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className="ent lic"><div className="col view"><div className="cd"><h2 data-sn="1">UPI IDs</h2><div className="tw"><table className="rp"><thead><tr><th>UPI ID</th><th>Whose</th><th>How</th><th className="num">Lines</th><th></th></tr></thead>
      <tbody>{(vs ?? []).length ? vs!.map(v => <tr key={v.id}><td className="mono">{v.vpa}<small>{v.label}</small></td><td>{v.own ? <>Ours<small>into {v.bank}</small></> : v.party}</td><td>{v.source === 'learned' ? 'Learned' : 'Typed'}</td><td className="num">{v.lines || ''}</td>
        <td><button className="btn sm" onClick={async () => { if (confirm('Remove ' + v.vpa + '?')) { await send('DELETE', '/api/bfu/vpas/' + v.id); reload(); } }}>Remove</button></td></tr>)
        : <tr><td colSpan={5} className="empty">{vs ? 'No UPI IDs yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {f && <div className="cd"><h2 data-sn="2">{f.own ? 'Our UPI ID' : "A Party's UPI ID"}</h2><Err msg={msg} /><div className="fg">
        <In label="UPI ID *" v={f.vpa} set={(v: string) => setF({ ...f, vpa: v })} placeholder="name@bank" autoFocus />
        {f.own ? <Sel label="Money Goes Into *" v={f.bank_ledger_id} set={(v: string) => setF({ ...f, bank_ledger_id: v })} opts={M?.ledgers ?? []} none="— Choose —" />
          : <Sel label="Party *" v={f.party_ledger_id} set={(v: string) => setF({ ...f, party_ledger_id: v })} opts={M?.parties ?? []} none="— Choose —" />}
        <In label={f.own ? 'Name Shown to Payers' : 'Note'} v={f.label} set={(v: string) => setF({ ...f, label: v })} /></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div>}</div>
      <div className="col view"><div className="cd"><h2 data-sn="3">UPI Payment QR</h2><div className="fg">
        <Sel label="Pay To" v={qr.vpa} set={(v: string) => setQr({ ...qr, vpa: v })} opts={own.map(v => [v.vpa, v.vpa])} none="First of ours" />
        <In label="Amount (blank = payer types it)" v={qr.amount} set={(v: string) => setQr({ ...qr, amount: v })} className="in num" /><In label="Invoice / Reference" v={qr.ref} set={(v: string) => setQr({ ...qr, ref: v })} />
        <In label="Note" v={qr.note} set={(v: string) => setQr({ ...qr, note: v })} /></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={make}>Make QR</button></div>
        {link && <div className="cd-pad"><img src={link.qr} alt="UPI QR" width={200} height={200} /><p className="note">{link.name} · {link.vpa}{link.amount ? ' · ' + rs(link.amount) : ''}</p><p className="mono note">{link.link}</p>
          <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(link.link); toast('Link copied'); }}>Copy Link</button></div>}</div></div></div></>;
}

// ---------- BFG1 ----------
function Settlements({ toast }: Ctx) {
  const M = useMeta(); const { data: ss, reload } = useLoad<any[]>('/api/bfu/settlements'); const { data: sum } = useLoad<any[]>('/api/bfu/settlements-summary');
  const [sel, setSel] = useState<string | null>(null); const { data: one, reload: r1 } = useLoad<any>(sel ? '/api/bfu/settlements/' + sel : null);
  const [imp, setImp] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); reload(); r1(); return r; } catch (e: any) { setMsg(e.message); } };
  const doImport = () => run(async () => { const r = await send('POST', '/api/bfu/settlements/import', imp); setImp(null); setSel(r.id); return r; }, r => `${r.lines} payments, net ${rs(r.net)}`);
  return <><Head title="Gateway Settlements" text="Payouts from Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs and others: payments, refunds, MDR charges and GST on them from the settlement file; receipts for invoices named in it; the payout posted to the bank and tied to the bank line.">
    <button className="btn p" onClick={() => { setMsg(''); setSel(null); setImp({ provider: 'Razorpay', settled_on: '' }); }}>Bring In a Settlement</button></Head>
    <Err msg={!imp ? msg : ''} />
    {(sum ?? []).length > 0 && <div className="cd"><h2 data-sn="3">This Year by Gateway</h2><div className="tw"><table className="rp"><thead><tr><th>Gateway</th><th className="num">Payouts</th><th className="num">Gross</th><th className="num">Charges</th><th className="num">GST</th><th className="num">Refunds</th><th className="num">Net</th><th className="num">MDR %</th></tr></thead>
      <tbody>{sum!.map(x => <tr key={x.provider}><td>{x.provider}</td><td className="num">{x.n}</td><td className="num">{rs(x.gross)}</td><td className="num">{rs(x.fee)}</td><td className="num">{rs(x.tax)}</td><td className="num">{rs(x.refunds)}</td><td className="num">{rs(x.net)}</td><td className="num">{x.mdr_pct}</td></tr>)}</tbody></table></div></div>}
    <div className={'ent' + (sel || imp ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Settlements</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Gateway</th><th className="num">Gross</th><th className="num">Charges + GST</th><th className="num">Net</th><th>Status</th></tr></thead>
      <tbody>{(ss ?? []).length ? ss!.map(s => <tr key={s.id} {...row(() => { setImp(null); setSel(s.id); }, sel === s.id)}><td>{ddmmyyyy(s.settled_on)}</td><td>{s.provider}<small>{s.settlement_id} · {s.bank}</small></td><td className="num">{rs(s.gross)}</td>
        <td className="num">{rs(s.fee + s.tax)}<small>{s.mdr_pct}%</small></td><td className="num">{rs(s.net)}</td><td><Pill s={s.status} />{s.voucher && <small>{s.voucher}{s.in_bank ? ' · tied to bank' : ''}</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ss ? 'No settlements yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {imp && <div className="col view"><div className="cd"><h2 data-sn="2">Bring In a Settlement</h2><Err msg={msg} /><div className="fg">
        <Sel label="Gateway *" v={imp.provider} set={(v: string) => setImp({ ...imp, provider: v })} opts={['Razorpay', 'PhonePe', 'Paytm', 'Cashfree', 'PayU', 'Pine Labs', 'CCAvenue', 'BharatPe', 'Juspay', 'Other'].map(p => [p, p])} autoFocus />
        <Sel label="Paid Into *" v={imp.bank_ledger_id} set={(v: string) => setImp({ ...imp, bank_ledger_id: v })} opts={M?.ledgers ?? []} none="— Choose —" />
        <In label="Settlement Id (if not in the file)" v={imp.settlement_id} set={(v: string) => setImp({ ...imp, settlement_id: v })} />
        <Dt label="Reached the Bank On (if not in the file)" v={imp.settled_on} set={(v: string) => setImp({ ...imp, settled_on: v })} />
        <In label="Bank UTR" v={imp.utr} set={(v: string) => setImp({ ...imp, utr: v })} />
        <label className="fld wide"><span>Settlement Report (CSV)</span><input className="in" type="file" accept=".csv,.txt" onChange={async e => { const fl = e.target.files?.[0]; if (fl) setImp({ ...imp, text: await readText(fl) }); }} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Cancel</button><button className="btn p" onClick={doImport} disabled={!imp.text}>Bring In</button></div></div></div>}
      {sel && one && !imp && <div className="col view"><div className="cd"><h2 data-sn="4">{one.provider} {one.settlement_id}</h2><Err msg={msg} />
        <div className="tw"><table className="rp"><tbody><tr><td>Reached {one.bank}</td><td>{ddmmyyyy(one.settled_on)} {one.utr ? '· UTR ' + one.utr : ''}</td></tr><tr><td>Payments</td><td className="num">{rs(one.gross)}</td></tr><tr><td>Refunds</td><td className="num">{rs(one.refunds)}</td></tr>
          <tr><td>Charges (MDR)</td><td className="num">{rs(one.fee)}</td></tr><tr><td>GST on Charges</td><td className="num">{rs(one.tax)}</td></tr><tr><td><b>Net to Bank</b></td><td className="num"><b>{rs(one.net)}</b></td></tr>
          <tr><td>Bank Line</td><td>{one.status === 'posted' ? (one.in_bank ? 'Tied' : 'Not found yet') : one.bank_line ? `Found on ${ddmmyyyy(one.bank_line.date)}` : 'Not in the bank feed yet'}</td></tr></tbody></table></div>
        {one.status === 'open' && <div className="foot"><button className="btn" onClick={() => run(() => send('DELETE', '/api/bfu/settlements/' + one.id).then(() => setSel(null)), () => 'Removed')}>Remove</button>
          <button className="btn" onClick={() => run(() => send('POST', `/api/bfu/settlements/${one.id}/receipts`), r => `${r.posted} receipts posted${r.skipped.length ? `, ${r.skipped.length} left` : ''}`)}>Post Receipts for Invoices</button><span className="r"></span>
          <button className="btn p" onClick={() => run(() => send('POST', `/api/bfu/settlements/${one.id}/post`), r => `Journal ${r.voucher}${r.matched ? ', tied to the bank line' : ''}`)}>Post Payout</button></div>}
        <div className="tw"><table className="rp"><thead><tr><th>Payment</th><th>Customer / Invoice</th><th className="num">Gross</th><th className="num">Charges</th><th className="num">Net</th></tr></thead>
          <tbody>{one.lines.map((l: any) => <tr key={l.payment_id}><td>{l.payment_id}<small>{l.kind !== 'payment' ? l.kind + ' · ' : ''}{l.method} {ddmmyyyy(l.paid_on)}</small></td><td>{l.customer}<small>{l.invoice_ref}</small></td>
            <td className="num">{rs(l.kind === 'refund' ? -l.gross : l.gross)}</td><td className="num">{rs(l.fee + l.tax)}</td><td className="num">{rs(l.net)}</td></tr>)}</tbody></table></div></div></div>}</div></>;
}

// ---------- BFA1 ----------
function Consents({ toast }: Ctx) {
  const M = useMeta(); const { data: ks } = useLoad<any[]>('/api/bfu/connections'); const { data: cs, reload } = useLoad<any[]>('/api/bfu/consents');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('POST', '/api/bfu/consents', f); toast('Consent recorded'); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const set = async (id: string, status: string) => { try { await send('POST', `/api/bfu/consents/${id}/status`, { status }); reload(); } catch (e: any) { toast(e.message); } };
  return <><Head title="Account Aggregator Consents" text="Under RBI's Account Aggregator framework the account holder approves, in the AA app, which bank data is shared, for what period, how often and until when. Keep each consent here with its handle; data the AA sends comes in through the bank's feed.">
    <button className="btn p" onClick={() => { setMsg(''); setF({ aa_name: 'OneMoney', frequency: 'daily', fi_from: today().slice(0, 4) + '-04-01', expires_on: plus(today(), 365) }); }}>Record a Consent</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className={'ent' + (f ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Consents</h2><div className="tw"><table className="rp"><thead><tr><th>Bank</th><th>AA</th><th>Data From</th><th>How Often</th><th>Valid To</th><th>Status</th><th></th></tr></thead>
      <tbody>{(cs ?? []).length ? cs!.map(x => <tr key={x.id}><td>{x.bank}</td><td>{x.aa_name}<small>{x.handle}</small></td><td>{ddmmyyyy(x.fi_from)}{x.fi_to ? ' – ' + ddmmyyyy(x.fi_to) : ' onwards'}</td><td>{x.frequency}</td><td>{ddmmyyyy(x.expires_on)}</td><td><Pill s={x.status} /></td>
        <td>{x.status === 'pending' && <button className="btn sm" onClick={() => set(x.id, 'active')}>Approved</button>}{x.status === 'active' && <button className="btn sm" onClick={() => set(x.id, 'paused')}>Pause</button>}
          {x.status === 'paused' && <button className="btn sm" onClick={() => set(x.id, 'active')}>Resume</button>}{['pending', 'active', 'paused'].includes(x.status) && <button className="btn sm" onClick={() => confirm('Revoke this consent?') && set(x.id, 'revoked')}>Revoke</button>}</td></tr>)
        : <tr><td colSpan={7} className="empty">{cs ? 'No consents yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Record a Consent</h2><Err msg={msg} /><div className="fg">
        <Sel label="Bank Feed *" v={f.connection_id} set={(v: string) => setF({ ...f, connection_id: v })} opts={(ks ?? []).map(k => [k.id, k.bank])} none="— Choose —" autoFocus />
        <Sel label="Account Aggregator *" v={f.aa_name} set={(v: string) => setF({ ...f, aa_name: v })} opts={(M?.aas ?? []).map((a: string) => [a, a])} />
        <In label="Consent Handle" v={f.handle} set={(v: string) => setF({ ...f, handle: v })} /><Dt label="Data From *" v={f.fi_from} set={(v: string) => setF({ ...f, fi_from: v })} />
        <Dt label="Data Up To (blank = ongoing)" v={f.fi_to} set={(v: string) => setF({ ...f, fi_to: v })} />
        <Sel label="Fetch" v={f.frequency} set={(v: string) => setF({ ...f, frequency: v })} opts={[['once', 'Once'], ['hourly', 'Hourly'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']]} />
        <Dt label="Consent Valid To *" v={f.expires_on} set={(v: string) => setF({ ...f, expires_on: v })} /><In label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} wide /></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div></>;
}

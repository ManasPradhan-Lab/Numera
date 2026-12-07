// BR01 Bank Reconciliation, BS01 Import Statement, CH01 Cheque Register, PD01 Post-dated Cheques, CQ01 Cheque Printing.
import { useEffect, useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { inr, plain, csv, ExportMenu } from '../lib/report';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
function useBank() {
  const { data: banks } = useLoad<any[]>('/api/bank/ledgers');
  const [bank, setBank] = useState(() => sessionStorage.getItem('nm_bank') || '');
  useEffect(() => { if (banks?.length && !banks.some(b => b.id === bank)) setBank(banks[0].id); }, [banks]);
  useEffect(() => { if (bank) sessionStorage.setItem('nm_bank', bank); }, [bank]);
  const pick = <label className="rp-d"><span>Bank</span><select className="in" value={bank} onChange={e => setBank(e.target.value)} style={{ width: 220 }}>
    {banks?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>;
  return { bank, banks, pick };
}

export function BankReco({ toast, go }: Ctx) {
  const { bank, banks, pick } = useBank(); const [to, setTo] = useState(today()); const [all, setAll] = useState(false);
  const { data: r, reload, err } = useLoad<any>(bank ? `/api/bank/${bank}/reco?to=${to}${all ? '&all=1' : ''}` : null);
  const [dates, setDates] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  // AI-05: suggested ledgers for statement lines not in the books.
  const { data: sg, reload: reSg } = useLoad<any>(bank && r ? `/api/bank/${bank}/suggest?v=${r.unmatchedStatement.length}` : null);
  const { data: allLed } = useLoad<any[]>('/api/ledgers');
  const [pick2, setPick2] = useState<Record<string, string>>({});
  const sgBy = useMemo(() => new Map<string, any>((sg?.rows || []).map((x: any) => [x.sid, x])), [sg]);
  const post = (s: any, x: any) => { const other = pick2[s.id]; const body = other ? { ledger_id: other } : { ledger_id: x?.ledger_id, create: x?.create, bill: x?.bill };
    return run(() => send('POST', `/api/bank/statement/${s.id}/post`, body), y => `${y.number} saved: ${y.type} with ${y.ledger}`).then(() => reSg()); };
  const postHigh = async () => { const hs = (sg?.rows || []).filter((x: any) => x.confidence === 'high'); let n = 0;
    for (const x of hs) { try { await send('POST', `/api/bank/statement/${x.sid}/post`, { ledger_id: x.ledger_id, create: x.create, bill: x.bill }); n++; } catch (e: any) { setMsg(e.message); break; } }
    toast(`${n} line${n === 1 ? '' : 's'} posted`); reload(); reSg(); };
  useEffect(() => setDates({}), [r]);
  const changed = Object.keys(dates).length;
  const run = async (f: () => Promise<any>, ok: (x: any) => string) => { try { setMsg(''); const x = await f(); toast(ok(x)); reload(); } catch (e: any) { setMsg(e.message); } };
  const save = () => run(() => send('PUT', '/api/bank/reco', { lines: Object.entries(dates).map(([id, bank_date]) => ({ id, bank_date: bank_date || null })) }), x => `${x.updated} bank date(s) saved`);
  if (banks && !banks.length) return <><div className="ph"><div><h1>Bank Reconciliation</h1><p>Create a ledger under Bank Accounts first (Ledgers, LD01).</p></div></div></>;
  return <>
    <div className="path">Banking › Bank › <b>Bank Reconciliation</b></div>
    <div className="ph"><div><h1>Bank Reconciliation</h1><p>{r ? `${r.ledger.name} · as on ${ddmmyyyy(r.asOn)}` : 'Loading…'}</p></div>
      <div className="tools rp-bar">{pick}<label className="rp-d"><span>As on</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => go('BS01')}>Import Statement</button>
        {r && <ExportMenu run={() => csv(`BRS ${r.ledger.name} ${r.asOn}`, [['Balance as per books', '', r.books], ['Add: cheques issued but not presented', '', r.notPresented], ['Less: deposits not yet credited', '', r.notCredited], ['Balance as per bank', '', r.asPerBank], [], ['Date', 'Voucher', 'Particulars', 'Deposit', 'Withdrawal', 'Bank date'], ...r.lines.map((l: any) => [ddmmyyyy(l.date), l.number, l.particulars, l.dr || '', l.cr || '', l.bank_date || ''])])} />}
        <button className="btn" onClick={() => print()}>Print</button></div></div>
    {(err || msg) && <p className="msg bad" role="alert">{err || msg}</p>}
    {r && <>
      <div className="rp-cards">
        <div className="cd"><span>Balance as per books</span><b>{inr(r.books)}</b></div>
        <div className="cd"><span>Add: issued, not presented</span><b>{inr(r.notPresented)}</b></div>
        <div className="cd"><span>Less: deposited, not credited</span><b>{inr(r.notCredited)}</b></div>
        <div className="cd"><span>Balance as per bank</span><b>{inr(r.asPerBank)}</b>{r.statementBalance && <span title="Books on the statement date, less entries not cleared by then, plus statement lines not yet in the books">Statement {inr(r.statementBalance.value)} on {ddmmyyyy(r.statementBalance.date)} · {r.statementBalance.difference === 0 ? <span className="pill ok">Agrees</span> : <span className="pill bad">Differs by {inr(r.statementBalance.difference)}</span>}</span>}</div>
      </div>
      <div className="cd"><h2 data-sn="1">{all ? 'All entries' : 'Entries not yet in the bank'}<label className="chkl" style={{ marginInlineStart: 'auto', fontWeight: 400 }}><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Show cleared too</label></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Particulars</th><th>Voucher</th><th>Cheque / Ref</th><th className="num">Deposit ₹</th><th className="num">Withdrawal ₹</th><th>Bank date</th></tr></thead><tbody>
          {r.lines.map((l: any) => <tr key={l.id}>
            <td>{ddmmyyyy(l.date)}</td><td className="click" onClick={() => openVoucher(l.voucher_id, l.base_type, go)}>{l.particulars}{l.narration && <small>{l.narration}</small>}</td><td className="code">{l.number}</td>
            <td>{l.instrument_no ? <><span className="code">{l.instrument_no}</span><small>{l.mode?.toUpperCase()}</small></> : ''}</td>
            <td className="num">{plain(l.dr)}</td><td className="num">{plain(l.cr)}</td>
            <td><DateInput className="in" style={{ width: 150 }} min={l.date} value={dates[l.id] ?? l.bank_date ?? ''} onChange={e => setDates({ ...dates, [l.id]: e.target.value })} /></td></tr>)}
          {!r.lines.length && <tr><td colSpan={7} className="empty">Everything up to this date is in the bank.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="note">Enter the date each entry appears in the bank statement. Bank dates can be marked even in a locked period; they do not change the accounts.</span><span className="r"></span>
          <button className="btn p" disabled={!changed} onClick={save}>Save {changed || ''} Bank Date{changed === 1 ? '' : 's'}</button></div></div>
      <div className="cd"><h2 data-sn="2">Statement lines not matched yet ({r.unmatchedStatement.length})
        <button className="btn t" disabled={!r.unmatchedStatement.length} onClick={() => run(() => send('POST', `/api/bank/${bank}/auto-match`), x => `${x.matched} matched, ${x.left} left`)}>Auto-match</button>
        {(sg?.rows || []).some((x: any) => x.confidence === 'high') && <button className="btn t" onClick={postHigh}>Post All Sure Suggestions</button>}</h2>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Description</th><th>Ref</th><th className="num">Deposit ₹</th><th className="num">Withdrawal ₹</th><th>Match to entry</th><th></th></tr></thead><tbody>
          {r.unmatchedStatement.map((s: any) => { const cands = r.lines.filter((l: any) => !l.bank_date && (s.deposit ? l.dr === s.deposit : l.cr === s.withdrawal) && l.date <= s.date);
            return <tr key={s.id}><td>{ddmmyyyy(s.date)}</td><td>{s.description}</td><td className="code">{s.ref}</td><td className="num">{plain(s.deposit)}</td><td className="num">{plain(s.withdrawal)}</td>
              <td>{cands.length ? <select className="in" defaultValue="" onChange={e => e.target.value && run(() => send('POST', `/api/bank/statement/${s.id}/match`, { line_id: e.target.value }), () => 'Matched')}>
                <option value="">Choose…</option>{cands.map((l: any) => <option key={l.id} value={l.id}>{ddmmyyyy(l.date)} · {l.number} · {l.particulars}</option>)}</select>
                : (() => { const x = sgBy.get(s.id); return <div className="bs-s">
                  {x && <span className="bs-x"><span className={'pill ' + (x.confidence === 'high' ? 'ok' : x.confidence === 'medium' ? 'info' : 'mute')} title={`Suggested, ${x.confidence} confidence`}>{x.confidence === 'high' ? 'Sure' : x.confidence === 'medium' ? 'Likely' : 'Guess'}</span><b>{x.ledger}</b>{x.bill && <small> against {x.bill}</small>}<small>{x.reason}</small></span>}
                  <select className="in" value={pick2[s.id] || ''} onChange={e => setPick2({ ...pick2, [s.id]: e.target.value })} aria-label="Post to ledger">
                    <option value="">{x ? 'Use the suggestion' : 'Choose ledger…'}</option>{allLed?.filter((l: any) => l.id !== bank).map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                  <button className="btn t" disabled={!x && !pick2[s.id]} onClick={() => post(s, x)}>Post {s.deposit ? 'Receipt' : 'Payment'}</button>
                  <button className="btn t" onClick={() => go(s.deposit ? 'RV01' : 'PV01')}>Enter by Hand</button></div>; })()}</td>
              <td><button className="del" title="Remove this statement line" onClick={() => run(() => send('DELETE', `/api/bank/statement/${s.id}`), () => 'Removed')}>✕</button></td></tr>; })}
          {!r.unmatchedStatement.length && <tr><td colSpan={7} className="empty">No unmatched statement lines. Import a statement (BS01) to match automatically.</td></tr>}</tbody></table></div></div>
    </>}
  </>;
}

// ---------- Statement import (CSV / Excel saved as CSV) ----------
const parseCsv = (text: string) => {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
};
const MON: Record<string, string> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
export const toIso = (s: string) => {
  s = s.trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = s.match(/^(\d{1,2})[ /-]([A-Za-z]{3})[a-z]*[ /-](\d{2,4})$/)) && MON[m[2].toLowerCase()]) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${MON[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`; }
  return '';
};
const amt = (s: string) => { const n = parseFloat((s || '').replace(/[,₹\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(n) ? n : 0; };
const FIELDS: [string, string, RegExp][] = [['date', 'Date', /^(txn |transaction |tran |value )?date|^date/i], ['description', 'Description', /narration|description|particular|remark|details/i],
  ['ref', 'Cheque / Ref no.', /chq|cheque|ref/i], ['withdrawal', 'Withdrawal', /withdraw|debit|^dr\b/i], ['deposit', 'Deposit', /deposit|credit|^cr\b/i], ['balance', 'Balance', /balance/i]];

export function ImportStatement({ toast, go }: Ctx) {
  const { bank, pick } = useBank(); const [text, setText] = useState(''); const [map, setMap] = useState<Record<string, number>>({}); const [err, setErr] = useState('');
  const grid = useMemo(() => parseCsv(text), [text]);
  const headAt = useMemo(() => grid.findIndex(r => r.some(c => /date/i.test(c)) && r.some(c => /balance|withdraw|deposit|debit|credit/i.test(c))), [grid]);
  const head = headAt >= 0 ? grid[headAt] : [];
  useEffect(() => { const m: Record<string, number> = {}; for (const [k, , re] of FIELDS) { const i = head.findIndex((h, j) => re.test(h) && !Object.values(m).includes(j)); if (i >= 0) m[k] = i; } setMap(m); }, [headAt, text]);
  const rows = useMemo(() => headAt < 0 ? [] : grid.slice(headAt + 1).map(r => ({ date: toIso(r[map.date] || ''), description: r[map.description] || '', ref: r[map.ref] || '',
    withdrawal: Math.abs(amt(r[map.withdrawal] || '')), deposit: Math.abs(amt(r[map.deposit] || '')), balance: map.balance != null && r[map.balance] ? amt(r[map.balance]) : null }))
    .filter(r => r.date && (r.withdrawal > 0) !== (r.deposit > 0)), [grid, headAt, map]);
  const file = (f?: File) => f && f.text().then(setText);
  const doImport = async () => { try { setErr(''); const r = await send('POST', `/api/bank/${bank}/statement`, { rows }); toast(`${r.added} lines imported${r.skipped ? `, ${r.skipped} already there` : ''}`); go('BR01'); } catch (e: any) { setErr(e.message); } };
  return <>
    <div className="path">Banking › Bank › <b>Import Statement</b></div>
    <div className="ph"><div><h1>Import Bank Statement</h1><p>Download the statement from your bank as CSV (or save the Excel file as CSV), then choose it here. Lines already imported are skipped.</p></div>
      <div className="tools rp-bar">{pick}</div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    <div className="cd"><h2 data-sn="1">Statement file</h2><div className="fg one">
      <input type="file" accept=".csv,.txt,text/csv" onChange={e => file(e.target.files?.[0])} />
      <textarea className="in" rows={4} placeholder="…or paste the statement rows here (with the heading row)" value={text} onChange={e => setText(e.target.value)} /></div></div>
    {text && (headAt < 0 ? <p className="msg bad">No heading row found. The file needs a row with column names such as Date, Narration, Withdrawal, Deposit, Balance.</p> : <div className="cd">
      <h2 data-sn="2">Columns</h2><div className="fg">{FIELDS.map(([k, label]) => <label key={k} className="fld"><span>{label}</span><select className="in" value={map[k] ?? ''} onChange={e => setMap({ ...map, [k]: e.target.value === '' ? undefined as any : +e.target.value })}>
        <option value="">—</option>{head.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></label>)}</div>
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Description</th><th>Ref</th><th className="num">Withdrawal ₹</th><th className="num">Deposit ₹</th><th className="num">Balance ₹</th></tr></thead><tbody>
        {rows.slice(0, 50).map((r, i) => <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.description}</td><td className="code">{r.ref}</td><td className="num">{plain(r.withdrawal)}</td><td className="num">{plain(r.deposit)}</td><td className="num">{r.balance == null ? '' : inr(r.balance)}</td></tr>)}
        {!rows.length && <tr><td colSpan={6} className="empty">No usable lines: check the Date, Withdrawal and Deposit columns.</td></tr>}</tbody></table></div>
      <div className="foot"><span className="note">{rows.length} lines ready{rows.length > 50 ? ' (first 50 shown)' : ''}.</span><span className="r"></span>
        <button className="btn p" disabled={!rows.length || !bank} onClick={doImport}>Import {rows.length} Lines</button></div></div>)}
  </>;
}

export function Cheques({ go }: Ctx) {
  const [f, setF] = useState({ dir: '', status: '' });
  const { data } = useLoad<any[]>('/api/bank/cheques');
  const rows = (data || []).filter(c => (!f.dir || c.direction === f.dir) && (!f.status || c.status === f.status));
  return <>
    <div className="path">Banking › Bank › <b>Cheque Register</b></div>
    <div className="ph"><div><h1>Cheque Register</h1><p>{data ? `${rows.length} cheques` : 'Loading…'}</p></div>
      <div className="tools rp-bar">
        <label className="rp-d"><span>Issued / received</span><select className="in" value={f.dir} onChange={e => setF({ ...f, dir: e.target.value })}><option value="">All</option><option value="issued">Issued</option><option value="received">Received</option></select></label>
        <label className="rp-d"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">All</option><option value="pending">Pending</option><option value="cleared">Cleared</option><option value="cancelled">Cancelled</option></select></label>
        <ExportMenu run={() => csv('Cheque register', [['Date', 'Cheque no', 'Cheque date', 'Bank', 'Party', 'Issued/Received', 'Amount', 'Status', 'Bank date'], ...rows.map(c => [ddmmyyyy(c.date), c.cheque_no, ddmmyyyy(c.cheque_date), c.bank, c.party, c.direction, c.amount, c.status, ddmmyyyy(c.bank_date)])])} /></div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Cheque no.</th><th>Bank</th><th>Party</th><th>Issued / Received</th><th className="num">Amount ₹</th><th>Status</th><th></th></tr></thead><tbody>
      {rows.map(c => <tr key={c.id} className="click" onClick={() => openVoucher(c.voucher_id, c.base_type, go)}><td>{ddmmyyyy(c.date)}<small>{c.number}</small></td><td className="code">{c.cheque_no}{c.cheque_date && <small>dated {ddmmyyyy(c.cheque_date)}</small>}</td>
        <td>{c.bank}</td><td>{c.party}</td><td>{c.direction === 'issued' ? 'Issued' : 'Received'}</td><td className="num">{plain(c.amount)}</td>
        <td><span className={'pill ' + (c.status === 'cleared' ? 'ok' : c.status === 'pending' ? 'warn' : 'bad')}>{c.status[0].toUpperCase() + c.status.slice(1)}</span>{c.bank_date && <small>{ddmmyyyy(c.bank_date)}</small>}</td>
        <td>{c.direction === 'issued' && c.status !== 'cancelled' && <button className="btn t" onClick={e => { e.stopPropagation(); printCheque(c.id, go); }}>Print</button>}</td></tr>)}
      {data && !rows.length && <tr><td colSpan={8} className="empty">No cheques. Cheque details are entered on the bank line of a payment or receipt.</td></tr>}</tbody></table></div></div>
  </>;
}

export function printCheque(lineId: string, go: Ctx['go']) { sessionStorage.setItem('nm_cheque', lineId); go('CQ01'); }

export function PostDated({ go }: Ctx) {
  const [dir, setDir] = useState('');
  const { data } = useLoad<any>('/api/bank/pdc');
  const rows = (data?.rows || []).filter((r: any) => !dir || r.direction === dir);
  const t = data?.totals;
  const due = (d: number) => d <= 0 ? 'Today' : d <= 7 ? `In ${d} day${d > 1 ? 's' : ''}` : `In ${d} days`;
  return <>
    <div className="path">Banking › Bank › <b>Post-dated Cheques</b></div>
    <div className="ph"><div><h1>Post-dated Cheques</h1><p>Cheques dated later than today. They stay out of the books and bank balance until their date.</p></div>
      <div className="tools rp-bar">
        <label className="rp-d"><span>Issued / received</span><select className="in" value={dir} onChange={e => setDir(e.target.value)}><option value="">All</option><option value="issued">Issued</option><option value="received">Received</option></select></label>
        <ExportMenu run={() => csv('Post-dated cheques', [['Cheque date', 'Voucher', 'Cheque no', 'Bank', 'Party', 'Issued/Received', 'Amount'], ...rows.map((r: any) => [ddmmyyyy(r.date), r.number, r.cheque_no, r.bank, r.party, r.direction, r.amount])])} /></div></div>
    {t && <div className="rp-cards">
      <div className="cd"><small>Issued, not yet due</small><b>{inr(t.issued)}</b></div>
      <div className="cd"><small>Issued, due within 7 days</small><b>{inr(t.dueWeekIssued)}</b></div>
      <div className="cd"><small>Received, not yet due</small><b>{inr(t.received)}</b></div>
      <div className="cd"><small>Received, due within 7 days</small><b>{inr(t.dueWeekReceived)}</b></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Cheque date</th><th>Due</th><th>Cheque no.</th><th>Bank</th><th>Party</th><th>Issued / Received</th><th className="num">Amount ₹</th><th></th></tr></thead><tbody>
      {rows.map((r: any) => <tr key={r.id} className="click" onClick={() => openVoucher(r.voucher_id, r.base_type, go)}><td>{ddmmyyyy(r.date)}<small>{r.number}</small></td>
        <td><span className={'pill ' + (r.days <= 7 ? 'warn' : 'ok')}>{due(r.days)}</span></td><td className="code">{r.cheque_no || '—'}</td><td>{r.bank}</td><td>{r.party}</td>
        <td>{r.direction === 'issued' ? 'Issued' : 'Received'}</td><td className="num">{plain(r.amount)}</td>
        <td>{r.direction === 'issued' && <button className="btn t" onClick={e => { e.stopPropagation(); printCheque(r.id, go); }}>Print</button>}</td></tr>)}
      {data && !rows.length && <tr><td colSpan={8} className="empty">No post-dated cheques. Tick "Post-dated" on a payment or receipt dated later than today.</td></tr>}</tbody></table></div></div>
  </>;
}

const mm = (n: number) => n + 'mm';
export function ChequePrint({ toast, go }: Ctx) {
  const [id, setId] = useState(() => sessionStorage.getItem('nm_cheque'));
  const { data: list } = useLoad<any[]>('/api/bank/cheques');
  const issued = (list || []).filter(c => c.direction === 'issued' && c.status !== 'cancelled');
  const pickCq = <label className="rp-d"><span>Cheque</span><select className="in" value={id || ''} onChange={e => { sessionStorage.setItem('nm_cheque', e.target.value); setId(e.target.value); }} style={{ width: 300 }}>
    <option value="">Choose a cheque…</option>{issued.map(c => <option key={c.id} value={c.id}>{c.cheque_no} · {c.party} · {plain(c.amount)}</option>)}</select></label>;
  const { data, err: error } = useLoad<any>(id ? '/api/bank/cheque/' + id : null);
  const [lay, setLay] = useState<any>(null);
  useEffect(() => { if (data) setLay(data.layout); }, [data]);
  useEffect(() => { const st = document.createElement('style'); st.textContent = '@media print{@page{size:202mm 92mm;margin:0}}'; document.head.appendChild(st); return () => st.remove(); }, []);
  if (!id) return <><div className="path">Banking › Bank › <b>Cheque Printing</b></div>
    <div className="ph"><div><h1>Cheque Printing</h1><p>Print the payee, date, amount in figures and in words (Indian system) on the bank's cheque leaf.</p></div><div className="tools rp-bar">{pickCq}</div></div>
    <div className="cd empty">{list && !issued.length ? 'No cheques issued yet. Enter the cheque number on the bank line of a payment.' : 'Choose a cheque above, or use Print in the Cheque Register.'}</div></>;
  if (error) return <div className="cd empty">{String(error)}</div>;
  if (!data || !lay) return <div className="cd empty">Loading…</div>;
  // Split the words over two lines at the nearest space.
  const cut = Math.min(data.words.length, 58); const sp = data.words.length > 58 ? data.words.lastIndexOf(' ', cut) : cut;
  const w1 = data.words.slice(0, sp), w2 = data.words.slice(sp).trim();
  const nudge = (k: string, ax: 'x' | 'y', d: number) => setLay({ ...lay, [k]: { ...lay[k], [ax]: Math.round((lay[k][ax] + d) * 10) / 10 } });
  const save = () => send('PUT', `/api/bank/${data.ledger_id}/cheque-layout`, lay).then(() => toast('Layout saved for ' + data.bank)).catch(e => toast(String(e.message || e)));
  const at = (p: any, extra: any = {}) => ({ position: 'absolute' as const, left: mm(p.x), top: mm(p.y), ...extra });
  const parts: [string, string][] = [['date', 'Date'], ['payee', 'Payee'], ['words1', 'Amount in words'], ['words2', 'Words line 2'], ['figures', 'Amount in figures']];
  return <>
    <div className="path">Banking › Bank › <b>Cheque Printing</b></div>
    <div className="ph"><div><h1>Cheque {data.instrument_no || ''}</h1><p>{data.bank} · {data.number} · {data.payee}</p></div>
      <div className="tools rp-bar">{pickCq}<button className="btn" onClick={() => go('CH01')}>Cheque Register</button><button className="btn" onClick={save}>Save Layout</button><button className="btn p" onClick={() => window.print()}>Print Cheque</button></div></div>
    <div className="cheque-wrap"><div className="cheque" style={{ width: mm(lay.width), height: mm(lay.height) }}>
      {lay.acPayee && <div className="cq-cross" style={at(lay.acPayeeAt)}>A/c Payee</div>}
      <div className="cq-date" style={at(lay.date)}>{data.ddmmyyyy.split('').map((d: string, i: number) => <span key={i} style={{ width: mm(lay.date.spacing) }}>{d}</span>)}</div>
      <div style={at(lay.payee, { width: mm(lay.payee.w) })}>{data.payee}</div>
      <div style={at(lay.words1, { width: mm(lay.words1.w) })}>{w1}</div>
      <div style={at(lay.words2, { width: mm(lay.words2.w) })}>{w2}</div>
      <div className="cq-fig" style={at(lay.figures)}>**{data.figures}/-</div>
    </div></div>
    <div className="cd no-print"><div className="pad"><b>Adjust positions (mm from top-left)</b><p className="muted">Moves are saved per bank account with Save Layout. Test on plain paper first.</p>
      <table className="rp"><tbody>{parts.map(([k, label]) => <tr key={k}><td>{label}</td><td>x {lay[k].x} · y {lay[k].y}</td>
        <td><button className="btn t" onClick={() => nudge(k, 'x', -1)}>←</button> <button className="btn t" onClick={() => nudge(k, 'x', 1)}>→</button> <button className="btn t" onClick={() => nudge(k, 'y', -1)}>↑</button> <button className="btn t" onClick={() => nudge(k, 'y', 1)}>↓</button></td></tr>)}
        <tr><td>A/c Payee crossing</td><td colSpan={2}><label><input type="checkbox" checked={!!lay.acPayee} onChange={e => setLay({ ...lay, acPayee: e.target.checked })} /> Print crossing</label></td></tr></tbody></table></div></div>
  </>;
}

// BR01 Bank Reconciliation, BS01 Import Statement, CH01 Cheque Register.
import { useEffect, useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { inr, plain, csv } from '../lib/report';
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
  useEffect(() => setDates({}), [r]);
  const changed = Object.keys(dates).length;
  const run = async (f: () => Promise<any>, ok: (x: any) => string) => { try { setMsg(''); const x = await f(); toast(ok(x)); reload(); } catch (e: any) { setMsg(e.message); } };
  const save = () => run(() => send('PUT', '/api/bank/reco', { lines: Object.entries(dates).map(([id, bank_date]) => ({ id, bank_date: bank_date || null })) }), x => `${x.updated} bank date(s) saved`);
  if (banks && !banks.length) return <><div className="ph"><div><h1>Bank Reconciliation</h1><p>Create a ledger under Bank Accounts first (Ledgers, LD01).</p></div></div></>;
  return <>
    <div className="path">Banking › Bank › <b>Bank Reconciliation</b></div>
    <div className="ph"><div><h1>Bank Reconciliation</h1><p>{r ? `${r.ledger.name} · as on ${ddmmyyyy(r.asOn)}` : 'Loading…'}</p></div>
      <div className="tools rp-bar">{pick}<label className="rp-d"><span>As on</span><input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => go('BS01')}>Import Statement</button>
        {r && <button className="btn" onClick={() => csv(`BRS ${r.ledger.name} ${r.asOn}`, [['Balance as per books', '', r.books], ['Add: cheques issued but not presented', '', r.notPresented], ['Less: deposits not yet credited', '', r.notCredited], ['Balance as per bank', '', r.asPerBank], [], ['Date', 'Voucher', 'Particulars', 'Deposit', 'Withdrawal', 'Bank date'], ...r.lines.map((l: any) => [ddmmyyyy(l.date), l.number, l.particulars, l.dr || '', l.cr || '', l.bank_date || ''])])}>Excel (CSV)</button>}
        <button className="btn" onClick={() => print()}>Print</button></div></div>
    {(err || msg) && <p className="msg bad" role="alert">{err || msg}</p>}
    {r && <>
      <div className="rp-cards">
        <div className="cd"><span>Balance as per books</span><b>{inr(r.books)}</b></div>
        <div className="cd"><span>Add: issued, not presented</span><b>{inr(r.notPresented)}</b></div>
        <div className="cd"><span>Less: deposited, not credited</span><b>{inr(r.notCredited)}</b></div>
        <div className="cd"><span>Balance as per bank</span><b>{inr(r.asPerBank)}</b>{r.statementBalance && <span title="Books on the statement date, less entries not cleared by then, plus statement lines not yet in the books">Statement {inr(r.statementBalance.value)} on {ddmmyyyy(r.statementBalance.date)} · {r.statementBalance.difference === 0 ? <span className="pill ok">Agrees</span> : <span className="pill bad">Differs by {inr(r.statementBalance.difference)}</span>}</span>}</div>
      </div>
      <div className="cd"><h2>{all ? 'All entries' : 'Entries not yet in the bank'}<label className="chkl" style={{ marginInlineStart: 'auto', fontWeight: 400 }}><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Show cleared too</label></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Particulars</th><th>Voucher</th><th>Cheque / Ref</th><th className="num">Deposit ₹</th><th className="num">Withdrawal ₹</th><th>Bank date</th></tr></thead><tbody>
          {r.lines.map((l: any) => <tr key={l.id}>
            <td>{ddmmyyyy(l.date)}</td><td className="click" onClick={() => openVoucher(l.voucher_id, l.base_type, go)}>{l.particulars}{l.narration && <small>{l.narration}</small>}</td><td className="code">{l.number}</td>
            <td>{l.instrument_no ? <><span className="code">{l.instrument_no}</span><small>{l.mode?.toUpperCase()}</small></> : ''}</td>
            <td className="num">{plain(l.dr)}</td><td className="num">{plain(l.cr)}</td>
            <td><input className="in" type="date" style={{ width: 150 }} min={l.date} value={dates[l.id] ?? l.bank_date ?? ''} onChange={e => setDates({ ...dates, [l.id]: e.target.value })} /></td></tr>)}
          {!r.lines.length && <tr><td colSpan={7} className="empty">Everything up to this date is in the bank.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="note">Enter the date each entry appears in the bank statement. Bank dates can be marked even in a locked period; they do not change the accounts.</span><span className="r"></span>
          <button className="btn p" disabled={!changed} onClick={save}>Save {changed || ''} Bank Date{changed === 1 ? '' : 's'}</button></div></div>
      <div className="cd"><h2>Statement lines not matched yet ({r.unmatchedStatement.length})
        <button className="btn t" disabled={!r.unmatchedStatement.length} onClick={() => run(() => send('POST', `/api/bank/${bank}/auto-match`), x => `${x.matched} matched, ${x.left} left`)}>Auto-match</button></h2>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Description</th><th>Ref</th><th className="num">Deposit ₹</th><th className="num">Withdrawal ₹</th><th>Match to entry</th><th></th></tr></thead><tbody>
          {r.unmatchedStatement.map((s: any) => { const cands = r.lines.filter((l: any) => !l.bank_date && (s.deposit ? l.dr === s.deposit : l.cr === s.withdrawal) && l.date <= s.date);
            return <tr key={s.id}><td>{ddmmyyyy(s.date)}</td><td>{s.description}</td><td className="code">{s.ref}</td><td className="num">{plain(s.deposit)}</td><td className="num">{plain(s.withdrawal)}</td>
              <td>{cands.length ? <select className="in" defaultValue="" onChange={e => e.target.value && run(() => send('POST', `/api/bank/statement/${s.id}/match`, { line_id: e.target.value }), () => 'Matched')}>
                <option value="">Choose…</option>{cands.map((l: any) => <option key={l.id} value={l.id}>{ddmmyyyy(l.date)} · {l.number} · {l.particulars}</option>)}</select>
                : <button className="btn t" onClick={() => go(s.deposit ? 'RV01' : 'PV01')}>Not in books: enter {s.deposit ? 'receipt' : 'payment'}</button>}</td>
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
    <div className="cd"><h2>Statement file</h2><div className="fg one">
      <input type="file" accept=".csv,.txt,text/csv" onChange={e => file(e.target.files?.[0])} />
      <textarea className="in" rows={4} placeholder="…or paste the statement rows here (with the heading row)" value={text} onChange={e => setText(e.target.value)} /></div></div>
    {text && (headAt < 0 ? <p className="msg bad">No heading row found. The file needs a row with column names such as Date, Narration, Withdrawal, Deposit, Balance.</p> : <div className="cd">
      <h2>Columns</h2><div className="fg">{FIELDS.map(([k, label]) => <label key={k} className="fld"><span>{label}</span><select className="in" value={map[k] ?? ''} onChange={e => setMap({ ...map, [k]: e.target.value === '' ? undefined as any : +e.target.value })}>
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
        <button className="btn" onClick={() => csv('Cheque register', [['Date', 'Cheque no', 'Cheque date', 'Bank', 'Party', 'Issued/Received', 'Amount', 'Status', 'Bank date'], ...rows.map(c => [ddmmyyyy(c.date), c.cheque_no, ddmmyyyy(c.cheque_date), c.bank, c.party, c.direction, c.amount, c.status, ddmmyyyy(c.bank_date)])])}>Excel (CSV)</button></div></div>
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Cheque no.</th><th>Bank</th><th>Party</th><th>Issued / Received</th><th className="num">Amount ₹</th><th>Status</th></tr></thead><tbody>
      {rows.map(c => <tr key={c.id} className="click" onClick={() => openVoucher(c.voucher_id, c.base_type, go)}><td>{ddmmyyyy(c.date)}<small>{c.number}</small></td><td className="code">{c.cheque_no}{c.cheque_date && <small>dated {ddmmyyyy(c.cheque_date)}</small>}</td>
        <td>{c.bank}</td><td>{c.party}</td><td>{c.direction === 'issued' ? 'Issued' : 'Received'}</td><td className="num">{plain(c.amount)}</td>
        <td><span className={'pill ' + (c.status === 'cleared' ? 'ok' : c.status === 'pending' ? 'warn' : 'bad')}>{c.status[0].toUpperCase() + c.status.slice(1)}</span>{c.bank_date && <small>{ddmmyyyy(c.bank_date)}</small>}</td></tr>)}
      {data && !rows.length && <tr><td colSpan={7} className="empty">No cheques. Cheque details are entered on the bank line of a payment or receipt.</td></tr>}</tbody></table></div></div>
  </>;
}

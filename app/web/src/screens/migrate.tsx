// MIG1 Move from Tally or Busy (PLT-31): drop every exported file at once; one preview of masters, opening balances and
// vouchers; one press brings it all in. Earlier moves can be undone (their vouchers are cancelled, kept in the edit log).
import { useRef, useState } from 'react';
import { send, useLoad, ddmmyyyy } from '../lib/ui';
import { inr } from '../lib/api';
import type { Ctx } from '../shell/Shell';

const SRC = {
  tally: { label: 'Tally (TallyPrime, ERP 9)', accept: '.xml', steps: ['Gateway of Tally › Export › Masters › All Masters, format XML: groups, ledgers with opening balances, stock items with opening stock.',
    'Display More Reports › Day Book › set the period (F2) › Export (Ctrl+E), format XML: every voucher with its bill-wise details.',
    'Choose both files below. A single "Export Data" XML with masters and vouchers works too.'] },
  busy: { label: 'Busy', accept: '.xlsx,.csv,.txt', steps: ['Masters › Account › List of Accounts, export to Excel with Name, Group, Op. Bal. and Dr/Cr (GSTIN, PAN, address if you want them).',
    'Masters › Item › List of Items, export to Excel (Name, Unit, HSN, GST rate, opening stock).',
    'Display › Account Books › Day Book, export to Excel with Date, Vch Type, Vch No., Account, Debit, Credit, Narration.'] },
} as const;
const ST: Record<string, [string, string]> = { new: ['info', 'Bring in'], exists: ['mute', 'Already in'], skip: ['mute', 'Left out'], error: ['bad', 'Problem'], created: ['ok', 'Brought in'], failed: ['bad', 'Failed'] };
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const money = (n: number) => '₹' + inr(n, 2);

export function Migrate({ toast, go }: Ctx) {
  const [src, setSrc] = useState<'tally' | 'busy'>('tally');
  const [files, setFiles] = useState<{ file_name: string; content: string }[]>([]);
  const [plan, setPlan] = useState<any>(null); const [done, setDone] = useState<any>(null);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [only, setOnly] = useState('');
  const pickRef = useRef<HTMLInputElement>(null);
  const runs = useLoad<any[]>('/api/migrate/runs');
  const preview = async (list: { file_name: string; content: string }[], s = src) => {
    setPlan(null); setDone(null); setMsg(''); if (!list.length) return;
    try { setBusy(true); setPlan(await send('POST', '/api/migrate/preview', { source: s, files: list })); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const add = async (fl: FileList | null) => {
    if (!fl?.length) return;
    try { const more = await Promise.all([...fl].map(async f => ({ file_name: f.name, content: await b64(f) })));
      const list = [...files.filter(x => !more.some(m => m.file_name === x.file_name)), ...more]; setFiles(list); await preview(list); } catch (e: any) { setMsg(e.message); }
  };
  const run = async () => {
    try { setBusy(true); const r = await send('POST', '/api/migrate/run', { source: src, files }); setDone(r); setPlan(null); runs.reload();
      toast(`${r.vouchers.created} vouchers brought in${r.vouchers.failed ? `, ${r.vouchers.failed} failed` : ''}`); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const undo = async (id: string) => { if (!confirm('Cancel every voucher this move brought in? Masters stay.')) return;
    try { const r = await send('POST', `/api/migrate/runs/${id}/undo`, {}); toast(`${r.cancelled} vouchers cancelled`); runs.reload(); setPlan(null); } catch (e: any) { toast(e.message); } };
  const S = SRC[src]; const v = plan?.vouchers; const todo = plan ? v.counts.new + plan.masters.reduce((a: number, m: any) => a + m.counts.new + m.counts.opening, 0) : 0;
  const rows: any[] = done ? done.results : v ? v.rows : []; const shown = only ? rows.filter(r => (r.state || r.status) === only) : rows;
  return <>
    <div className="path">Settings › Setup › <b>Move from Tally or Busy</b></div>
    <div className="ph"><div><h1>Move from Tally or Busy</h1><p>Masters, opening balances and old vouchers in one step. Nothing is saved until you press Bring In.</p></div>
      <div className="tools">{plan && <button className="btn p" disabled={busy || !todo} onClick={run}>{busy ? 'Working…' : 'Bring In Everything'}</button>}</div></div>
    <div className="ent"><div className="col">
      <div className="cd"><h2 data-sn="1">From Which Software</h2><div className="imp-f">
        <div className="seg">{(Object.keys(SRC) as ('tally' | 'busy')[]).map(k => <button key={k} className={src === k ? 'on' : ''} onClick={() => { setSrc(k); setFiles([]); setPlan(null); setDone(null); setMsg(''); }}>{SRC[k].label}</button>)}</div>
        <ol className="note">{S.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <div className="imp-row"><button className="btn" onClick={() => pickRef.current?.click()}>{files.length ? 'Add More Files' : 'Choose Files'}</button>
          <input ref={pickRef} type="file" multiple accept={S.accept} hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
          {files.map(f => <span key={f.file_name} className="code">{f.file_name} <button className="btn t" title="Remove" onClick={() => { const l = files.filter(x => x !== f); setFiles(l); preview(l); }}>×</button></span>)}
          {busy && <span className="note">Reading…</span>}</div>
        {msg && <p className="err">{msg}</p>}
        <p className="note">Old vouchers come in as accounting entries with their bill-wise references, so ledgers, outstanding and the trial balance match. Stock in old invoices is not replayed: bring opening stock as at your start date. Running the same files again adds nothing twice.</p>
      </div></div>
    </div></div>
    {plan && <div className="cd"><h2 data-sn="2">What Will Come In</h2>
      <div className="tw"><table className="rp"><thead><tr><th>File</th><th>Holds</th><th className="num">Masters to add</th><th className="num">Opening balances to set</th><th className="num">Problems</th><th className="num">Vouchers</th></tr></thead>
        <tbody>{plan.files.map((f: any) => { const m = plan.masters.find((x: any) => x.file === f.name);
          return <tr key={f.name}><td className="code">{f.name}</td><td>{[f.masters && (f.masters === 'items' ? 'Items' : f.masters === 'ledgers' ? 'Ledgers' : 'Masters'), f.vouchers && 'Vouchers'].filter(Boolean).join(' and ')}</td>
            <td className="num">{m ? m.counts.new : ''}</td><td className="num">{m ? m.counts.opening : ''}</td><td className="num">{m ? m.counts.error : ''}</td><td className="num">{f.vouchers || ''}</td></tr>; })}</tbody></table></div>
      {plan.openingDifference != null && Math.abs(plan.openingDifference) > 0.004 && <p className="cd-pad note">Opening balances differ by {money(Math.abs(plan.openingDifference))} {plan.openingDifference > 0 ? 'Dr' : 'Cr'} after this. In Tally this is the "Difference in opening balances" line; the Trial Balance shows it until it is put right.</p>}
      {v.counts.new > 0 && <p className="cd-pad">Vouchers from <b>{ddmmyyyy(v.from)}</b> to <b>{ddmmyyyy(v.to)}</b>.</p>}
      <div className="g2">
        <div><table className="rp"><thead><tr><th>Type</th><th className="num">Vouchers</th><th className="num">Amount</th></tr></thead>
          <tbody>{v.byType.map((x: any) => <tr key={x.k}><td>{x.k}</td><td className="num">{x.n}</td><td className="num">{money(x.amount)}</td></tr>)}</tbody></table></div>
        <div><table className="rp"><thead><tr><th>Month</th><th className="num">Vouchers</th><th className="num">Amount</th></tr></thead>
          <tbody>{v.byMonth.map((x: any) => <tr key={x.k}><td>{x.k.split('-').reverse().join('-')}</td><td className="num">{x.n}</td><td className="num">{money(x.amount)}</td></tr>)}</tbody></table></div>
      </div></div>}
    {(v || done) && <div className="cd"><h2 data-sn="3">{done ? 'Result' : 'Vouchers'}
      {done ? null : Object.entries(v.counts).map(([s, n]: any) => <button key={s} className={'btn t' + (only === s ? ' on' : '')} onClick={() => setOnly(only === s ? '' : s)}><span className={'pill ' + ST[s][0]}>{ST[s][1]}</span>&nbsp;{n}</button>)}</h2>
      {done && <p className="cd-pad">{done.masters.map((m: any) => `${m.file}: ${m.created} masters added, ${m.updated} opening balances set`).join(' · ')}{done.masters.length ? ' · ' : ''}
        <b>{done.vouchers.created}</b> vouchers brought in{done.vouchers.onAccount ? ` (${done.vouchers.onAccount} with a bill from before the start kept on account)` : ''}, {done.vouchers.skipped} left out, {done.vouchers.failed} failed.</p>}
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Party / First ledger</th><th className="num">Amount</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>{shown.slice(0, 1000).map((r: any, i: number) => { const s = ST[r.state || r.status];
          return <tr key={i}><td>{ddmmyyyy(r.date)}</td><td>{r.type}</td><td className="code">{r.number}</td><td>{r.party}</td><td className="num">{money(r.amount)}</td><td><span className={'pill ' + s[0]}>{s[1]}</span></td><td className="wr">{r.note}</td></tr>; })}
          {!shown.length && <tr><td colSpan={7} className="note">{done ? 'Every voucher came in without a note.' : 'Nothing to show.'}</td></tr>}</tbody></table></div>
      {done && <p className="cd-pad"><button className="btn t" onClick={() => go('TB01')}>Trial Balance</button><button className="btn t" onClick={() => go('DB01')}>Day Book</button><button className="btn t" onClick={() => go('LD01')}>Ledgers</button></p>}
    </div>}
    <div className="cd"><h2 data-sn="4">Earlier Moves</h2>
      {runs.data?.length ? <table className="rp"><thead><tr><th>On</th><th>From</th><th>Files</th><th className="num">Vouchers kept</th><th className="num">Failed</th><th>By</th><th></th></tr></thead>
        <tbody>{runs.data.map(r => <tr key={r.id}><td>{ddmmyyyy(r.created_at)}</td><td>{r.source === 'busy' ? 'Busy' : 'Tally'}</td><td className="code wr">{r.file_name}</td><td className="num">{r.vouchers}</td><td className="num">{r.counts?.failed ?? 0}</td><td>{r.by}</td>
          <td>{r.vouchers > 0 && <button className="btn t" onClick={() => undo(r.id)}>Undo Vouchers</button>}</td></tr>)}</tbody></table>
        : <p className="cd-pad note">No moves yet.</p>}</div>
  </>;
}

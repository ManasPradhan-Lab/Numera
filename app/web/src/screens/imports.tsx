// IMP1 Import Data (PLT-09): ledgers and items from Excel or CSV, and masters from Tally (XML). Preview first, then import.
import { useState } from 'react';
import { send, useLoad, ddmmyyyy } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const KINDS = [
  { k: 'ledgers', label: 'Ledgers (Excel or CSV)', accept: '.xlsx,.csv,.txt', hint: 'Customers, suppliers, banks and other ledgers, with opening balances.' },
  { k: 'items', label: 'Items (Excel or CSV)', accept: '.xlsx,.csv,.txt', hint: 'Goods and services with HSN/SAC, unit, GST rate, prices and opening stock.' },
  { k: 'tally', label: 'Masters from Tally (XML)', accept: '.xml', hint: 'In Tally: Gateway of Tally › Export › Masters (All Masters), format XML. Groups, ledgers and stock items come across with opening balances and stock.' },
] as const;
const TEMPLATES: Record<string, string[][]> = {
  ledgers: [['Name', 'Group', 'Alias', 'GSTIN', 'PAN', 'Opening Balance', 'Dr/Cr', 'Credit Days', 'Credit Limit', 'Bill-wise', 'Phone', 'Email', 'Address', 'City', 'PIN'],
    ['Patil Constructions', 'Sundry Debtors', 'Patil', '27AAACP1234Q1Z5', '', '118000', 'Dr', '30', '500000', 'Yes', '9800000001', 'accounts@patil.example', '12 FC Road', 'Pune', '411004'],
    ['Shree Cement Agency', 'Sundry Creditors', '', '', 'AAAFS1234K', '50000', 'Cr', '45', '', 'Yes', '', '', '', 'Mumbai', '400001']],
  items: [['Name', 'Code', 'HSN', 'Unit', 'GST Rate', 'Service', 'Sale Rate', 'Purchase Rate', 'Reorder Level', 'Group', 'Opening Qty', 'Opening Rate', 'Godown'],
    ['Cement OPC 53 Grade', 'CEM53', '2523', 'BAG', '28', 'No', '420', '360', '50', 'Cement', '100', '350', ''],
    ['Tile laying service', '', '995454', 'SQF', '18', 'Yes', '28', '', '', '', '', '', '']],
};
const STATE: Record<string, [string, string]> = { new: ['info', 'Add'], opening: ['warn', 'Set opening'], exists: ['mute', 'Already there'], error: ['bad', 'Problem'],
  created: ['ok', 'Added'], updated: ['ok', 'Updated'], skipped: ['mute', 'Skipped'], failed: ['bad', 'Failed'] };
const TYPE: Record<string, string> = { group: 'Group', ledger: 'Ledger', item: 'Item' };

const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });

export function ImportData({ toast, go }: Ctx) {
  const [kind, setKind] = useState<string>('ledgers');
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [plan, setPlan] = useState<any>(null); const [done, setDone] = useState<any>(null);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [only, setOnly] = useState('');
  const { data: runs, reload } = useLoad<any[]>('/api/import/runs');
  const K = KINDS.find(x => x.k === kind)!;
  const pick = async (f?: File) => {
    setPlan(null); setDone(null); setMsg(''); if (!f) return;
    try { setBusy(true); const content = await b64(f); setFile({ name: f.name, content }); setPlan(await send('POST', '/api/import/preview', { kind, file_name: f.name, content })); }
    catch (e: any) { setMsg(e.message); setFile(null); } finally { setBusy(false); }
  };
  const run = async () => {
    if (!file) return;
    try { setBusy(true); const r = await send('POST', '/api/import/run', { kind, file_name: file.name, content: file.content }); setDone(r); setPlan(null); reload();
      toast(`${r.created} added, ${r.updated} updated${r.failed ? `, ${r.failed} failed` : ''}`); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const rows: any[] = done ? done.results : plan ? plan.rows : [];
  const shown = only ? rows.filter(r => (r.state || r.status) === only) : rows;
  const todo = plan ? plan.counts.new + plan.counts.opening : 0;
  const counts: [string, number][] = done ? [['created', done.created], ['updated', done.updated], ['skipped', done.skipped], ['failed', done.failed]]
    : plan ? [['new', plan.counts.new], ['opening', plan.counts.opening], ['exists', plan.counts.exists], ['error', plan.counts.error]] : [];
  return <>
    <div className="path">Settings › Setup › <b>Import Data</b></div>
    <div className="ph"><div><h1>Import Data</h1><p>Bring masters and opening balances from Excel, CSV or Tally. Nothing is saved until you press Import.</p></div>
      <div className="tools">{plan && <button className="btn p" disabled={busy || !todo} onClick={run}>{busy ? 'Importing…' : `Import ${todo} Row${todo === 1 ? '' : 's'}`}</button>}</div></div>
    <div className="cd"><h2 data-sn="1">What to Import</h2><div className="imp-f">
      <div className="seg">{KINDS.map(x => <button key={x.k} className={kind === x.k ? 'on' : ''} onClick={() => { setKind(x.k); setPlan(null); setDone(null); setFile(null); setMsg(''); }}>{x.label}</button>)}</div>
      <p className="note">{K.hint}</p>
      <div className="imp-row"><label className="btn">{file ? 'Choose Another File' : 'Choose File'}<input type="file" accept={K.accept} hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {file && <span className="code">{file.name}</span>}
        {TEMPLATES[kind] && <button className="btn t" onClick={() => csv(`numera-${kind}-template`, TEMPLATES[kind])}>Download Template</button>}
        {busy && <span className="note">Reading…</span>}</div>
      {msg && <p className="err">{msg}</p>}
    </div></div>
    {(plan || done) && <div className="cd"><h2 data-sn="2">{done ? 'Result' : 'Preview'}
      {counts.map(([s, n]) => <button key={s} className={'btn t' + (only === s ? ' on' : '')} onClick={() => setOnly(only === s ? '' : s)}><span className={'pill ' + STATE[s][0]}>{STATE[s][1]}</span>&nbsp;{n}</button>)}</h2>
      {(plan || done) && Math.abs((plan || done).openingDifference) > 0.004 && <p className="cd-pad note">After this import, opening balances differ by ₹{Math.abs((plan || done).openingDifference).toLocaleString('en-IN', { minimumFractionDigits: 2 })} {(plan || done).openingDifference > 0 ? 'Dr' : 'Cr'}. The Trial Balance shows it as the opening difference until the remaining ledgers are in.</p>}
      <div className="tw"><table className="rp"><thead><tr><th className="num">Row</th><th>Type</th><th>Name</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>{shown.map((r: any, i: number) => { const s = STATE[r.state || r.status];
          return <tr key={i}><td className="num">{r.line}</td><td>{TYPE[r.type]}</td><td>{r.name || '—'}</td><td><span className={'pill ' + s[0]}>{s[1]}</span></td><td className="wr">{r.note}</td></tr>; })}
          {!shown.length && <tr><td colSpan={5} className="note">Nothing to show.</td></tr>}</tbody></table></div>
      {done && <p className="cd-pad"><button className="btn t" onClick={() => go(kind === 'items' || kind === 'tally' ? 'IT01' : 'LD01')}>Open {kind === 'items' ? 'Items' : 'Ledgers'}</button><button className="btn t" onClick={() => go('TB01')}>Trial Balance</button></p>}
    </div>}
    <div className="cd"><h2 data-sn="3">Earlier Imports</h2>
      {runs?.length ? <table className="rp"><thead><tr><th>On</th><th>What</th><th>File</th><th className="num">Added</th><th className="num">Updated</th><th className="num">Skipped</th><th className="num">Failed</th><th>By</th></tr></thead>
        <tbody>{runs.map(r => <tr key={r.id}><td>{ddmmyyyy(r.created_at)}</td><td>{KINDS.find(x => x.k === r.kind)?.label}</td><td className="code">{r.file_name}</td>
          <td className="num">{r.counts.created}</td><td className="num">{r.counts.updated}</td><td className="num">{r.counts.skipped}</td><td className="num">{r.counts.failed}</td><td>{r.by}</td></tr>)}</tbody></table>
        : <p className="cd-pad note">No imports yet.</p>}</div>
  </>;
}

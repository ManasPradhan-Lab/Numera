// Shared pieces for report screens: period bar (From, To), CSV export, print, Indian amount format.
import { useEffect, useState } from 'react';
import { useLoad, send } from './ui';

export const money = (n: number) => !n ? '' : Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (n < 0 ? ' Cr' : ' Dr');
export const inr = (n: number) => (n < 0 ? '(' : '') + Math.abs(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (n < 0 ? ')' : '');
export const plain = (n: number) => !n ? '' : Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');

/** Period kept while moving between reports (session only). */
export function usePeriod(single = false) {
  const { data: cos } = useLoad<any[]>('/api/companies');
  const [p, setP] = useState(() => JSON.parse(sessionStorage.getItem('nm_period') || 'null') || { from: '', to: today() });
  useEffect(() => { if (!p.from && cos?.[0]) { const fy = cos[0].fy?.match(/(\d{4})/)?.[1]; if (fy) setP((x: any) => ({ ...x, from: `${fy}-04-01` })); } }, [cos]);
  useEffect(() => { sessionStorage.setItem('nm_period', JSON.stringify(p)); }, [p]);
  const qs = single ? `to=${p.to}` : `from=${p.from}&to=${p.to}`;
  return { p, setP, qs, ready: single ? !!p.to : !!(p.from && p.to) };
}

const iso = (d: Date) => d.toLocaleDateString('en-CA');
/** A period named relative to today ("last month"), worked out on the day a saved view is used. */
export function relPeriod(rel: string, on = new Date()) {
  const y = on.getFullYear(), m = on.getMonth(), t = iso(on);
  const fyY = m >= 3 ? y : y - 1, qStart = Math.floor(((m + 9) % 12) / 3) * 3;   // months since April, rounded to the quarter
  const q0 = new Date(fyY, 3 + qStart, 1);
  switch (rel) {
    case 'today': return { from: t, to: t };
    case 'this_month': return { from: iso(new Date(y, m, 1)), to: t };
    case 'last_month': return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'this_quarter': return { from: iso(q0), to: t };
    case 'last_quarter': return { from: iso(new Date(q0.getFullYear(), q0.getMonth() - 3, 1)), to: iso(new Date(q0.getFullYear(), q0.getMonth(), 0)) };
    case 'this_fy': return { from: `${fyY}-04-01`, to: t };
    case 'last_fy': return { from: `${fyY - 1}-04-01`, to: `${fyY}-03-31` };
  }
  return null;
}
const RELS: [string, string][] = [['today', 'Today'], ['this_month', 'This month'], ['last_month', 'Last month'], ['this_quarter', 'This quarter'], ['last_quarter', 'Last quarter'], ['this_fy', 'This financial year'], ['last_fy', 'Last financial year']];

/** Period bar with quick periods and PLT-16 saved views (period plus any filters the screen passes in `extra`). */
export function PeriodBar({ p, setP, single, onCsv, children, extra, setExtra }: { p: any; setP: (x: any) => void; single?: boolean; onCsv?: () => void; children?: React.ReactNode; extra?: any; setExtra?: (x: any) => void }) {
  const screen = location.hash.replace(/^#\/?/, '') || 'home';
  const { data: views, reload } = useLoad<any[]>(`/api/views?screen=${encodeURIComponent(screen)}`);
  const [pick, setPick] = useState(''); const [saving, setSaving] = useState<{ name: string; rel: string; shared: boolean } | null>(null); const [err, setErr] = useState('');
  const apply = (v: string) => {
    setPick(v); if (!v) return;
    if (v === '+') { setSaving({ name: '', rel: '', shared: false }); return; }
    if (v.startsWith('r:')) { const r = relPeriod(v.slice(2)); if (r) setP(single ? { ...p, to: r.to } : { ...p, ...r }); return; }
    const sv = views?.find(x => x.id === v); if (!sv) return;
    const r = sv.params.rel ? relPeriod(sv.params.rel) : { from: sv.params.from || p.from, to: sv.params.to || p.to };
    if (r) setP(single ? { ...p, to: r.to } : { ...p, ...r }); if (sv.params.extra && setExtra) setExtra(sv.params.extra);
  };
  const save = async () => { try {
    const r = await send('POST', '/api/views', { screen, name: saving!.name, shared: saving!.shared, params: { rel: saving!.rel || null, from: p.from, to: p.to, ...(extra ? { extra } : {}) } });
    setSaving(null); setErr(''); await reload(); setPick(r.id); } catch (e: any) { setErr(e.message); } };
  const mineSel = views?.find(x => x.id === pick && x.mine);
  const remove = async () => { try { await send('DELETE', '/api/views/' + pick); setPick(''); reload(); } catch (e: any) { setErr(e.message); } };
  return <div className="tools rp-bar">{children}
    <label className="rp-d"><span>View</span><select className="in" value={pick} onChange={e => apply(e.target.value)} aria-label="Saved views and quick periods">
      <option value="">Choose…</option><optgroup label="Period">{RELS.map(([k, n]) => <option key={k} value={'r:' + k}>{n}</option>)}</optgroup>
      {views && views.length > 0 && <optgroup label="Saved views">{views.map(v => <option key={v.id} value={v.id}>{v.name}{v.shared ? (v.mine ? ' (shared)' : ` (by ${v.by})`) : ''}</option>)}</optgroup>}
      <option value="+">Save this view…</option></select></label>
    {mineSel && <button className="btn t" onClick={remove} title="Remove this saved view">Remove</button>}
    {!single && <label className="rp-d"><span>From</span><input className="in" type="date" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label>}
    <label className="rp-d"><span>{single ? 'As on' : 'To'}</span><input className="in" type="date" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label>
    {onCsv && <ExportMenu run={onCsv} />}
    <button className="btn" onClick={() => print()}>Print</button>
    {saving && <div className="rp-save"><input className="in" autoFocus maxLength={60} placeholder="Name, e.g. Monthly review" value={saving.name} onChange={e => setSaving({ ...saving, name: e.target.value })} />
      <select className="in" value={saving.rel} onChange={e => setSaving({ ...saving, rel: e.target.value })} aria-label="Period kept as"><option value="">These dates</option>{RELS.map(([k, n]) => <option key={k} value={k}>{n} (moves with the date)</option>)}</select>
      <label className="chkl"><input type="checkbox" checked={saving.shared} onChange={e => setSaving({ ...saving, shared: e.target.checked })} />Share with the team</label>
      <button className="btn p" disabled={!saving.name.trim()} onClick={save}>Save View</button><button className="btn" onClick={() => { setSaving(null); setPick(''); setErr(''); }}>Cancel</button>
      {err && <span className="neg-t">{err}</span>}</div>}</div>;
}

/** How the next csv() call saves: the Export menu sets it, so every report gets Excel, CSV and JSON from one list of rows. */
let exportAs: 'csv' | 'xlsx' | 'json' = 'csv';
const save = (blob: Blob, file: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

/** Export menu for a report: Excel (.xlsx, made by the server), CSV, JSON, and PDF through the print dialog. */
export function ExportMenu({ run, disabled }: { run: () => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const pick = (f: 'csv' | 'xlsx' | 'json' | 'pdf') => { setOpen(false); if (f === 'pdf') { window.print(); return; } exportAs = f; try { run(); } finally { exportAs = 'csv'; } };
  return <span className="xm" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
    <button className="btn" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}>Export ▾</button>
    {open && <span className="xm-m" role="menu">
      <button onClick={() => pick('xlsx')}>Excel<small>.xlsx</small></button><button onClick={() => pick('csv')}>CSV<small>.csv</small></button>
      <button onClick={() => pick('json')}>JSON<small>.json</small></button><button onClick={() => pick('pdf')}>PDF<small>print, save as PDF</small></button></span>}</span>;
}

/** Download rows as a CSV file that opens in Excel (or as .xlsx / .json when chosen from the Export menu). */
export function csv(name: string, rows: (string | number | null | undefined)[][]) {
  if (exportAs === 'json') {
    const [h, ...rest] = rows; const keys = (h || []).map(x => String(x ?? ''));
    save(new Blob([JSON.stringify({ report: name, exported_at: new Date().toISOString(), rows: rest.map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? null]))) }, null, 1)], { type: 'application/json' }), name + '.json'); return;
  }
  if (exportAs === 'xlsx') {
    fetch('/api/export/table', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, rows }) })
      .then(r => r.ok ? r.blob() : r.json().then(j => Promise.reject(new Error(j.error || 'Export failed'))))
      .then(b => save(b, name.replace(/[\\/:*?"<>|]+/g, ' ') + '.xlsx')).catch(e => alert(e.message)); return;
  }
  const esc = (v: any) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Download a file the server makes (return JSON, workbook): the name comes from the server. */
export async function download(url: string, toast?: (m: string) => void) {
  const r = await fetch(url); if (!r.ok) { const j = await r.json().catch(() => ({})); toast?.(j.error || 'Could not make the file'); return; }
  const name = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '')?.[1] || 'download';
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

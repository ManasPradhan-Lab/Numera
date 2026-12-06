// Shared pieces for report screens: period bar (From, To), CSV export, print, Indian amount format.
import { useEffect, useState } from 'react';
import { useLoad } from './ui';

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

export function PeriodBar({ p, setP, single, onCsv, children }: { p: any; setP: (x: any) => void; single?: boolean; onCsv?: () => void; children?: React.ReactNode }) {
  return <div className="tools rp-bar">{children}
    {!single && <label className="rp-d"><span>From</span><input className="in" type="date" value={p.from} onChange={e => setP({ ...p, from: e.target.value })} /></label>}
    <label className="rp-d"><span>{single ? 'As on' : 'To'}</span><input className="in" type="date" value={p.to} onChange={e => setP({ ...p, to: e.target.value })} /></label>
    {onCsv && <button className="btn" onClick={onCsv} title="Download for Excel">Excel (CSV)</button>}
    <button className="btn" onClick={() => print()}>Print</button></div>;
}

/** Download rows as a CSV file that opens in Excel. */
export function csv(name: string, rows: (string | number | null | undefined)[][]) {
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

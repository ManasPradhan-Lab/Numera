// Small shared pieces for screens: JSON calls, amount formats, form fields.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export async function send<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Failed (${r.status})`);
  return j;
}

/** Load a URL; `reload()` fetches again. */
export function useLoad<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState('');
  const reload = useCallback(() => { if (url) api<T>(url).then(d => { setData(d); setErr(''); }).catch(e => setErr(e.message)); }, [url]);
  useEffect(reload, [reload]);
  return { data, err, reload };
}

const f2 = (n: number) => Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 12,34,567.00 Dr / Cr (positive = debit) */
export const drcr = (n: number) => !n ? '—' : `${f2(n)} ${n > 0 ? 'Dr' : 'Cr'}`;
export const amt = (n: number) => !n ? '' : f2(n);

export const Field = ({ label, children, wide, hint }: { label: string; children: ReactNode; wide?: boolean; hint?: string }) =>
  <label className={'fl' + (wide ? ' w' : '')}><span>{label}</span>{children}{hint && <small className="note">{hint}</small>}</label>;

export const ddmmyyyy = (d?: string) => d ? d.slice(0, 10).split('-').reverse().join('-') : '';

/** BUG-11: a line whose item name matches no item must not vanish on save. Throws the lines to fix. */
export function unknownItems(names: string[], find: (n: string) => unknown) {
  const bad = names.map((n, i) => [n || '', i] as const).filter(([n]) => n.trim() && !find(n));
  if (bad.length) throw new Error(bad.map(([n, i]) => `Line ${i + 1}: no item called "${n.trim()}"`).join('; ') + '. Pick it from the list, or add it in Items (IT01).');
}

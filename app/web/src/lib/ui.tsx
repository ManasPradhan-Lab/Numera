// Small shared pieces for screens: JSON calls, amount formats, form fields.
import { useCallback, useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react';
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

// UX-07: one date format everywhere. A browser's date box follows its own language (mm/dd/yyyy on English-US), so dates are typed
// as dd-mm-yyyy in a text box; the calendar button still opens the browser's picker. The value in and out stays yyyy-mm-dd.
const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOk = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
/** Reads 25-04-2026, 25/04/2026, 25.4.26, 25042026, 2026-04-25 or 25-04 (year of the current value or this year). '' when empty, null when not a date. */
export function parseDate(text: string, fallbackYear?: number): string | null {
  const s = text.trim(); if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[-/.\s](\d{1,2})(?:[-/.\s](\d{2}|\d{4}))?$/))) { d = +m[1]; mo = +m[2]; y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : (fallbackYear || new Date().getFullYear()); }
  else if ((m = s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/))) { d = +m[1]; mo = +m[2]; y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; }
  else return null;
  return isoOk(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
}
type DateProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & { value?: string | null; onChange?: (e: { target: { value: string } }) => void };
export function DateInput({ value, onChange, className, min, max, disabled, ...rest }: DateProps) {
  const v = value || ''; const shown = v ? ddmmyyyy(v) : '';
  const [text, setText] = useState(shown); const [bad, setBad] = useState(false); const typing = useRef(false); const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!typing.current) { setText(shown); setBad(false); } }, [shown]);
  const emit = (iso: string) => { if (iso !== v) onChange?.({ target: { value: iso } }); };
  return <span className="dt">
    <input {...rest} className={className} type="text" inputMode="numeric" autoComplete="off" placeholder="dd-mm-yyyy" disabled={disabled} value={text} aria-invalid={bad || undefined}
      title={rest.title || 'dd-mm-yyyy'}
      onChange={e => { typing.current = true; const t = e.target.value; setText(t); const iso = parseDate(t, v ? +v.slice(0, 4) : undefined);
        setBad(iso === null); if (iso !== null && (iso === '' || t.replace(/\D/g, '').length >= 6 || /^\d{4}-/.test(t))) emit(iso); }}
      onBlur={e => { typing.current = false; const iso = parseDate(text, v ? +v.slice(0, 4) : undefined); if (iso === null) { setText(shown); setBad(false); } else { emit(iso); setText(iso ? ddmmyyyy(iso) : ''); setBad(false); } rest.onBlur?.(e); }} />
    <button type="button" className="dt-cal" tabIndex={-1} disabled={disabled} aria-label="Open calendar" onClick={() => { const n = pick.current; if (!n) return; try { (n as any).showPicker(); } catch { n.focus(); } }}>▾</button>
    <input ref={pick} type="date" className="dt-pick" tabIndex={-1} aria-hidden="true" value={v} min={min} max={max} onChange={e => { typing.current = false; emit(e.target.value); }} />
  </span>;
}

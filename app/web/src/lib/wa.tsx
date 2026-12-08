// WA-04: one "Send on WhatsApp" button for screens of other modules (invoice print, payment reminders, payslips, approvals).
// It shows only when the WhatsApp module is on for this company (from /api/auth/me), so those screens never call a
// switched-off module. The send goes through the shared WhatsApp service: consent, the 24-hour window, templates and costs.
import { useEffect, useState } from 'react';
import { send } from './ui';

type Kind = 'invoice' | 'receipt' | 'reminder' | 'payslip' | 'approval' | 'payslips';
let onCache: Promise<boolean> | null = null;
/** True when the WhatsApp module is switched on (cached for the page). */
export function waOn(): Promise<boolean> {
  onCache ??= fetch('/api/auth/me').then(r => r.ok ? r.json() : null).then(j => !!j && !(j.user?.modules_off || []).includes('whatsapp')).catch(() => false);
  return onCache;
}
export function useWaOn() { const [on, setOn] = useState(false); useEffect(() => { let live = true; waOn().then(v => { if (live) setOn(v); }); return () => { live = false; }; }, []); return on; }

const URL: Record<Kind, (id: string) => string> = {
  invoice: id => `/api/wa/send/invoice/${id}`, receipt: id => `/api/wa/send/receipt/${id}`, reminder: id => `/api/wa/send/reminder/${id}`,
  payslip: id => `/api/wa/send/payslip/${id}`, approval: id => `/api/wa/send/approval/${id}`, payslips: () => `/api/wa/send/payslips`,
};
export function waSay(r: any): string {
  if (Array.isArray(r?.sent)) { const ok = r.sent.filter((x: any) => x.status === 'sent').length; return ok ? `Sent to ${ok} approver${ok > 1 ? 's' : ''} on WhatsApp (code ${r.code})` : `Not sent: ${r.sent.map((x: any) => x.error).filter(Boolean)[0] || 'no approver reachable'}`; }
  if (r && 'no_mobile' in r) return `Payslips on WhatsApp: ${r.sent} sent, ${r.failed} failed, ${r.skipped} held, ${r.no_mobile} without a mobile`;
  if (r?.status === 'sent') return `Sent on WhatsApp${r.test_mode ? ' (test mode, nothing left Numera)' : ''}`;
  return `Not sent on WhatsApp: ${r?.error || r?.status || 'unknown reason'}`;
}

/** A button that sends one document on WhatsApp. Hidden when the module is off. */
export function WaButton({ kind, id, body, label = 'Send on WhatsApp', toast, className = 'btn', onDone }: { kind: Kind; id: string; body?: any; label?: string; toast: (m: string) => void; className?: string; onDone?: (r: any) => void }) {
  const on = useWaOn(); const [busy, setBusy] = useState(false);
  if (!on) return null;
  const go = async () => { setBusy(true); try { const r = await send('POST', URL[kind](id), body ?? {}); toast(waSay(r)); onDone?.(r); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <button type="button" className={className} disabled={busy} onClick={go} title="Sends through Numera's WhatsApp service (WhatsApp menu)">{busy ? 'Sending…' : label}</button>;
}

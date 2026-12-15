// JV01 PV01 RV01 CV01 DN01 CN01 RJ01: Voucher Entry. Layout follows the approved Voucher Entry design (design thread).
// Keyboard: F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F10 Reversing; Enter next box; Ctrl+S save; Alt+N add line; Ctrl+Del remove line; Esc back.
import { CustomFields } from '../lib/custom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLoad, send, drcr, ddmmyyyy, DateInput } from '../lib/ui';
import { takeVoucherPrefill } from './flow';
import type { Ctx } from '../shell/Shell';

export const VTYPES: Record<string, { base: string; name: string; key?: string }> = {
  CV01: { base: 'contra', name: 'Contra', key: 'F4' }, PV01: { base: 'payment', name: 'Payment', key: 'F5' }, RV01: { base: 'receipt', name: 'Receipt', key: 'F6' },
  JV01: { base: 'journal', name: 'Journal', key: 'F7' }, SA01: { base: 'sales', name: 'Sales', key: 'F8' }, PA01: { base: 'purchase', name: 'Purchase', key: 'F9' }, CN01: { base: 'creditnote', name: 'Credit Note' }, DN01: { base: 'debitnote', name: 'Debit Note' },
  RJ01: { base: 'revjournal', name: 'Reversing Journal', key: 'F10' },
};
const HINT: Record<string, string> = {
  contra: 'Cash deposited, withdrawn or moved between bank accounts. Every line is a cash or bank ledger.',
  payment: 'Money paid out. Credit the cash or bank ledger; debit the expense or party.',
  receipt: 'Money received. Debit the cash or bank ledger; credit the party or income.',
  sales: 'Sales entered as a voucher (no items). Credit a ledger under Sales Accounts. For item-wise GST invoices use Sales Invoice (SI01).',
  purchase: 'Purchase entered as a voucher (no items). Debit a Purchase or Fixed Asset ledger. For item-wise bills use Purchase Bill (PI01).',
  journal: 'Adjustments that do not involve cash or bank. Debit and credit must match.',
  creditnote: 'Credit a party for a return, discount or rate difference.',
  debitnote: 'Debit a party for a return or a claim.',
  revjournal: 'A provisional entry that reverses itself on the date you give (for example, month-end accruals).',
};
type Line = { ledger: string; dr: string; cr: string; cc: string; note: string; ref_type: string; bill: string; due: string; mode: string; instr: string; fxa: string; rate: string; cost0?: { text: string; amt: number; cost: any[] } };
type Led = { id: string; name: string; group_id: string; group_name: string; closing: number; is_bill_wise: boolean; is_active: boolean; currency?: string | null };
const blankLine = (): Line => ({ ledger: '', dr: '', cr: '', cc: '', note: '', ref_type: 'new', bill: '', due: '', mode: '', instr: '', fxa: '', rate: '' });
const n = (v: string | number) => { const x = parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(x) ? Math.round(x * 100) / 100 : 0; };
const f2 = (x: number) => x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const show = (v: string) => n(v) ? f2(n(v)) : '';
const today = () => new Date().toLocaleDateString('en-CA');
const OPEN_KEY = 'nm_open_voucher';
const PRINT_KEY = 'nm_voucher_print';
/** PRN-06: open the printed voucher (VP01). */
export const openVoucherPrint = (id: string, go: (c: string) => void) => { sessionStorage.setItem(PRINT_KEY, id); go('VP01'); };
const PRINTABLE = ['receipt', 'payment', 'journal', 'contra', 'revjournal'];
/** FLW-06: which bills "Oldest bills first" will settle (the server splits it the same way when saving). */
const fifoNote = (pend: any[] | undefined, side: 'dr' | 'cr', amt: number) => {
  let left = amt; const out: string[] = [];
  for (const p of pend || []) { if (left <= 0) break; if (!((side === 'cr' && p.pending > 0) || (side === 'dr' && p.pending < 0))) continue;
    const t = Math.min(left, Math.abs(p.pending)); out.push(`${p.bill_name} ${f2(t)}`); left = Math.round((left - t) * 100) / 100; }
  return (out.length ? 'Settles ' + out.join(', ') : 'No pending bills on this side') + (left > 0 ? ` · ${f2(left)} on account` : '');
};
/** Ask the voucher screen to open an existing voucher (used by the day book and ledger report). */
export const openVoucher = (id: string, base: string, go: (c: string) => void) => {
  sessionStorage.setItem(OPEN_KEY, id); go(Object.entries(VTYPES).find(([, t]) => t.base === base)?.[0] || 'JV01');
};

export function Voucher({ tab, toast, go }: Ctx) {
  const code = tab && VTYPES[tab] ? tab : 'JV01'; const T = VTYPES[code];
  const { data: ledgers, reload: reLed } = useLoad<Led[]>('/api/ledgers');
  const { data: groups } = useLoad<any[]>('/api/groups');
  const { data: ccs } = useLoad<any[]>('/api/cost-centres');
  const { data: types, reload: reTypes } = useLoad<any[]>('/api/voucher-types');
  const { data: last, reload: reLast } = useLoad<any[]>('/api/vouchers?recent=1&type=' + T.base);
  const { data: tpls, reload: reTpl } = useLoad<any[]>('/api/voucher-templates?type=' + T.base);
  const [tpl, setTpl] = useState({ id: '', amount: '', name: '', fixed: false });
  const { data: branches } = useLoad<any[]>('/api/branches'); const [branch, setBranch] = useState('');
  const [v, setV] = useState({ id: '', number: '', status: '', date: today(), ref: '', narr: '', optional: false, postdated: false, reverse_on: '', lines: [blankLine(), blankLine()] });
  const [errs, setErrs] = useState<string[]>([]); const [focusL, setFocusL] = useState(-1);
  const [pending, setPending] = useState<Record<string, any[]>>({}); const [cancelling, setCancelling] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null); const dirty = useRef(false);

  // groups: walk up to the fixed group code (bank, cash, sd, sc ...)
  const gcode = useMemo(() => {
    const byId = new Map((groups || []).map(g => [g.id, g])); const memo: Record<string, string[]> = {};
    const codes = (id: string): string[] => { if (memo[id]) return memo[id]; const g = byId.get(id); const r = g ? [...(g.code ? [g.code] : []), ...(g.parent_id ? codes(g.parent_id) : [])] : []; return (memo[id] = r); };
    return codes;
  }, [groups]);
  const byName = useMemo(() => new Map((ledgers || []).filter(l => l.is_active).map(l => [l.name.toLowerCase(), l])), [ledgers]);
  const led = (name: string) => byName.get(name.trim().toLowerCase());
  const kind = (l?: Led) => { const c = l ? gcode(l.group_id) : []; return { bank: c.includes('bank') || c.includes('bod'), cash: c.includes('cash'), party: c.includes('sd') || c.includes('sc') }; };
  const ccByName = useMemo(() => new Map((ccs || []).map(c => [c.name.toLowerCase(), c])), [ccs]);
  const vt = types?.find(t => t.base_type === T.base);
  // AI-08: before paying a supplier, say if credit on its bills has not reached GSTR-2B.
  const payees = T.base === 'payment' ? v.lines.map(l => led(l.ledger)).filter(l => l && kind(l).party && gcode(l.group_id).includes('sc')).map(l => l!.id) : [];
  const [risk, setRisk] = useState<Record<string, any>>({});
  useEffect(() => { for (const id of payees) if (!(id in risk)) { setRisk(r => ({ ...r, [id]: null }));
    send('GET', `/api/suppliers/${id}/score`).then(x => setRisk(r => ({ ...r, [id]: x.score }))).catch(() => {}); } }, [payees.join()]);
  const warnPay = payees.map(id => risk[id]).filter((x: any) => x && (x.atRisk > 0 || x.grade === 'C'));
  const nextNo = v.number || (vt ? vt.preview || (vt.prefix + String(vt.next_no).padStart(vt.pad, '0')) : '');

  // open an existing voucher (from the list on the right, the day book or the ledger report)
  const load = (id: string) => send('GET', '/api/vouchers/' + id).then(x => { setErrs([]); setBranch(x.branch_id || ''); setCancelling(null); dirty.current = false; setV({ id: x.id, number: x.number || '', status: x.status, date: x.date, ref: x.ref_no || '', narr: x.narration || '', optional: x.is_optional, postdated: x.is_postdated, reverse_on: x.reverse_on || '',
      lines: x.lines.map((l: any) => ({ ...blankLine(), ledger: l.ledger, dr: l.dr ? String(l.dr) : '', cr: l.cr ? String(l.cr) : '', note: l.narration || '', cc: l.cost.map((c: any) => c.cost_centre).join(', '), cost0: { text: l.cost.map((c: any) => c.cost_centre).join(', '), amt: l.dr || l.cr, cost: l.cost },
        ref_type: l.bills[0]?.ref_type || 'new', bill: l.bills[0]?.bill_name || '', due: l.bills[0]?.due_date || '', mode: l.bank?.mode || '', instr: l.bank?.instrument_no || '', fxa: l.fx ? String(l.fx.amount) : '', rate: l.fx ? String(l.fx.rate) : '' })) }); })
      .catch(e => toast(e.message));
  useEffect(() => { const id = sessionStorage.getItem(OPEN_KEY); if (id) { sessionStorage.removeItem(OPEN_KEY); load(id); } }, []);
  // FLW-05: opened from an invoice or bill with "Receive Payment" / "Pay Bill": party, amount and bill are filled in.
  const prefilled = useRef(false);
  useEffect(() => { const p = takeVoucherPrefill(); if (!p) return; prefilled.current = true; dirty.current = true;
    setV(s => ({ ...s, date: p.date || s.date, narr: p.narr || '', ref: p.ref || '', lines: [...p.lines.map(l => ({ ...blankLine(), ledger: l.ledger, dr: l.dr ? String(l.dr) : '', cr: l.cr ? String(l.cr) : '', ref_type: l.ref_type || 'new', bill: l.bill || '' })), blankLine()] }));
    setTimeout(() => { const e = root.current?.querySelectorAll<HTMLInputElement>('[data-f="ledger"]'); const empty = [...(e || [])].find(x => !x.value); (empty || e?.[0])?.focus(); }, 300); }, []);
  useEffect(() => { if (prefilled.current && ledgers) { prefilled.current = false; v.lines.forEach(l => loadPending(led(l.ledger))); } }, [ledgers]);

  const tot = useMemo(() => { let d = 0, c = 0; v.lines.forEach(l => { d += n(l.dr); c += n(l.cr); }); d = Math.round(d * 100) / 100; c = Math.round(c * 100) / 100; return { d, c, df: Math.round((d - c) * 100) / 100 }; }, [v.lines]);
  const setLine = (i: number, patch: Partial<Line>) => { dirty.current = true; setV(s => {
    const lines = s.lines.map((l, k) => k === i ? { ...l, ...patch } : l);
    if (patch.dr && n(patch.dr)) lines[i].cr = ''; if (patch.cr && n(patch.cr)) lines[i].dr = '';
    const lastL = lines[lines.length - 1]; let d = 0, c = 0; lines.forEach(l => { d += n(l.dr); c += n(l.cr); });
    if (i === lines.length - 1 && lastL.ledger && (n(lastL.dr) || n(lastL.cr)) && Math.round((d - c) * 100)) lines.push(blankLine());
    return { ...s, lines };
  }); };
  const addLine = () => setV(s => ({ ...s, lines: [...s.lines, blankLine()] }));
  const delLine = (i: number) => setV(s => s.lines.length <= 2 ? s : { ...s, lines: s.lines.filter((_, k) => k !== i) });

  // Foreign-currency ledger: rupees = amount × rate, put on the side already used (or the side that balances).
  const setFx = (i: number, patch: { fxa?: string; rate?: string }) => {
    const l = { ...v.lines[i], ...patch }; const inr = Math.round(n(l.fxa) * (Number(l.rate) || 0) * 100) / 100;
    const side = n(l.cr) ? 'cr' : n(l.dr) ? 'dr' : tot.df > 0 ? 'cr' : tot.df < 0 ? 'dr' : ['receipt', 'purchase', 'creditnote'].includes(T.base) ? 'cr' : 'dr';
    setLine(i, { ...patch, ...(inr ? { [side]: String(inr) } : {}) } as any);
  };
  const fetchRate = (i: number, L?: Led) => { if (L?.currency && !v.lines[i].rate) send('GET', `/api/fx/rate/${L.currency}?date=${v.date}`).then(r => r.rate && setLine(i, { rate: String(r.rate) })).catch(() => {}); };

  // pending bills for bill-wise parties (for "against" references)
  const loadPending = (l?: Led) => { if (l?.is_bill_wise && !pending[l.id]) send('GET', `/api/ledgers/${l.id}/pending-bills${v.id ? '?except=' + v.id : ''}`).then(p => setPending(s => ({ ...s, [l.id]: p }))).catch(() => {}); };

  // Focus an empty amount box: offer the amount that balances the voucher.
  const onAmtFocus = (i: number, side: 'dr' | 'cr') => {
    setFocusL(i); const l = v.lines[i]; if (i === 0 || n(l.dr) || n(l.cr) || !tot.df) return;
    if ((tot.df > 0 && side === 'cr') || (tot.df < 0 && side === 'dr')) setLine(i, { [side]: String(Math.abs(tot.df)) } as any);
  };

  const body = (status: 'posted' | 'draft') => {
    const used = v.lines.filter(l => l.ledger.trim() || n(l.dr) || n(l.cr)); const E: string[] = [];
    const lines = used.map((l, i) => {
      const L = led(l.ledger); if (!L) E.push(`Line ${i + 1}: pick a ledger from the list`);
      const amt = n(l.dr) || n(l.cr); if (!amt) E.push(`Line ${i + 1}: enter a debit or credit amount`);
      // ACC-19: one centre per category, comma separated ("Civil, Mehta Tower"); each takes the whole line. A split loaded from a saved voucher is kept as it was.
      const ccNames = l.cc.split(',').map(x => x.trim()).filter(Boolean); const ccs2 = ccNames.map(x => ccByName.get(x.toLowerCase()));
      ccNames.forEach((x, k) => { if (!ccs2[k]) E.push(`Line ${i + 1}: no cost centre called ${x}`); });
      const k = kind(L);
      const fx = L?.currency ? { currency: L.currency, amount: n(l.fxa), rate: Number(l.rate) || 0 } : null;
      if (fx && (!fx.amount || !fx.rate)) E.push(`Line ${i + 1}: ${L!.name} is kept in ${fx.currency}; give the ${fx.currency} amount and the rate`);
      return { ledger_id: L?.id, dr: n(l.dr), cr: n(l.cr), narration: l.note, fx,
        bills: L?.is_bill_wise && amt ? [{ ref_type: l.ref_type, bill_name: l.bill.trim(), due_date: l.due || null, amount: fx ? fx.amount : amt }] : [],
        cost: l.cost0 && l.cost0.text === l.cc && l.cost0.amt === amt ? l.cost0.cost.map((c: any) => ({ cost_centre_id: c.cost_centre_id, amount: c.amount })) : ccs2.filter(Boolean).map(c => ({ cost_centre_id: c!.id, amount: amt })), bank: k.bank && l.mode ? { mode: l.mode, instrument_no: l.instr } : null };
    });
    if (status === 'posted' && tot.df) E.push(`Debit and credit differ by ${f2(Math.abs(tot.df))}`);
    if (T.base === 'revjournal' && !v.reverse_on) E.push('Give the date this entry reverses on');
    return { E, b: { type: T.base, branch_id: branch || null, date: v.date, ref_no: v.ref, narration: v.narr, status, is_optional: v.optional, is_postdated: v.postdated, reverse_on: v.reverse_on || null, lines } };
  };
  const reset = (keepDate: string) => { setV({ id: '', number: '', status: '', date: keepDate, ref: '', narr: '', optional: false, postdated: false, reverse_on: '', lines: [blankLine(), blankLine()] }); setErrs([]); setPending({}); dirty.current = false; };
  const save = async (again: boolean, status: 'posted' | 'draft' = 'posted', print = false, share = false) => {
    const { E, b } = body(status); setErrs(E); if (E.length) { toast('Fix the items in red, then save'); return; }
    try {
      const r = v.id ? await send('PUT', '/api/vouchers/' + v.id, b) : await send('POST', '/api/vouchers', b);
      const total = r.lines.reduce((a: number, l: any) => a + l.dr, 0);
      toast(status === 'draft' ? `Draft saved · ${f2(total)}` : `${r.number} saved · ${f2(total)}`);
      reLast(); reTypes(); reLed();
      if (again || !v.id) reset(v.date); else setV(s => ({ ...s, number: r.number || '', status: r.status }));
      if (print && r.id) { if (share) sessionStorage.setItem('nm_voucher_send', r.id); openVoucherPrint(r.id, go); return; }
      if (!again) setTimeout(() => root.current?.querySelector<HTMLInputElement>('[data-f="ledger"]')?.focus(), 30);
    } catch (e: any) { setErrs([e.message]); toast(e.message); }
  };
  const cancelVoucher = async () => {
    try { await send('POST', `/api/vouchers/${v.id}/cancel`, { reason: cancelling }); toast(`${v.number} cancelled`); setCancelling(null); reset(v.date); reLast(); reLed(); }
    catch (e: any) { setErrs([e.message]); }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const fk = Object.entries(VTYPES).find(([, t]) => t.key === e.key);
      if (fk && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (fk[0] !== code) go(fk[0]); return; }
      if ((e.ctrlKey || e.metaKey) && key === 's') { e.preventDefault(); save(false); return; }
      if (e.altKey && key === 'n') { e.preventDefault(); addLine(); setTimeout(() => { const f = root.current?.querySelectorAll<HTMLInputElement>('[data-f="ledger"]'); f?.[f.length - 1]?.focus(); }, 20); return; }
      if (e.altKey && key === 'd') { e.preventDefault(); save(false, 'draft'); return; }
      const t = e.target as HTMLElement;
      if ((e.ctrlKey || e.metaKey) && (key === 'delete' || key === 'backspace') && t.closest('tbody[data-lines]')) { e.preventDefault(); delLine(+(t.closest('tr') as HTMLElement).dataset.i!); return; }
      if (key === 'escape' && !t.closest('.q')) { if (cancelling != null) setCancelling(null); else go('HOME'); return; }
      if (key === 'enter' && t.matches('input.in, select.in') && root.current?.contains(t)) {
        e.preventDefault();
        const f = [...root.current.querySelectorAll<HTMLElement>('input.in:not([readonly]), select.in, textarea.in')].filter(x => x.offsetParent);
        const tr = t.closest('tr') as HTMLElement | null;
        if (t.dataset.f === 'ledger' && !(t as HTMLInputElement).value && tr && +tr.dataset.i! >= 1 && !tot.df) { root.current.querySelector<HTMLElement>('#f-narr')?.focus(); return; }
        f[f.indexOf(t) + 1]?.focus();
      }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  useEffect(() => { if (innerWidth > 820 && !sessionStorage.getItem(OPEN_KEY)) setTimeout(() => root.current?.querySelector<HTMLInputElement>('[data-f="ledger"]')?.focus(), 60); }, [code]);

  // ACC-17: fill the lines from a saved template, or save the current lines as one.
  const applyTpl = async () => { try {
    const r = await send('POST', `/api/voucher-templates/${tpl.id}/apply`, { amount: n(tpl.amount) });
    dirty.current = true;
    setV(s => ({ ...s, narr: s.narr || r.narration || '', lines: [...r.lines.map((l: any) => ({ ...blankLine(), ledger: l.ledger, dr: l.dr ? String(l.dr) : '', cr: l.cr ? String(l.cr) : '' })), blankLine()] }));
    toast('Lines filled from the template: check them and save');
  } catch (e: any) { toast(e.message); } };
  const saveTpl = async () => {
    const ls = v.lines.filter(l => led(l.ledger) && (n(l.dr) || n(l.cr))).map(l => ({ id: led(l.ledger)!.id, side: n(l.dr) ? 'dr' : 'cr', v: n(l.dr) || n(l.cr) }));
    const total = ls.filter(l => l.side === 'dr').reduce((a, l) => a + l.v, 0);
    const lastOf = (s: string) => ls.map(l => l.side).lastIndexOf(s);
    // Fixed: amounts as entered. Otherwise each line is a share of the total, and the last line on each side balances.
    const lines = ls.map((l, i) => ({ ledger_id: l.id, side: l.side, amount: tpl.fixed ? l.v : null, pct: tpl.fixed || i === lastOf(l.side) ? null : Math.round(l.v / total * 1e6) / 1e4 }));
    try { await send('POST', '/api/voucher-templates', { name: tpl.name, base_type: T.base, narration: v.narr, lines }); toast(`Template "${tpl.name}" saved`); setTpl({ ...tpl, name: '' }); reTpl(); }
    catch (e: any) { toast(e.message); }
  };
  const delTpl = async () => { try { await send('DELETE', '/api/voucher-templates/' + tpl.id); setTpl({ ...tpl, id: '' }); reTpl(); toast('Template removed'); } catch (e: any) { toast(e.message); } };
  const fl = v.lines[focusL]; const FL = fl ? led(fl.ledger) : undefined;
  const ro = v.status === 'cancelled';
  return <div ref={root}>
    <div className="path">Accounting › Vouchers › <b>{T.name}</b></div>
    <div className="ph"><div><h1>{T.name} Voucher{v.id && <> · <span className="code">{v.number || 'Draft'}</span></>}</h1><p>{HINT[T.base]}</p></div>
      <div className="tools"><div className="seg">{Object.entries(VTYPES).map(([c, t]) => <button key={c} className={c === code ? 'on' : ''} title={t.key} onClick={() => c !== code && go(c)}>{t.name}</button>)}</div></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">Voucher Details{v.status && <span className={'pill ' + (v.status === 'posted' ? 'ok' : v.status === 'draft' ? 'info' : 'bad')} style={{ marginInlineStart: 8 }}>{v.status[0].toUpperCase() + v.status.slice(1)}</span>}</h2>
          <div className="fg">
            <label className="fld"><span>Voucher No.</span><input className="in" readOnly value={nextNo} title="Given when saved, from the number series" /></label>
            <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={v.date} disabled={ro} onChange={e => { dirty.current = true; setV({ ...v, date: e.target.value }); }} /></label>
            <label className="fld"><span>Reference / Cheque No.</span><input className="in" maxLength={40} value={v.ref} disabled={ro} onChange={e => setV({ ...v, ref: e.target.value })} /></label>
            {branches && branches.length > 1 && <label className="fld"><span>Branch</span><select className="in" value={branch} disabled={!!v.number} onChange={e => setBranch(e.target.value)}>
              <option value="">{branches.find(b => b.is_head_office)?.name || 'Head office'}</option>{branches.filter(b => !b.is_head_office).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
            {T.base === 'revjournal' && <label className="fld"><span>Reverses On <i>*</i></span><DateInput className="in" value={v.reverse_on} onChange={e => setV({ ...v, reverse_on: e.target.value })} /></label>}
            <label className="fld"><span>Options</span><span className="row"><label className="chkl"><input type="checkbox" checked={v.optional} onChange={e => setV({ ...v, optional: e.target.checked })} />Optional</label>
              <label className="chkl"><input type="checkbox" checked={v.postdated} onChange={e => setV({ ...v, postdated: e.target.checked })} />Post-dated</label></span></label>
          </div></div>
        <div className="cd"><h2 data-sn="2">Lines<button className="btn t" onClick={addLine} title="Alt+N">+ Add Line</button></h2>
          <div className="tw"><table className="lines"><thead><tr><th>#</th><th>Ledger <span className="req-mark">*</span></th><th className="num">Debit ₹</th><th className="num">Credit ₹</th><th className="cc">Cost Centre</th><th className="nt">Line Note</th><th></th></tr></thead>
            <tbody data-lines>{v.lines.map((l, i) => { const L = led(l.ledger); const k = kind(L); const pend = L ? pending[L.id] : undefined;
              return <tr key={i} data-i={i}>
                <td>{i + 1}</td>
                <td className="lg"><input className="in" data-f="ledger" list="nm-ledgers" value={l.ledger} disabled={ro} autoComplete="off" aria-label={`Ledger, line ${i + 1}`}
                  onFocus={() => setFocusL(i)} onChange={e => { setLine(i, { ledger: e.target.value }); loadPending(led(e.target.value)); fetchRate(i, led(e.target.value)); }} />
                  <small>{L ? `${L.group_name} · ${drcr(L.closing)}` : ''}</small>
                  {L?.currency ? <div className="row bw">
                    <small className="code">{L.currency}</small><input className="in num" inputMode="decimal" placeholder={L.currency + ' amount'} value={l.fxa} disabled={ro} onChange={e => setFx(i, { fxa: e.target.value })} aria-label={`${L.currency} amount, line ${i + 1}`} />
                    <small>@ ₹</small><input className="in num" inputMode="decimal" placeholder="Rate ₹" value={l.rate} disabled={ro} onChange={e => setFx(i, { rate: e.target.value })} aria-label={`Rate, line ${i + 1}`} title={'Rupees for 1 ' + L.currency} />
                  </div> : null}
                  {L?.is_bill_wise && (n(l.dr) || n(l.cr)) ? <div className="row bw">
                    <select className="in" value={l.ref_type} onChange={e => { setLine(i, { ref_type: e.target.value }); loadPending(L); }} aria-label="Bill reference type">
                      <option value="new">New bill</option><option value="against">Against bill</option><option value="fifo">Oldest bills first</option><option value="advance">Advance</option><option value="on_account">On account</option></select>
                    {l.ref_type === 'fifo' && <small>{fifoNote(pend, n(l.dr) ? 'dr' : 'cr', n(l.dr) || n(l.cr))}</small>}{!['on_account', 'fifo'].includes(l.ref_type) && <input className="in" list={'nm-bills-' + i} placeholder={l.ref_type === 'new' ? 'Bill no. (blank = voucher no.)' : 'Bill no.'} value={l.bill} onChange={e => setLine(i, { bill: e.target.value })} aria-label="Bill number" />}
                    {l.ref_type === 'new' && <DateInput className="in" value={l.due} onChange={e => setLine(i, { due: e.target.value })} title="Due date" aria-label="Due date" />}
                    <datalist id={'nm-bills-' + i}>{pend?.map(p => <option key={p.bill_name} value={p.bill_name}>{`${drcr(p.pending)} · ${ddmmyyyy(p.bill_date)}`}</option>)}</datalist>
                  </div> : null}
                  {k.bank && (n(l.dr) || n(l.cr)) ? <div className="row bw">
                    <select className="in" value={l.mode} onChange={e => setLine(i, { mode: e.target.value })} aria-label="Payment mode"><option value="">Mode…</option>
                      {['cheque', 'neft', 'rtgs', 'imps', 'upi', 'card', 'dd', 'other'].map(m => <option key={m} value={m}>{m.length <= 4 && m !== 'card' ? m.toUpperCase() : m[0].toUpperCase() + m.slice(1)}</option>)}</select>
                    {l.mode && <input className="in" placeholder={l.mode === 'cheque' ? 'Cheque no.' : 'UTR / ref no.'} value={l.instr} onChange={e => setLine(i, { instr: e.target.value })} aria-label="Instrument number" />}
                  </div> : null}</td>
                <td className="amt"><input className="in num" data-f="dr" inputMode="decimal" disabled={ro} value={l.dr} onFocus={() => onAmtFocus(i, 'dr')} onBlur={e => setLine(i, { dr: n(e.target.value) ? String(n(e.target.value)) : '' })} onChange={e => setLine(i, { dr: e.target.value })} aria-label={`Debit, line ${i + 1}`} /><small>{show(l.dr) && n(l.dr) >= 1000 ? f2(n(l.dr)) : ''}</small></td>
                <td className="amt"><input className="in num" data-f="cr" inputMode="decimal" disabled={ro} value={l.cr} onFocus={() => onAmtFocus(i, 'cr')} onBlur={e => setLine(i, { cr: n(e.target.value) ? String(n(e.target.value)) : '' })} onChange={e => setLine(i, { cr: e.target.value })} aria-label={`Credit, line ${i + 1}`} /><small>{show(l.cr) && n(l.cr) >= 1000 ? f2(n(l.cr)) : ''}</small></td>
                <td className="cc"><input className="in" list="nm-ccs" value={l.cc} disabled={ro} onChange={e => setLine(i, { cc: e.target.value })} autoComplete="off" aria-label={`Cost centre, line ${i + 1}`} /></td>
                <td className="nt"><input className="in" maxLength={80} value={l.note} disabled={ro} onChange={e => setLine(i, { note: e.target.value })} aria-label={`Note, line ${i + 1}`} /></td>
                <td className="x">{v.lines.length > 2 && !ro && <button className="del" onClick={() => delLine(i)} title="Remove line (Ctrl+Del)">✕</button>}</td></tr>; })}</tbody>
            <tfoot><tr className="tot"><td></td><td>Total</td><td className="num">{f2(tot.d)}</td><td className="num">{f2(tot.c)}</td><td className="cc"></td><td className="nt"></td><td></td></tr></tfoot></table></div>
          <ul className="errs">{errs.map((e, i) => <li key={i}>{e}</li>)}</ul>
          {warnPay.length > 0 && <ul className="errs mg-w">{warnPay.map((x: any) => <li key={x.id}><b>{x.name}</b>: supplier score {x.score} ({x.grade}).{x.atRisk > 0 ? ` ₹${f2(x.atRisk)} of GST on ${x.atRiskBills.length} bill${x.atRiskBills.length > 1 ? 's' : ''} is not in your GSTR-2B: consider holding back that much until the supplier reports them.` : ` ${x.reasons[0]}.`} <button className="lnk" onClick={() => go('SS01')}>Supplier Scores</button></li>)}</ul>}
          {cancelling != null ? <div className="foot"><span>Reason for cancelling {v.number}:</span><input className="in" style={{ maxWidth: 320 }} autoFocus value={cancelling} onChange={e => setCancelling(e.target.value)} />
            <span className="r"></span><button className="btn" onClick={() => setCancelling(null)}>Keep</button><button className="btn p" onClick={cancelVoucher} disabled={!cancelling.trim()}>Cancel Voucher</button></div>
          : <div className="foot">{!tot.d && !tot.c ? <span className="pill info">Empty</span> : !tot.df ? <span className="pill ok">Balanced</span> : <span className="pill bad">Difference {f2(Math.abs(tot.df))} {tot.df > 0 ? 'Dr' : 'Cr'}</span>}
            <span className="r"></span>
            {v.id && v.status === 'posted' && <button className="btn t" onClick={() => setCancelling('')}>Cancel Voucher</button>}
            {v.id && v.status !== 'draft' && <button className="btn" onClick={() => openVoucherPrint(v.id, go)} title="Print the voucher (VP01)">Print</button>}
            {v.id && <button className="btn" onClick={() => reset(v.date)}>New</button>}
            {!ro && (!v.id || v.status === 'draft') && <button className="btn" onClick={() => save(false, 'draft')} title="Alt+D">Save as Draft</button>}
            {!ro && <button className="btn" onClick={() => save(true)}>Save and New</button>}
            {!ro && PRINTABLE.includes(T.base) && <button className="btn" onClick={() => save(false, 'posted', true)}>Save and Print</button>}
            {!ro && T.base === 'receipt' && <button className="btn" onClick={() => save(false, 'posted', true, true)} title="Saves, then opens the receipt with the email and WhatsApp box">Save and Send</button>}
            {!ro && <button className="btn p" onClick={() => save(false)}>{v.status === 'draft' ? 'Post' : 'Save'} · Ctrl+S</button>}</div>}
        </div>
        {v.id && <CustomFields key={v.id} entity="voucher" id={v.id} toast={toast} readOnly={ro} />}
        <div className="cd"><h2 data-sn="3">Narration</h2><div className="fg one"><textarea className="in" id="f-narr" maxLength={1000} disabled={ro} placeholder="Why this entry was made" value={v.narr} onChange={e => setV({ ...v, narr: e.target.value })} /></div></div>
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="4">Ledger Balance</h2><dl className="kv">{FL ? <><dt>Ledger</dt><dd>{FL.name}</dd><dt>Group</dt><dd>{FL.group_name}</dd><dt>Current</dt><dd>{drcr(FL.closing)}</dd>
          {FL.is_bill_wise && pending[FL.id] && <><dt>Pending bills</dt><dd>{pending[FL.id].length}</dd></>}</> : <><dt>Click a ledger line to see its balance</dt><dd></dd></>}</dl></div>
        {!ro && <div className="cd"><h2 data-sn="5">Templates</h2><div className="fg one">
          <label className="fld"><span>Template</span><select className="in" value={tpl.id} onChange={e => setTpl({ ...tpl, id: e.target.value })} aria-label="Voucher template">
            <option value="">{tpls?.length ? 'Choose…' : 'None saved yet'}</option>{tpls?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          {tpl.id && <small className="note">{tpls?.find(t => t.id === tpl.id)?.lines.map((l: any) => `${l.side === 'dr' ? 'Dr' : 'Cr'} ${l.ledger} ${l.amount != null ? '₹' + f2(l.amount) : l.pct != null ? l.pct + '%' : '(balance)'}`).join(' · ')}</small>}
          <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="decimal" value={tpl.amount} onChange={e => setTpl({ ...tpl, amount: e.target.value })} aria-label="Template amount" /></label>
          <span className="row"><button className="btn" disabled={!tpl.id} onClick={applyTpl}>Apply</button>{tpl.id && <button className="btn t" onClick={delTpl}>Remove</button>}</span>
          <label className="fld"><span>Save these lines as</span><input className="in" maxLength={80} placeholder="Template name" value={tpl.name} onChange={e => setTpl({ ...tpl, name: e.target.value })} /></label>
          <span className="row"><label className="chkl"><input type="checkbox" checked={tpl.fixed} onChange={e => setTpl({ ...tpl, fixed: e.target.checked })} />Fixed amounts</label>
            <button className="btn" disabled={!tpl.name.trim() || tot.df !== 0 || !tot.d} onClick={saveTpl}>Save as Template</button></span>
        </div></div>}
        <div className="cd"><h2 data-sn="6">Last Entered {T.name} Vouchers</h2><ul className="ls">{last?.length ? last.slice(0, 6).map(x =>
          <li key={x.id}><button onClick={() => load(x.id)}><span className="code">{x.number || 'Draft'}</span><span>{x.party || x.ledgers?.split(', ')[0]}</span><span className="r num">{x.status === 'cancelled' ? 'Cancelled' : f2(x.amount || 0)}</span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
        <div className="cd"><h2 data-sn="7">Keys</h2><ul className="keys"><li><kbd>F4–F9</kbd>Contra, Payment, Receipt, Journal, Sales, Purchase</li><li><kbd>Enter</kbd>Next box</li><li><kbd>Ctrl S</kbd>Save</li><li><kbd>Alt D</kbd>Save as draft</li><li><kbd>Alt N</kbd>Add line</li><li><kbd>Ctrl Del</kbd>Remove line</li><li><kbd>Esc</kbd>Back</li></ul></div>
      </div>
    </div>
    <datalist id="nm-ledgers">{ledgers?.filter(l => l.is_active).map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    <datalist id="nm-ccs">{ccs?.map(c => <option key={c.id} value={c.name} />)}</datalist>
  </div>;
}

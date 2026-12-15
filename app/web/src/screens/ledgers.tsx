// LD01 Ledgers: list with balances, create and edit (parties, banks, expenses...). Ctrl+S saves, Esc closes, Alt+N new.
import { CustomFields } from '../lib/custom';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, drcr, Field } from '../lib/ui';
import type { Ctx } from '../shell/Shell';
import { gstinProblem } from '../../../shared/gstin';
import { LANGS } from '../lib/printlang';
import { DeliveryAddresses } from './flow';

type L = { id: string; name: string; alias: string | null; group_name: string; group_id: string; nature: string; opening: number; closing: number; gstin: string | null; party_type: string | null; system_code: string | null; entries: number };
const BLANK = { name: '', alias: '', group_id: '', opening: '', opening_dc: 'Dr', party_type: '', gstin: '', state_code: '', pan: '', gst_treatment: '', is_bill_wise: false, credit_days: '', credit_limit: '', interest_rate: '', interest_grace: '', phone: '', email: '', address: '', city: '', pin: '', acno: '', ifsc: '', msme_type: '', msme_activity: '', udyam_no: '', currency: '', opening_fx: '', tds_section: '', tcs_code: '' };

export function Ledgers({ toast, tab }: Ctx) {
  // UX-08: Customers (CU01) and Vendors (VE01) open this screen filtered to Sundry Debtors / Sundry Creditors.
  const party = tab === 'CU01' ? { code: 'sd', group: 'Sundry Debtors', title: 'Customers', one: 'Customer' } : tab === 'VE01' ? { code: 'sc', group: 'Sundry Creditors', title: 'Vendors', one: 'Vendor' } : null;
  const [q, setQ] = useState('');
  const { data: rows, reload } = useLoad<L[]>('/api/ledgers');
  const { data: groups } = useLoad<any[]>('/api/groups');
  const { data: currencies } = useLoad<any[]>('/api/currencies');
  const { data: natures } = useLoad<any[]>('/api/tds/natures');
  const { data: states } = useLoad<any[]>('/api/states');
  const { data: chk, reload: reChk } = useLoad<any>('/api/ledgers-opening-check');
  const [edit, setEdit] = useState<any>(null); const [err, setErr] = useState('');

  const open = async (id?: string) => {
    setErr('');
    if (!id) { const g = party && groups?.find(g => g.code === party.code); setEdit({ ...BLANK, ...(g ? { group_id: g.id, party_type: party!.code === 'sd' ? 'customer' : 'supplier', opening_dc: party!.code === 'sd' ? 'Dr' : 'Cr', is_bill_wise: true } : {}) }); return; }
    const l = await send('GET', '/api/ledgers/' + id);
    setEdit({ ...BLANK, ...l, opening: l.opening ? Math.abs(l.opening) : '', opening_dc: l.opening < 0 ? 'Cr' : 'Dr', alias: l.alias || '', party_type: l.party_type || '', gstin: l.gstin || '', state_code: l.state_code || '', pan: l.pan || '', tds_section: l.tds_section || '', tcs_code: l.tcs_code || '',
      gst_treatment: l.gst_treatment || '', credit_days: l.credit_days ?? '', credit_limit: l.credit_limit ?? '', interest_rate: l.interest_rate ?? '', interest_grace: l.interest_grace ?? '', phone: l.contact?.phone || '', email: l.contact?.email || '', address: l.contact?.address || '', city: l.contact?.city || '', pin: l.contact?.pin || '', language: l.contact?.language || 'en', acno: l.bank?.acno || '', ifsc: l.bank?.ifsc || '', msme_type: l.msme_type || '', udyam_no: l.udyam_no || '', currency: l.currency || '', opening_fx: l.opening_fx ? Math.abs(l.opening_fx) : '' });
  };
  const save = async () => {
    try {
      const b = { ...edit, contact: { phone: edit.phone, email: edit.email, address: edit.address, city: edit.city, pin: edit.pin, language: edit.language || 'en' }, bank: edit.acno || edit.ifsc ? { acno: edit.acno, ifsc: edit.ifsc } : null };
      const r = edit.id ? await send('PUT', '/api/ledgers/' + edit.id, b) : await send('POST', '/api/ledgers', b);
      toast(`Saved ${r.name}`); setEdit(null); reload(); reChk();
    } catch (e: any) { setErr(e.message); }
  };
  const del = async () => { try { await send('DELETE', '/api/ledgers/' + edit.id); toast('Deleted'); setEdit(null); reload(); reChk(); } catch (e: any) { setErr(e.message); } };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); open(); }
      else if (edit && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (edit && e.key === 'Escape') setEdit(null);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const inParty = (r: L) => !party || r.group_name === party.group || groups?.some(g => g.name === r.group_name && (g.code === party.code || g.parent === party.group));
  const shown = useMemo(() => (rows || []).filter(r => inParty(r)).filter(r => !q || (r.name + ' ' + (r.alias || '') + ' ' + r.group_name + ' ' + (r.gstin || '')).toLowerCase().includes(q.toLowerCase())), [rows, q, groups, tab]);
  const grp = groups?.find(g => g.id === edit?.group_id);
  const isParty = grp && ['sd', 'sc'].includes(grp.code) || ['Sundry Debtors', 'Sundry Creditors'].includes(grp?.parent);
  const isBank = grp && (grp.code === 'bank' || grp.code === 'bod');
  const set = (k: string) => (e: any) => setEdit({ ...edit, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return <>
    <div className="path">{party ? (party.code === 'sd' ? 'Sales' : 'Purchase') : 'Accounting'} › Masters › <b>{party ? party.title : 'Ledgers'}</b></div>
    <div className="ph"><div><h1>{party ? party.title : 'Ledgers'}</h1><p>{rows ? (party ? `${shown.length} ${party.title.toLowerCase()} · ledgers under ${party.group}` : `${rows.length} ledgers`) : 'Loading…'}{chk && chk.difference !== 0 && <> · <span className="pill warn">Opening difference {drcr(chk.difference)}</span></>}</p></div>
      <div className="tools"><div className="tbar"><input placeholder="Search name, group or GSTIN" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button className="btn p" onClick={() => open()} title="Alt+N"><Icon k="plus" />{party ? 'New ' + party.one : 'New Ledger'}</button></div></div>
    <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Ledger</th><th>Under</th><th>GSTIN</th><th className="num">Opening</th><th className="num">Closing</th><th className="num">Entries</th></tr></thead>
        <tbody>{shown.map(r => <tr key={r.id} className={'click' + (edit?.id === r.id ? ' sel' : '')} onClick={() => open(r.id)}>
          <td><b>{r.name}</b>{r.alias && <small className="note"> · {r.alias}</small>}{r.system_code && <> <span className="pill">Numera</span></>}</td>
          <td>{r.group_name || 'Primary'}</td><td className="code">{r.gstin}</td><td className="num">{drcr(r.opening)}</td><td className="num">{drcr(r.closing)}</td><td className="num">{r.entries || ''}</td></tr>)}
          {rows && !shown.length && <tr><td colSpan={6} className="empty">No ledgers match.</td></tr>}</tbody></table></div></div>
      {edit && <div className="cd"><h2 data-sn="1">{edit.id ? 'Edit ledger' : 'New ledger'}<span className="note" style={{ marginInlineStart: 'auto' }}><kbd className="k">Ctrl S</kbd> save · <kbd className="k">Esc</kbd> close</span></h2>
        {err && <p className="msg bad" role="alert">{err}</p>}
        <div className="frm">
          <Field label="Name" wide><input autoFocus value={edit.name} onChange={set('name')} disabled={!!edit.system_code} /></Field>
          <Field label="Under (group)"><select value={edit.group_id} onChange={e => { const g = groups?.find(x => x.id === e.target.value);
            const pt = g?.code === 'sd' ? 'customer' : g?.code === 'sc' ? 'supplier' : edit.party_type;
            // UX-02: a new ledger's opening side follows its group (liabilities and income are Cr) until the user picks one
            const dc = !edit.id && g ? (['L', 'I'].includes(g.nature) ? 'Cr' : 'Dr') : edit.opening_dc;
            setEdit({ ...edit, group_id: e.target.value, party_type: pt, opening_dc: dc, is_bill_wise: g && ['sd', 'sc'].includes(g.code) ? true : edit.is_bill_wise }); }} disabled={edit.system_code === 'pl'}><option value="">Choose…</option>
            {groups?.map(g => <option key={g.id} value={g.id}>{g.parent ? '  ' + g.name + ' (' + g.parent + ')' : g.name}</option>)}</select></Field>
          <Field label="Alias"><input value={edit.alias} onChange={set('alias')} /></Field>
          <Field label="Opening balance" hint="As on the books start date"><div className="row"><input inputMode="decimal" value={edit.opening} onChange={set('opening')} /><select value={edit.opening_dc} onChange={set('opening_dc')} style={{ width: 70 }}><option>Dr</option><option>Cr</option></select></div></Field>
          {!edit.system_code && <Field label="Currency" hint={edit.entries ? 'Cannot change once the ledger has entries' : 'For export customers, import suppliers and foreign bank accounts'}><select value={edit.currency} onChange={set('currency')} disabled={!!edit.entries}>
            <option value="">INR (rupees)</option>{currencies?.filter(c => c.code !== 'INR').map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></Field>}
          {edit.currency && <Field label={'Opening in ' + edit.currency} hint={'Same Dr/Cr side; rupee opening above'}><input inputMode="decimal" value={edit.opening_fx} onChange={set('opening_fx')} /></Field>}
          {isParty && <>
            <Field label="Party type"><select value={edit.party_type} onChange={set('party_type')}><option value="">—</option><option value="customer">Customer</option><option value="supplier">Supplier</option><option value="both">Both</option></select></Field>
            <Field label="GSTIN" hint={(edit.gstin.length === 15 && gstinProblem(edit.gstin)) || 'State and PAN are filled from it'}><input value={edit.gstin} onChange={e => setEdit({ ...edit, gstin: e.target.value.toUpperCase() })} maxLength={15} /></Field>
            {edit.gstin.length === 15 && gstinProblem(edit.gstin) && <Field label="Save with this GSTIN" hint="Only if it is exactly as printed on the party's bill"><input type="checkbox" checked={!!edit.accept_gstin} onChange={e => setEdit({ ...edit, accept_gstin: e.target.checked })} /></Field>}
            <Field label="GST registration type"><select value={edit.gst_treatment} onChange={set('gst_treatment')}><option value="">—</option><option value="regular">Regular</option><option value="composition">Composition</option><option value="unregistered">Unregistered</option><option value="consumer">Consumer</option><option value="sez">SEZ</option><option value="overseas">Overseas</option><option value="deemed_export">Deemed export</option></select></Field>
            <Field label="State"><select value={edit.state_code} onChange={e => { const v = e.target.value; setEdit({ ...edit, state_code: v, ...(v === '96' && ['', 'unregistered', 'consumer', 'regular'].includes(edit.gst_treatment) ? { gst_treatment: 'overseas', gstin: '' } : {}) }); }}><option value="">—</option>{states?.map(s => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></Field>
            <Field label="PAN"><input value={edit.pan} onChange={e => setEdit({ ...edit, pan: e.target.value.toUpperCase() })} maxLength={10} /></Field>
            <Field label="TDS on bills from this party" hint={edit.tds_section && !edit.pan ? 'No PAN: TDS at the higher rate (20%)' : 'Nature of payment under section 393'}><select value={edit.tds_section} onChange={set('tds_section')}><option value="">No TDS</option>
              {natures?.filter(n => n.kind === 'tds').map(n => <option key={n.key} value={n.key}>{n.name} ({n.old}) · {n.rateInd != null ? n.rateInd + '%/' : ''}{n.rate}%</option>)}</select></Field>
            <Field label="TCS on sales to this party" hint="Section 394, collected on the invoice"><select value={edit.tcs_code} onChange={set('tcs_code')}><option value="">No TCS</option>
              {natures?.filter(n => n.kind === 'tcs').map(n => <option key={n.key} value={n.key}>{n.name} · {n.rate}%</option>)}</select></Field>
            <Field label="Credit days"><input inputMode="numeric" value={edit.credit_days} onChange={set('credit_days')} /></Field>
            <Field label="Interest on overdue % a year"><input inputMode="decimal" value={edit.interest_rate} onChange={set('interest_rate')} placeholder="Company default" /></Field>
            <Field label="Interest grace days"><input inputMode="numeric" value={edit.interest_grace} onChange={set('interest_grace')} /></Field>
            <Field label="Credit limit"><input inputMode="decimal" value={edit.credit_limit} onChange={set('credit_limit')} /></Field>
            <Field label="Address" wide hint="Printed on invoices; needed for e-invoices and e-way bills"><input value={edit.address} onChange={set('address')} maxLength={100} /></Field>
            <Field label="City / Place"><input value={edit.city} onChange={set('city')} maxLength={50} /></Field>
            <Field label="PIN code"><input inputMode="numeric" value={edit.pin} onChange={set('pin')} maxLength={6} /></Field>
            <Field label="Phone"><input value={edit.phone} onChange={set('phone')} /></Field>
            <Field label="Language"><select value={edit.language || 'en'} onChange={set('language')}>{Object.entries(LANGS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
            <Field label="Email"><input value={edit.email} onChange={set('email')} /></Field>
            <Field label="MSME (Udyam) status" hint="Micro and small suppliers must be paid within 45 days"><select value={edit.msme_type} onChange={set('msme_type')}><option value="">Not MSME / not known</option><option value="micro">Micro</option><option value="small">Small</option><option value="medium">Medium</option></select></Field>
            {edit.msme_type && <Field label="Udyam registered for" hint="Traders are outside the 45-day rule"><select value={edit.msme_activity || ''} onChange={set('msme_activity')}><option value="">Manufacturing or services</option><option value="manufacturing">Manufacturing</option><option value="services">Services</option><option value="trading">Trading (rule does not apply)</option></select></Field>}
            {edit.msme_type && <Field label="Udyam registration no."><input value={edit.udyam_no} onChange={e => setEdit({ ...edit, udyam_no: e.target.value.toUpperCase() })} placeholder="UDYAM-MH-26-0012345" maxLength={19} /></Field>}
            <label className="chkl fl w"><input type="checkbox" checked={edit.is_bill_wise} onChange={set('is_bill_wise')} />Keep bill-by-bill details (for ageing and pending bills)</label>
          </>}
          {isBank && <><Field label="Account number"><input value={edit.acno} onChange={set('acno')} /></Field><Field label="IFSC"><input value={edit.ifsc} onChange={e => setEdit({ ...edit, ifsc: e.target.value.toUpperCase() })} maxLength={11} /></Field></>}
        </div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button>
          {edit.id && !edit.system_code && <button className="btn t r" onClick={del}>Delete</button>}</div>
        {edit.id && <CustomFields key={edit.id} entity="ledger" id={edit.id} toast={toast} />}
        {edit.id && isParty && <DeliveryAddresses key={'da' + edit.id} ledgerId={edit.id} party={edit.name} toast={toast} />}
      </div>}
    </div>
  </>;
}

// NS01 Number Series; GS01 GSTINs and Branches. Owner only for changes.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, Field, DateInput } from '../lib/ui';
import { gstinProblem } from '../../../shared/gstin';
import type { Ctx } from '../shell/Shell';

export function NumberSeries({ toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/number-series');
  const { data: branches } = useLoad<any[]>('/api/branches');
  const [edit, setEdit] = useState<any>(null); const [err, setErr] = useState('');
  const sample = (e: any, fy = '26-27') => (e.prefix || '').replace('{FY}', fy) + String(e.next_no || 1).padStart(+e.pad || 4, '0') + (e.suffix || '').replace('{FY}', fy);
  const save = async () => { try { setErr('');
    if (edit.id) await send('PUT', '/api/number-series/' + edit.id, edit); else await send('POST', '/api/number-series', edit);
    toast('Number series saved'); setEdit(null); reload(); } catch (e: any) { setErr(e.message); } };
  return <>
    <div className="path">Settings › Setup › <b>Number Series</b></div>
    <div className="ph"><div><h1>Number Series</h1><p>How each voucher type is numbered. Put {'{FY}'} in the prefix for the year (SI/{'{FY}'}/ gives SI/26-27/0001). GST allows up to 16 characters.</p></div>
      <div className="tools"><button className="btn p" onClick={() => setEdit({ voucher_type_id: rows?.[0]?.voucher_type_id, branch_id: '', prefix: '', suffix: '', pad: 4, reset_yearly: true })}>New Series</button></div></div>
    <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Voucher type</th><th>Branch / GSTIN</th><th>Format</th><th>Next number</th><th className="num">Used</th><th>Restarts yearly</th></tr></thead><tbody>
        {rows?.map(s => <tr key={s.id} className={'click' + (edit?.id === s.id ? ' sel' : '')} onClick={() => { setErr(''); setEdit({ ...s }); }}>
          <td><b>{s.type}</b>{s.is_default && <small>Default</small>}</td><td>{s.branch || 'All branches'}{s.gstin && <small className="code">{s.gstin}</small>}</td>
          <td className="code">{s.prefix}{'#'.repeat(s.pad)}{s.suffix}</td><td className="code">{sample(s, s.fy || '26-27')}</td><td className="num">{s.used || ''}</td><td>{s.reset_yearly ? 'Yes' : 'No'}</td></tr>)}</tbody></table></div></div>
      {edit && <div className="cd"><h2 data-sn="1">{edit.id ? `${edit.type} series` : 'New series'}</h2>
        {err && <p className="msg bad" role="alert">{err}</p>}
        <div className="frm">
          {!edit.id && <><Field label="Voucher type"><select value={edit.voucher_type_id} onChange={e => setEdit({ ...edit, voucher_type_id: e.target.value })}>
            {[...new Map((rows || []).map(r => [r.voucher_type_id, r.type])).entries()].map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>
            <Field label="Branch" hint="A branch with its own GSTIN needs its own invoice series"><select value={edit.branch_id} onChange={e => setEdit({ ...edit, branch_id: e.target.value })}><option value="">Choose…</option>
              {branches?.filter(b => !b.is_head_office).map(b => <option key={b.id} value={b.id}>{b.name}{b.gstin ? ` (${b.gstin})` : ''}</option>)}</select></Field></>}
          <Field label="Prefix"><input value={edit.prefix} onChange={e => setEdit({ ...edit, prefix: e.target.value })} maxLength={12} /></Field>
          <Field label="Suffix"><input value={edit.suffix} onChange={e => setEdit({ ...edit, suffix: e.target.value })} maxLength={8} /></Field>
          <Field label="Digits"><input inputMode="numeric" value={edit.pad} onChange={e => setEdit({ ...edit, pad: e.target.value })} /></Field>
          {edit.id && <Field label="Next number this year" hint="Can only move forward"><input inputMode="numeric" value={edit.next_no} onChange={e => setEdit({ ...edit, next_no: e.target.value })} /></Field>}
          <label className="chkl fl w"><input type="checkbox" checked={edit.reset_yearly} onChange={e => setEdit({ ...edit, reset_yearly: e.target.checked })} />Start again from 1 every financial year</label>
          <p className="note fl w">Next number will look like <b className="code">{sample(edit)}</b></p>
        </div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button></div></div>}
    </div>
  </>;
}

export function Branches({ toast }: Ctx) {
  const { data: regs, reload: reRegs } = useLoad<any[]>('/api/gst-registrations');
  const { data: branches, reload } = useLoad<any[]>('/api/branches');
  const { data: states } = useLoad<any[]>('/api/states');
  const [g, setG] = useState<any>(null); const [b, setB] = useState<any>(null); const [err, setErr] = useState('');
  const run = async (f: () => Promise<any>, ok: string) => { try { setErr(''); await f(); toast(ok); setG(null); setB(null); reload(); reRegs(); } catch (e: any) { setErr(e.message); } };
  return <>
    <div className="path">Settings › Setup › <b>GSTINs and Branches</b></div>
    <div className="ph"><div><h1>GSTINs and Branches</h1><p>One company can hold several GST registrations (one per state) and many branches. A branch's GSTIN goes on its invoices and returns.</p></div>
      <div className="tools"><button className="btn" onClick={() => { setErr(''); setB(null); setG({ gstin: '', valid_from: '', reg_type: 'regular', return_freq: 'monthly' }); }}>Add GSTIN</button>
        <button className="btn p" onClick={() => { setErr(''); setG(null); setB({ code: '', name: '', state_code: '', gst_registration_id: '' }); }}>Add Branch</button></div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    {(g || b) && <div className="cd"><h2 data-sn="1">{g ? (g.id ? 'GST registration' : 'Add GST registration') : (b.id ? 'Branch' : 'Add branch')}</h2>
      {g && <div className="frm">
        <Field label="GSTIN" hint={(!g.id && g.gstin.length === 15 && gstinProblem(g.gstin)) || undefined}><input value={g.gstin} disabled={!!g.id} maxLength={15} onChange={e => setG({ ...g, gstin: e.target.value.toUpperCase() })} /></Field>
        <Field label="Registration type"><select value={g.reg_type} onChange={e => setG({ ...g, reg_type: e.target.value })}>{[['regular', 'Regular'], ['composition', 'Composition'], ['sez_unit', 'SEZ unit'], ['casual', 'Casual taxable person'], ['isd', 'Input service distributor']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field label="Effective from"><DateInput value={g.valid_from} onChange={e => setG({ ...g, valid_from: e.target.value })} /></Field>
        <Field label="Returns"><select value={g.return_freq} onChange={e => setG({ ...g, return_freq: e.target.value })}><option value="monthly">Monthly</option><option value="qrmp">Quarterly (QRMP)</option></select></Field>
        <Field label="Trade name"><input value={g.trade_name || ''} onChange={e => setG({ ...g, trade_name: e.target.value })} /></Field>
        <label className="chkl fl"><input type="checkbox" checked={!!g.einvoice_on} onChange={e => setG({ ...g, einvoice_on: e.target.checked })} />e-Invoicing applies</label></div>}
      {b && <div className="frm">
        <Field label="Code"><input value={b.code} maxLength={12} onChange={e => setB({ ...b, code: e.target.value.toUpperCase() })} /></Field>
        <Field label="Name"><input value={b.name} onChange={e => setB({ ...b, name: e.target.value })} /></Field>
        <Field label="GSTIN"><select value={b.gst_registration_id || ''} onChange={e => setB({ ...b, gst_registration_id: e.target.value })}><option value="">None</option>{regs?.map(r => <option key={r.id} value={r.id}>{r.gstin} · {r.state}</option>)}</select></Field>
        <Field label="State" hint="Taken from the GSTIN when one is chosen"><select value={b.state_code || ''} onChange={e => setB({ ...b, state_code: e.target.value })}><option value="">—</option>{states?.map(s => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}</select></Field></div>}
      <div className="fbar"><button className="btn p" onClick={() => g ? run(() => g.id ? send('PUT', '/api/gst-registrations/' + g.id, g) : send('POST', '/api/gst-registrations', g), 'GSTIN saved')
        : run(() => b.id ? send('PUT', '/api/branches/' + b.id, b) : send('POST', '/api/branches', b), 'Branch saved')}>Save</button><button className="btn" onClick={() => { setG(null); setB(null); }}>Close</button></div></div>}
    <div className="cd"><h2 data-sn="2">GST registrations</h2><div className="tw"><table className="rp"><thead><tr><th>GSTIN</th><th>State</th><th>Type</th><th>Returns</th><th>From</th><th>e-Invoice</th></tr></thead><tbody>
      {regs?.map(r => <tr key={r.id} className="click" onClick={() => { setB(null); setG({ ...r }); }}><td className="code">{r.gstin}</td><td>{r.state}</td><td>{r.reg_type}</td><td>{r.return_freq === 'qrmp' ? 'Quarterly' : 'Monthly'}</td><td>{ddmmyyyy(r.valid_from)}</td><td>{r.einvoice_on ? 'Yes' : 'No'}</td></tr>)}
      {regs && !regs.length && <tr><td colSpan={6} className="empty">No GSTIN added yet.</td></tr>}</tbody></table></div></div>
    <div className="cd"><h2 data-sn="3">Branches</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Branch</th><th>State</th><th>GSTIN</th><th className="num">Vouchers</th></tr></thead><tbody>
      {branches?.map(x => <tr key={x.id} className="click" onClick={() => { setG(null); setB({ ...x, gst_registration_id: x.gst_registration_id || '' }); }}><td className="code">{x.code}</td><td><b>{x.name}</b>{x.is_head_office && <small>Head office</small>}</td><td>{x.state}</td><td className="code">{x.gstin}</td><td className="num">{x.vouchers || ''}</td></tr>)}</tbody></table></div></div>
  </>;
}

/** CP01 Company Profile: names, PAN and the address printed on invoices (needed for e-invoices and e-way bills). */
export function CompanyProfile({ toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/company/profile');
  const [f, setF] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { if (data) setF({ ...data, address: { line1: '', line2: '', city: '', pin: '', ...(data.address || {}) } }); }, [data]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const setA = (k: string) => (e: any) => setF({ ...f, address: { ...f.address, [k]: e.target.value } });
  const save = async () => { try { setErr(''); await send('PUT', '/api/company/profile', f); toast('Company profile saved'); reload(); } catch (e: any) { setErr(e.message); } };
  return <>
    <div className="path">Settings › Setup › <b>Company Profile</b></div>
    <div className="ph"><div><h1>Company Profile</h1><p>Names, PAN and address as printed on invoices. The address and PIN code are needed for e-invoices and e-way bills.</p></div></div>
    {f && <div className="cd"><h2 data-sn="1">{f.name}</h2>
      {err && <p className="msg bad" role="alert">{err}</p>}
      <div className="frm">
        <Field label="Trade name"><input value={f.name || ''} onChange={set('name')} /></Field>
        <Field label="Legal name" hint="As on the PAN and GST registration"><input value={f.legal_name || ''} onChange={set('legal_name')} /></Field>
        <Field label="PAN"><input value={f.pan || ''} onChange={e => setF({ ...f, pan: e.target.value.toUpperCase() })} maxLength={10} /></Field>
        <Field label="CIN / LLPIN"><input value={f.cin || ''} onChange={e => setF({ ...f, cin: e.target.value.toUpperCase() })} maxLength={21} /></Field>
        <Field label="IEC (exports)"><input value={f.iec || ''} onChange={e => setF({ ...f, iec: e.target.value.toUpperCase() })} maxLength={10} aria-label="Importer-Exporter Code" /></Field>
        <Field label="Address line 1" wide><input value={f.address.line1} onChange={setA('line1')} maxLength={100} /></Field>
        <Field label="Address line 2" wide><input value={f.address.line2} onChange={setA('line2')} maxLength={100} /></Field>
        <Field label="City / Place"><input value={f.address.city} onChange={setA('city')} maxLength={50} /></Field>
        <Field label="PIN code"><input inputMode="numeric" value={f.address.pin} onChange={setA('pin')} maxLength={6} /></Field>
        <Field label="State" hint="Set when the company was created"><input value={f.state || ''} disabled /></Field>
        <Field label="Phone"><input value={f.phone || ''} onChange={set('phone')} /></Field>
        <Field label="Email"><input value={f.email || ''} onChange={set('email')} /></Field>
      </div>
      <div className="fbar"><button className="btn p" onClick={save}>Save</button></div></div>}
  </>;
}

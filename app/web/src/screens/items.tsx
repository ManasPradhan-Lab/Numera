// IT01 Items: goods and services with HSN/SAC, GST rate history, units and conversions, groups; GD01 Godowns.
import { CustomFields } from '../lib/custom';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, ddmmyyyy, DateInput } from '../lib/ui';
import { plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const BLANK = { name: '', code: '', is_service: false, hsn: '', uqc: 'NOS', group_id: '', sale_rate: '', purchase_rate: '', reorder_level: '', reorder_qty: '', min_margin: '', supplier_id: '', warranty_months: '', valuation_method: 'weighted_average', itc_type: 'inputs',
  batches_on: false, serials_on: false, gst_rate: '', cess_rate: '', gst_from: '', barcode: '', units: [] as { uqc: string; factor: string }[], taxes: [] as any[] };

export function Items({ toast }: Ctx) {
  const [q, setQ] = useState('');
  const { data: rows, reload } = useLoad<any[]>('/api/items');
  const { data: groups, reload: reGroups } = useLoad<any[]>('/api/item-groups');
  const { data: ref } = useLoad<any>('/api/reference');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [edit, setEdit] = useState<any>(null); const [err, setErr] = useState('');
  const rates = useMemo(() => (ref?.gstRates || []).filter((r: any) => !r.valid_to || r.valid_to >= today()), [ref]);

  const open = async (id?: string) => {
    setErr('');
    if (!id) { setEdit({ ...BLANK, units: [] }); return; }
    const it = await send('GET', '/api/items/' + id);
    const cur = it.taxes.filter((t: any) => t.valid_from <= today()).pop();
    setEdit({ ...BLANK, ...it, code: it.code || '', hsn: it.hsn || '', group_id: it.group_id || '', sale_rate: it.sale_rate ?? '', purchase_rate: it.purchase_rate ?? '', reorder_level: it.reorder_level ?? '', reorder_qty: it.reorder_qty ?? '', min_margin: it.min_margin ?? '', supplier_id: it.supplier_id || '', warranty_months: it.warranty_months ?? '',
      gst_rate: cur ? String(cur.gst_rate) : '', cess_rate: cur?.cess_rate ? String(cur.cess_rate) : '', gst_from: '', barcode: it.units.find((u: any) => u.factor === 1)?.barcode || '',
      units: it.units.filter((u: any) => u.uqc !== it.uqc).map((u: any) => ({ uqc: u.uqc, factor: String(u.factor) })), _gst: cur ? String(cur.gst_rate) : '' });
  };
  // AI-10 HSN finder: suggestions from the name (or the HSN typed), with the rate in force from 22-09-2025.
  const [hs, setHs] = useState<any[]>([]); const [bl, setBl] = useState<any>(null);
  useEffect(() => {
    if (!edit) return; const q = (edit.hsn && edit.hsn.length >= 4 ? edit.hsn : edit.name || '').trim();
    if (q.length < 3) { setHs([]); return; }
    const t = window.setTimeout(() => {
      send('GET', '/api/hsn/suggest?q=' + encodeURIComponent(q)).then(r => setHs(r.slice(0, 3))).catch(() => setHs([]));
      send('GET', `/api/itc/blocked-hint?name=${encodeURIComponent(edit.name || '')}&hsn=${encodeURIComponent(edit.hsn || '')}`).then(setBl).catch(() => setBl(null));   // AI-11
    }, 300);
    return () => clearTimeout(t);
  }, [edit?.name, edit?.hsn, !!edit]);
  const useHsn = (x: any) => setEdit({ ...edit, hsn: x.hsn, is_service: x.service, uqc: x.service ? 'OTH' : edit.uqc === 'OTH' ? 'NOS' : edit.uqc, gst_rate: String(x.rate),
    gst_from: edit.id && String(x.rate) !== edit._gst ? (edit.gst_from || x.from) : edit.gst_from });
  const save = async () => {
    try {
      const b = { ...edit };
      if (edit.id && edit.gst_rate === edit._gst && !edit.gst_from) delete b.gst_rate;    // unchanged rate: keep history as it is
      const r = edit.id ? await send('PUT', '/api/items/' + edit.id, b) : await send('POST', '/api/items', b);
      toast(`Saved ${r.name}`); setEdit(null); reload();
    } catch (e: any) { setErr(e.message); }
  };
  const newGroup = async () => { const name = (document.getElementById('nm-new-group') as HTMLInputElement)?.value.trim(); if (!name) return;
    try { const g = await send('POST', '/api/item-groups', { name }); reGroups(); setEdit({ ...edit, group_id: g.id }); } catch (e: any) { setErr(e.message); } };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); open(); }
      else if (edit && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (edit && e.key === 'Escape') setEdit(null);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const shown = useMemo(() => (rows || []).filter(r => !q || (r.name + ' ' + (r.code || '') + ' ' + (r.hsn || '') + ' ' + (r.group_name || '')).toLowerCase().includes(q.toLowerCase())), [rows, q]);
  const set = (k: string) => (e: any) => setEdit({ ...edit, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setUnit = (i: number, k: string, v: string) => setEdit({ ...edit, units: edit.units.map((u: any, j: number) => j === i ? { ...u, [k]: v } : u) });

  return <>
    <div className="path">Inventory › Stock › <b>Items</b></div>
    <div className="ph"><div><h1>Items</h1><p>{rows ? `${rows.length} items and services` : 'Loading…'}</p></div>
      <div className="tools"><div className="tbar"><input placeholder="Search name, code, HSN or group" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button className="btn p" onClick={() => open()} title="Alt+N"><Icon k="plus" />New Item</button></div></div>
    <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Item</th><th>Group</th><th>HSN / SAC</th><th>Unit</th><th className="num">GST %</th><th className="num">Sale rate ₹</th></tr></thead>
        <tbody>{shown.map(r => <tr key={r.id} className={'click' + (edit?.id === r.id ? ' sel' : '')} onClick={() => open(r.id)}>
          <td><b>{r.name}</b>{r.code && <small className="code"> {r.code}</small>}{r.is_service && <> <span className="pill">Service</span></>}{!r.is_active && <> <span className="pill bad">Inactive</span></>}</td>
          <td>{r.group_name}</td><td className="code">{r.hsn}</td><td className="code">{r.units.map((u: any) => u.factor === 1 ? u.uqc : `1 ${u.uqc} = ${u.factor} ${r.uqc}`).join(', ')}</td>
          <td className="num">{r.gst_rate ?? <span className="pill warn">Not set</span>}</td><td className="num">{plain(r.sale_rate)}</td></tr>)}
          {rows && !shown.length && <tr><td colSpan={6} className="empty">{rows.length ? 'No items match.' : 'No items yet. Add the goods and services you sell or buy.'}</td></tr>}</tbody></table></div></div>
      {edit && <div className="cd"><h2 data-sn="1">{edit.id ? 'Edit item' : 'New item'}<span className="note" style={{ marginInlineStart: 'auto' }}><kbd className="k">Ctrl S</kbd> save · <kbd className="k">Esc</kbd> close</span></h2>
        {err && <p className="msg bad" role="alert">{err}</p>}
        <div className="frm">
          <Field label="Name" wide><input autoFocus value={edit.name} onChange={set('name')} /></Field>
          <label className="chkl fl w"><input type="checkbox" checked={edit.is_service} onChange={e => setEdit({ ...edit, is_service: e.target.checked, uqc: e.target.checked ? 'OTH' : 'NOS' })} />This is a service (no stock)</label>
          {hs.length > 0 && <div className="fl w hsn-s"><span className="note">Suggested HSN/SAC</span>{hs.map(x => { const same = edit.hsn === x.hsn && edit.gst_rate === String(x.rate);
            return <button key={x.hsn} type="button" className={'hsn-b' + (same ? ' on' : '')} title={`${x.notification}, from ${ddmmyyyy(x.from)}${x.note ? ' · ' + x.note : ''}`} onClick={() => useHsn(x)}>
              <code>{x.hsn}</code><span>{x.desc}</span><b>{x.rate}%</b><em className={'pill ' + (x.confidence === 'high' ? 'ok' : x.confidence === 'medium' ? 'info' : 'mute')}>{x.confidence}</em></button>; })}
            {edit.hsn && hs[0]?.hsn && edit.hsn.startsWith(hs[0].hsn) && edit.gst_rate && edit.gst_rate !== String(hs[0].rate) && <span className="pill warn">Rate in force for {hs[0].hsn} is {hs[0].rate}% from {ddmmyyyy(hs[0].from)}</span>}
            <span className="note">Suggestions: confirm against the notification before saving.</span></div>}
          {bl && edit.itc_type !== 'blocked' && <div className="fl w hsn-s"><span className="pill warn">Credit usually blocked</span><span className="note">{bl.title}, section {bl.sec}. {bl.except}</span>
            <button type="button" className="btn t" onClick={() => setEdit({ ...edit, itc_type: 'blocked' })}>Mark as Blocked Credit</button></div>}
          <Field label="Code / SKU"><input value={edit.code} onChange={set('code')} maxLength={40} /></Field>
          <Field label={edit.is_service ? 'SAC' : 'HSN code'} hint={edit.is_service ? '6 digits, starts with 99' : '4 digits up to ₹5 crore turnover, 6 above; 8 for exports'}><input inputMode="numeric" value={edit.hsn} onChange={set('hsn')} maxLength={8} /></Field>
          <Field label="Group"><div className="row"><select value={edit.group_id} onChange={set('group_id')}><option value="">—</option>{groups?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <input id="nm-new-group" placeholder="New group" style={{ width: 110 }} onKeyDown={e => e.key === 'Enter' && newGroup()} /></div></Field>
          <Field label="GST rate %" hint={edit.taxes?.length ? 'History: ' + edit.taxes.map((t: any) => `${t.gst_rate}% from ${ddmmyyyy(t.valid_from)}`).join(', ') : ''}>
            <div className="row"><select value={edit.gst_rate} onChange={set('gst_rate')}><option value="">Choose…</option>{rates.map((r: any) => <option key={r.rate + r.valid_from} value={String(r.rate)}>{r.label}</option>)}</select>
              {edit.id && edit.gst_rate !== edit._gst && <DateInput value={edit.gst_from} onChange={set('gst_from')} title="New rate applies from" />}</div></Field>
          <Field label="Cess %"><input inputMode="decimal" value={edit.cess_rate} onChange={set('cess_rate')} /></Field>
          <Field label="Main unit"><select value={edit.uqc} onChange={set('uqc')}>{ref?.units.map((u: any) => <option key={u.code} value={u.code}>{u.code} · {u.name}</option>)}</select></Field>
          {!edit.is_service && <Field label="Other units" wide hint={`How many ${edit.uqc} make one of each`}><div>
            {edit.units.map((u: any, i: number) => <div className="row" key={i}><span>1</span><select value={u.uqc} onChange={e => setUnit(i, 'uqc', e.target.value)} style={{ width: 120 }}>{ref?.units.map((x: any) => <option key={x.code} value={x.code}>{x.code}</option>)}</select>
              <span>=</span><input inputMode="decimal" value={u.factor} onChange={e => setUnit(i, 'factor', e.target.value)} style={{ width: 80 }} /><span>{edit.uqc}</span>
              <button className="btn t" onClick={() => setEdit({ ...edit, units: edit.units.filter((_: any, j: number) => j !== i) })}>Remove</button></div>)}
            <button className="btn t" onClick={() => setEdit({ ...edit, units: [...edit.units, { uqc: 'BOX', factor: '' }] })}>+ Add unit</button></div></Field>}
          <Field label="Input tax credit"><select value={edit.itc_type} onChange={set('itc_type')}><option value="inputs">Inputs (credit allowed)</option><option value="capital_goods">Capital goods (credit allowed)</option><option value="input_services">Input services (credit allowed)</option><option value="blocked">Blocked: section 17(5), tax added to cost</option></select></Field>
          <label className="chkl fl"><input type="checkbox" checked={!!edit.rcm} onChange={set('rcm')} />Reverse charge on purchases (notified goods or services)</label>
          <Field label="Sale rate ₹"><input inputMode="decimal" value={edit.sale_rate} onChange={set('sale_rate')} /></Field>
          <Field label="Purchase rate ₹"><input inputMode="decimal" value={edit.purchase_rate} onChange={set('purchase_rate')} /></Field>
          {!edit.is_service && <>
            <Field label="Reorder level"><input inputMode="decimal" value={edit.reorder_level} onChange={set('reorder_level')} /></Field>
            <Field label="Reorder quantity"><input inputMode="decimal" value={edit.reorder_qty} onChange={set('reorder_qty')} /></Field>
            {!edit.is_service && <Field label="Minimum margin %"><input inputMode="decimal" value={edit.min_margin} onChange={set('min_margin')} placeholder="Company default" title="Sales below this margin on the selling price are flagged" /></Field>}
            <Field label="Usual supplier"><select value={edit.supplier_id} onChange={set('supplier_id')}><option value="">None</option>{ledgers?.filter(l => l.is_active && l.group_name === 'Sundry Creditors').map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
            <Field label="Stock valuation"><select value={edit.valuation_method} onChange={set('valuation_method')}><option value="weighted_average">Weighted average</option><option value="fifo">FIFO</option><option value="last_purchase">Last purchase rate</option><option value="standard">Standard rate</option></select></Field>
            <Field label="Barcode"><input value={edit.barcode} onChange={set('barcode')} maxLength={40} /></Field>
            <label className="chkl fl"><input type="checkbox" checked={edit.batches_on} onChange={set('batches_on')} />Batches and expiry</label>
            <label className="chkl fl"><input type="checkbox" checked={edit.serials_on} onChange={set('serials_on')} />Serial numbers</label>
            {edit.serials_on && <Field label="Warranty (months)"><input inputMode="numeric" value={edit.warranty_months} onChange={set('warranty_months')} /></Field>}
          </>}
        </div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button></div>
        {edit.id && <CustomFields key={edit.id} entity="item" id={edit.id} toast={toast} />}
      </div>}
    </div>
  </>;
}

export function Godowns({ toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/godowns');
  const { data: branches } = useLoad<any[]>('/api/branches');
  const [f, setF] = useState({ name: '', parent_id: '', branch_id: '' }); const [err, setErr] = useState('');
  const add = () => send('POST', '/api/godowns', { ...f, parent_id: f.parent_id || null, branch_id: f.branch_id || null }).then(g => { toast('Added ' + g.name); setF({ name: '', parent_id: '', branch_id: '' }); setErr(''); reload(); }).catch(e => setErr(e.message));
  return <>
    <div className="path">Inventory › Stock › <b>Godowns</b></div>
    <div className="ph"><div><h1>Godowns, Racks and Bins</h1><p>Where stock is kept. A rack or bin sits under a godown.</p></div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    <div className="cd"><div className="tools rp-bar pad">
      <label className="rp-d"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && add()} /></label>
      <label className="rp-d"><span>Under</span><select className="in" value={f.parent_id} onChange={e => setF({ ...f, parent_id: e.target.value })}><option value="">— (a godown)</option>{rows?.filter(g => !g.parent_id).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      {branches && branches.length > 1 && <label className="rp-d"><span>Branch</span><select className="in" value={f.branch_id} onChange={e => setF({ ...f, branch_id: e.target.value })}><option value="">—</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
      <button className="btn p" onClick={add} disabled={!f.name.trim()}>Add</button></div>
      <div className="tw"><table className="rp"><thead><tr><th>Godown / rack</th><th>Under</th><th>Branch</th></tr></thead><tbody>
        {rows?.map(g => <tr key={g.id}><td style={g.parent_id ? { paddingInlineStart: 32 } : {}}>{g.name}</td><td>{g.parent}</td><td>{g.branch}</td></tr>)}</tbody></table></div></div>
  </>;
}

// FLD1 Custom Fields and FLD2 Find by Field (PLT-06).
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { FLD1: 'Custom Fields', FLD2: 'Find by Field' };
const ENT: Record<string, string> = { ledger: 'Ledgers', item: 'Items', voucher: 'Vouchers and invoices', trade_doc: 'Orders, quotations, challans', lead: 'Leads' };
const TYPE: Record<string, string> = { text: 'Text', number: 'Number', date: 'Date', choice: 'Choice list', yes_no: 'Yes / No' };
const show = (v: any) => v === true ? 'Yes' : v === false ? 'No' : String(v ?? '');

export function CustomFieldsScreen({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'FLD1';
  const { data: fields, reload } = useLoad<any[]>('/api/custom-fields');
  const [ed, setEd] = useState<any>(null); const [err, setErr] = useState('');
  const [q, setQ] = useState({ entity: 'ledger', field: '', value: '' }); const [found, setFound] = useState<any[] | null>(null);
  const save = async () => { try { await send(ed.id ? 'PUT' : 'POST', ed.id ? `/api/custom-fields/${ed.id}` : '/api/custom-fields', ed); toast(`${ed.label} saved`); setEd(null); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const del = async (f: any) => { try { await send('DELETE', `/api/custom-fields/${f.id}${f.used ? '?force=yes' : ''}`); toast(`${f.label} removed`); reload(); } catch (e: any) { toast(e.message); } };
  const find = async () => { try { setFound(await send('GET', `/api/custom/${q.entity}?field=${encodeURIComponent(q.field)}&value=${encodeURIComponent(q.value)}`)); setErr(''); } catch (e: any) { setErr(e.message); } };
  const mine = (fields || []).filter(f => f.entity === q.entity);

  return <div>
    <div className="path">Settings › Setup › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'FLD1' ? 'Your own fields on ledgers, items, vouchers and invoices, orders and leads: text, number, date, a choice list or yes / no. They appear under More Details when a record is opened.'
      : 'Find the records that have a value in one of your fields.'}</p></div>
      {t === 'FLD1' && <div className="tools rp-bar"><button className="btn p" onClick={() => { setErr(''); setEd({ entity: 'ledger', label: '', type: 'text', options: '', required: false, on_print: false, is_active: true }); }}>New Field</button></div>}</div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'FLD1' && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Field</th><th>On</th><th>Kind</th><th className="num">Filled</th><th>Status</th><th></th></tr></thead>
        <tbody>{fields?.length ? fields.map(f => <tr key={f.id}><td><b>{f.label}</b><small>{f.key}{f.required ? ' · required' : ''}{f.on_print ? ' · on print' : ''}</small></td><td>{ENT[f.entity]}</td>
          <td>{TYPE[f.type]}{f.type === 'choice' && <small>{f.options.join(', ')}</small>}</td><td className="num">{f.used}</td><td>{f.is_active ? <span className="pill ok">On</span> : <span className="pill">Off</span>}</td>
          <td className="row-act"><button className="btn t" onClick={() => { setErr(''); setEd({ ...f, options: f.options.join(', ') }); }}>Edit</button><button className="btn t" onClick={() => del(f)}>{f.used ? 'Remove with Values' : 'Remove'}</button></td></tr>)
          : <tr><td colSpan={6} className="empty">No fields yet.</td></tr>}</tbody></table></div></div></div>
      {ed && <div className="col view"><div className="cd"><h2 data-sn="1">{ed.id ? 'Change Field' : 'New Field'}</h2><div className="fg">
        <label className="fld"><span>On</span><select className="in" value={ed.entity} disabled={!!ed.id} onChange={e => setEd({ ...ed, entity: e.target.value })}>{Object.entries(ENT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Name <i>*</i></span><input className="in" value={ed.label} onChange={e => setEd({ ...ed, label: e.target.value })} /></label>
        <label className="fld"><span>Kind</span><select className="in" value={ed.type} onChange={e => setEd({ ...ed, type: e.target.value })}>{Object.entries(TYPE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {ed.type === 'choice' && <label className="fld"><span>Choices (comma between)</span><input className="in" value={ed.options} onChange={e => setEd({ ...ed, options: e.target.value })} /></label>}
        <label className="fld"><span>Order</span><input className="in num" inputMode="numeric" value={ed.sort ?? ''} onChange={e => setEd({ ...ed, sort: e.target.value })} /></label>
        <label className="chkl fl"><input type="checkbox" checked={ed.required} onChange={e => setEd({ ...ed, required: e.target.checked })} />Required</label>
        <label className="chkl fl"><input type="checkbox" checked={ed.on_print} onChange={e => setEd({ ...ed, on_print: e.target.checked })} />Show on print</label>
        <label className="chkl fl"><input type="checkbox" checked={ed.is_active} onChange={e => setEd({ ...ed, is_active: e.target.checked })} />In use</label>
      </div>{err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setEd(null)}>Back</button><button className="btn p" onClick={save}>Save Field</button></div></div></div>}
    </div>}

    {t === 'FLD2' && <div className="cd"><div className="fg">
      <label className="fld"><span>On</span><select className="in" value={q.entity} onChange={e => { setQ({ ...q, entity: e.target.value, field: '' }); setFound(null); }}>{Object.entries(ENT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label className="fld"><span>Field</span><select className="in" value={q.field} onChange={e => setQ({ ...q, field: e.target.value })}><option value="">Choose…</option>{mine.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
      <label className="fld"><span>Value contains (empty = any)</span><input className="in" value={q.value} onChange={e => setQ({ ...q, value: e.target.value })} onKeyDown={e => e.key === 'Enter' && find()} /></label>
    </div>{err && <ul className="errs"><li>{err}</li></ul>}
      <div className="foot"><span className="r"></span>{found?.length ? <button className="btn" onClick={() => csv(`Records by ${q.field}`, [['Record', 'Value'], ...found.map(r => [r.name, show(r.value)])])}>Export</button> : null}<button className="btn p" disabled={!q.field} onClick={find}>Find</button></div>
      {found && <div className="tw"><table className="rp"><thead><tr><th>Record</th><th>Value</th></tr></thead><tbody>{found.length ? found.map(r => <tr key={r.id}><td>{r.name}</td><td>{show(r.value)}</td></tr>) : <tr><td colSpan={2} className="empty">None found.</td></tr>}</tbody></table></div>}
    </div>}
  </div>;
}

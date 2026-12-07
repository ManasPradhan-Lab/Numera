// CC01 Cost Centres (ACC-19): categories (what each may take) and cost centres, some of them jobs with a contract value,
// a cost budget and a customer. Reports: Cost Centre Report (CR01) and Job Costing (JB01).
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const blank = { id: '', name: '', category_id: '', parent_id: '', is_job: false, job_value: '', job_budget: '', customer: '', starts_on: '', notes: '' };

export function CostCentres({ toast, go }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/cost-centres');
  const { data: cats, reload: reCats } = useLoad<any[]>('/api/cost-categories');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [tab, setTab] = useState<'centres' | 'cats'>('centres');
  const [edit, setEdit] = useState<any>(null); const [cat, setCat] = useState<any>(null); const [err, setErr] = useState('');
  const custId = (name: string) => ledgers?.find(l => l.name.toLowerCase() === name.trim().toLowerCase())?.id || null;
  const save = async () => { try {
    if (edit.customer && !custId(edit.customer)) throw new Error('Choose the customer from the list of ledgers');
    const body = { ...edit, customer_ledger_id: edit.customer ? custId(edit.customer) : null, parent_id: edit.parent_id || null, category_id: edit.category_id || null };
    if (edit.id) await send('PUT', '/api/cost-centres/' + edit.id, body); else await send('POST', '/api/cost-centres', body);
    toast('Saved'); setEdit(null); reload(); reCats(); } catch (e: any) { setErr(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', '/api/cost-centres/' + id); toast('Deleted'); setEdit(null); reload(); reCats(); } catch (e: any) { toast(e.message); } };
  const saveCat = async () => { try { await send('POST', '/api/cost-categories', cat); toast('Saved'); setCat(null); reCats(); reload(); } catch (e: any) { setErr(e.message); } };
  const delCat = async (id: string) => { try { await send('DELETE', '/api/cost-categories/' + id); toast('Deleted'); setCat(null); reCats(); } catch (e: any) { toast(e.message); } };
  const open = (c: any) => { setErr(''); setEdit({ ...blank, ...c, parent_id: c.parent_id || '', category_id: c.category_id || '', job_value: c.job_value ?? '', job_budget: c.job_budget ?? '',
    customer: ledgers?.find(l => l.id === c.customer_ledger_id)?.name || '', starts_on: c.starts_on || '', notes: c.notes || '' }); };
  return <>
    <div className="path">Accounting › Masters › <b>Cost Centres</b></div>
    <div className="ph"><div><h1>Cost Centres</h1><p>Tag income and expenses by branch, department, project or job. A line can be split over centres of several categories.</p></div>
      <div className="tools"><button className="btn" onClick={() => go('CR01')}>Cost Centre Report</button><button className="btn" onClick={() => go('JB01')}>Job Costing</button>
        {tab === 'centres' ? <button className="btn p" onClick={() => { setErr(''); setEdit({ ...blank, category_id: cats?.[0]?.id || '' }); }}><Icon k="plus" />New Cost Centre</button>
          : <button className="btn p" onClick={() => { setErr(''); setCat({ name: '', for_revenue: true, for_other: false }); }}><Icon k="plus" />New Category</button>}</div></div>
    <div className="cd"><div className="tabs"><button data-sn="T1" className={tab === 'centres' ? 'on' : ''} onClick={() => setTab('centres')}>Cost Centres and Jobs</button><button data-sn="T2" className={tab === 'cats' ? 'on' : ''} onClick={() => setTab('cats')}>Categories</button></div></div>
    {tab === 'centres' ? <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Cost centre</th><th>Category</th><th>Under</th><th>Job</th><th></th></tr></thead>
        <tbody>{data?.length ? data.map(c => <tr key={c.id} className="click" onClick={() => open(c)}><td><b>{c.name}</b></td><td>{c.category}</td><td>{c.parent || 'Primary'}</td>
          <td>{c.is_job ? <span className={'pill ' + (c.job_status === 'open' ? 'info' : 'ok')}>{c.job_status === 'open' ? 'Open job' : 'Closed job'}</span> : ''}</td>
          <td className="num"><button className="btn t" onClick={e => { e.stopPropagation(); del(c.id); }}>Delete</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No cost centres yet.</td></tr>}</tbody></table></div></div>
      {edit && <div className="cd"><h2 data-sn="1">{edit.id ? edit.name : 'New cost centre'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Category">{cats?.length ? <select value={edit.category_id} onChange={e => setEdit({ ...edit, category_id: e.target.value })}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            : <input value={edit.category || ''} placeholder="Primary Cost Category" onChange={e => setEdit({ ...edit, category: e.target.value })} />}</Field>
          <Field label="Under"><select value={edit.parent_id} onChange={e => setEdit({ ...edit, parent_id: e.target.value })}><option value="">Primary</option>{data?.filter(c => c.id !== edit.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Job" wide><label className="chkl"><input type="checkbox" checked={edit.is_job} onChange={e => setEdit({ ...edit, is_job: e.target.checked })} />This is a job or contract: track its cost against a budget and its billing against the contract value</label></Field>
          {edit.is_job && <>
            <Field label="Customer"><input list="nm-cc-cust" value={edit.customer} onChange={e => setEdit({ ...edit, customer: e.target.value })} /></Field>
            <Field label="Start date"><DateInput value={edit.starts_on} onChange={e => setEdit({ ...edit, starts_on: e.target.value })} /></Field>
            <Field label="Contract value ₹" hint="What the customer pays, before GST"><input inputMode="decimal" value={edit.job_value} onChange={e => setEdit({ ...edit, job_value: e.target.value })} /></Field>
            <Field label="Cost budget ₹"><input inputMode="decimal" value={edit.job_budget} onChange={e => setEdit({ ...edit, job_budget: e.target.value })} /></Field>
            <Field label="Notes" wide><input maxLength={500} value={edit.notes} onChange={e => setEdit({ ...edit, notes: e.target.value })} /></Field></>}
        </div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button></div></div>}
    </div> : <div className={cat ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Category</th><th>Income and expense lines</th><th>Asset and liability lines</th><th className="num">Centres</th><th></th></tr></thead>
        <tbody>{cats?.length ? cats.map(c => <tr key={c.id} className="click" onClick={() => { setErr(''); setCat(c); }}><td><b>{c.name}</b></td><td>{c.for_revenue ? 'Yes' : 'No'}</td><td>{c.for_other ? 'Yes' : 'No'}</td><td className="num">{c.centres}</td>
          <td className="num"><button className="btn t" onClick={e => { e.stopPropagation(); delCat(c.id); }}>Delete</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No categories yet. The first cost centre makes "Primary Cost Category".</td></tr>}</tbody></table></div></div>
      {cat && <div className="cd"><h2 data-sn="2">{cat.id ? cat.name : 'New category'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={cat.name} onChange={e => setCat({ ...cat, name: e.target.value })} /></Field>
          <Field label="Allocate" wide><span className="row"><label className="chkl"><input type="checkbox" checked={cat.for_revenue} onChange={e => setCat({ ...cat, for_revenue: e.target.checked })} />Income and expense lines</label>
            <label className="chkl"><input type="checkbox" checked={cat.for_other} onChange={e => setCat({ ...cat, for_other: e.target.checked })} />Asset and liability lines (e.g. work in progress, advances)</label></span></Field></div>
        <div className="fbar"><button className="btn p" onClick={saveCat}>Save</button><button className="btn" onClick={() => setCat(null)}>Close</button></div></div>}
    </div>}
    <datalist id="nm-cc-cust">{ledgers?.filter(l => l.is_active).map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
  </>;
}

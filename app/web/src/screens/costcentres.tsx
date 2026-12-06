// CC01 Cost Centres: branches, projects or departments to tag entries for reports.
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

export function CostCentres({ toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/cost-centres');
  const [edit, setEdit] = useState<any>(null); const [err, setErr] = useState('');
  const save = async () => { try { await send('POST', '/api/cost-centres', edit); toast('Saved'); setEdit(null); reload(); } catch (e: any) { setErr(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', '/api/cost-centres/' + id); toast('Deleted'); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <div className="path">Accounting › Masters › <b>Cost Centres</b></div>
    <div className="ph"><div><h1>Cost Centres</h1><p>Tag entries by branch, project or department</p></div>
      <div className="tools"><button className="btn p" onClick={() => { setErr(''); setEdit({ name: '', category: '', parent_id: '' }); }}><Icon k="plus" />New Cost Centre</button></div></div>
    <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Cost centre</th><th>Category</th><th>Under</th><th></th></tr></thead>
        <tbody>{data?.length ? data.map(c => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.category}</td><td>{c.parent || 'Primary'}</td><td className="num"><button className="btn t" onClick={() => del(c.id)}>Delete</button></td></tr>)
          : <tr><td colSpan={4} className="empty">No cost centres yet.</td></tr>}</tbody></table></div></div>
      {edit && <div className="cd"><h2>New cost centre</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Category" hint="e.g. Branches, Projects"><input value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })} /></Field>
          <Field label="Under"><select value={edit.parent_id} onChange={e => setEdit({ ...edit, parent_id: e.target.value })}><option value="">Primary</option>{data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button></div></div>}
    </div>
  </>;
}

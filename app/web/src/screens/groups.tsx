// GR01 Account Groups: the Indian chart of accounts; add or rename your own sub-groups.
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field } from '../lib/ui';
import type { Ctx } from '../shell/Shell';
const N: Record<string, string> = { A: 'Asset', L: 'Liability', I: 'Income', E: 'Expense' };

export function Groups({ toast }: Ctx) {
  const { data, reload } = useLoad<any[]>('/api/groups');
  const [edit, setEdit] = useState<any>(null); const [err, setErr] = useState('');
  const save = async () => {
    try { edit.id ? await send('PUT', '/api/groups/' + edit.id, edit) : await send('POST', '/api/groups', edit); toast('Saved'); setEdit(null); reload(); }
    catch (e: any) { setErr(e.message); }
  };
  const del = async () => { try { await send('DELETE', '/api/groups/' + edit.id); toast('Deleted'); setEdit(null); reload(); } catch (e: any) { setErr(e.message); } };
  return <>
    <div className="path">Accounting › Masters › <b>Account Groups</b></div>
    <div className="ph"><div><h1>Account Groups</h1><p>28 fixed groups of the Indian chart of accounts, plus your own sub-groups</p></div>
      <div className="tools"><button className="btn p" onClick={() => { setErr(''); setEdit({ name: '', parent_id: '' }); }}><Icon k="plus" />New Sub-group</button></div></div>
    <div className={edit ? 'split' : ''}>
      <div className="cd"><div className="tw"><table><thead><tr><th>Group</th><th>Under</th><th>Nature</th><th>Gross profit</th><th>Schedule III head</th><th className="num">Ledgers</th></tr></thead>
        <tbody>{data?.map(g => <tr key={g.id} className={'click' + (edit?.id === g.id ? ' sel' : '')} onClick={() => { setErr(''); setEdit({ id: g.id, name: g.name, parent_id: g.parent_id, is_fixed: g.is_fixed }); }}>
          <td>{g.parent ? <span style={{ paddingInlineStart: 14 }}>{g.name}</span> : <b>{g.name}</b>}{!g.is_fixed && <> <span className="pill info">Yours</span></>}</td>
          <td>{g.parent || 'Primary'}</td><td>{N[g.nature]}</td><td>{g.affects_gross ? 'Yes' : ''}</td><td className="code">{g.schedule3}</td><td className="num">{g.ledgers || ''}</td></tr>)}</tbody></table></div></div>
      {edit && <div className="cd"><h2 data-sn="1">{edit.id ? 'Group' : 'New sub-group'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm"><Field label="Name" wide><input autoFocus value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field>
          {!edit.id && <Field label="Under" wide><select value={edit.parent_id} onChange={e => setEdit({ ...edit, parent_id: e.target.value })}><option value="">Choose…</option>{data?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>}
          {edit.is_fixed && <p className="note fl w">Fixed group: you can rename it, not delete it.</p>}</div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setEdit(null)}>Close</button>{edit.id && !edit.is_fixed && <button className="btn t r" onClick={del}>Delete</button>}</div></div>}
    </div>
  </>;
}

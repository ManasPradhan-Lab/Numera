// IVM1 Stock-only Mode and Godown Access (INV-14).
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const ROLES: Record<string, string> = { owner: 'Owner', accountant: 'Accountant', sales: 'Sales', purchase: 'Purchase', store: 'Store' };

export function InvMode({ toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/inventory/access');
  const [ed, setEd] = useState<{ id: string; name: string; g: string[] } | null>(null); const [err, setErr] = useState('');
  if (!data) return <div className="cd empty">Loading…</div>;
  const name = (id: string) => data.godowns.find((g: any) => g.id === id)?.name ?? '?';
  const flip = async () => { try { await send('PUT', '/api/settings/inv.inventory_only', { value: !data.inventory_only }); toast(data.inventory_only ? 'Accounts are back on' : 'Stock only: vouchers and invoices are now refused'); reload(); } catch (e: any) { toast(e.message); } };
  const save = async () => { try { await send('PUT', `/api/inventory/access/${ed!.id}`, { godown_ids: ed!.g }); toast(`${ed!.name}: ${ed!.g.length ? ed!.g.length + ' godown' + (ed!.g.length > 1 ? 's' : '') : 'all godowns'}`); setEd(null); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  return <div>
    <div className="path">Inventory › Stock › <b>Stock-only Mode and Godown Access</b></div>
    <div className="ph"><div><h1>Stock-only Mode and Godown Access</h1><p>Keep stock without accounts (for example a depot or a branch that only keeps stock): goods receipts, delivery challans, transfers, stock journals and counts work, and vouchers and invoices are refused. Limit a user to their own godowns: they see and move stock only there.</p></div></div>
    <div className="cd"><h2 data-sn="1">Stock Only</h2><dl className="kv"><dt>This company</dt><dd>{data.inventory_only ? <span className="pill warn">Stock only, no accounts</span> : <span className="pill ok">Stock and accounts together</span>}</dd></dl>
      <div className="foot"><span className="r"></span><button className="btn" onClick={flip}>{data.inventory_only ? 'Turn Accounts Back On' : 'Switch to Stock Only'}</button></div></div>
    <div className="ent">
      <div className="col view"><div className="cd"><h2 data-sn="2">Users and Their Godowns</h2><div className="tw"><table className="rp"><thead><tr><th>User</th><th>Role</th><th>Godowns</th><th></th></tr></thead>
        <tbody>{data.people.map((p: any) => <tr key={p.id}><td><b>{p.name}</b><small>{p.email}</small></td><td>{ROLES[p.role] ?? p.role}</td><td>{p.godowns.length ? p.godowns.map(name).join(', ') : <span className="note">All</span>}</td>
          <td className="row-act">{p.role !== 'owner' && <button className="btn t" onClick={() => { setErr(''); setEd({ id: p.id, name: p.name, g: [...p.godowns] }); }}>Change</button>}</td></tr>)}</tbody></table></div></div></div>
      {ed && <div className="col view"><div className="cd"><h2 data-sn="3">{ed.name}: Godowns</h2><p className="note cd-pad">Tick none to let them use every godown.</p><div className="fg">
        {data.godowns.map((g: any) => <label key={g.id} className="chkl fl"><input type="checkbox" checked={ed.g.includes(g.id)} onChange={e => setEd({ ...ed, g: e.target.checked ? [...ed.g, g.id] : ed.g.filter(x => x !== g.id) })} />{g.name}</label>)}</div>
        {err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setEd(null)}>Back</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
    </div>
  </div>;
}

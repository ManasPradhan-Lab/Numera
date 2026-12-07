// KT01 Kits (INV-11): items sold as a set of other items. A kit holds no stock: selling, delivering or taking back a kit
// moves its components. Shows how many kits stock allows, the component that runs out first, and the kit's cost.
import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Kits({ toast, go }: Ctx) {
  const { data: kits, reload } = useLoad<any[]>('/api/kits');
  const { data: items, reload: reItems } = useLoad<any[]>('/api/items');
  const [ed, setEd] = useState<any>(null); const [err, setErr] = useState(''); const [add, setAdd] = useState({ name: '', qty: '1' });
  const goods = (items || []).filter(i => i.is_active !== false && !i.is_service);
  const byName = (n: string) => goods.find(i => i.name.toLowerCase() === n.trim().toLowerCase());
  const addComp = () => { const it = byName(add.name); if (!it) { setErr('Choose a component from the list of items'); return; }
    if (ed.components.some((x: any) => x.item_id === it.id)) { setErr(`${it.name} is already in the kit`); return; }
    setEd({ ...ed, components: [...ed.components, { item_id: it.id, name: it.name, uqc: it.uqc, qty: add.qty }] }); setAdd({ name: '', qty: '1' }); setErr(''); };
  const save = async () => { try { const k = byName(ed.name); if (!k) throw new Error('Choose the kit item from the list (make it first in Items)');
    await send('PUT', '/api/kits/' + k.id, { components: ed.components.map((x: any) => ({ item_id: x.item_id, qty: x.qty })) }); toast('Kit saved'); setEd(null); reload(); reItems(); } catch (e: any) { setErr(e.message); } };
  const del = async (id: string) => { try { await send('DELETE', '/api/kits/' + id); toast('No longer a kit'); setEd(null); reload(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Inventory › Stock › <b>Kits</b></div>
    <div className="ph"><div><h1>Kits</h1><p>An item sold as a set (bathroom set, gift hamper, starter pack) with its own price, HSN and GST rate. It holds no stock of its own: billing, delivering or taking back a kit moves its components. Make the kit item first in <button className="lnk" onClick={() => go('IT01')}>Items</button>.</p></div>
      <div className="tools"><button className="btn p" onClick={() => { setErr(''); setEd({ name: '', components: [] }); }}><Icon k="plus" />New Kit</button></div></div>
    <div className={ed ? 'split' : ''}>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Kit</th><th>Made Of</th><th className="num">Cost ₹</th><th className="num">Sale Rate ₹</th><th className="num">Margin</th><th className="num">Stock Allows</th></tr></thead>
        <tbody>{kits?.length ? kits.map(k => <tr key={k.id} className="click" onClick={() => { setErr(''); setEd({ id: k.id, name: k.name, components: k.components.map((x: any) => ({ ...x, qty: String(x.qty) })) }); }}>
          <td><b>{k.name}</b></td><td>{k.components.map((x: any) => `${x.qty} ${x.uqc} ${x.name}`).join(', ')}</td><td className="num">{f2(k.cost)}</td><td className="num">{k.sale_rate ? f2(k.sale_rate) : ''}</td>
          <td className="num">{k.margin != null ? <span className={'pill ' + (k.margin < 0 ? 'bad' : 'ok')}>{k.margin}%</span> : ''}</td>
          <td className="num">{k.can_make}{k.components.length > 0 && <small>{k.can_make ? 'Limited by ' : 'Out of '}{k.short.join(', ')}</small>}</td></tr>)
          : <tr><td colSpan={6} className="empty">No kits yet.</td></tr>}</tbody></table></div></div>
      {ed && <div className="cd"><h2 data-sn="1">{ed.id ? ed.name : 'New kit'}</h2>{err && <p className="msg bad">{err}</p>}
        <div className="frm">{!ed.id && <Field label="Kit item" wide><input autoFocus list="nm-kit-items" value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field>}
          <Field label="Add component" wide><span className="row"><input className="in" list="nm-kit-items" placeholder="Item" value={add.name} onChange={e => setAdd({ ...add, name: e.target.value })} />
            <input className="in num" inputMode="decimal" placeholder="Qty" value={add.qty} onChange={e => setAdd({ ...add, qty: e.target.value })} aria-label="Quantity per kit" /><button className="btn" onClick={addComp}>Add</button></span></Field></div>
        <div className="tw"><table className="rp"><thead><tr><th>Component</th><th className="num">Qty per Kit</th><th></th></tr></thead>
          <tbody>{ed.components.length ? ed.components.map((x: any, i: number) => <tr key={x.item_id}><td>{x.name}</td>
            <td className="num"><input className="in num" inputMode="decimal" value={x.qty} onChange={e => setEd({ ...ed, components: ed.components.map((y: any, k: number) => k === i ? { ...y, qty: e.target.value } : y) })} aria-label={`Quantity of ${x.name}`} /></td>
            <td><button className="del" onClick={() => setEd({ ...ed, components: ed.components.filter((_: any, k: number) => k !== i) })} title="Remove">✕</button></td></tr>)
            : <tr><td colSpan={3} className="empty">Add the items the kit is made of.</td></tr>}</tbody></table></div>
        <div className="fbar"><button className="btn p" onClick={save}>Save</button>{ed.id && <button className="btn t" onClick={() => del(ed.id)}>Not a Kit</button>}<button className="btn" onClick={() => setEd(null)}>Close</button></div></div>}
    </div>
    <datalist id="nm-kit-items">{goods.map(i => <option key={i.id} value={i.name} />)}</datalist>
  </div>;
}

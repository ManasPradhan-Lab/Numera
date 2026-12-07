// AQ01 Approvals and AQR1 Approval Rules (PLT-03).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { AQ01: 'Approvals', AQR1: 'Approval Rules' };
const TYPES: Record<string, string> = { purchase_order: 'Purchase order', sales_order: 'Sales order', purchase: 'Purchase bill', payment: 'Payment', sales_discount: 'Sales invoice with discount' };
const ROLES: Record<string, string> = { owner: 'Owner', accountant: 'Accountant', sales: 'Sales', purchase: 'Purchase', store: 'Store' };

export function Approvals({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'AQ01';
  const [st, setSt] = useState('pending');
  const { data: list, reload } = useLoad<any[]>(t === 'AQ01' ? `/api/approvals?status=${st}` : null);
  const { data: rules, reload: reRules } = useLoad<any[]>(t === 'AQR1' ? '/api/approval-rules' : null);
  const [sel, setSel] = useState<any>(null); const [note, setNote] = useState(''); const [err, setErr] = useState('');
  const [ed, setEd] = useState<any>(null);
  const decide = async (decision: string) => { try { const r = await send('POST', `/api/approvals/${sel.id}/decide`, { decision, note }); toast(`${sel.number}: ${r.status === 'pending' ? `approved, ${r.approvals} of ${r.needed}` : r.status}`); setSel(null); setNote(''); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const saveRule = async () => { try { await send(ed.id ? 'PUT' : 'POST', ed.id ? `/api/approval-rules/${ed.id}` : '/api/approval-rules', ed); toast('Rule saved'); setEd(null); setErr(''); reRules(); } catch (e: any) { setErr(e.message); } };
  const delRule = async (r: any) => { try { await send('DELETE', `/api/approval-rules/${r.id}`); toast('Rule removed'); reRules(); } catch (e: any) { toast(e.message); } };
  const open = (q: any) => q.doc_table === 'trade_doc' ? go(q.doc_type === 'purchase_order' ? 'PO01' : 'SO01') : go(q.doc_type === 'payment' ? 'PV01' : q.doc_type === 'purchase' ? 'PI01' : 'SI01');

  return <div>
    <div className="path">Settings › Setup › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'AQ01' ? 'Entries held for approval under the rules. A held payment or bill stays out of the books until approved; a held order cannot be received or billed. Rejecting cancels the entry. Nobody approves their own entry.'
      : 'Which entries need approval, from what amount or discount, who approves (a role or the owner), and how many different people must approve.'}</p></div>
      {t === 'AQ01' && <div className="tools rp-bar"><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="pending">Waiting</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>}
      {t === 'AQR1' && <div className="tools rp-bar"><button className="btn p" onClick={() => { setErr(''); setEd({ doc_type: 'payment', min_amount: '', approver_role: 'owner', levels: 1, is_active: true }); }}>New Rule</button></div>}</div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'AQ01' && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Party</th><th className="num">Amount ₹</th><th>Asked by</th><th>Approvals</th><th></th></tr></thead>
        <tbody>{list?.length ? list.map(q => <tr key={q.id} className={sel?.id === q.id ? 'sel' : ''}><td><b>{q.number}</b><small>{q.type_name} · {ddmmyyyy(q.doc_date)}</small></td><td>{q.party}</td><td className="num">{f2(q.amount)}</td>
          <td>{q.requested_by_name}<small>{q.reason}</small></td>
          <td>{q.withdrawn ? <span className="pill">Cancelled meanwhile</span> : <span className={'pill ' + (q.status === 'approved' ? 'ok' : q.status === 'rejected' ? 'bad' : 'warn')}>{q.status === 'pending' ? `${q.steps.filter((s: any) => s.decision === 'approve').length} of ${q.levels}` : q.status === 'approved' ? 'Approved' : 'Rejected'}</span>}
            {q.steps.length > 0 && <small>{q.steps.map((s: any) => `${s.name || 'Owner'}: ${s.decision}${s.note ? ` (${s.note})` : ''}`).join('; ')}</small>}</td>
          <td className="row-act"><button className="btn t" onClick={() => open(q)}>Open</button>{q.can_decide && <button className="btn t" onClick={() => { setSel(q); setNote(''); setErr(''); }}>Decide</button>}</td></tr>)
          : <tr><td colSpan={6} className="empty">{list ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · ₹{f2(sel.amount)}</h2><dl className="kv"><dt>Entry</dt><dd>{sel.type_name}</dd><dt>Party</dt><dd>{sel.party}</dd><dt>Asked by</dt><dd>{sel.requested_by_name}</dd><dt>Why held</dt><dd>{sel.reason}</dd></dl>
        <div className="fg one"><label className="fld"><span>Note (needed to reject)</span><input className="in" value={note} onChange={e => setNote(e.target.value)} /></label></div>
        {err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><button className="btn" onClick={() => setSel(null)}>Back</button><span className="r"></span><button className="btn" onClick={() => decide('reject')}>Reject</button><button className="btn p" onClick={() => decide('approve')}>Approve</button></div></div></div>}
    </div>}

    {t === 'AQR1' && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Needs approval</th><th>Approver</th><th className="num">Approvers Needed</th><th>Active</th><th></th></tr></thead>
        <tbody>{rules?.length ? rules.map(r => <tr key={r.id}><td><b>{r.text}</b>{r.notes && <small>{r.notes}</small>}</td><td>{r.approver_user || ROLES[r.approver_role] || 'Owner'}</td><td className="num">{r.levels}</td>
          <td>{r.is_active ? <span className="pill ok">Yes</span> : <span className="pill">No</span>}</td>
          <td className="row-act"><button className="btn t" onClick={() => { setErr(''); setEd({ ...r }); }}>Edit</button><button className="btn t" onClick={() => delRule(r)}>Remove</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No rules: nothing waits for approval (except purchase orders above the limit in Company Settings).</td></tr>}</tbody></table></div></div></div>
      {ed && <div className="col view"><div className="cd"><h2 data-sn="1">{ed.id ? 'Change Rule' : 'New Rule'}</h2><div className="fg">
        <label className="fld"><span>Entry</span><select className="in" value={ed.doc_type} onChange={e => setEd({ ...ed, doc_type: e.target.value })}>{Object.entries(TYPES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>From Amount ₹</span><input className="in num" inputMode="decimal" value={ed.min_amount ?? ''} onChange={e => setEd({ ...ed, min_amount: e.target.value })} /></label>
        {ed.doc_type === 'sales_discount' && <label className="fld"><span>From Discount %</span><input className="in num" inputMode="decimal" value={ed.min_discount_pct ?? ''} onChange={e => setEd({ ...ed, min_discount_pct: e.target.value })} /></label>}
        <label className="fld"><span>Approver</span><select className="in" value={ed.approver_role || 'owner'} onChange={e => setEd({ ...ed, approver_role: e.target.value, approver_user_id: null })}>{Object.entries(ROLES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Approvers Needed</span><select className="in" value={ed.levels} onChange={e => setEd({ ...ed, levels: +e.target.value })}>{[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
        <label className="chkl fl"><input type="checkbox" checked={ed.is_active} onChange={e => setEd({ ...ed, is_active: e.target.checked })} />Active</label>
      </div>{err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setEd(null)}>Back</button><button className="btn p" onClick={saveRule}>Save Rule</button></div></div></div>}
    </div>}
  </div>;
}

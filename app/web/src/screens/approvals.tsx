// AQ01 Approvals, AQR1 Approval Rules (PLT-03) and AQD1 Stand-in Approvers (PLT-32).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { WaButton } from '../lib/wa';
import { api } from '../lib/api';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { AQ01: 'Approvals', AQR1: 'Approval Rules', AQD1: 'Stand-in Approvers' };
const TYPES: Record<string, string> = { purchase_order: 'Purchase order', sales_order: 'Sales order', purchase: 'Purchase bill', payment: 'Payment', sales_discount: 'Sales invoice with discount', expense_claim: 'Expense claim' };
const ROLES: Record<string, string> = { owner: 'Owner', accountant: 'Accountant', sales: 'Sales', purchase: 'Purchase', store: 'Store', manager: "Employee's manager" };

export function Approvals({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'AQ01';
  const [st, setSt] = useState('pending');
  const { data: list, reload } = useLoad<any[]>(t === 'AQ01' ? `/api/approvals?status=${st}` : null);
  const { data: rules, reload: reRules } = useLoad<any[]>(t === 'AQR1' ? '/api/approval-rules' : null);
  const [sel, setSel] = useState<any>(null); const [note, setNote] = useState(''); const [err, setErr] = useState('');
  const [ed, setEd] = useState<any>(null);
  const [det, setDet] = useState<any>(null);
  const pick = async (q: any) => { setSel(q); setNote(''); setErr(''); setDet(null); try { setDet(await api(`/api/approvals/${q.id}`)); } catch { /* the summary still shows */ } };
  const dl = useLoad<any[]>(t === 'AQD1' ? '/api/approval-delegates' : null); const users = useLoad<any[]>(t === 'AQD1' ? '/api/approval-users' : null);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [dg, setDg] = useState<any>(null);
  const saveDg = async () => { try { await send('POST', '/api/approval-delegates', dg); toast('Stand-in saved'); setDg(null); setErr(''); dl.reload(); } catch (e: any) { setErr(e.message); } };
  const endDg = async (d: any) => { try { await send('DELETE', `/api/approval-delegates/${d.id}`); toast('Stand-in ended'); dl.reload(); } catch (e: any) { toast(e.message); } };
  const decide = async (decision: string) => { try { const r = await send('POST', `/api/approvals/${sel.id}/decide`, { decision, note }); toast(`${sel.number}: ${r.status === 'pending' ? `approved, ${r.approvals} of ${r.needed}` : r.status}`); setSel(null); setNote(''); setErr(''); reload(); } catch (e: any) { setErr(e.message); } };
  const saveRule = async () => { try { await send(ed.id ? 'PUT' : 'POST', ed.id ? `/api/approval-rules/${ed.id}` : '/api/approval-rules', ed); toast('Rule saved'); setEd(null); setErr(''); reRules(); } catch (e: any) { setErr(e.message); } };
  const delRule = async (r: any) => { try { await send('DELETE', `/api/approval-rules/${r.id}`); toast('Rule removed'); reRules(); } catch (e: any) { toast(e.message); } };
  const open = (q: any) => q.doc_table === 'expense_claim' ? go('EC01') : q.doc_table === 'trade_doc' ? go(q.doc_type === 'purchase_order' ? 'PO01' : 'SO01') : go(q.doc_type === 'payment' ? 'PV01' : q.doc_type === 'purchase' ? 'PI01' : 'SI01');

  return <div>
    <div className="path">Settings › Setup › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'AQ01' ? 'Entries held for approval under the rules. A held payment or bill stays out of the books until approved; a held order cannot be received or billed. Rejecting cancels the entry. Nobody approves their own entry.'
      : t === 'AQR1' ? 'Which entries need approval, from what amount or discount, who approves (a role, the employee\'s manager or the owner), and how many different people must approve. Rules with higher amounts take over: set bands such as from ₹10,000 the accountant, from ₹1,00,000 the owner.'
      : 'While an approver is away, someone else decides for them between two dates. Their decision is recorded as made for the approver.'}</p></div>
      {t === 'AQ01' && <div className="tools rp-bar"><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="pending">Waiting</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>}
      {t === 'AQD1' && <div className="tools rp-bar"><button className="btn p" onClick={() => { setErr(''); setDg({ from_date: today, to_date: today, to_user: '' }); }}>New Stand-in</button></div>}
      {t === 'AQR1' && <div className="tools rp-bar"><button className="btn p" onClick={() => { setErr(''); setEd({ doc_type: 'payment', min_amount: '', approver_role: 'owner', levels: 1, is_active: true }); }}>New Rule</button></div>}</div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'AQ01' && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Party</th><th className="num">Amount ₹</th><th>Asked by</th><th>Approvals</th><th></th></tr></thead>
        <tbody>{list?.length ? list.map(q => <tr key={q.id} className={sel?.id === q.id ? 'sel' : ''}><td><b>{q.number}</b><small>{q.type_name} · {ddmmyyyy(q.doc_date)}</small></td><td>{q.party}</td><td className="num">{f2(q.amount)}</td>
          <td>{q.requested_by_name}<small>{q.reason}</small>{q.escalated_at && q.status === 'pending' && <span className="pill bad">Escalated</span>}</td>
          <td>{q.withdrawn ? <span className="pill">Cancelled meanwhile</span> : <span className={'pill ' + (q.status === 'approved' ? 'ok' : q.status === 'rejected' ? 'bad' : 'warn')}>{q.status === 'pending' ? `${q.steps.filter((s: any) => s.decision === 'approve').length} of ${q.levels}` : q.status === 'approved' ? 'Approved' : 'Rejected'}</span>}
            {q.steps.length > 0 && <small>{q.steps.map((s: any) => `${s.name || 'Owner'}: ${s.decision}${s.note ? ` (${s.note})` : ''}`).join('; ')}</small>}</td>
          <td className="row-act"><button className="btn t" onClick={() => open(q)}>Open</button>{q.can_decide && <button className="btn t" onClick={() => pick(q)}>Decide{q.on_behalf_of ? ` for ${q.on_behalf_of}` : ''}</button>}{q.status === 'pending' && !q.withdrawn && <WaButton kind="approval" id={q.id} toast={toast} className="btn t" label="Ask on WhatsApp" />}</td></tr>)
          : <tr><td colSpan={6} className="empty">{list ? 'Nothing here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · ₹{f2(sel.amount)}</h2><dl className="kv"><dt>Entry</dt><dd>{sel.type_name}</dd><dt>Party</dt><dd>{sel.party}</dd><dt>Asked by</dt><dd>{sel.requested_by_name}</dd><dt>Why held</dt><dd>{sel.reason}</dd>{det?.narration && <><dt>Narration</dt><dd>{det.narration}</dd></>}</dl>
        {det?.lines?.length > 0 && <table className="rp"><tbody>{det.lines.map((l: any, i: number) => <tr key={i}><td>{l.date ? ddmmyyyy(l.date) + ' · ' : ''}{l.what}{l.qty != null && <small>{l.qty} × {f2(l.rate)}</small>}{l.note && <small>{l.note}</small>}</td><td>{l.side || ''}</td><td className="num">{f2(l.amount)}</td></tr>)}</tbody></table>}
        {det?.files?.length > 0 && <p className="cd-pad">{det.files.map((f: any) => <a key={f.id} className="btn t" href={f.url} target="_blank" rel="noreferrer">Bill, line {f.line_no}</a>)}</p>}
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

    {t === 'AQD1' && <div className="ent">
      <div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Approver away</th><th>Decides meanwhile</th><th>From</th><th>To</th><th>Now</th><th></th></tr></thead>
        <tbody>{dl.data?.length ? dl.data.map(d => <tr key={d.id}><td><b>{d.from_name}</b>{d.note && <small>{d.note}</small>}</td><td>{d.to_name}</td><td>{ddmmyyyy(d.from_date)}</td><td>{ddmmyyyy(d.to_date)}</td>
          <td>{d.active ? <span className="pill ok">Active</span> : <span className="pill">{d.from_date > today ? 'Later' : 'Over'}</span>}</td><td className="row-act"><button className="btn t" onClick={() => endDg(d)}>End</button></td></tr>)
          : <tr><td colSpan={6} className="empty">{dl.data ? 'No stand-ins.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {dg && <div className="col view"><div className="cd"><h2 data-sn="2">New Stand-in</h2><div className="fg">
        <label className="fld"><span>Approver Away</span><select className="in" value={dg.from_user || ''} onChange={e => setDg({ ...dg, from_user: e.target.value || undefined })}><option value="">Me</option>{(users.data || []).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="fld"><span>Decides Meanwhile</span><select className="in" value={dg.to_user} onChange={e => setDg({ ...dg, to_user: e.target.value })}><option value="">Choose…</option>{(users.data || []).map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={dg.from_date} onChange={e => setDg({ ...dg, from_date: e.target.value })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={dg.to_date} onChange={e => setDg({ ...dg, to_date: e.target.value })} /></label>
        <label className="fld"><span>Note</span><input className="in" value={dg.note || ''} onChange={e => setDg({ ...dg, note: e.target.value })} placeholder="On leave, travelling…" /></label>
      </div>{err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setDg(null)}>Close</button><button className="btn p" onClick={saveDg}>Save Stand-in</button></div></div></div>}
    </div>}
  </div>;
}

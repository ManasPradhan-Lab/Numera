// EC01 Expense Claims (HR-06): list, new claim with bills, approve, book and repay.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const ST: Record<string, [string, string]> = { draft: ['Draft', 'mute'], submitted: ['Waiting approval', 'warn'], approved: ['Approved', 'info'], rejected: ['Rejected', 'bad'], posted: ['Booked', 'info'], paid: ['Paid', 'ok'], cancelled: ['Cancelled', 'mute'] };
const rs = (n: number) => (n ?? 0).toLocaleString('en-IN');
const today = () => new Date().toLocaleDateString('en-CA');
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const line = () => ({ date: today(), ledger_id: '', amount: '', bill_no: '', note: '', file: null as File | null });

export function Claims({ toast }: Ctx) {
  const [st, setSt] = useState(''); const { data: rows, err, reload } = useLoad<any[]>(`/api/claims${st ? '?status=' + st : ''}`);
  const { data: emps } = useLoad<any[]>('/api/hr/employees'); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const heads = (leds ?? []).filter(l => ['ie', 'de'].includes(l.group_code) && !l.system_code); const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const [f, setF] = useState<any>(null); const [open, setOpen] = useState<any>(null); const [msg, setMsg] = useState(''); const [bank, setBank] = useState('');
  const show = async (id: string) => { setMsg(''); setF(null); try { setOpen(await send('GET', '/api/claims/' + id)); } catch (e: any) { toast(e.message); } };
  const save = async (submit: boolean) => { setMsg('');
    try { const x = await send('POST', '/api/claims', { employee_id: f.employee_id || undefined, title: f.title, pay_mode: f.pay_mode, lines: f.lines.map(({ file, ...l }: any) => l) });
      for (const [i, l] of f.lines.entries()) if (l.file) await send('POST', `/api/claims/${x.id}/receipts`, { line_no: i + 1, name: l.file.name, mime: l.file.type, data: await b64(l.file) });
      if (submit) await send('POST', `/api/claims/${x.id}/submit`, {});
      toast(`${x.number} ${submit ? 'sent for approval' : 'saved'}`); setF(null); reload(); show(x.id); } catch (e: any) { setMsg(e.message); reload(); } };
  const act = async (a: string, body: any = {}) => { setMsg(''); try { setOpen(await send('POST', `/api/claims/${open.id}/${a}`, body)); reload(); } catch (e: any) { setMsg(e.message); } };
  const attach = async (lineNo: number, file?: File) => { if (!file) return; try { await send('POST', `/api/claims/${open.id}/receipts`, { line_no: lineNo, name: file.name, mime: file.type, data: await b64(file) }); show(open.id); } catch (e: any) { setMsg(e.message); } };
  const L = (i: number, k: string, v: any) => setF({ ...f, lines: f.lines.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
  const exp = () => rows && csv('Expense claims', [['Number', 'Employee', 'Title', 'Created', 'Status', 'Repay', 'Total'], ...rows.map(r => [r.number, r.employee, r.title, r.created_on, ST[r.status][0], r.pay_mode === 'salary' ? 'With salary' : 'Bank', r.total])]);
  return <div>
    <div className="path">Payroll › People › <b>Expense Claims</b></div>
    <div className="ph"><div><h1>Expense Claims</h1><p>Money employees spent for the business: travel, meals, fuel, small purchases. Attach the bill for anything above the set limit; the manager or the office approves; accounts books it to the expense heads and repays from the bank or with the next salary (not taxed).</p></div>
      <div className="tools rp-bar"><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!rows}>Export</button><button className="btn p" onClick={() => { setMsg(''); setOpen(null); setF({ employee_id: '', title: '', pay_mode: 'bank', lines: [line()] }); }}>New Claim</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Claim</th><th>Employee</th><th>Created</th><th className="num">Amount</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => show(r.id)}><td><b>{r.number}</b><small>{r.title}</small></td><td>{r.employee}</td><td>{ddmmyyyy(r.created_on)}</td><td className="num">{rs(r.total)}</td>
        <td><span className={'pill ' + ST[r.status][1]}>{ST[r.status][0]}</span>{r.pay_mode === 'salary' && <small>with salary</small>}</td></tr>)
        : <tr><td colSpan={5} className="empty">{rows ? 'No claims here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Claim</h2><div className="fg">
        <label className="fld"><span>Employee (blank = me)</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">Me</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Title</span><input className="in" placeholder="Pune visit, 3-4 Nov" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld"><span>Repay</span><select className="in" value={f.pay_mode} onChange={e => setF({ ...f, pay_mode: e.target.value })}><option value="bank">From the bank</option><option value="salary">With next salary</option></select></label></div>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>For</th><th className="num">Amount</th><th>Bill No</th><th>Bill</th><th></th></tr></thead>
          <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td><DateInput className="in" value={l.date} onChange={e => L(i, 'date', e.target.value)} /></td>
            <td><select className="in" value={l.ledger_id} onChange={e => L(i, 'ledger_id', e.target.value)}><option value="">Choose…</option>{heads.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></td>
            <td><input className="in num" inputMode="decimal" value={l.amount} onChange={e => L(i, 'amount', e.target.value)} /></td><td><input className="in" value={l.bill_no} onChange={e => L(i, 'bill_no', e.target.value)} /></td>
            <td><input type="file" accept="image/*,application/pdf" onChange={e => L(i, 'file', e.target.files?.[0] ?? null)} /></td>
            <td className="row-act">{f.lines.length > 1 && <button className="btn t" onClick={() => setF({ ...f, lines: f.lines.filter((_: any, j: number) => j !== i) })}>Remove</button>}</td></tr>)}</tbody></table></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><button className="btn t" onClick={() => setF({ ...f, lines: [...f.lines, line()] })}>Add Line</button><span className="r">Total ₹{rs(f.lines.reduce((a: number, l: any) => a + (Number(l.amount) || 0), 0))}</span>
          <button className="btn" onClick={() => setF(null)}>Close</button><button className="btn" onClick={() => save(false)}>Save Draft</button><button className="btn p" onClick={() => save(true)}>Submit</button></div></div></div>}
      {open && <div className="col view"><div className="cd"><h2 data-sn="2">{open.number} · {open.title}</h2>
        <dl className="kv"><dt>Employee</dt><dd>{open.employee}</dd><dt>Status</dt><dd><span className={'pill ' + ST[open.status][1]}>{ST[open.status][0]}</span></dd><dt>Repay</dt><dd>{open.pay_mode === 'salary' ? 'With salary' + (open.pay_month ? ` (${open.pay_month})` : '') : 'From the bank'}</dd>
          {open.decided_name && <><dt>Decided by</dt><dd>{open.decided_name}{open.reason ? `: ${open.reason}` : ''}</dd></>}{open.voucher && <><dt>Booked</dt><dd>{open.voucher}</dd></>}{open.pay_voucher && <><dt>Paid</dt><dd>{open.pay_voucher}</dd></>}</dl>
        <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>For</th><th>Bill No</th><th className="num">Amount</th><th>Bills</th></tr></thead>
          <tbody>{open.lines.map((l: any) => <tr key={l.line_no}><td>{ddmmyyyy(l.date)}</td><td>{l.ledger}{l.note && <small>{l.note}</small>}{l.over_policy && <small className="bad">Above policy: {l.over_policy}</small>}</td><td>{l.bill_no ?? ''}</td><td className="num">{rs(l.amount)}</td>
            <td>{open.receipts.filter((r: any) => r.line_no === l.line_no).map((r: any) => <a key={r.id} href={`/api/claims/${open.id}/receipts/${r.id}`} target="_blank" rel="noreferrer">{r.name} </a>)}
              {['draft', 'rejected', 'submitted'].includes(open.status) && <input type="file" accept="image/*,application/pdf" onChange={e => attach(l.line_no, e.target.files?.[0])} />}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan={3}>Total</td><td className="num">{rs(open.total)}</td><td /></tr>
            {open.advance_adjusted > 0 && <><tr><td colSpan={3}>Less trip advance set off</td><td className="num">{rs(open.advance_adjusted)}</td><td /></tr><tr><td colSpan={3}>Still to repay</td><td className="num">{rs(open.payable)}</td><td /></tr></>}</tfoot></table></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span>
          {['draft', 'rejected'].includes(open.status) && <button className="btn p" onClick={() => act('submit')}>Submit</button>}
          {open.status === 'submitted' && <><button className="btn" onClick={() => { const r = window.prompt('Why is it rejected?'); if (r) act('reject', { reason: r }); }}>Reject</button><button className="btn p" onClick={() => act('approve')}>Approve</button></>}
          {open.status === 'approved' && <button className="btn p" onClick={() => act('post', { date: today() })}>Book in Accounts</button>}
          {open.status === 'posted' && open.pay_mode === 'bank' && open.payable > 0 && <><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Pay from…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn p" disabled={!bank} onClick={() => act('pay', { bank_ledger_id: bank, date: today() })}>Repay</button></>}
          {!['paid', 'cancelled'].includes(open.status) && <button className="btn" onClick={() => act('cancel')}>Cancel Claim</button>}
          <button className="btn" onClick={() => setOpen(null)}>Close</button></div></div></div>}</div>
  </div>;
}

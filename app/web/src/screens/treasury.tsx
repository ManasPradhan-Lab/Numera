// TRY-01..04 Treasury: TL01 Loans and Limits, DP01 Drawing Power, LG01 LCs and Guarantees, FD01 Deposits and Investments.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { TL01: 'Loans and Limits', DP01: 'Drawing Power', LG01: 'LCs and Guarantees', FD01: 'Deposits and Investments' };
const KIND: Record<string, string> = { term_loan: 'Term loan', cash_credit: 'Cash credit', overdraft: 'Overdraft', wcdl: 'Working capital demand loan', vehicle_loan: 'Vehicle loan', other: 'Other borrowing' };
const RUNNING = ['cash_credit', 'overdraft'];
const METRIC: Record<string, string> = { current_ratio: 'Current ratio', debt_equity: 'Debt-equity ratio', interest_cover: 'Interest coverage', quick_ratio: 'Quick ratio' };
const today = () => new Date().toLocaleDateString('en-CA');
const lastMonth = () => { const d = new Date(); d.setDate(0); return d.toLocaleDateString('en-CA').slice(0, 7); };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;
const useBanks = () => { const { data } = useLoad<any[]>('/api/ledgers'); return (data ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code)); };

export function TreasuryScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'TL01';
  return <div>
    <div className="path">Finance › Treasury › <b>{TABS[t]}</b></div>
    {t === 'TL01' && <Loans {...c} />}{t === 'DP01' && <Dp {...c} />}{t === 'LG01' && <Instruments {...c} />}{t === 'FD01' && <Investments {...c} />}
  </div>;
}

function Summary() {
  const { data: s } = useLoad<any>('/api/treasury/summary'); if (!s) return null;
  return <>
    <section className="kp">{[['Borrowed', s.borrowed], ['Unused Limits', s.available], ['LCs and Guarantees Open', s.lc_open + s.bg_open], ['Deposits and Investments', s.value]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>₹{amt(v as number) || '0'}</b></div>)}</section>
    {s.due.length > 0 && <div className="cd"><h2 data-sn="1">Due in the Next 30 Days</h2><div className="tw"><table className="rp"><tbody>{s.due.map((d: any, i: number) => <tr key={i}><td>{ddmmyyyy(d.date)}</td><td>{d.text}</td><td className="num">{amt(d.amount)}</td></tr>)}</tbody></table></div></div>}
  </>;
}

// ---------- TL01 ----------
const blankLoan = () => ({ kind: 'term_loan', lender: '', account_no: '', sanction: '', rate: '', rate_type: 'floating', sanctioned_on: today(), start_date: today(), tenure_months: 60, moratorium_months: 0, repayment: 'emi', margin_stock: 25, margin_debtors: 40, debtor_days: 90, renewal_due: '', security: '', notes: '', covenants: [] as any[], status: 'active' });
function Loans({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/treasury/loans'); const { data: cov } = useLoad<any>('/api/treasury/covenants'); const banks = useBanks();
  const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [msg, setMsg] = useState(''); const [pay, setPay] = useState<any>({ bank: '', date: today(), principal: '', interest: '', amount: '', month: lastMonth() });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const open = async (id: string) => { setMsg(''); setF(null); try { setCur(await send('GET', '/api/treasury/loans/' + id)); } catch (x: any) { toast(x.message); } };
  const save = async () => { setMsg(''); try { const r = await send(f.id ? 'PUT' : 'POST', '/api/treasury/loans' + (f.id ? '/' + f.id : ''), f); toast(`${f.lender} saved`); setF(null); reload(); open(f.id || r.id); } catch (x: any) { setMsg(x.message); } };
  const act = async (url: string, b: any, done: (r: any) => string) => { setMsg(''); try { const r = await send('POST', url, b); toast(done(r)); reload(); open(cur.id); } catch (x: any) { setMsg(x.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const running = f && RUNNING.includes(f.kind);
  const exp = () => list && csv('Borrowings', [['Lender', 'Kind', 'Account', 'Sanction', 'Rate %', 'Outstanding', 'Available', 'Next due', 'EMI', 'Renewal'], ...list.map(l => [l.lender, l.label, l.account_no ?? '', l.sanction, l.rate, l.outstanding, l.available ?? '', l.next_due?.date ?? '', l.next_due?.emi ?? '', l.renewal_due ?? ''])]);
  return <>
    <div className="ph"><div><h1>Loans and Limits</h1><p>Every bank borrowing: term loans with their repayment schedule, and cash credit or overdraft limits with what is used and what is left. Pay an EMI (principal to the loan, interest to Interest on Borrowings), book cash credit interest on the daily balance for a month, and watch the ratios the bank's sanction letter asks for.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF(blankLoan()); }}>New Borrowing</button></div></div>
    <Tabs t="TL01" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Lender</th><th>Kind</th><th className="num">Sanction / Limit</th><th className="num">Rate</th><th className="num">Outstanding</th><th className="num">Available</th><th>Next Due</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(l => <tr key={l.id} className="click" onClick={() => open(l.id)}><td><b>{l.lender}</b><small>{l.account_no ?? l.ledger}</small></td><td>{l.label}</td><td className="num">{amt(l.sanction)}</td><td className="num">{l.rate}%</td>
        <td className="num">{amt(l.outstanding)}</td><td className="num">{l.available != null ? amt(l.available) : ''}</td><td>{l.next_due ? `${ddmmyyyy(l.next_due.date)} · ₹${amt(l.next_due.emi)}` : l.renewal_due ? `Renewal ${ddmmyyyy(l.renewal_due)}` : ''}</td>
        <td><span className={'pill ' + (l.status === 'closed' ? 'mute' : l.available != null && l.available <= 0 ? 'bad' : 'ok')}>{l.status === 'closed' ? 'Closed' : l.available != null && l.available <= 0 ? 'Limit used' : 'Active'}</span></td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No borrowings yet. Add a term loan or a cash credit limit with New Borrowing.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      {cov?.rows?.length > 0 && <div className="cd"><h2 data-sn="2">Covenants from the Sanction Letters</h2><div className="tw"><table className="rp"><thead><tr><th>Lender</th><th>Ratio</th><th className="num">Required</th><th className="num">Now</th><th>Status</th></tr></thead>
        <tbody>{cov.rows.map((r: any, i: number) => <tr key={i}><td>{r.lender}</td><td>{r.name}</td><td className="num">{r.kind === 'min' ? 'at least' : 'at most'} {r.value}</td><td className="num">{r.actual ?? '—'}</td><td><span className={'pill ' + (r.ok == null ? 'mute' : r.ok ? 'ok' : 'bad')}>{r.ok == null ? 'No data' : r.ok ? 'Met' : 'Breached'}</span></td></tr>)}</tbody></table></div></div>}</div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? f.lender : 'New Borrowing'}</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {fld('lender', 'Lender')}{fld('account_no', 'Loan Account No.')}{fld('sanction', running ? 'Limit' : 'Sanctioned Amount', { inputMode: 'decimal' })}{fld('rate', 'Interest Rate % a Year', { inputMode: 'decimal' })}
        <label className="fld"><span>Rate Type</span><select className="in" value={f.rate_type} onChange={e => set('rate_type', e.target.value)}><option value="floating">Floating</option><option value="fixed">Fixed</option></select></label>
        <label className="fld"><span>Sanctioned On</span><DateInput className="in" value={f.sanctioned_on} onChange={e => set('sanctioned_on', e.target.value)} /></label>
        {!running && <><label className="fld"><span>Repayment Starts From</span><DateInput className="in" value={f.start_date} onChange={e => set('start_date', e.target.value)} /></label>
          {fld('tenure_months', 'Tenure (months)', { inputMode: 'numeric' })}{fld('moratorium_months', 'Moratorium (months, interest only)', { inputMode: 'numeric' })}
          <label className="fld"><span>Repayment</span><select className="in" value={f.repayment} onChange={e => set('repayment', e.target.value)}><option value="emi">Equal monthly instalments (EMI)</option><option value="equal_principal">Equal principal + interest</option><option value="bullet">Bullet at the end</option></select></label></>}
        {(running || f.kind === 'wcdl') && <>{fld('margin_stock', 'Margin on Stock %', { inputMode: 'decimal' })}{fld('margin_debtors', 'Margin on Debtors %', { inputMode: 'decimal' })}{fld('debtor_days', 'Debtors Counted Up To (days)', { inputMode: 'numeric' })}</>}
        <label className="fld"><span>Renewal / Review Due</span><DateInput className="in" value={f.renewal_due} onChange={e => set('renewal_due', e.target.value)} /></label>
        <label className="fld wide"><span>Security</span><input className="in" value={f.security ?? ''} onChange={e => set('security', e.target.value)} placeholder="Hypothecation of stock and book debts, mortgage of factory…" /></label>
        {f.covenants.map((k: any, i: number) => <label className="fld" key={i}><span>Covenant {i + 1}</span><div className="hr-dow">
          <select className="in" value={k.metric} onChange={e => set('covenants', f.covenants.map((x: any, j: number) => j === i ? { ...x, metric: e.target.value } : x))}>{Object.entries(METRIC).map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select>
          <select className="in" value={k.kind} onChange={e => set('covenants', f.covenants.map((x: any, j: number) => j === i ? { ...x, kind: e.target.value } : x))}><option value="min">at least</option><option value="max">at most</option></select>
          <input className="in" inputMode="decimal" value={k.value} onChange={e => set('covenants', f.covenants.map((x: any, j: number) => j === i ? { ...x, value: e.target.value } : x))} /></div></label>)}
        <div className="fld"><span>&nbsp;</span><button className="btn" onClick={() => set('covenants', [...f.covenants, { metric: 'current_ratio', kind: 'min', value: '' }])}>Add Covenant</button></div>
        {f.id && <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => set('status', e.target.value)}><option value="active">Active</option><option value="closed">Closed</option></select></label>}</div>
        <p className="note">{f.id ? '' : 'A ledger for the loan is made under Secured Loans (or Bank OD for cash credit and overdraft).'}</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && !f && <div className="col view"><div className="cd"><h2 data-sn="4">{cur.lender} <small>{cur.label} · {cur.ledger}</small></h2>
        <p className="note">Sanction ₹{amt(cur.sanction)} at {cur.rate}% ({cur.rate_type}) · outstanding ₹{amt(cur.outstanding)}{cur.available != null ? ` · available ₹${amt(cur.available)}` : ''} · interest this year ₹{amt(cur.interest_fy) || '0'}{cur.security ? ' · ' + cur.security : ''}</p>
        <div className="fg"><label className="fld"><span>Bank Account</span><select className="in" value={pay.bank} onChange={e => setPay({ ...pay, bank: e.target.value })}><option value="">Choose…</option>{banks.filter(b => b.id !== cur.ledger_id).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} /></label>
          {!RUNNING.includes(cur.kind) ? <><label className="fld"><span>Amount Received (disbursement)</span><input className="in" inputMode="decimal" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></label>
            <label className="fld"><span>Principal Paid (blank = as scheduled)</span><input className="in" inputMode="decimal" value={pay.principal} onChange={e => setPay({ ...pay, principal: e.target.value })} /></label>
            <label className="fld"><span>Interest Paid (blank = as scheduled)</span><input className="in" inputMode="decimal" value={pay.interest} onChange={e => setPay({ ...pay, interest: e.target.value })} /></label></>
            : <label className="fld"><span>Interest for Month</span><input className="in" type="month" value={pay.month} onChange={e => setPay({ ...pay, month: e.target.value })} /></label>}</div>
        {cur.schedule.length > 0 && <div className="tw sched"><table className="rp"><thead><tr><th>#</th><th>Date</th><th className="num">Opening</th><th className="num">Interest</th><th className="num">Principal</th><th className="num">Instalment</th><th className="num">Closing</th></tr></thead>
          <tbody>{cur.schedule.map((r: any) => <tr key={r.n} className={r.date <= today() ? 'past' : ''}><td>{r.n}</td><td>{ddmmyyyy(r.date)}</td><td className="num">{amt(r.opening)}</td><td className="num">{amt(r.interest)}</td><td className="num">{amt(r.principal)}</td><td className="num">{amt(r.emi)}</td><td className="num">{amt(r.closing)}</td></tr>)}</tbody></table></div>}
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => { setMsg(''); setF({ ...blankLoan(), ...cur, account_no: cur.account_no ?? '', renewal_due: cur.renewal_due ?? '', security: cur.security ?? '', notes: cur.notes ?? '', tenure_months: cur.tenure_months ?? '' }); }}>Edit</button><span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {!RUNNING.includes(cur.kind) && <button className="btn" disabled={!pay.bank || !pay.amount} onClick={() => act(`/api/treasury/loans/${cur.id}/disburse`, { bank_ledger_id: pay.bank, amount: pay.amount, date: pay.date }, r => `Disbursement entered: ${r.number}`)}>Enter Disbursement</button>}
          {!RUNNING.includes(cur.kind) ? <button className="btn p" disabled={!pay.bank} onClick={() => act(`/api/treasury/loans/${cur.id}/repay`, { bank_ledger_id: pay.bank, date: pay.date, principal: pay.principal, interest: pay.interest }, r => `Instalment paid: ${r.number}`)}>Pay Instalment</button>
            : <button className="btn p" onClick={() => act(`/api/treasury/loans/${cur.id}/interest`, { month: pay.month }, r => `Interest ₹${amt(r.interest)} booked: ${r.number}`)}>Book Interest</button>}</div></div></div>}</div>
  </>;
}

// ---------- DP01 ----------
function Dp({ go, toast }: Ctx) {
  const { data: list } = useLoad<any[]>('/api/treasury/loans'); const lims = (list ?? []).filter(l => l.status === 'active' && (RUNNING.includes(l.kind) || l.kind === 'wcdl'));
  const [b, setB] = useState(''); const sel = b || lims[0]?.id || ''; const [on, setOn] = useState(today());
  const { data: dp, err } = useLoad<any>(sel ? `/api/treasury/dp?borrowing_id=${sel}&on=${on}` : null); const { data: sts, reload } = useLoad<any[]>('/api/treasury/dp-statements');
  const save = async () => { try { await send('POST', '/api/treasury/dp-statements', { borrowing_id: sel, as_on: on }); toast('Statement saved'); reload(); } catch (x: any) { toast(x.message); } };
  const submit = async (id: string) => { try { await send('POST', `/api/treasury/dp-statements/${id}/submit`, { date: today() }); reload(); } catch (x: any) { toast(x.message); } };
  const rows: [string, number | string, string?][] = dp ? [['Stock in hand (at cost)', dp.stock], ['Less: creditors for goods', -dp.creditors], ['Paid stock', dp.paid_stock, 'b'], [`Less: margin ${dp.margin_stock}%`, -(dp.paid_stock - dp.dp_stock)], ['Drawing power on stock', dp.dp_stock, 'b'],
    ['Book debts, all', dp.debtors_total], [`Less: older than ${dp.debtor_days} days`, -dp.debtors_older], ...(dp.customer_advances ? [['Less: advances from customers', -dp.customer_advances] as [string, number]] : []), ['Eligible book debts', dp.debtors_eligible, 'b'], [`Less: margin ${dp.margin_debtors}%`, -(dp.debtors_eligible - dp.dp_debtors)], ['Drawing power on book debts', dp.dp_debtors, 'b'],
    ['Total drawing power', dp.drawing_power, 'b'], ['Sanctioned limit', dp.limit], ['Allowed (lower of the two)', dp.allowed, 'b'], ['Outstanding in the account', dp.outstanding], [dp.excess > 0 ? 'Drawn above drawing power' : 'Can still draw', dp.excess > 0 ? dp.excess : dp.headroom, 'b']] : [];
  const exp = () => dp && csv('Drawing power ' + on, [['Particulars', 'Amount'], ...rows.map(r => [r[0], r[1]])]);
  return <>
    <div className="ph"><div><h1>Drawing Power</h1><p>The monthly stock and book-debts statement for the bank, worked out from the books on the date: stock at cost less creditors for goods (suppliers whose bills brought stock in; creditors for expenses and capital items are left out), less the stock margin; book debts up to the age the bank allows, less advances received from customers, less the debtors margin. The lower of drawing power and the limit is what you may draw.</p></div>
      <div className="tools rp-bar"><select className="in" value={sel} onChange={e => setB(e.target.value)}>{lims.length ? lims.map(l => <option key={l.id} value={l.id}>{l.lender} {l.label}</option>) : <option value="">No cash credit limits</option>}</select>
        <label className="rp-d"><span>As on</span><DateInput className="in" value={on} onChange={e => setOn(e.target.value)} /></label><button className="btn" onClick={exp} disabled={!dp}>Export</button><button className="btn p" onClick={save} disabled={!dp}>Save Statement</button></div></div>
    <Tabs t="DP01" go={go} />
    {!lims.length && list && <div className="cd empty">Add a cash credit, overdraft or working capital limit on Loans and Limits first.</div>}
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view">{dp && <div className="cd"><h2 data-sn="1">Stock and Book Debts Statement, {ddmmyyyy(on)}</h2><table className="rp dp-t"><tbody>{rows.map(([l, v, b], i) => <tr key={i} className={b ? 'tot' : ''}><td>{l}</td><td className="num">{typeof v === 'number' ? (v < 0 ? `(${amt(-v)})` : amt(v) || '0.00') : v}</td></tr>)}</tbody></table>
      {dp.excess > 0 && <p className="note"><span className="pill bad">Over drawn</span> The account is ₹{amt(dp.excess)} above the drawing power: bring it down or the bank may charge penal interest.</p>}</div>}</div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Statements</h2><div className="tw"><table className="rp"><thead><tr><th>As On</th><th>Lender</th><th className="num">Drawing Power</th><th>Status</th><th></th></tr></thead>
        <tbody>{sts?.length ? sts.map(s => <tr key={s.id}><td>{ddmmyyyy(s.as_on)}</td><td>{s.lender}</td><td className="num">{amt(s.drawing_power)}</td><td><span className={'pill ' + (s.status === 'submitted' ? 'ok' : 'warn')}>{s.status === 'submitted' ? 'Submitted ' + ddmmyyyy(s.submitted_on) : 'Draft'}</span></td>
          <td>{s.status === 'draft' && <button className="btn" onClick={() => submit(s.id)}>Mark Submitted</button>}</td></tr>) : <tr><td colSpan={5} className="empty">{sts ? 'No statements saved yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- LG01 ----------
const IST: Record<string, [string, string]> = { open: ['Open', 'info'], utilised: ['Utilised', 'ok'], invoked: ['Invoked', 'bad'], expired: ['Expired', 'mute'], closed: ['Closed', 'mute'] };
function Instruments({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/treasury/instruments'); const banks = useBanks(); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [msg, setMsg] = useState(''); const [cl, setCl] = useState<any>({ status: 'expired', date: today(), amount: '' });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/treasury/instruments', f); toast(r.margin_voucher ? `Saved; margin paid by ${r.margin_voucher}` : 'Saved'); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const close = async () => { setMsg(''); try { const r = await send('POST', `/api/treasury/instruments/${cur.id}/close`, cl); toast(r.voucher ? `Closed; entry ${r.voucher}` : 'Closed'); setCur(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const parties = (leds ?? []).filter(l => ['sd', 'sc'].includes(l.group_code));
  return <>
    <div className="ph"><div><h1>LCs and Guarantees</h1><p>Letters of credit opened for suppliers and bank guarantees given to customers or government. The margin money the bank keeps and its commission are entered when it is issued; when it is utilised, expires or is closed the margin comes back, and if a guarantee is invoked the amount paid is booked.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF({ kind: 'bg', bank_ledger_id: '', number: '', beneficiary: '', party_ledger_id: '', purpose: '', amount: '', currency: 'INR', issued_on: today(), expiry: '', claim_until: '', margin_pct: 10, commission: '' }); }}>New LC or Guarantee</button></div></div>
    <Tabs t="LG01" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Kind</th><th>Beneficiary</th><th>Bank</th><th className="num">Amount</th><th className="num">Margin</th><th>Expiry</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF(null); setCur(x); }}><td><b>{x.number}</b></td><td>{x.kind === 'lc' ? 'LC' : 'Guarantee'}</td><td>{x.beneficiary}<small>{x.purpose ?? ''}</small></td><td>{x.bank}</td>
        <td className="num">{x.currency !== 'INR' ? x.currency + ' ' : ''}{amt(x.amount)}</td><td className="num">{amt(x.margin)}</td><td>{ddmmyyyy(x.expiry)}{x.status === 'open' && x.days_left <= 30 ? <small className="bad">{x.days_left < 0 ? 'past expiry' : x.days_left + ' days left'}</small> : null}</td>
        <td><span className={'pill ' + IST[x.status][1]}>{IST[x.status][0]}</span></td></tr>) : <tr><td colSpan={8} className="empty">{list ? 'No LCs or guarantees yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New LC or Guarantee</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => set('kind', e.target.value)}><option value="bg">Bank guarantee</option><option value="lc">Letter of credit</option></select></label>
        <label className="fld"><span>Bank</span><select className="in" value={f.bank_ledger_id} onChange={e => set('bank_ledger_id', e.target.value)}><option value="">Choose…</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {fld('number', 'Number')}{fld('beneficiary', 'Beneficiary')}
        <label className="fld"><span>Party in the Books</span><select className="in" value={f.party_ledger_id} onChange={e => set('party_ledger_id', e.target.value)}><option value="">None</option>{parties.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        {fld('purpose', 'Purpose (tender, performance, import of…)')}{fld('amount', 'Amount', { inputMode: 'decimal' })}{fld('currency', 'Currency', { maxLength: 3 })}
        <label className="fld"><span>Issued On</span><DateInput className="in" value={f.issued_on} onChange={e => set('issued_on', e.target.value)} /></label>
        <label className="fld"><span>Expiry</span><DateInput className="in" value={f.expiry} onChange={e => set('expiry', e.target.value)} /></label>
        <label className="fld"><span>Claim Period Ends</span><DateInput className="in" value={f.claim_until} onChange={e => set('claim_until', e.target.value)} /></label>
        {fld('margin_pct', 'Margin %', { inputMode: 'decimal' })}{fld('commission', 'Bank Commission', { inputMode: 'decimal' })}</div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.kind === 'lc' ? 'LC' : 'Guarantee'} {cur.number}</h2>
        <p className="note">{cur.beneficiary} · {cur.bank} · ₹{amt(cur.amount)} · issued {ddmmyyyy(cur.issued_on)} · expires {ddmmyyyy(cur.expiry)}{cur.claim_until ? ` · claims until ${ddmmyyyy(cur.claim_until)}` : ''} · margin ₹{amt(cur.margin) || '0'}{cur.margin_voucher ? ` (${cur.margin_voucher})` : ''}{cur.release_voucher ? ` · closed by ${cur.release_voucher}` : ''}</p>
        {cur.status === 'open' && <div className="fg"><label className="fld"><span>How It Ended</span><select className="in" value={cl.status} onChange={e => setCl({ ...cl, status: e.target.value })}><option value="expired">Expired</option><option value="utilised">Utilised (LC paid)</option><option value="closed">Returned and closed</option><option value="invoked">Invoked by the beneficiary</option></select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={cl.date} onChange={e => setCl({ ...cl, date: e.target.value })} /></label>
          {cl.status === 'invoked' && <label className="fld"><span>Amount Paid by the Bank</span><input className="in" inputMode="decimal" value={cl.amount} onChange={e => setCl({ ...cl, amount: e.target.value })} /></label>}</div>}
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>{cur.status === 'open' && <button className="btn p" onClick={close}>Close It</button>}</div></div></div>}</div>
  </>;
}

// ---------- FD01 ----------
const IKIND: Record<string, string> = { fd: 'Fixed deposit', mutual_fund: 'Mutual fund', bond: 'Bond', shares: 'Shares', other: 'Other' };
function Investments({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/treasury/investments'); const banks = useBanks();
  const { data: allLeds } = useLoad<any[]>('/api/ledgers'); const holds = (allLeds ?? []).filter(l => ['dep', 'inv', 'ca', 'la'].includes(l.group_code));   // an investment already in the books (BUG-43)
  const [f, setF] = useState<any>(null); const [cur, setCur] = useState<any>(null); const [msg, setMsg] = useState(''); const [x, setX] = useState<any>({ bank: '', date: today(), received: '', tds: '', to: today(), nav: '' });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try { await send('POST', '/api/treasury/investments', f); toast(`${f.name} saved`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const act = async (method: string, url: string, b: any, done: (r: any) => string) => { setMsg(''); try { const r = await send(method, url, b); toast(done(r)); setCur(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const dep = f && ['fd', 'bond'].includes(f.kind); const curDep = cur && ['fd', 'bond'].includes(cur.kind);
  const exp = () => list && csv('Deposits and investments', [['Kind', 'Name', 'Ref', 'Amount', 'Rate %', 'Start', 'Maturity', 'Value now', 'At maturity', 'Status'], ...list.map(i => [i.label, i.name, i.ref_no ?? '', i.amount, i.rate ?? '', i.start_date, i.maturity_date ?? '', i.value, i.at_maturity ?? '', i.status])]);
  return <>
    <div className="ph"><div><h1>Deposits and Investments</h1><p>Fixed deposits, mutual funds, bonds and shares: what was put in, what it is worth today and when it matures. Accrue interest at the year end, and on maturity or sale enter what came in and the TDS the bank cut; the rest is booked as interest or profit.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setCur(null); setF({ kind: 'fd', name: '', ref_no: '', amount: '', start_date: today(), maturity_date: '', rate: '', compounding: 'quarterly', payout: 'cumulative', units: '', lien: '', bank_ledger_id: '' }); }}>New Investment</button></div></div>
    <Tabs t="FD01" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Investment</th><th>Kind</th><th className="num">Amount</th><th className="num">Rate</th><th>Maturity</th><th className="num">Value Now</th><th className="num">At Maturity</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(i => <tr key={i.id} className="click" onClick={() => { setMsg(''); setF(null); setCur(i); }}><td><b>{i.name}</b><small>{[i.ref_no, i.lien ? 'lien: ' + i.lien : ''].filter(Boolean).join(' · ')}</small></td><td>{i.label}</td><td className="num">{amt(i.amount)}</td><td className="num">{i.rate != null ? i.rate + '%' : ''}</td>
        <td>{ddmmyyyy(i.maturity_date)}{i.status === 'open' && i.days_to_maturity != null && i.days_to_maturity <= 30 ? <small>{i.days_to_maturity < 0 ? 'matured' : i.days_to_maturity + ' days'}</small> : null}</td><td className="num">{amt(i.value)}</td><td className="num">{amt(i.at_maturity)}</td>
        <td><span className={'pill ' + (i.status === 'open' ? 'info' : 'mute')}>{i.status === 'open' ? 'Open' : i.status === 'matured' ? 'Matured' : 'Closed'}</span></td></tr>) : <tr><td colSpan={8} className="empty">{list ? 'No deposits or investments yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Investment</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(IKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {fld('name', f.kind === 'fd' ? 'Bank' : 'Fund, Issuer or Company')}{fld('ref_no', f.kind === 'fd' ? 'FD Receipt No.' : 'Folio / Reference')}{fld('amount', 'Amount Invested', { inputMode: 'decimal' })}
        <label className="fld"><span>Invested On</span><DateInput className="in" value={f.start_date} onChange={e => set('start_date', e.target.value)} /></label>
        <label className="fld"><span>Maturity</span><DateInput className="in" value={f.maturity_date} onChange={e => set('maturity_date', e.target.value)} /></label>
        {dep && <>{fld('rate', 'Interest Rate %', { inputMode: 'decimal' })}
          <label className="fld"><span>Interest</span><select className="in" value={f.payout} onChange={e => set('payout', e.target.value)}><option value="cumulative">Added to the deposit (cumulative)</option><option value="monthly">Paid monthly</option><option value="quarterly">Paid quarterly</option><option value="yearly">Paid yearly</option></select></label>
          {f.payout === 'cumulative' && <label className="fld"><span>Compounding</span><select className="in" value={f.compounding} onChange={e => set('compounding', e.target.value)}><option value="quarterly">Quarterly</option><option value="monthly">Monthly</option><option value="half_yearly">Half-yearly</option><option value="yearly">Yearly</option><option value="simple">Simple interest</option></select></label>}</>}
        {!dep && fld('units', 'Units', { inputMode: 'decimal' })}{fld('lien', 'Lien Marked For (if any)')}
        <label className="fld"><span>Paid From</span><select className="in" value={f.bank_ledger_id} onChange={e => set('bank_ledger_id', e.target.value)}><option value="">Already in the books</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {!f.bank_ledger_id && <label className="fld"><span>Ledger It Is In</span><select className="in" value={f.ledger_id ?? ''} onChange={e => set('ledger_id', e.target.value)}><option value="">Choose…</option>{holds.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}</div><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}
      {cur && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.name} <small>{cur.label}{cur.ref_no ? ' · ' + cur.ref_no : ''}</small></h2>
        <p className="note">₹{amt(cur.amount)} from {ddmmyyyy(cur.start_date)}{cur.maturity_date ? ` to ${ddmmyyyy(cur.maturity_date)}` : ''}{cur.rate != null ? ` at ${cur.rate}%` : ''} · value now ₹{amt(cur.value)}{cur.at_maturity ? ` · at maturity ₹${amt(cur.at_maturity)}` : ''} · interest accrued ₹{amt(cur.accrued) || '0'}{cur.accrued_to ? ` to ${ddmmyyyy(cur.accrued_to)}` : ''}</p>
        {cur.status === 'open' && <div className="fg">
          {curDep && <label className="fld"><span>Accrue Interest Up To</span><DateInput className="in" value={x.to} onChange={e => setX({ ...x, to: e.target.value })} /></label>}
          {cur.units != null && <label className="fld"><span>NAV / Price Today</span><input className="in" inputMode="decimal" value={x.nav} onChange={e => setX({ ...x, nav: e.target.value })} /></label>}
          <label className="fld"><span>Received In</span><select className="in" value={x.bank} onChange={e => setX({ ...x, bank: e.target.value })}><option value="">Choose…</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label>
          <label className="fld"><span>Amount Received</span><input className="in" inputMode="decimal" value={x.received} onChange={e => setX({ ...x, received: e.target.value })} /></label>
          <label className="fld"><span>TDS Cut by the Bank</span><input className="in" inputMode="decimal" value={x.tds} onChange={e => setX({ ...x, tds: e.target.value })} /></label></div>}
        <Err msg={msg} /><div className="foot">
          {cur.status === 'open' && curDep && <button className="btn" onClick={() => act('POST', `/api/treasury/investments/${cur.id}/accrue`, { to: x.to }, r => `Interest ₹${amt(r.amount)} accrued: ${r.number}`)}>Accrue Interest</button>}
          {cur.status === 'open' && cur.units != null && <button className="btn" disabled={!x.nav} onClick={() => act('PUT', `/api/treasury/investments/${cur.id}/nav`, { nav: x.nav }, () => 'NAV updated')}>Update NAV</button>}
          <span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.status === 'open' && <button className="btn p" disabled={!x.bank || !x.received} onClick={() => act('POST', `/api/treasury/investments/${cur.id}/close`, { bank_ledger_id: x.bank, date: x.date, received: x.received, tds: x.tds }, r => `Closed: ${r.number}`)}>{curDep ? 'Mature / Break' : 'Sell / Redeem'}</button>}</div></div></div>}</div>
  </>;
}

// LNS-01..07 Loans and subsidies (Finance › Loans and Subsidies): LSD1 dashboard, LSC1 subsidy and incentive claims, LSK1
// conditions, LSG1 credit guarantees, LSA1 loan applications. One screen key 'loansubsidy'; each menu code is a tab. Rows open
// with Enter as well as a click.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, string> = { LSD1: 'Loans and Subsidies Dashboard', LSC1: 'Subsidy and Incentive Claims', LSK1: 'Subsidy Conditions', LSG1: 'Credit Guarantees', LSA1: 'Loan Applications' };
const TONE: Record<string, string> = { eligible: 'mute', applied: 'info', query: 'warn', sanctioned: 'info', received: 'ok', rejected: 'bad', lapsed: 'bad', clawed_back: 'bad',
  preparing: 'mute', submitted: 'info', withdrawn: 'mute', booked: 'ok', active: 'ok', closed: 'mute', invoked: 'bad' };
const Pill = ({ s, name }: { s: string; name?: string }) => <span className={'pill ' + (TONE[s] ?? 'mute')}>{name ?? s}</span>;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const rs = (n: number | null | undefined) => n == null ? '—' : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const row = (fn: () => void, on = false) => ({ className: on ? 'on click' : 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });
const In = ({ label, v, set, wide, ...p }: any) => <label className={'fld' + (wide ? ' wide' : '')}><span>{label}</span><input className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p} /></label>;
const Dt = ({ label, v, set }: any) => <label className="fld"><span>{label}</span><DateInput className="in" value={v || ''} onChange={e => set(e.target.value)} /></label>;
const Sel = ({ label, v, set, opts, none, ...p }: any) => <label className="fld"><span>{label}</span><select className="in" value={v ?? ''} onChange={e => set(e.target.value)} {...p}>{none !== undefined && <option value="">{none}</option>}
  {opts.map((o: any) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
const useMeta = () => useLoad<any>('/api/lns/meta').data;
const days = (n: number | null) => n == null ? '' : n < 0 ? `${-n} days ago` : n === 0 ? 'today' : `in ${n} days`;

export function LoanSubsidyScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'LSD1';
  return <div><div className="path">Finance › Loans and Subsidies › <b>{TITLES[t]}</b></div>
    {t === 'LSD1' && <LsDash {...c} />}{t === 'LSC1' && <SubsidyClaims {...c} />}{t === 'LSK1' && <SubsidyConditions {...c} />}{t === 'LSG1' && <CreditGuarantees {...c} />}{t === 'LSA1' && <LoanApplications {...c} />}</div>;
}

// ---------- LSD1 ----------
function LsDash({ go }: Ctx) {
  const { data: d, err } = useLoad<any>('/api/lns/dashboard');
  if (err) return <p className="empty">{err}</p>; if (!d) return <p className="empty">Loading…</p>;
  const a = (k: string) => d.applications[k]?.n ?? 0;
  const tiles: [string, any, string, string?][] = [['Eligible, Not Applied', rs(d.claims.eligible_amount), 'LSC1', d.claims.eligible ? 'neg-t' : ''], ['Waiting With Authorities', rs(d.claims.waiting_amount), 'LSC1'],
    ['Sanctioned, Still to Come', rs(d.claims.to_come), 'LSC1'], ['Received This Year', rs(d.claims.received_fy), 'LSC1'], ['Grants to Release', rs(d.claims.to_release), 'LSC1'],
    ['Conditions Overdue', d.conditions_overdue, 'LSK1', d.conditions_overdue ? 'neg-t' : ''], ['Guarantee Fees Due', d.guarantees.filter((g: any) => g.unpaid).length, 'LSG1'], ['Loan Applications Open', a('preparing') + a('submitted') + a('query') + a('sanctioned'), 'LSA1']];
  return <>
    <Head title="Loans and Subsidies Dashboard" text="Government subsidies and incentives from eligible to money in the bank, the conditions and lock-ins they carry, credit guarantee fees on loans, and loan applications with banks." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} {...row(() => go(code))} role="button"><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent lic"><div className="col view">
      <div className="cd"><h2 data-sn="1">Conditions Coming Up</h2><div className="tw"><table className="rp"><tbody>{d.conditions.length ? d.conditions.map((x: any) => <tr key={x.id} {...row(() => go('LSK1'))}><td>{ddmmyyyy(x.next_due)}<small className={x.next_due < d.on ? 'neg-t' : ''}>{x.next_due < d.on ? 'overdue' : ''}</small></td><td>{x.what}<small>{x.claim} · {x.scheme}</small></td></tr>)
        : <tr><td className="empty">No conditions recorded on sanctions.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">By Kind</h2><div className="tw"><table className="rp"><thead><tr><th>Kind</th><th className="num">Claims</th><th className="num">Sanctioned</th><th className="num">Received</th></tr></thead>
        <tbody>{d.by_kind.length ? d.by_kind.map((k: any) => <tr key={k.kind}><td>{k.kind}</td><td className="num">{k.n}</td><td className="num">{rs(k.sanctioned)}</td><td className="num">{rs(k.received)}</td></tr>) : <tr><td colSpan={4} className="empty">No claims yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col view">
        <div className="cd"><h2 data-sn="3">Lock-ins Ending</h2><div className="tw"><table className="rp"><tbody>{d.lockins.length ? d.lockins.map((l: any) => <tr key={l.id} {...row(() => go('LSC1'))}><td>{ddmmyyyy(l.until)}<small>{days(l.days)}</small></td><td>{l.scheme}<small>{l.number}{l.pmegp ? (l.adjusted ? ' · set off' : ' · set off the TDR against the loan') : ''}</small></td></tr>)
          : <tr><td className="empty">No lock-in ends in the next six months.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="4">Credit Guarantees</h2><div className="tw"><table className="rp"><tbody>{d.guarantees.length ? d.guarantees.map((g: any) => <tr key={g.id} {...row(() => go('LSG1'))}><td>{g.scheme}<small>{g.lender}</small></td><td>{ddmmyyyy(g.next_year)}<small className={g.unpaid && g.days <= 15 ? 'neg-t' : ''}>{g.unpaid ? 'fee due' : 'next fee'}</small></td><td className="num">{rs(g.fee)}</td></tr>)
          : <tr><td className="empty">No guarantees recorded on loans.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="5">Waiting Long</h2><div className="tw"><table className="rp"><tbody>{d.slow.length ? d.slow.map((x: any) => <tr key={x.id} {...row(() => go('LSC1'))}><td>{x.scheme}<small>{x.number}</small></td><td className="num">{x.days} days</td><td className="num">{rs(x.claimed)}</td></tr>)
          : <tr><td className="empty">No claim has waited more than 90 days.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- LSC1 ----------
function SubsidyClaims({ toast }: Ctx) {
  const M = useMeta(); const [q, setQ] = useState(''); const { data: ks, reload } = useLoad<any[]>('/api/lns/claims' + (q ? '?status=' + q : ''));
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [act, setAct] = useState<any>({}); const [sub, setSub] = useState<any>(null);
  const k = (ks ?? []).find(x => x.id === sel);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); setAct({}); return r; } catch (e: any) { setMsg(e.message); } };
  const kinds = Object.entries(M?.kinds ?? {}).map(([id, v]: any) => [id, v.name]);
  const exp = () => csv('Subsidy and incentive claims', [['Claim', 'Kind', 'Scheme', 'Authority', 'Ref', 'Status', 'Claimed', 'Sanctioned', 'Received', 'Accounting', 'Lock-in Until'],
    ...(ks ?? []).map(x => [x.number, x.kind_name, x.scheme, x.authority ?? '', x.ref_no ?? '', x.status_name, x.claimed, x.sanctioned ?? '', x.received, x.treatment_name, x.lock_in_until ?? ''])]);
  return <>
    <Head title="Subsidy and Incentive Claims" text="Each subsidy or incentive from eligible to received: capital subsidy, interest subvention worked out from the loan, SGST reimbursement, power and stamp duty, PMEGP margin money, PLI. Sanction posts the receivable; money received, grant released over the asset life, PMEGP set off and clawbacks all post to the books.">
      <Sel label="Show" v={q} set={setQ} opts={Object.entries(M?.statuses ?? {})} none="All" /><ExportMenu run={exp} disabled={!ks} />
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ kind: 'capital_subsidy' }); }}>New Claim</button></Head>
    <Err msg={!f && !sel ? msg : ''} />
    <div className={'ent' + (f || sel ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Claims</h2><div className="tw"><table className="rp"><thead><tr><th>Claim</th><th>Scheme</th><th>Status</th><th className="num">Claimed</th><th className="num">Sanctioned</th><th className="num">Received</th></tr></thead>
      <tbody>{(ks ?? []).length ? ks!.map(x => <tr key={x.id} {...row(() => { setF(null); setMsg(''); setAct({}); setSub(null); setSel(x.id); }, sel === x.id)}><td>{x.number}<small>{x.kind_name}</small></td><td>{x.scheme}<small>{[x.authority, x.ref_no].filter(Boolean).join(' · ')}</small></td>
        <td><Pill s={x.status} name={x.status_name} />{x.waiting_days != null && <small>{x.waiting_days} days</small>}</td><td className="num">{rs(x.claimed)}</td><td className="num">{x.sanctioned != null ? rs(x.sanctioned) : ''}</td><td className="num">{x.received ? rs(x.received) : ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{ks ? 'No claims yet. Add the subsidies and incentives the business is eligible for.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.number : 'New Claim'}</h2><Err msg={msg} /><div className="fg">
        <Sel label="Kind *" v={f.kind} set={(v: string) => setF({ ...f, kind: v, treatment: M?.kinds?.[v]?.treatment })} opts={kinds} autoFocus />
        <In label="Scheme *" v={f.scheme} set={(v: string) => setF({ ...f, scheme: v })} placeholder="e.g. Maharashtra PSI 2019" wide />
        <In label="Authority" v={f.authority} set={(v: string) => setF({ ...f, authority: v })} placeholder="DIC, KVIC, ministry" /><In label="Application / Ref No." v={f.ref_no} set={(v: string) => setF({ ...f, ref_no: v })} />
        <Sel label="Accounting" v={f.treatment ?? M?.kinds?.[f.kind]?.treatment} set={(v: string) => setF({ ...f, treatment: v })} opts={Object.entries(M?.treatments ?? {})} />
        {['interest_subvention', 'pmegp_margin', 'export_ies'].includes(f.kind) && <Sel label="Loan (Treasury)" v={f.borrowing_id} set={(v: string) => setF({ ...f, borrowing_id: v })} opts={M?.loans ?? []} none="— Choose —" />}
        {['asset_cost', 'reduce_expense'].includes(f.treatment ?? M?.kinds?.[f.kind]?.treatment) && <Sel label={(f.treatment ?? M?.kinds?.[f.kind]?.treatment) === 'asset_cost' ? 'Asset Ledger *' : 'Expense Ledger'} v={f.asset_ledger_id} set={(v: string) => setF({ ...f, asset_ledger_id: v })} opts={M?.ledgers ?? []} none={f.kind === 'interest_subvention' ? 'Interest on Borrowings' : '— Choose —'} />}
        {f.kind === 'interest_subvention' && <In label="Subvention (% a year) *" v={f.rate} set={(v: string) => setF({ ...f, rate: v })} className="in num" />}
        <Dt label="Period From" v={f.period_from} set={(v: string) => setF({ ...f, period_from: v })} /><Dt label="Period To" v={f.period_to} set={(v: string) => setF({ ...f, period_to: v })} />
        <In label="Amount Claimed (₹)" v={f.claimed} set={(v: string) => setF({ ...f, claimed: v })} className="in num" /><In label="Scheme Limit (₹)" v={f.cap} set={(v: string) => setF({ ...f, cap: v })} className="in num" />
        {['deferred', 'pmegp'].includes(f.treatment ?? M?.kinds?.[f.kind]?.treatment) && <In label="Asset Life (years)" v={f.life_years} set={(v: string) => setF({ ...f, life_years: v })} className="in num" />}
        <Dt label="Lock-in Until" v={f.lock_in_until} set={(v: string) => setF({ ...f, lock_in_until: v })} /><In label="Note" v={f.note} set={(v: string) => setF({ ...f, note: v })} wide /></div>
        {M?.kinds?.[f.kind]?.hint && <p className="note">{M.kinds[f.kind].hint}</p>}
        <div className="acts"><button className="btn p" onClick={() => run(async () => { const r = f.id ? await send('PUT', '/api/lns/claims/' + f.id, f) : await send('POST', '/api/lns/claims', f); setF(null); if (r.id) setSel(r.id); return r; }, 'Claim saved')}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div></div>}
      {k && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{k.number} <Pill s={k.status} name={k.status_name} /></h2><Err msg={msg} />
        <dl className="kv"><dt>Kind</dt><dd>{k.kind_name}</dd><dt>Scheme</dt><dd>{k.scheme}{k.authority ? ' · ' + k.authority : ''}</dd>{k.loan && <><dt>Loan</dt><dd>{k.loan}</dd></>}<dt>Accounting</dt><dd>{k.treatment_name}{k.target ? ' · ' + k.target : ''}{k.life_years ? ` · ${k.life_years} years` : ''}</dd>
          {k.period_from && <><dt>Period</dt><dd>{ddmmyyyy(k.period_from)} to {ddmmyyyy(k.period_to)}</dd></>}<dt>Claimed</dt><dd>{rs(k.claimed)}{k.rate ? ` at ${k.rate}%` : ''}{k.cap ? ` (limit ${rs(k.cap)})` : ''}</dd>
          {k.sanctioned != null && <><dt>Sanctioned</dt><dd>{rs(k.sanctioned)} on {ddmmyyyy(k.sanctioned_on)}{k.sanction_voucher ? ' · ' + k.sanction_voucher : ''}</dd><dt>Received / to come</dt><dd>{rs(k.received)} / {rs(k.pending)}</dd></>}
          {k.released > 0 && <><dt>Released to income</dt><dd>{rs(k.released)}</dd></>}{k.lock_in_until && <><dt>Lock-in until</dt><dd>{ddmmyyyy(k.lock_in_until)} ({days(k.lock_in_days)})</dd></>}{k.reason && <><dt>Reason</dt><dd>{k.reason}</dd></>}</dl>
        {k.moves.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>What</th><th className="num">Amount</th><th>Voucher</th></tr></thead><tbody>{k.moves.map((m: any) => <tr key={m.id}><td>{ddmmyyyy(m.date)}</td><td>{m.kind}{m.note ? <small>{m.note}</small> : null}</td><td className="num">{rs(m.amount)}</td><td>{m.voucher}</td></tr>)}</tbody></table></div>}
        {k.kind === 'interest_subvention' && <><button className="btn" onClick={() => run(async () => setSub(await send('GET', `/api/lns/claims/${k.id}/subvention`)), 'Worked out from the loan')}>Work Out From the Loan</button>
          {sub && <p className="note">{ddmmyyyy(sub.from)} to {ddmmyyyy(sub.to)}: average outstanding {rs(sub.average)} for {sub.days} days at {sub.rate}% = <b>{rs(sub.amount)}</b>{sub.capped ? ' (capped at the limit)' : ''}. Interest on the loan at {sub.loan_rate}% is about {rs(sub.interest_estimate)}.</p>}</>}
        <div className="fg"><Dt label="Date" v={act.date} set={(v: string) => setAct({ ...act, date: v })} />
          {['eligible', 'query'].includes(k.status) && <In label="Claimed (₹)" v={act.claimed ?? (sub?.amount || '')} set={(v: string) => setAct({ ...act, claimed: v })} className="in num" />}
          {['applied', 'query'].includes(k.status) && <><In label="Sanctioned (₹)" v={act.sanctioned} set={(v: string) => setAct({ ...act, sanctioned: v })} className="in num" /><In label="Sanction No." v={act.ref_no} set={(v: string) => setAct({ ...act, ref_no: v })} /><Dt label="Lock-in Until" v={act.lock_in_until} set={(v: string) => setAct({ ...act, lock_in_until: v })} /></>}
          {['sanctioned', 'received'].includes(k.status) && <><In label="Amount (₹)" v={act.amount} set={(v: string) => setAct({ ...act, amount: v })} className="in num" placeholder={String(k.pending ?? '')} />{k.treatment !== 'pmegp' && <Sel label="Bank" v={act.bank_ledger_id} set={(v: string) => setAct({ ...act, bank_ledger_id: v })} opts={M?.banks ?? []} none="— Choose —" />}</>}
          {!['received', 'rejected', 'lapsed', 'clawed_back'].includes(k.status) || k.status === 'received' ? <In label="Reason (reject, lapse, clawback)" v={act.reason} set={(v: string) => setAct({ ...act, reason: v })} wide /> : null}</div>
        <div className="acts">
          {['eligible', 'query'].includes(k.status) && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/status`, { ...act, status: 'applied', claimed: act.claimed ?? sub?.amount }), 'Marked applied')}>Applied</button>}
          {k.status === 'applied' && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/status`, { ...act, status: 'query' }), 'Query noted')}>Query Raised</button>}
          {['applied', 'query'].includes(k.status) && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/status`, { ...act, status: 'sanctioned' }), (r: any) => `Sanctioned${r.voucher ? ': ' + r.voucher : ''}`)}>Sanctioned</button>}
          {['applied', 'query'].includes(k.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/status`, { ...act, status: 'rejected' }), 'Marked rejected')}>Rejected</button>}
          {['eligible', 'query'].includes(k.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/status`, { ...act, status: 'lapsed' }), 'Marked lapsed')}>Lapsed</button>}
          {['sanctioned', 'received'].includes(k.status) && (k.pending ?? 0) > 0 && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/receive`, act), (r: any) => `Received: ${r.voucher}`)}>{k.treatment === 'pmegp' ? 'Margin Money in TDR' : 'Money Received'}</button>}
          {k.releasable > 0 && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/release`, act), (r: any) => `${rs(r.amount)} released: ${r.voucher}`)}>Release {rs(k.releasable)}</button>}
          {k.treatment === 'pmegp' && k.received > 0 && !k.adjust_voucher && (k.lock_in_days ?? 1) <= 0 && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/adjust`, act), (r: any) => `Set off against the loan: ${r.voucher}`)}>Set Off Against Loan</button>}
          {['sanctioned', 'received'].includes(k.status) && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/claims/${k.id}/clawback`, act), 'Clawback recorded')}>Clawed Back</button>}
          {!k.sanction_voucher && !k.moves.length && <button className="btn" onClick={() => { setMsg(''); setF({ ...k }); }}>Edit</button>}
          {['eligible', 'rejected', 'lapsed'].includes(k.status) && !k.moves.length && <button className="btn" onClick={() => run(async () => { await send('DELETE', '/api/lns/claims/' + k.id); setSel(null); }, 'Claim deleted')}>Delete</button>}
          <button className="btn" onClick={() => setSel(null)}>Close</button></div></div></div>}
    </div></>;
}

// ---------- LSK1 ----------
function SubsidyConditions({ toast }: Ctx) {
  const { data: ks, reload } = useLoad<any[]>('/api/lns/claims'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); reload(); } catch (e: any) { setMsg(e.message); } };
  const today = new Date().toLocaleDateString('en-CA');
  const xs = (ks ?? []).flatMap(k => k.conditions.map((x: any) => ({ ...x, claim: k.number, scheme: k.scheme }))).sort((a: any, b: any) => (a.next_due ?? '9') < (b.next_due ?? '9') ? -1 : 1);
  return <>
    <Head title="Subsidy Conditions" text="What each sanction asks of the business and by when: utilisation and CA certificates, yearly returns to the DIC, staying in production, keeping employment. Repeating ones move to their next date when marked done; all show in the Compliance Calendar.">
      <button className="btn p" onClick={() => { setMsg(''); setF({ every_months: '' }); }}>Add a Condition</button></Head>
    <Err msg={!f ? msg : ''} />
    <div className={'ent' + (f ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Conditions</h2><div className="tw"><table className="rp"><thead><tr><th>Due</th><th>What</th><th>Claim</th><th>Repeats</th><th></th></tr></thead>
      <tbody>{xs.length ? xs.map((x: any) => <tr key={x.id}><td>{x.next_due ? ddmmyyyy(x.next_due) : 'Done ' + ddmmyyyy(x.done_on)}{x.next_due && x.next_due < today && <small className="neg-t">overdue</small>}</td><td>{x.what}{x.note ? <small>{x.note}</small> : null}</td>
        <td>{x.claim}<small>{x.scheme}</small></td><td>{x.every_months ? `every ${x.every_months} months` : 'once'}</td>
        <td>{x.next_due && <button className="btn sm p" onClick={() => run(() => send('POST', `/api/lns/conditions/${x.id}/done`, {}), 'Marked done')}>Done</button>} <button className="btn sm" onClick={() => run(() => send('DELETE', '/api/lns/conditions/' + x.id), 'Removed')}>Remove</button></td></tr>)
        : <tr><td colSpan={5} className="empty">{ks ? 'No conditions yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Add a Condition</h2><Err msg={msg} /><div className="fg">
        <Sel label="Claim *" v={f.claim_id} set={(v: string) => setF({ ...f, claim_id: v })} opts={(ks ?? []).map(k => [k.id, `${k.number} ${k.scheme}`])} none="— Choose —" autoFocus />
        <In label="What *" v={f.what} set={(v: string) => setF({ ...f, what: v })} placeholder="Utilisation certificate to the DIC" wide /><Dt label="Due On *" v={f.due_on} set={(v: string) => setF({ ...f, due_on: v })} />
        <Sel label="Repeats" v={f.every_months} set={(v: string) => setF({ ...f, every_months: v })} opts={[['', 'Once'], ['3', 'Every quarter'], ['6', 'Every half year'], ['12', 'Every year']]} /></div>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { await send('POST', `/api/lns/claims/${f.claim_id}/conditions`, f); setF(null); }, 'Condition added')}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div></div>}
    </div></>;
}

// ---------- LSG1 ----------
function CreditGuarantees({ toast }: Ctx) {
  const M = useMeta(); const { data: gs, reload } = useLoad<any[]>('/api/lns/guarantees'); const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [act, setAct] = useState<any>({});
  const g = (gs ?? []).find(x => x.id === sel);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); setAct({}); return r; } catch (e: any) { setMsg(e.message); } };
  return <>
    <Head title="Credit Guarantees" text="Guarantees on Treasury loans under CGTMSE, CGFMU (Mudra), CGSSI (Stand-Up India), ECLGS and others: cover, fee rate (CGTMSE slabs filled in up to ₹1 crore), the fee due each year on the outstanding, and its payment with GST.">
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ scheme: 'CGTMSE', cover_pct: 75 }); }}>Add a Guarantee</button></Head>
    <Err msg={!f && !sel ? msg : ''} />
    <div className={'ent' + (f || sel ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Guarantees</h2><div className="tw"><table className="rp"><thead><tr><th>Scheme</th><th>Loan</th><th className="num">Guaranteed</th><th className="num">Fee</th><th>Next Fee</th><th className="num">Amount</th><th>Status</th></tr></thead>
      <tbody>{(gs ?? []).length ? gs!.map(x => <tr key={x.id} {...row(() => { setF(null); setMsg(''); setSel(x.id); }, sel === x.id)}><td>{x.scheme}<small>{x.guarantee_no ?? ''}</small></td><td>{x.lender}<small>{x.ledger}</small></td><td className="num">{rs(x.covered_amount)}<small>{x.cover_pct}% cover</small></td>
        <td className="num">{x.fee_pct}%</td><td>{ddmmyyyy(x.next_year)}{x.unpaid_years.length > 0 && <small className={x.next_due_days <= 15 ? 'neg-t' : ''}>{x.unpaid_years.length > 1 ? `${x.unpaid_years.length} years unpaid` : 'due'}</small>}</td><td className="num">{rs(x.next_fee.total)}</td><td><Pill s={x.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{gs ? 'No guarantees yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">Add a Guarantee</h2><Err msg={msg} /><div className="fg">
        <Sel label="Loan (Treasury) *" v={f.borrowing_id} set={(v: string) => setF({ ...f, borrowing_id: v })} opts={(M?.loans ?? []).filter((l: any) => l.status === 'active')} none="— Choose —" autoFocus />
        <Sel label="Scheme" v={f.scheme} set={(v: string) => setF({ ...f, scheme: v })} opts={['CGTMSE', 'CGFMU', 'CGSSI', 'CGSSD', 'ECLGS', 'NCGTC', 'other'].map(x => [x, x])} />
        <In label="Guarantee No. (CGPAN)" v={f.guarantee_no} set={(v: string) => setF({ ...f, guarantee_no: v })} /><In label="Amount Guaranteed (₹)" v={f.covered_amount} set={(v: string) => setF({ ...f, covered_amount: v })} className="in num" placeholder="the loan sanction" />
        <In label="Cover (%)" v={f.cover_pct} set={(v: string) => setF({ ...f, cover_pct: v })} className="in num" /><In label="Annual Fee (%)" v={f.fee_pct} set={(v: string) => setF({ ...f, fee_pct: v })} className="in num" placeholder={f.scheme === 'CGTMSE' ? 'from the slab' : ''} />
        <Dt label="Start On" v={f.start_on} set={(v: string) => setF({ ...f, start_on: v })} /><Dt label="End On" v={f.end_on} set={(v: string) => setF({ ...f, end_on: v })} /></div>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/lns/guarantees', f); setF(null); setSel(r.id); return r; }, (r: any) => `Guarantee added at ${r.fee_pct}% a year`)}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div></div>}
      {g && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{g.scheme_name} <Pill s={g.status} /></h2><Err msg={msg} />
        <dl className="kv"><dt>Loan</dt><dd>{g.lender} · {g.ledger}</dd><dt>Guaranteed</dt><dd>{rs(g.covered_amount)} ({g.cover_pct}% cover) from {ddmmyyyy(g.start_on)}{g.end_on ? ' to ' + ddmmyyyy(g.end_on) : ''}</dd>
          <dt>Next fee</dt><dd>{ddmmyyyy(g.next_year)}: {g.fee_pct}% on {rs(g.next_base)} = {rs(g.next_fee.fee)} + GST {rs(g.next_fee.gst)}</dd></dl>
        <div className="tw"><table className="rp"><thead><tr><th>Year From</th><th className="num">On</th><th className="num">Fee</th><th className="num">GST</th><th>Paid</th></tr></thead><tbody>{g.fees.length ? g.fees.map((x: any) => <tr key={x.year_from}><td>{ddmmyyyy(x.year_from)}</td><td className="num">{rs(x.base)}</td><td className="num">{rs(x.fee)}</td><td className="num">{rs(x.gst)}</td><td>{ddmmyyyy(x.paid_on)}<small>{x.voucher}</small></td></tr>) : <tr><td colSpan={5} className="empty">No fee paid yet.</td></tr>}</tbody></table></div>
        {g.status === 'active' && g.unpaid_years.length > 0 && <><div className="fg"><Dt label="Paid On" v={act.date} set={(v: string) => setAct({ ...act, date: v })} /><Sel label="Debited To" v={act.bank_ledger_id} set={(v: string) => setAct({ ...act, bank_ledger_id: v })} opts={M?.banks ?? []} none="The loan account" />
          <In label="Outstanding It Is On (₹)" v={act.base} set={(v: string) => setAct({ ...act, base: v })} className="in num" placeholder={String(g.next_base)} /></div></>}
        <div className="acts">{g.status === 'active' && g.unpaid_years.length > 0 && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/guarantees/${g.id}/pay`, act), (r: any) => `Fee paid: ${r.voucher}`)}>Pay Fee for {ddmmyyyy(g.unpaid_years[0])}</button>}
          {g.status === 'active' && <button className="btn" onClick={() => run(() => send('POST', `/api/lns/guarantees/${g.id}/status`, { status: 'closed' }), 'Closed')}>Close</button>}
          <button className="btn" onClick={() => setSel(null)}>Back</button></div></div></div>}
    </div></>;
}

// ---------- LSA1 ----------
function LoanApplications({ toast, go }: Ctx) {
  const { data: as, reload } = useLoad<any[]>('/api/lns/applications'); const [f, setF] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [act, setAct] = useState<any>({});
  const a = (as ?? []).find(x => x.id === sel);
  const run = async (fn: () => Promise<any>, m: string | ((r: any) => string)) => { setMsg(''); try { const r = await fn(); toast(typeof m === 'function' ? m(r) : m); reload(); setAct({}); return r; } catch (e: any) { setMsg(e.message); } };
  const st = (s: string, extra: any = {}) => run(() => send('POST', `/api/lns/applications/${a.id}/status`, { ...act, ...extra, status: s }), 'Status changed');
  return <>
    <Head title="Loan Applications" text="Loans asked for from banks and NBFCs, under Mudra, Stand-Up India, PMEGP, CGTMSE or none: scheme limits checked, a document checklist to finish before submitting, queries, sanction, and the sanctioned loan booked into Treasury with its schedule.">
      <button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ product: 'term_loan', scheme: 'none' }); }}>New Application</button></Head>
    <Err msg={!f && !sel ? msg : ''} />
    <div className={'ent' + (f || sel ? ' lic' : ' solo')}><div className="col view"><div className="cd"><h2 data-sn="1">Applications</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Lender</th><th>Scheme</th><th className="num">Amount</th><th>Documents</th><th>Status</th></tr></thead>
      <tbody>{(as ?? []).length ? as!.map(x => <tr key={x.id} {...row(() => { setF(null); setMsg(''); setAct({}); setSel(x.id); }, sel === x.id)}><td>{x.number}<small>{x.created_on}</small></td><td>{x.lender}<small>{x.product.replace('_', ' ')}</small></td><td>{x.scheme_name}{x.mudra ? <small>{x.mudra}</small> : null}</td>
        <td className="num">{rs(x.amount)}{x.sanctioned ? <small>sanctioned {rs(x.sanctioned)}</small> : null}</td><td>{x.docs_done} of {x.docs.length}</td><td><Pill s={x.status} name={x.status_name} />{x.waiting_days != null && <small>{x.waiting_days} days</small>}</td></tr>)
        : <tr><td colSpan={6} className="empty">{as ? 'No loan applications yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">New Application</h2><Err msg={msg} /><div className="fg">
        <In label="Bank or NBFC *" v={f.lender} set={(v: string) => setF({ ...f, lender: v })} autoFocus /><Sel label="Loan" v={f.product} set={(v: string) => setF({ ...f, product: v })} opts={[['term_loan', 'Term loan'], ['cash_credit', 'Cash credit'], ['overdraft', 'Overdraft'], ['wcdl', 'Working capital demand loan'], ['vehicle_loan', 'Vehicle loan'], ['other', 'Other']]} />
        <Sel label="Scheme" v={f.scheme} set={(v: string) => setF({ ...f, scheme: v })} opts={[['none', 'No scheme'], ['mudra', 'PM Mudra Yojana'], ['standup', 'Stand-Up India'], ['pmegp', 'PMEGP'], ['cgtmse', 'Collateral-free (CGTMSE)'], ['pmsvanidhi', 'PM SVANidhi'], ['state', 'State scheme']]} />
        <In label="Amount (₹) *" v={f.amount} set={(v: string) => setF({ ...f, amount: v })} className="in num" /><In label="Purpose" v={f.purpose} set={(v: string) => setF({ ...f, purpose: v })} wide /></div>
        <p className="note">A document checklist for the loan and scheme is made with the application; tick each as it is ready.</p>
        <div className="acts"><button className="btn p" onClick={() => run(async () => { const r = await send('POST', '/api/lns/applications', f); setF(null); setSel(r.id); return r; }, (r: any) => `Application made with ${r.docs} documents to gather${r.mudra ? ` (Mudra ${r.mudra})` : ''}`)}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div></div>}
      {a && !f && <div className="col view"><div className="cd"><h2 data-sn="3">{a.number} <Pill s={a.status} name={a.status_name} /></h2><Err msg={msg} />
        <dl className="kv"><dt>Lender</dt><dd>{a.lender}</dd><dt>Scheme</dt><dd>{a.scheme_name}{a.mudra ? ' · ' + a.mudra : ''}</dd><dt>Asked</dt><dd>{rs(a.amount)}{a.purpose ? ' · ' + a.purpose : ''}</dd>
          {a.submitted_on && <><dt>Submitted</dt><dd>{ddmmyyyy(a.submitted_on)}</dd></>}{a.sanctioned && <><dt>Sanctioned</dt><dd>{rs(a.sanctioned)} at {a.rate}%{a.tenure_months ? ` for ${a.tenure_months} months` : ''} on {ddmmyyyy(a.decided_on)}</dd></>}{a.reason && <><dt>Reason</dt><dd>{a.reason}</dd></>}</dl>
        <h2 data-sn="4">Documents</h2><div className="tw"><table className="rp"><tbody>{a.docs.map((d: any) => <tr key={d.doc}><td><label><input type="checkbox" checked={d.done} disabled={!['preparing', 'query'].includes(a.status)} onChange={e => run(() => send('POST', `/api/lns/applications/${a.id}/docs`, { doc: d.doc, done: e.target.checked }), e.target.checked ? 'Ready' : 'Not ready')} /> {d.doc}</label></td></tr>)}</tbody></table></div>
        {['preparing', 'query'].includes(a.status) && <div className="fg"><In label="Add a Document" v={act.add} set={(v: string) => setAct({ ...act, add: v })} wide /><button className="btn" onClick={() => run(() => send('POST', `/api/lns/applications/${a.id}/docs`, { add: act.add }), 'Document added')}>Add</button></div>}
        <div className="fg"><Dt label="Date" v={act.date} set={(v: string) => setAct({ ...act, date: v })} />
          {['submitted', 'query'].includes(a.status) && <><In label="Sanctioned (₹)" v={act.sanctioned} set={(v: string) => setAct({ ...act, sanctioned: v })} className="in num" placeholder={String(a.amount)} /><In label="Rate (%) *" v={act.rate} set={(v: string) => setAct({ ...act, rate: v })} className="in num" /><In label="Tenure (months)" v={act.tenure_months} set={(v: string) => setAct({ ...act, tenure_months: v })} className="in num" /></>}
          {!['booked', 'rejected', 'withdrawn'].includes(a.status) && <In label="Reason (reject, withdraw)" v={act.reason} set={(v: string) => setAct({ ...act, reason: v })} wide />}</div>
        <div className="acts">
          {a.status === 'preparing' && <button className="btn p" onClick={() => st('submitted')}>Submitted</button>}
          {a.status === 'preparing' && a.docs_done < a.docs.length && <button className="btn" onClick={() => st('submitted', { force: true })}>Submitted, Documents to Follow</button>}
          {a.status === 'query' && <button className="btn p" onClick={() => st('submitted')}>Query Answered</button>}
          {a.status === 'submitted' && <button className="btn" onClick={() => st('query')}>Query from Lender</button>}
          {['submitted', 'query'].includes(a.status) && <button className="btn p" onClick={() => st('sanctioned')}>Sanctioned</button>}
          {['submitted', 'query'].includes(a.status) && <button className="btn" onClick={() => st('rejected')}>Rejected</button>}
          {a.status === 'sanctioned' && <button className="btn p" onClick={() => run(() => send('POST', `/api/lns/applications/${a.id}/book`, act), 'Booked in Treasury')}>Book in Treasury</button>}
          {a.status === 'booked' && <button className="btn" onClick={() => go('TL01')}>Open in Treasury</button>}
          {!['booked', 'rejected', 'withdrawn'].includes(a.status) && <button className="btn" onClick={() => st('withdrawn')}>Withdraw</button>}
          <button className="btn" onClick={() => setSel(null)}>Close</button></div></div></div>}
    </div></>;
}

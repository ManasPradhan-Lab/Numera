// LP01 Late-payer Insights (AI-06) and CCH1 Collection Coach (AI-16).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { LP01: 'Late-payer Insights', CCH1: 'Collection Coach' };
const CLS: Record<string, [string, string]> = { prompt: ['Pays on time', 'ok'], slow: ['A little slow', 'info'], late: ['Pays late', 'warn'], very_late: ['Very late', 'bad'], new: ['Too few bills', ''] };
const MODE: Record<string, string> = { cash: 'Cash', cheque: 'Cheque', neft: 'NEFT', rtgs: 'RTGS', imps: 'IMPS', upi: 'UPI', card: 'Card', dd: 'DD', bank: 'Bank', other: 'Other' };
const CH: Record<string, string> = { whatsapp: 'WhatsApp', email: 'E-mail', call: 'Phone call' };

export function PayInsights({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'LP01';
  const [months, setMonths] = useState(12);
  const { data: r, err } = useLoad<any>(t === 'LP01' ? `/api/insights/payers?months=${months}` : null);
  const { data: c, err: e2, reload } = useLoad<any>(t === 'CCH1' ? '/api/insights/coach' : null);
  const [sel, setSel] = useState<string | null>(null);
  const exp = () => { if (r) csv('Late-payer insights', [['Customer', 'Class', 'Score', 'Avg days late', '% bills late', 'Trend', 'Usual day', 'Usual part of month', 'Usual mode', 'Open ₹', 'Overdue ₹'],
    ...r.rows.map((x: any) => [x.name, CLS[x.class][0], x.score ?? '', x.avg_late ?? '', x.late_share ?? '', x.trend ?? '', x.best_weekday ?? '', x.best_part_text ?? '', MODE[x.mode] ?? '', x.open_amount, x.overdue_amount])]); };
  const lang = async (id: string, language: string) => { try { await send('PUT', `/api/insights/language/${id}`, { language }); reload(); } catch (e: any) { toast(e.message); } };
  const copy = (m: string) => { navigator.clipboard?.writeText(m).then(() => toast('Message copied'), () => toast('Could not copy')); };
  const x = r?.rows.find((y: any) => y.ledger_id === sel);
  return <div>
    <div className="path">Reports › Outstanding › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'LP01' ? 'How each customer really pays, learned from their own receipts: days after the due date (weighted by amount), how often late, the trend over the last 3 months, the weekday and part of the month they usually pay, and how. Open bills get the date they will probably be paid.'
      : 'Who to remind, when and how: just before each slow payer usually pays, on the channel they have (WhatsApp, e-mail or a call), with a message in their language. Copy the message and send it.'}</p></div>
      <div className="tools rp-bar">{t === 'LP01' && <><select className="in" value={months} onChange={e => setMonths(+e.target.value)}>{[6, 12, 24].map(m => <option key={m} value={m}>Last {m} months</option>)}</select><button className="btn" onClick={exp} disabled={!r}>Export</button></>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {(err || e2) && <div className="cd empty">{err || e2}</div>}

    {t === 'LP01' && r && <>
      <div className="rp-cards">{Object.entries(CLS).map(([k, [n]]) => <div className="cd" key={k}><span>{n}</span><b>{r.counts[k]}</b></div>)}<div className="cd"><span>Open with late payers</span><b>₹{f2(r.at_risk)}</b></div></div>
      <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th>Behaviour</th><th className="num">Score</th><th className="num">Days Late (avg)</th><th className="num">Bills Late</th><th>Trend</th><th className="num">Open ₹</th></tr></thead>
        <tbody>{r.rows.length ? r.rows.map((y: any) => <tr key={y.ledger_id} className={'click' + (sel === y.ledger_id ? ' sel' : '')} onClick={() => setSel(y.ledger_id)}><td><b>{y.name}</b><small>{y.settled} of {y.bills} bills settled</small></td>
          <td><span className={'pill ' + CLS[y.class][1]}>{CLS[y.class][0]}</span></td><td className="num">{y.score ?? ''}</td><td className="num">{y.avg_late ?? ''}</td><td className="num">{y.late_share == null ? '' : y.late_share + '%'}</td>
          <td>{y.trend === 'worse' ? <span className="pill warn">Getting slower</span> : y.trend === 'better' ? <span className="pill ok">Improving</span> : y.trend ? 'Steady' : ''}</td><td className="num">{f2(y.open_amount)}</td></tr>)
          : <tr><td colSpan={7} className="empty">No customer bills yet.</td></tr>}</tbody></table></div></div></div>
        {x && <div className="col view"><div className="cd"><h2 data-sn="1">{x.name}</h2><dl className="kv"><dt>Usually pays</dt><dd>{x.avg_late == null ? 'Not known yet' : x.avg_late <= 0 ? 'On or before the due date' : `${Math.round(x.avg_late)} days after due`}</dd>
          <dt>Bills paid over 30 days late</dt><dd>{x.very_late_share ?? 0}%</dd><dt>Usual day</dt><dd>{x.best_weekday ?? '—'}{x.best_part_text ? `, ${x.best_part_text}` : ''}</dd><dt>Usually pays by</dt><dd>{MODE[x.mode] ?? '—'}</dd><dt>Credit days</dt><dd>{x.credit_days}</dd></dl>
          <div className="tw"><table className="rp"><thead><tr><th>Open Bill</th><th>Due</th><th className="num">₹</th><th>Expected</th></tr></thead>
            <tbody>{x.open.length ? x.open.map((b: any) => <tr key={b.bill}><td>{b.bill}<small>{ddmmyyyy(b.date)}</small></td><td>{ddmmyyyy(b.due)}{b.overdue > 0 && <small>{b.overdue} days overdue</small>}</td><td className="num">{f2(b.amount)}</td>
              <td>{ddmmyyyy(b.expected)}{b.slipping && <small>later than their usual</small>}</td></tr>) : <tr><td colSpan={4} className="empty">Nothing open.</td></tr>}</tbody></table></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('CCH1')}>Collection Coach</button></div></div></div>}
      </div></>}

    {t === 'CCH1' && c && <>
      <div className="rp-cards"><div className="cd"><span>Remind today</span><b>{c.today}</b></div><div className="cd"><span>Customers with open bills</span><b>{c.rows.length}</b></div></div>
      <div className="cd-stack">{c.rows.length ? c.rows.map((y: any) => <div className="cd" key={y.ledger_id}><h2 data-sn="1">{y.name}<span className={'pill ' + CLS[y.class][1]} style={{ marginInlineStart: 8 }}>{CLS[y.class][0]}</span></h2>
        <dl className="kv"><dt>Remind on</dt><dd><b>{ddmmyyyy(y.plan.remind_on)}</b>{y.plan.remind_on <= c.on ? ' (today)' : ''}</dd><dt>How</dt><dd>{CH[y.plan.channel]}{y.phone ? ` · ${y.phone}` : y.email ? ` · ${y.email}` : ''}</dd>
          <dt>Ask for</dt><dd>₹{f2(y.plan.amount)} by {ddmmyyyy(y.plan.pay_by)}</dd><dt>Why</dt><dd>{y.plan.why}</dd></dl>
        <div className="fg one"><label className="fld"><span>Message ({y.plan.tone === 'firm' ? 'firm' : 'friendly'}) in <select className="in" value={y.plan.language} onChange={e => lang(y.ledger_id, e.target.value)}>{Object.entries(c.languages).map(([k, n]) => <option key={k} value={k}>{n as string}</option>)}</select></span>
          <textarea className="in" readOnly rows={3} value={y.plan.message} /></label>{y.plan.english && <p className="note cd-pad">{y.plan.english}</p>}</div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('RM01')}>Reminder Letter</button><button className="btn p" onClick={() => copy(y.plan.message)}>Copy Message</button></div></div>)
        : <div className="cd empty">No open customer bills.</div>}</div></>}
  </div>;
}

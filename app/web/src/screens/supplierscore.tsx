// SS01 Supplier Scores (AI-08): how reliably each supplier's bills reach your GSTR-2B, worked out from the 2B files
// imported on G2B1, with the GST credit at risk. Payments to a supplier with credit at risk show a warning on PV01.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const GR: Record<string, [string, string]> = { A: ['A · Reliable', 'ok'], B: ['B · Watch', 'warn'], C: ['C · Risky', 'bad'], none: ['No Data Yet', 'mute'] };

export function SupplierScores({ go }: Ctx) {
  const { data: r, err } = useLoad<any>('/api/suppliers/scores'); const [open, setOpen] = useState('');
  const exp = () => r && csv('Supplier scores', [['Supplier', 'GSTIN', 'Score', 'Grade', 'Bills', 'Due in 2B', 'Reported', 'Late', 'Differ', 'Rejected in IMS', 'Credit at risk', 'Why'],
    ...r.scores.map((s: any) => [s.name, s.gstin, s.score, s.grade, s.bills, s.due, s.reported, s.late, s.mismatches, s.rejected, s.atRisk, s.reasons.join('; ')])]);
  const risk = r ? r.scores.reduce((a: number, s: any) => a + s.atRisk, 0) : 0;
  return <div>
    <div className="path">Purchase › Checks › <b>Supplier Scores</b></div>
    <div className="ph"><div><h1>Supplier Scores</h1><p>How reliably each supplier's bills reach your GSTR-2B, from the 2B files imported on G2B1: valid GSTIN, bills reported, reported late, differences, bills you rejected in IMS. Credit at risk is the GST on bills that should be in your 2B by now and are not. Paying such a supplier shows a warning.</p></div>
      <div className="tools"><button className="btn" onClick={() => go('G2B1')}>Import GSTR-2B</button><ExportMenu run={exp} disabled={!r} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>2B Imported Up To</span><b>{r.covered || 'None'}</b></div><div className="cd"><span>Risky Suppliers</span><b className={r.scores.some((s: any) => s.grade === 'C') ? 'neg-t' : ''}>{r.scores.filter((s: any) => s.grade === 'C').length}</b></div>
        <div className="cd"><span>To Watch</span><b>{r.scores.filter((s: any) => s.grade === 'B').length}</b></div><div className="cd"><span>Credit at Risk</span><b>₹{f2(risk)}</b></div></div>
      <div className="cd">{r.scores.length ? <div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>GSTIN</th><th className="num">Score</th><th>Grade</th><th className="num">Bills in 2B</th><th className="num">Late</th><th className="num">Differ</th><th className="num">Credit at Risk ₹</th><th>Why</th></tr></thead>
        <tbody>{r.scores.map((s: any) => [<tr key={s.id} className={s.atRiskBills.length ? 'click' : undefined} onClick={() => s.atRiskBills.length && setOpen(open === s.id ? '' : s.id)}>
          <td><b>{s.name}</b></td><td className="code">{s.gstin || ''}</td><td className="num">{s.score ?? ''}</td><td><span className={'pill ' + GR[s.grade][1]}>{GR[s.grade][0]}</span></td>
          <td className="num">{s.due ? `${s.reported} of ${s.due}` : ''}</td><td className="num">{s.late || ''}</td><td className="num">{s.mismatches || ''}</td><td className="num">{s.atRisk ? f2(s.atRisk) : ''}</td><td className="wr">{s.reasons.join('; ')}</td></tr>,
          open === s.id && <tr key={s.id + 'b'}><td colSpan={9}><table className="rp"><tbody>{s.atRiskBills.map((b: any, k: number) => <tr key={k}><td className="code">{b.no}</td><td>{ddmmyyyy(b.date)}</td><td className="num">GST ₹{f2(b.tax)}</td><td>Not in any imported 2B</td></tr>)}</tbody></table></td></tr>])}</tbody></table></div>
        : <p className="note cd-pad">No supplier bills with GST yet.</p>}</div></div>}
  </div>;
}

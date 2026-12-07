// PP01 Sales Pipeline (CRM-02): leads by stage with their value, win rate, follow-ups due, which sources win and why deals are lost.
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f0 = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

export function Pipeline({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod();
  const { data: r, err } = useLoad<any>(ready ? `/api/crm/pipeline?${qs}` : null);
  const exp = () => r && csv(`Pipeline ${p.from} to ${p.to}`, [['Stage', 'Leads', 'Value'], ...r.stages.map((s: any) => [s.name, s.n, s.value])]);
  const max = r ? Math.max(1, ...r.stages.map((s: any) => s.n)) : 1;
  return <div>
    <div className="path">Sales › CRM › <b>Sales Pipeline</b></div>
    <div className="ph"><div><h1>Sales Pipeline</h1><p>Leads made in the period, by stage. Open value is the expected value of leads not yet won or lost. Work them in <button className="lnk" onClick={() => go('LE01')}>Leads</button>.</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Open pipeline</span><b>₹{f0(r.open_value)}</b></div><div className="cd"><span>Win rate</span><b>{r.win_rate != null ? r.win_rate + '%' : '—'}</b><small className="note">won ÷ (won + lost)</small></div>
        <div className="cd"><span>Follow-ups missed</span><b>{r.overdue.length}</b></div><div className="cd"><span>Follow-ups today</span><b>{r.today.length}</b></div></div>
      <div className="cd"><h2 data-sn="1">By stage</h2><div className="tw"><table className="rp"><thead><tr><th>Stage</th><th className="num">Leads</th><th className="num">Value ₹</th><th></th></tr></thead>
        <tbody>{r.stages.map((s: any) => <tr key={s.stage}><td><b>{s.name}</b></td><td className="num">{s.n}</td><td className="num">{f0(s.value)}</td>
          <td><progress max={max} value={s.n} aria-label={`${s.name}: ${s.n} leads`} /></td></tr>)}</tbody></table></div></div>
      {(r.overdue.length > 0 || r.today.length > 0) && <div className="cd"><h2 data-sn="2">Follow-ups due</h2><div className="tw"><table className="rp"><thead><tr><th>Lead</th><th>Phone</th><th>Stage</th><th>Due</th><th>Salesman</th></tr></thead>
        <tbody>{[...r.overdue, ...r.today].map((x: any) => <tr key={x.id} className="click" onClick={() => go('LE01')}><td><b>{x.firm || x.name}</b></td><td>{x.phone || ''}</td><td>{x.stage}</td>
          <td><span className={'pill ' + (r.overdue.includes(x) ? 'bad' : 'warn')}>{ddmmyyyy(x.next_follow_up)}</span></td><td>{x.salesman || ''}</td></tr>)}</tbody></table></div></div>}
      <div className="rp-cards">
        <div className="cd"><h2 data-sn="3">Sources</h2><table className="rp"><thead><tr><th>Source</th><th className="num">Leads</th><th className="num">Won</th><th className="num">Won ₹</th></tr></thead>
          <tbody>{r.sources.length ? r.sources.map((s: any) => <tr key={s.source}><td>{s.source}</td><td className="num">{s.n}</td><td className="num">{s.won}</td><td className="num">{f0(s.value)}</td></tr>) : <tr><td colSpan={4} className="empty">No leads.</td></tr>}</tbody></table></div>
        <div className="cd"><h2 data-sn="4">Why deals were lost</h2><table className="rp"><thead><tr><th>Reason</th><th className="num">Leads</th></tr></thead>
          <tbody>{r.reasons.length ? r.reasons.map((s: any) => <tr key={s.reason}><td>{s.reason}</td><td className="num">{s.n}</td></tr>) : <tr><td colSpan={2} className="empty">None lost.</td></tr>}</tbody></table></div></div>
    </div>}
  </div>;
}

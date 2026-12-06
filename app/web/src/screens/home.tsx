// HOME: dashboard. Business figures arrive with Stage 1; until then it shows the company and build status.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Icon } from '../lib/icons';
import type { Ctx } from '../shell/Shell';

export function Home({ company: c, go }: Ctx) {
  const [p, setP] = useState<any>(null);
  useEffect(() => { api('/api/progress').then(setP).catch(() => setP(false)); }, []);
  const h = new Date().getHours();
  return <>
    <div className="path">Home › <b>Dashboard</b></div>
    <div className="ph"><div><h1>{h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'}, Manas</h1>
      <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
      <div className="tools"><button className="btn" onClick={() => go('CO01')}><Icon k="gear" />Company Settings</button><button className="btn p" onClick={() => go('BP01')}><Icon k="build" />Build Progress</button></div></div>
    <section className="kp">{p ? [['Whole project built', p.summary.overallPct + '%'], ['Phase 1 progress', p.summary.phase1Pct + '%'], ['Foundation', p.summary.foundationPct + '%'],
      ['Tests passing', `${p.tests.results.filter((t: any) => t.ok).length} of ${p.tests.results.length}`]].map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)
      : <div><small>Server</small><b>{p === false ? 'Offline' : '…'}</b></div>}</section>
    <div className="g"><div className="col">
      <div className="cd"><h2>Company<button className="btn t" onClick={() => go('CO01')}>Settings</button></h2><dl className="kv">
        <dt>Name</dt><dd>{c?.name}</dd><dt>Constitution</dt><dd>{c?.constitution.replace('_', ' ')}</dd><dt>State</dt><dd>{c?.state}</dd>
        <dt>Books from</dt><dd>{c ? new Date(c.books_from).toLocaleDateString('en-GB') : ''}</dd><dt>Year</dt><dd>{c?.fy}</dd></dl></div>
    </div><div className="col">
      <div className="cd"><h2>What is ready<button className="btn t" onClick={() => go('BP01')}>Details</button></h2><ul className="ls">
        {p && p.foundation.slice(0, 10).map((x: any) => <li key={x.label}><span className={'chk ' + (x.done ? 'ok' : 'no')}>{x.done ? '✓' : '·'}</span><span>{x.label}</span></li>)}</ul></div>
    </div></div>
    <p className="note">Sales, cash and dues figures appear here once vouchers can be entered (Stage 1).</p>
  </>;
}

// BP01 Build Progress: live view of how far the Numera build has got.
// Every figure comes from /api/progress, which checks the real database, routes, screen files and tests.
import { useEffect, useState } from 'react';
import { api, onLive, snapshot } from '../lib/api';
import { Icon } from '../lib/icons';
import { MODULES, moduleFeatures } from '../lib/menu';
import type { Ctx } from '../shell/Shell';

type Step = { done: boolean; detail: string[]; missing: string[] };
type Feature = { id: string; module: string; name: string; desc: string; phase: number; pct: number; status: string; steps: Record<string, Step> };

const Meter = ({ p }: { p: number }) => <div className={'meter' + (p >= 100 ? ' ok' : '')}><span style={{ width: Math.max(0, Math.min(100, p)) + '%' }} /></div>;
const Pill = ({ s }: { s: string }) => s === 'done' ? <span className="pill ok">Done</span> : s === 'in_progress' ? <span className="pill warn">In progress</span> : <span className="pill">Not started</span>;
const ago = (t?: string) => { if (!t) return 'never'; const s = (Date.now() - +new Date(t)) / 1000; return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString('en-GB'); };
const hm = (t?: string) => t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';

function Cell({ st }: { st: Step }) {
  if (st.done) return <span className="st ok" title="Done">✓</span>;
  if (st.detail.length) return <span className="st part" title={'Missing: ' + st.missing.join(', ')}>…</span>;
  return <span className="st no" title="Not started">·</span>;
}

function Now({ now }: { now: any }) {
  if (!now?.task) return null;
  const steps: any[] = now.steps || [];
  const done = steps.filter(s => s.state === 'done').length;
  const doing = steps.find(s => s.state === 'doing');
  return <div className="cd now">
    <h2 data-sn="1"><span className="pulse" />Working on now: {now.task}<span className="note" style={{ marginInlineStart: 'auto' }}>started {hm(now.startedAt)} · updated {ago(now.updatedAt)}</span></h2>
    <div className="nowb">
      <div><Meter p={steps.length ? Math.round(done / steps.length * 100) : 0} /><small className="note">{done} of {steps.length} steps done{doing ? ' · now: ' + doing.text : ''}</small></div>
      <ol>{steps.map((s, i) => <li key={i} className={s.state}><span className={'chk ' + (s.state === 'done' ? 'ok' : 'no')}>{s.state === 'done' ? '✓' : s.state === 'doing' ? '●' : i + 1}</span>{s.text}</li>)}</ol>
    </div>
  </div>;
}

export function Progress({ toast }: Ctx) {
  const [P, setP] = useState<any>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ mod: '', phase: '', status: '', q: '' });
  const [open, setOpen] = useState<string | null>(null);
  const [stageSel, setStageSel] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const snap = !!snapshot();

  const load = (manual?: boolean) => api('/api/progress').then(p => { setP(p); setErr(''); if (manual) toast('Progress checked'); }).catch(e => setErr(e.message));
  useEffect(() => { load(); return onLive(() => load()); }, []);
  useEffect(() => {
    if (snap || !auto) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(t);
  }, [auto]);

  if (!P) return <><div className="path">Home › <b>Build Progress</b></div><div className="ph"><div><h1>Build Progress</h1><p>{err ? 'Could not reach the server: ' + err : 'Checking…'}</p></div></div></>;

  const s = P.summary, tests = P.tests.results as any[], pass = tests.filter(t => t.ok).length;
  const st = P.stages.find((x: any) => x.id === stageSel);
  const feats: Feature[] = P.features;
  const modSet = f.mod ? new Set((f.mod === 'AI and smart features' ? feats.filter(x => x.module === f.mod) : moduleFeatures(f.mod, feats)).map(x => x.id)) : null;
  const rows = feats.filter(x => (!modSet || modSet.has(x.id)) && (!f.phase || x.phase === +f.phase) && (!f.mod || x.module === f.mod) && (!f.status || x.status === f.status)
    && (!f.q || (x.id + ' ' + x.name + ' ' + x.desc).toLowerCase().includes(f.q.toLowerCase()))
    && (!st || st.foundation || (x.phase === st.phase && (!st.modules || st.modules.includes(x.module)))));
  const avg = (a: Feature[]) => a.length ? Math.round(a.reduce((t, x) => t + x.pct, 0) / a.length) : 0;
  const menuMods = [...MODULES.slice(1).map(m => ({ name: m.name, fs: moduleFeatures(m.name, feats) })), { name: 'AI and smart features', fs: feats.filter(x => x.module === 'AI and smart features') }];
  const csv = () => {
    const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const out = [['ID', 'Module', 'Feature', 'Phase', ...P.steps.map((x: any) => x.label), 'Progress %', 'Status'],
      ...feats.map(x => [x.id, x.module, x.name, x.phase, ...P.steps.map((k: any) => x.steps[k.key].done ? 'Yes' : x.steps[k.key].detail.length ? 'Partly' : 'No'), x.pct, x.status.replace('_', ' ')])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + out.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = `numera-progress-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  const L: Record<string, [string, string]> = { approved: ['ok', 'Approved'], built: ['ok', 'Built'], in_design: ['warn', 'In design'], review: ['info', 'Waiting for your review'], not_started: ['', 'Not started'] };

  return <>
    <div className="path">Home › <b>Build Progress</b></div>
    <div className="ph"><div><h1>Build Progress</h1><p>Checked {snap ? '' : 'live '}{new Date(P.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {P.source}</p></div>
      <div className="tools">{snap ? <span className="pill ok">Updates live</span> : <>
        <label className="btn t" title="Re-check every 15 seconds"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} /> Auto refresh</label>
        <button className="btn" onClick={csv}><Icon k="down" />Export CSV</button>
        <button className="btn p" onClick={() => load(true)}><Icon k="refresh" />Check now</button></>}</div></div>

    <section className="kp tot">{[
      ['Whole project built', s.overallPct + '%', `${s.features} features · ${s.done} done · ${s.inProgress} started`, 'info'],
      ['Phase 1 (first sellable version)', s.phase1Pct + '%', `${feats.filter(x => x.phase === 1).length} features`, 'info'],
      ['Stage 0 Foundation', s.foundationPct + '%', `${P.stages[0].done} of ${P.stages[0].total} checks`, s.foundationPct === 100 ? 'ok' : 'warn'],
      ['Tests passing', `${pass} / ${tests.length}`, `last run ${ago(P.tests.ranAt)}`, pass === tests.length && tests.length ? 'ok' : 'bad'],
    ].map(([l, v, sub, c]) => <div key={l}><small>{l}</small><b>{v}</b><span className={'pill ' + c}>{sub}</span></div>)}</section>

    <Now now={P.now} />

    <div className="cd"><h2 data-sn="2">Progress by module<span className="note" style={{ marginInlineStart: 'auto' }}>% of all planned features built · click a module to filter the grid</span></h2>
      <div className="mods">{menuMods.map(m => { const p1 = avg(m.fs.filter(x => x.phase === 1)), all = avg(m.fs);
        return <button key={m.name} className={'modc' + (f.mod === m.name ? ' on' : '')} onClick={() => setF({ ...f, mod: f.mod === m.name ? '' : m.name })}>
          <span>{m.name}</span><b>{all}%</b><Meter p={all} /><small className="note">Phase 1: {p1}% · {m.fs.length} features</small></button>; })}</div></div>

    <div className="cd"><h2 data-sn="3">Feature progress grid<span className="note" style={{ marginInlineStart: 'auto' }}>A step counts only when the app proves it: table exists, route answers, screen file present, tests pass</span></h2>
      <div className="flt">
        <select value={f.phase} onChange={e => setF({ ...f, phase: e.target.value })}><option value="">All phases</option><option value="1">Phase 1</option><option value="2">Phase 2</option><option value="3">Phase 3</option><option value="4">Phase 4</option></select>
        <select value={f.mod} onChange={e => setF({ ...f, mod: e.target.value })}><option value="">All modules</option>{menuMods.map(m => <option key={m.name}>{m.name}</option>)}</select>
        <select value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="">Any status</option><option value="done">Done</option><option value="in_progress">In progress</option><option value="not_started">Not started</option></select>
        <input value={f.q} placeholder="Search feature or ID" onChange={e => setF({ ...f, q: e.target.value })} />
        <span className="r">{rows.length} features{st ? ' in ' + st.name : ''}</span></div>
      <div className="tw"><table className="pg"><thead><tr><th>ID</th><th>Module</th><th>Feature</th><th>What it does</th><th className="c">Phase</th>{P.steps.map((x: any) => <th key={x.key} className="c">{x.label}</th>)}<th>Progress</th><th>Status</th></tr></thead>
        <tbody>{rows.length ? rows.map(x => [
          <tr key={x.id} className={'fx' + (open === x.id ? ' sel' : '')} onClick={() => setOpen(open === x.id ? null : x.id)}>
            <td className="code">{x.id}</td><td className="wr modt">{x.module}</td><td className="wr"><b>{x.name}</b></td><td className="wr desc">{x.desc}</td><td className="c">P{x.phase}</td>
            {P.steps.map((k: any) => <td key={k.key} className="c"><Cell st={x.steps[k.key]} /></td>)}
            <td><span className="pc"><Meter p={x.pct} /><b>{x.pct}%</b></span></td><td><Pill s={x.status} /></td></tr>,
          open === x.id && <tr key={x.id + 'x'} className="xp"><td colSpan={13}><div className="note" style={{ marginBottom: 6 }}>How this % is verified: each step below is checked by the app itself right now.</div><div className="ev">
            {P.steps.map((k: any) => { const v = x.steps[k.key]; return <div key={k.key}><h5>{v.done ? '✓' : '·'} {k.label} <small className="note">({k.weight}%)</small></h5><small className="note">{k.help}</small>
              {v.detail.map(d => <code key={d}>{d}</code>)}{v.missing.map(d => <code key={'m' + d} className="miss">missing: {d}</code>)}{!v.detail.length && !v.done && <code>not started</code>}</div>; })}
          </div></td></tr>]) : <tr><td colSpan={13} className="empty">No features match.</td></tr>}</tbody></table></div>
      <div className="lg">{P.steps.map((x: any) => <span key={x.key}><b>{x.label}</b> {x.weight}%</span>)}<span><span className="st ok">✓</span>proved</span><span><span className="st part">…</span>started, something missing</span><span><span className="st no">·</span>not started</span></div>
    </div>

    <h2 data-sn="4" className="sec">Details behind the numbers</h2>
    <div className="g">
      <div className="col"><div className="cd"><h2 data-sn="5">Stages<span className="note" style={{ marginInlineStart: 'auto' }}>Click a stage to filter the features</span></h2>
        {P.stages.map((x: any) => <div key={x.id} className={'stg' + (stageSel === x.id ? ' on' : '')} style={{ cursor: 'pointer' }}
          onClick={() => { const n = stageSel === x.id ? null : x.id; setStageSel(n); if (n && !x.foundation) setF({ ...f, phase: String(x.phase) }); }}>
          <div><b>{x.name}</b><small>{x.goal}</small></div><Meter p={x.pct} /><em>{x.pct}%</em>
          <span className="cnt">{x.foundation ? `${x.done} of ${x.total} checks` : `${x.started} started · ${x.done} done · ${x.total} features`}</span></div>)}</div></div>
    </div>

    <div className="cd"><h2 data-sn="6">Screen designs<span className="note" style={{ marginInlineStart: 'auto' }}>Designed and approved before they are built</span></h2>
      <div className="tw"><table><thead><tr><th>Screen</th><th>Status</th><th>Date</th><th>Note</th></tr></thead><tbody>
        {(P.design || []).map((d: any) => { const [c, t] = L[d.status] || ['', d.status];
          return <tr key={d.screen}><td className="wr"><b>{/^https:\/\//.test(d.link || '') ? <a href={d.link} target="_blank" rel="noopener">{d.screen}</a> : d.screen}</b></td>
            <td><span className={'pill ' + c}>{t}</span></td><td>{d.date ? new Date(d.date).toLocaleDateString('en-GB') : ''}</td><td className="wr">{d.note}</td></tr>; })}
      </tbody></table></div></div>

    <div className="g">
      <div className="col"><div className="cd"><h2 data-sn="7">Stage 0: Foundation checklist</h2><ul className="ls">
        {P.foundation.map((x: any) => <li key={x.label}><span className={'chk ' + (x.done ? 'ok' : 'no')}>{x.done ? '✓' : '·'}</span><span>{x.label}</span><span className="r note">{x.detail}</span></li>)}</ul></div></div>
      <div className="col">
        <div className="cd"><h2 data-sn="8">Database (live)</h2><dl className="kv">{P.db.ok ? <>
          <dt>Status</dt><dd><span className="pill ok">Connected</span></dd><dt>PostgreSQL</dt><dd>{String(P.db.version).split(' ')[0]}</dd>
          <dt>Size</dt><dd>{P.db.size}</dd><dt>Tables</dt><dd>{P.db.tables}</dd><dt>Functions / triggers</dt><dd>{P.db.functions} / {P.db.triggers}</dd>
          <dt>Migrations</dt><dd>{P.db.migrations.map((m: any) => <div key={m.file}><code className="code">{m.file}</code></div>)}</dd>
          <dt>GST states / units / rates</dt><dd>{P.db.counts.states} / {P.db.counts.units} / {P.db.counts.gst_rates}</dd>
          <dt>Account groups / voucher types</dt><dd>{P.db.counts.groups} / {P.db.counts.vtypes}</dd>
          <dt>Companies / ledgers / vouchers</dt><dd>{P.db.counts.companies} / {P.db.counts.ledgers} / {P.db.counts.vouchers}</dd>
        </> : <><dt>Status</dt><dd><span className="pill bad">Not connected</span></dd><dt>Error</dt><dd>{P.db.error}</dd></>}</dl></div>
        <div className="cd"><h2 data-sn="9">Automated tests</h2><ul className="ls">{tests.length ? tests.map(t => <li key={t.name}><span className={'chk ' + (t.ok ? 'ok' : 'no')}>{t.ok ? '✓' : '✗'}</span>
          <span>{t.name}{!t.ok && <><br /><small className="note">{t.error}</small></>}</span>{t.ms > 0 && <span className="r note">{t.ms} ms</span>}</li>) : <li className="empty">No test run yet. Run npm test.</li>}</ul></div>
      </div>
    </div>

    <div className="g">
      <div className="col"><div className="cd"><h2 data-sn="10">Build log</h2><ul className="ls">{P.log.map((x: any, i: number) => { const d = new Date(x.date);
        return <li key={i}><span className="dt">{d.getDate()}<small>{d.toLocaleString('en-GB', { month: 'short' })}</small></span><span>{x.text}</span><span className="r pill info">{x.stage}</span></li>; })}</ul></div></div>
      <div className="col"><div className="cd"><h2 data-sn="11">Code written</h2><dl className="kv">
        {Object.entries(P.code as Record<string, { files: number; lines: number }>).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k[0].toUpperCase() + k.slice(1)}</dt><dd>{v.files} files · {v.lines.toLocaleString('en-IN')} lines</dd></div>)}
        <dt><b>Total</b></dt><dd><b>{Object.values(P.code as Record<string, { lines: number }>).reduce((a, x) => a + x.lines, 0).toLocaleString('en-IN')} lines</b></dd><dt>API routes</dt><dd>{P.routes.length}</dd></dl></div></div>
    </div>
  </>;
}

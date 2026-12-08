// ESG-01..10 ESG and BRSR: ESD1 dashboard, EAC1 energy and emissions data, EGH1 GHG inventory, ES31 Scope 3 from spend, EWT1 water,
// EWS1 waste, ESO1 workforce and safety, EGV1 governance register, EVC1 value chain partners, EBR1 BRSR report, EBC1 BRSR Core,
// ESC1 MSME ESG scorecard, ETG1 targets, ESS1 settings and sites, EFL1 emission factors and maps. One screen key 'esg'; each menu code is a tab.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  ESD1: ['Overview', 'ESG Dashboard'], EAC1: ['Environment', 'Energy and Emissions'], EGH1: ['Environment', 'GHG Inventory'], ES31: ['Environment', 'Scope 3 from Spend'], EWT1: ['Environment', 'Water'], EWS1: ['Environment', 'Waste'],
  ESO1: ['Social and Governance', 'Workforce and Safety'], EGV1: ['Social and Governance', 'Governance Register'], EVC1: ['Social and Governance', 'Value Chain Partners'],
  EBR1: ['Reports', 'BRSR Report'], EBC1: ['Reports', 'BRSR Core'], ESC1: ['Reports', 'MSME ESG Scorecard'], ETG1: ['Reports', 'Targets'], ESS1: ['Setup', 'ESG Settings and Sites'], EFL1: ['Setup', 'Factors and Maps'] };
const CAT: Record<string, string> = { fuel: 'Fuel (stationary)', mobile: 'Fuel in vehicles', electricity: 'Grid electricity', renewable: 'Renewable power', refrigerant: 'Refrigerant', process: 'Process', spend: 'Spend', travel: 'Travel', freight: 'Freight', commute: 'Commuting', other: 'Other' };
const SRC: Record<string, string> = { surface: 'Surface water', ground: 'Groundwater (borewell)', third_party: 'Third party (municipal, tanker)', seawater: 'Seawater / desalinated', rain: 'Rain water', other: 'Other' };
const TREAT: Record<string, string> = { none: 'No treatment', primary: 'Primary', secondary: 'Secondary', tertiary: 'Tertiary' };
const WCAT: Record<string, string> = { plastic: 'Plastic', e_waste: 'E-waste', bio_medical: 'Bio-medical', c_and_d: 'Construction and demolition', battery: 'Battery', radioactive: 'Radioactive', hazardous: 'Other hazardous', non_hazardous: 'Other non-hazardous' };
const ROUTE: Record<string, string> = { recycled: 'Recycled', reused: 'Re-used', recovered: 'Other recovery', incinerated: 'Incinerated', landfilled: 'Landfilled', disposed: 'Other disposal', stored: 'Stored on site' };
const SKIND: Record<string, string> = { lti: 'Lost-time injury', recordable: 'Recordable injury (no time lost)', high_consequence: 'High-consequence injury', fatality: 'Fatality', near_miss: 'Near miss', first_aid: 'First aid case' };
const PERSON: Record<string, string> = { employee: 'Employee', worker: 'Worker', contractor: 'Contract worker', visitor: 'Visitor' };
const GKIND: Record<string, string> = { complaint: 'Complaint / grievance', fine: 'Fine or penalty', corruption: 'Bribery / corruption case', conflict: 'Conflict of interest', cyber: 'Cyber security incident', data_breach: 'Data breach', green_credit: 'Green credits', product_recall: 'Product recall' };
const HOLDER: Record<string, string> = { communities: 'Communities', investors: 'Investors', shareholders: 'Shareholders', employees: 'Employees', workers: 'Workers', customers: 'Customers', value_chain: 'Value chain partners', regulator: 'Regulator', other: 'Other' };
const PRIN = ['Ethics, transparency and accountability', 'Sustainable and safe goods and services', 'Wellbeing of employees and workers', 'Interests of stakeholders', 'Human rights', 'Protect and restore the environment', 'Responsible public policy advocacy', 'Inclusive growth', 'Value to consumers'];
const S3: Record<string, string> = { c1: '1 Purchased goods and services', c2: '2 Capital goods', c4: '4 Upstream transport', c5: '5 Waste from operations', c6: '6 Business travel', c7: '7 Employee commuting', c8: '8 Upstream leased assets', c9: '9 Downstream transport', c12: '12 End-of-life of sold products', excluded: 'Not counted' };
const ANS: Record<string, [string, string]> = { yes: ['Yes', 'ok'], partly: ['Partly', 'warn'], no: ['No', 'bad'], '': ['Not answered', 'mute'], met: ['Met', 'ok'], on_track: ['On Track', 'ok'], behind: ['Behind', 'bad'], no_data: ['No Data', 'mute'],
  draft: ['Draft', 'warn'], approved: ['Approved', 'ok'], open: ['Open', 'warn'], closed: ['Closed', 'ok'], pending: ['Pending', 'warn'], resolved: ['Resolved', 'ok'], appealed: ['Appealed', 'warn'] };

const today = () => new Date().toLocaleDateString('en-CA');
const fyOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };
const fyList = () => { const s = +fyOf(today()).slice(0, 4); return [0, 1, 2, 3].map(k => `${s - k}-${String((s - k + 1) % 100).padStart(2, '0')}`); };
const fyMonths = (fy: string) => { const s = +fy.slice(0, 4); return Array.from({ length: 12 }, (_, i) => { const m = (i + 3) % 12 + 1; return `${m >= 4 ? s : s + 1}-${String(m).padStart(2, '0')}`; }); };
const mon = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }); };
const nf = (n: number | null | undefined, d = 2) => n == null ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: d });
const rs = (n: number | null | undefined) => n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN');
const pc = (n: number | null | undefined) => n == null ? '—' : `${nf(n, 1)}%`;
const EsgErr = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const EsgPill = ({ s }: { s: string }) => { const [n, k] = ANS[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const EsgHead = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
/** The year picked on ESG screens, kept between screens. */
function useFy(): [string, (y: string) => void] {
  const [fy, setFy] = useState<string>(() => localStorage.getItem('esg.fy') || fyOf(today()));
  return [fy, (y: string) => { localStorage.setItem('esg.fy', y); setFy(y); }];
}
const EsgFySel = ({ fy, set }: { fy: string; set: (y: string) => void }) => <select className="in" aria-label="Year" value={fy} onChange={e => set(e.target.value)}>{fyList().map(y => <option key={y} value={y}>FY {y}</option>)}</select>;
/** A table answer (first row = headings) as sent by the BRSR routes. */
const EsgGrid = ({ rows }: { rows: any[][] }) => <div className="tw"><table className="rp"><thead><tr>{rows[0].map((h, i) => <th key={i} className={i ? 'num' : ''}>{h}</th>)}</tr></thead>
  <tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} className={j ? 'num' : ''}>{typeof x === 'number' ? nf(x, 4) : x ?? '—'}</td>)}</tr>)}</tbody></table></div>;

export function EsgScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'ESD1';
  return <div><div className="path">ESG › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'ESD1' && <EsgDashboard {...c} />}{t === 'EAC1' && <EsgActivity {...c} />}{t === 'EGH1' && <EsgInventory {...c} />}{t === 'ES31' && <EsgScope3 {...c} />}{t === 'EWT1' && <EsgWater {...c} />}{t === 'EWS1' && <EsgWaste {...c} />}
    {t === 'ESO1' && <EsgPeople {...c} />}{t === 'EGV1' && <EsgGovernance {...c} />}{t === 'EVC1' && <EsgPartners {...c} />}{t === 'EBR1' && <EsgBrsr {...c} />}{t === 'EBC1' && <EsgCore {...c} />}{t === 'ESC1' && <EsgScorecard {...c} />}
    {t === 'ETG1' && <EsgTargets {...c} />}{t === 'ESS1' && <EsgSettings {...c} />}{t === 'EFL1' && <EsgFactors {...c} />}</div>;
}

// ---------- ESD1 ----------
function EsgDashboard({ go }: Ctx) {
  const [fy, setFy] = useFy(); const { data: d } = useLoad<any>('/api/esg/dashboard?fy=' + fy);
  if (!d) return <p className="empty">Loading…</p>;
  const T = d.tiles; const tiles: [string, any, string, string?][] = [['Scope 1 + 2 (tCO2e)', `${nf(T.scope12)}${T.scope12_change != null ? ` (${T.scope12_change > 0 ? '+' : ''}${nf(T.scope12_change, 1)}%)` : ''}`, 'EGH1'], ['Scope 3 (tCO2e)', nf(T.scope3), 'ES31'],
    ['tCO2e per ₹ Crore', nf(T.intensity, 3), 'EBC1'], ['Energy (GJ)', nf(T.energy), 'EAC1'], ['Renewable Energy', pc(T.renewable_pct), 'EAC1'], ['Water Consumed (kL)', nf(T.water), 'EWT1'], ['Waste (t)', `${nf(T.waste, 3)}${T.waste_recovered_pct != null ? ` · ${pc(T.waste_recovered_pct)} recovered` : ''}`, 'EWS1'],
    ['People', `${T.people}${T.women_pct != null ? ` · ${pc(T.women_pct)} women` : ''}`, 'ESO1'], ['LTIFR', nf(T.ltifr), 'ESO1', T.ltifr ? 'neg-t' : ''], ['Fines in Year', T.fines, 'EGV1', T.fines ? 'neg-t' : ''], ['Complaints Pending', T.complaints_pending, 'EGV1'],
    ['BRSR Answered', `${d.brsr.done} of ${d.brsr.total}`, 'EBR1'], ['MSME ESG Score', `${d.score.overall} (${d.score.grade})`, 'ESC1'], ['Entries to Approve', d.drafts, 'EAC1', d.drafts ? 'neg-t' : ''], ['Months Without Data', d.missing.length, 'EAC1', d.missing.length ? 'neg-t' : '']];
  return <>
    <EsgHead title="ESG Dashboard" text={`Environment, people and governance for FY ${fy}${d.locked ? ' (approved and locked)' : ''}. Click a tile to open its screen.`}><EsgFySel fy={fy} set={setFy} /></EsgHead>
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} className="click" tabIndex={0} role="button" onClick={() => go(code)} onKeyDown={e => e.key === 'Enter' && go(code)}><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Emissions and Energy by Month</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Scope 1 (t)</th><th className="num">Scope 2 (t)</th><th className="num">Energy (GJ)</th><th className="num">Entries</th></tr></thead>
      <tbody>{d.byMonth.map((m: any) => <tr key={m.month}><td>{mon(m.month)}</td><td className="num">{nf(m.s1, 3)}</td><td className="num">{nf(m.s2, 3)}</td><td className="num">{nf(m.gj)}</td><td className="num">{m.entries || <span className="pill mute">none</span>}</td></tr>)}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Score by Pillar</h2><div className="tw"><table className="rp"><tbody>{[['E', 'Environment'], ['S', 'Social'], ['G', 'Governance']].map(([k, n]) => <tr key={k}><td>{n}</td><td className="num">{d.score.pillars[k]} / 100</td></tr>)}
        <tr className="tot"><td>Overall · grade {d.score.grade}</td><td className="num">{d.score.overall} / 100</td></tr></tbody></table></div></div>
        <div className="cd"><h2 data-sn="3">Quickest Gains</h2>{d.score.gaps.length ? <ul className="note">{d.score.gaps.map((g: any) => <li key={g.id}><b>{g.text}</b> (+{g.gain} points){g.tip ? `: ${g.tip}` : ''}</li>)}</ul> : <p className="note">Nothing left to improve on the scorecard.</p>}</div></div></div>
  </>;
}

// ---------- EAC1 ----------
const blankA = (fy: string) => ({ period: fyMonths(fy).filter(m => m <= today().slice(0, 7)).pop() ?? fyMonths(fy)[0], site_id: '', factor_id: '', quantity: '', amount: '', note: '', evidence: '', evidence_name: '' });
function EsgActivity({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const [scope, setScope] = useState(''); const { data: rows, reload } = useLoad<any[]>(`/api/esg/activity?fy=${fy}${scope ? '&scope=' + scope : ''}`);
  const { data: fs } = useLoad<any[]>('/api/esg/factors'); const { data: sites } = useLoad<any[]>('/api/esg/sites'); const [f, setF] = useState<any>(null); const [imp, setImp] = useState<string | null>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string, close = true) => { setMsg(''); try { const r = await fn(); toast(m(r)); if (close) { setF(null); setImp(null); } reload(); } catch (e: any) { setMsg(e.message); } };
  const fac = fs?.find(x => x.id === f?.factor_id); const tot = (s: number) => (rows ?? []).filter(r => r.scope === s).reduce((a, r) => a + r.kg, 0) / 1000;
  const exp = () => rows && csv('ESG activity ' + fy, [['Month', 'Site', 'Code', 'What', 'Scope', 'Quantity', 'Unit', 'kg CO2e', 'GJ', 'Amount', 'From', 'Status', 'Note'], ...rows.map(r => [r.period, r.site ?? '', r.code, r.factor, r.scope, r.quantity, r.unit, r.kg, r.gj, r.amount ?? '', r.source, r.status, r.note ?? ''])]);
  const doImport = () => { const lines = (imp ?? '').split(/\r?\n/).map(l => l.split(/,|\t/).map(x => x.trim())).filter(l => l.some(Boolean)); const head = lines[0]?.map(h => h.toLowerCase()) ?? [];
    const has = head.includes('code') || head.includes('factor'); const cols = has ? head : ['period', 'site', 'code', 'quantity', 'amount', 'note'];
    const data = (has ? lines.slice(1) : lines).map(l => Object.fromEntries(cols.map((h, i) => [h === 'month' ? 'period' : h, l[i] ?? '']))); return run(() => send('POST', '/api/esg/activity/import', { rows: data }), r => `${r.imported} rows imported`); };
  return <>
    <EsgHead title="Energy and Emissions" text="Fuel, electricity, refrigerant top-ups and other activity, month by month and site by site. Emissions and energy are worked out with the factor of each entry. Pull fuel and power bought on purchase bills, and the fleet fuel log, in one click.">
      <EsgFySel fy={fy} set={setFy} /><select className="in" aria-label="Scope" value={scope} onChange={e => setScope(e.target.value)}><option value="">All scopes</option><option value="1">Scope 1</option><option value="2">Scope 2</option><option value="3">Scope 3</option></select>
      <button className="btn" onClick={() => run(() => send('POST', '/api/esg/pull/books', { fy }), r => r.added ? `${r.added} entries from purchase bills` : 'Nothing new on purchase bills (map fuel and power items in EFL1)', false)}>Pull from Bills</button>
      <button className="btn" onClick={() => run(() => send('POST', '/api/esg/pull/fleet', { fy }), r => r.added ? `${r.added} fuel fills added` : 'No new fuel fills in the fleet log', false)}>Pull Fleet Fuel</button>
      <button className="btn" onClick={() => run(() => send('POST', '/api/esg/approve', { what: 'activity', fy }), r => `${r.approved} entries approved`, false)}>Approve All</button>
      <button className="btn" onClick={exp} disabled={!rows}>Export</button><button className="btn" onClick={() => { setMsg(''); setF(null); setImp(''); }}>Import</button>
      <button className="btn p" onClick={() => { setMsg(''); setImp(null); setF(blankA(fy)); }}>New Entry</button></EsgHead>
    <section className="kp"><div><small>Scope 1 (tCO2e)</small><b>{nf(tot(1), 3)}</b></div><div><small>Scope 2 (tCO2e)</small><b>{nf(tot(2), 3)}</b></div><div><small>Energy (GJ)</small><b>{nf((rows ?? []).reduce((a, r) => a + r.gj, 0))}</b></div><div><small>To Approve</small><b>{(rows ?? []).filter(r => r.status === 'draft').length}</b></div></section>
    {!f && !imp && <EsgErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Entries</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>What</th><th>Site</th><th className="num">Quantity</th><th className="num">kg CO2e</th><th className="num">GJ</th><th>From</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => { setMsg(''); setImp(null); setF({ ...blankA(fy), ...r, site_id: r.site_id ?? '', amount: r.amount ?? '', note: r.note ?? '', evidence: '' }); }}>
        <td>{mon(r.period)}</td><td>{r.factor}<small>{r.code} · Scope {r.scope}</small></td><td>{r.site ?? ''}</td><td className="num">{nf(r.quantity, 3)} {r.unit}</td><td className="num">{nf(r.kg)}</td><td className="num">{nf(r.gj)}</td>
        <td>{r.source}{r.has_evidence ? <small>file attached</small> : null}</td><td><EsgPill s={r.status} /></td></tr>) : <tr><td colSpan={8} className="empty">{rows ? 'No entries for this year yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? 'Change Entry' : 'New Entry'}</h2><div className="fg">
        <label className="fld"><span>Month</span><select className="in" autoFocus value={f.period} onChange={e => setF({ ...f, period: e.target.value })}>{fyMonths(fy).map(m => <option key={m} value={m}>{mon(m)}</option>)}</select></label>
        <label className="fld"><span>Site</span><select className="in" value={f.site_id} onChange={e => setF({ ...f, site_id: e.target.value })}><option value="">Company level</option>{(sites ?? []).filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld wide"><span>What Was Used</span><select className="in" value={f.factor_id} onChange={e => setF({ ...f, factor_id: e.target.value })}><option value="">Choose…</option>
          {[1, 2, 3].map(s => <optgroup key={s} label={`Scope ${s}`}>{(fs ?? []).filter(x => x.scope === s && x.active).map(x => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</optgroup>)}</select></label>
        <label className="fld"><span>Quantity{fac ? ` (${fac.unit})` : ''}</span><input className="in" value={f.quantity} onChange={e => setF({ ...f, quantity: e.target.value })} /></label>
        <label className="fld"><span>Amount ₹ (Optional)</span><input className="in" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
        <label className="fld wide"><span>Evidence (Bill, Meter Photo, PDF)</span><input className="in" type="file" accept="image/*,application/pdf" onChange={async e => { const x = e.target.files?.[0]; if (x) setF({ ...f, evidence: await b64(x), evidence_name: x.name }); }} /></label></div>
        {fac && f.quantity !== '' && <p className="note">{nf(+f.quantity * fac.kg_per_unit)} kg CO2e{fac.gj_per_unit ? `, ${nf(+f.quantity * fac.gj_per_unit)} GJ` : ''} at {fac.kg_per_unit} kg per {fac.unit}.</p>}
        {f.id && f.has_evidence && <p className="note"><a href={`/api/esg/activity/${f.id}/evidence`} target="_blank" rel="noreferrer">Open the attached file</a></p>}
        <EsgErr msg={msg} />
        <div className="foot">{f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/esg/activity/' + f.id), () => 'Entry deleted')}>Delete</button>}{f.id && f.status === 'draft' && <button className="btn" onClick={() => run(() => send('POST', '/api/esg/approve', { what: 'activity', ids: [f.id] }), () => 'Approved')}>Approve</button>}
          <span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/activity/' + f.id, f) : send('POST', '/api/esg/activity', f), () => 'Entry saved')}>Save</button></div></div></div>}
      {imp != null && <div className="col view"><div className="cd"><h2 data-sn="3">Import Rows</h2>
        <p className="note">Paste from Excel: month, site, code, quantity, amount, note (a heading row is optional). Codes are in Emission Factors (EFL1), like GRID, DSL, LPG. Every row is checked before anything is saved.</p>
        <textarea className="in" rows={10} autoFocus value={imp} placeholder={'2026-04,Pune Plant,GRID,12500,98000,MSEDCL bill\n2026-04,Pune Plant,DSL,800,72000,DG set'} onChange={e => setImp(e.target.value)} />
        <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Close</button><button className="btn p" onClick={doImport} disabled={!imp.trim()}>Import</button></div></div></div>}</div>
  </>;
}

// ---------- EGH1 ----------
function EsgInventory(_: Ctx) {
  const [fy, setFy] = useFy(); const { data: m } = useLoad<any>('/api/esg/metrics?fy=' + fy);
  if (!m) return <p className="empty">Loading…</p>;
  const p = m.prev; const I = m.ghg.intensity;
  const exp = () => csv('GHG inventory ' + fy, [['Code', 'What', 'Scope', 'Quantity', 'Unit', 'tCO2e', 'GJ'], ...m.ghg.byFactor.map((x: any) => [x.code, x.name, x.scope, x.qty, x.unit, x.kg / 1000, x.gj]), [], ['Scope 1', m.ghg.scope1], ['Scope 2', m.ghg.scope2], ['Scope 3', m.ghg.scope3]]);
  return <>
    <EsgHead title="GHG Inventory" text={`Greenhouse gas emissions for FY ${fy} by scope, source, site and month, against FY ${p.fy}. Scope 2 is location-based with the CEA grid factor.`}><EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={exp}>Export</button></EsgHead>
    <section className="kp"><div><small>Scope 1 (tCO2e)</small><b>{nf(m.ghg.scope1, 3)}</b></div><div><small>Scope 2 (tCO2e)</small><b>{nf(m.ghg.scope2, 3)}</b></div><div><small>Scope 3 (tCO2e)</small><b>{nf(m.ghg.scope3, 3)}</b></div><div><small>Months with Data</small><b>{m.ghg.monthsWithData} of 12</b></div></section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">By Source</h2><div className="tw"><table className="rp"><thead><tr><th>Source</th><th>Scope</th><th className="num">Quantity</th><th className="num">tCO2e</th><th className="num">GJ</th></tr></thead>
      <tbody>{m.ghg.byFactor.length ? m.ghg.byFactor.map((x: any) => <tr key={x.code}><td>{x.name}<small>{CAT[x.category]}{x.renewable ? ', renewable' : ''}</small></td><td>{x.scope}</td><td className="num">{nf(x.qty, 3)} {x.unit}</td><td className="num">{nf(x.kg / 1000, 3)}</td><td className="num">{nf(x.gj)}</td></tr>) : <tr><td colSpan={5} className="empty">No activity data for this year.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">By Site</h2><div className="tw"><table className="rp"><thead><tr><th>Site</th><th className="num">Scope 1</th><th className="num">Scope 2</th><th className="num">Scope 3 (Activity)</th><th className="num">GJ</th></tr></thead>
        <tbody>{m.ghg.bySite.map((x: any) => <tr key={x.site}><td>{x.site}</td><td className="num">{nf(x.s1, 3)}</td><td className="num">{nf(x.s2, 3)}</td><td className="num">{nf(x.s3, 3)}</td><td className="num">{nf(x.gj)}</td></tr>)}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Year on Year</h2><div className="tw"><table className="rp"><thead><tr><th></th><th className="num">FY {fy}</th><th className="num">FY {p.fy}</th></tr></thead><tbody>
        {[['Scope 1 (tCO2e)', m.ghg.scope1, p.ghg.scope1], ['Scope 2 (tCO2e)', m.ghg.scope2, p.ghg.scope2], ['Scope 1 + 2 (tCO2e)', m.ghg.scope12, p.ghg.scope12], ['Scope 3 (tCO2e)', m.ghg.scope3, p.ghg.scope3], ['Energy (GJ)', m.energy.gj, p.energy.gj], ['Renewable share (%)', m.energy.renewable_pct, p.energy.renewable_pct],
          ['tCO2e per ₹ crore', I.per_crore, p.ghg.intensity.per_crore], ['tCO2e per US$ million PPP', I.per_million_usd_ppp, p.ghg.intensity.per_million_usd_ppp], [`tCO2e per ${m.settings.output_unit || 'unit of output'}`, I.per_output, p.ghg.intensity.per_output]]
          .map(([l, a, b]) => <tr key={l as string}><td>{l}</td><td className="num">{nf(a as number, 4)}</td><td className="num">{nf(b as number, 4)}</td></tr>)}</tbody></table></div>
        {m.ghg.drafts ? <p className="note">{m.ghg.drafts} entries are not approved yet.</p> : null}{!m.settings.ppp_rate && <p className="note">Give the PPP rate in ESG Settings (ESS1) for the PPP-adjusted intensity.</p>}</div>
        <div className="cd"><h2 data-sn="4">By Month</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Scope 1</th><th className="num">Scope 2</th></tr></thead><tbody>{m.ghg.byMonth.map((x: any) => <tr key={x.month}><td>{mon(x.month)}</td><td className="num">{nf(x.s1, 3)}</td><td className="num">{nf(x.s2, 3)}</td></tr>)}</tbody></table></div></div></div></div>
  </>;
}

// ---------- ES31 ----------
function EsgScope3({ go }: Ctx) {
  const [fy, setFy] = useFy(); const { data: m } = useLoad<any>('/api/esg/metrics?fy=' + fy);
  if (!m) return <p className="empty">Loading…</p>;
  return <>
    <EsgHead title="Scope 3 from Spend" text="Value chain emissions worked out from what the books show was spent on each mapped ledger (purchases, capital goods, freight, travel), plus Scope 3 activity entries and the commuting estimate. Spend factors are rough: replace them with supplier data when you can.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={() => csv('Scope 3 ' + fy, [['Category', 'Ledger', 'Factor', 'Spend', 'tCO2e'], ...m.ghg.spend.map((s: any) => [S3[s.category], s.ledger, s.code, s.amount, s.t])])}>Export</button><button className="btn p" onClick={() => go('EFL1')}>Map Ledgers</button></EsgHead>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">By Category</h2><div className="tw"><table className="rp"><thead><tr><th>Category</th><th className="num">Spend</th><th className="num">tCO2e</th></tr></thead>
      <tbody>{Object.entries(m.ghg.s3cats).map(([k, x]: any) => <tr key={k}><td>{S3[k] ?? k}</td><td className="num">{x.amount ? rs(x.amount) : ''}</td><td className="num">{nf(x.t, 3)}</td></tr>)}<tr className="tot"><td>Total Scope 3</td><td></td><td className="num">{nf(m.ghg.scope3, 3)}</td></tr></tbody></table></div>
      {m.settings.commute_km ? <p className="note">Commuting: {m.people.avg} people × {m.settings.commute_km} km each way, on working days.</p> : <p className="note">Give the average commuting distance in ESG Settings to estimate category 7.</p>}</div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Spend by Ledger</h2><div className="tw"><table className="rp"><thead><tr><th>Ledger</th><th>Category</th><th className="num">Spend</th><th className="num">tCO2e</th></tr></thead>
        <tbody>{m.ghg.spend.length ? m.ghg.spend.map((s: any, i: number) => <tr key={i}><td>{s.ledger}</td><td>{S3[s.category]}</td><td className="num">{rs(s.amount)}</td><td className="num">{nf(s.t, 3)}</td></tr>) : <tr><td colSpan={4} className="empty">No mapped ledgers with spend. Use Map Ledgers, then Suggest.</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- EWT1 / EWS1 ----------
function EsgWater({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: rows, reload } = useLoad<any[]>('/api/esg/water?fy=' + fy); const { data: sites } = useLoad<any[]>('/api/esg/sites'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const sum = (k: string) => (rows ?? []).filter(r => r.kind === k).reduce((a, r) => a + r.kl, 0);
  const blank = { period: blankA(fy).period, site_id: '', kind: 'withdrawal', source: 'ground', treatment: 'none', kl: '', stressed: false, note: '' };
  return <>
    <EsgHead title="Water" text="Water drawn by source, water sent out by where it went and how it was treated, and water recycled, by month and site (kilolitres; 1 kL = 1,000 litres). Consumption = withdrawal − discharge.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={() => run(() => send('POST', '/api/esg/approve', { what: 'water', fy }), 'Approved')}>Approve All</button>
      <button className="btn" onClick={() => rows && csv('Water ' + fy, [['Month', 'Site', 'Kind', 'Source / destination', 'Treatment', 'kL', 'Water stress', 'Status'], ...rows.map(r => [r.period, r.site ?? '', r.kind, SRC[r.source], TREAT[r.treatment], r.kl, r.stressed ? 'yes' : '', r.status])])}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Entry</button></EsgHead>
    <section className="kp"><div><small>Withdrawal (kL)</small><b>{nf(sum('withdrawal'))}</b></div><div><small>Discharge (kL)</small><b>{nf(sum('discharge'))}</b></div><div><small>Consumption (kL)</small><b>{nf(Math.max(0, sum('withdrawal') - sum('discharge')))}</b></div><div><small>Recycled (kL)</small><b>{nf(sum('recycled'))}</b></div></section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Entries</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Kind</th><th>Source / Destination</th><th>Site</th><th className="num">kL</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF({ ...blank, ...r, site_id: r.site_id ?? '', note: r.note ?? '' }); }}><td>{mon(r.period)}</td><td>{r.kind}{r.stressed ? <small>water-stressed area</small> : null}</td><td>{SRC[r.source]}{r.kind === 'discharge' ? <small>{TREAT[r.treatment]}</small> : null}</td><td>{r.site ?? ''}</td><td className="num">{nf(r.kl)}</td><td><EsgPill s={r.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{rows ? 'No water entries for this year.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? 'Change Entry' : 'New Entry'}</h2><div className="fg">
        <label className="fld"><span>Month</span><select className="in" autoFocus value={f.period} onChange={e => setF({ ...f, period: e.target.value })}>{fyMonths(fy).map(m => <option key={m} value={m}>{mon(m)}</option>)}</select></label>
        <label className="fld"><span>Site</span><select className="in" value={f.site_id} onChange={e => setF({ ...f, site_id: e.target.value })}><option value="">Company level</option>{(sites ?? []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="withdrawal">Withdrawal (drawn)</option><option value="discharge">Discharge (sent out)</option><option value="recycled">Recycled / reused</option></select></label>
        <label className="fld"><span>{f.kind === 'discharge' ? 'Sent To' : 'Source'}</span><select className="in" value={f.source} onChange={e => setF({ ...f, source: e.target.value })}>{Object.entries(SRC).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {f.kind === 'discharge' && <label className="fld"><span>Treatment</span><select className="in" value={f.treatment} onChange={e => setF({ ...f, treatment: e.target.value })}>{Object.entries(TREAT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
        <label className="fld"><span>Kilolitres</span><input className="in" value={f.kl} onChange={e => setF({ ...f, kl: e.target.value })} /></label>
        <label className="chkl"><input type="checkbox" checked={f.stressed} onChange={e => setF({ ...f, stressed: e.target.checked })} /><span>Area of water stress</span></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <EsgErr msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/esg/water/' + f.id), 'Deleted')}>Delete</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/water/' + f.id, f) : send('POST', '/api/esg/water', f), 'Saved')}>Save</button></div></div></div>}</div>
  </>;
}
function EsgWaste({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: rows, reload } = useLoad<any[]>('/api/esg/waste?fy=' + fy); const { data: sites } = useLoad<any[]>('/api/esg/sites'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const tot = (rows ?? []).reduce((a, r) => a + r.tonnes, 0), rec = (rows ?? []).filter(r => ['recycled', 'reused', 'recovered'].includes(r.route)).reduce((a, r) => a + r.tonnes, 0);
  const blank = { period: blankA(fy).period, site_id: '', category: 'non_hazardous', route: 'recycled', tonnes: '', handler: '', note: '' };
  return <>
    <EsgHead title="Waste" text="Waste by the BRSR categories, and what was done with it: recovered (recycled, re-used, other) or disposed (incinerated, landfilled, other). Hazardous, e-waste, bio-medical and battery waste need the authorised handler.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={() => run(() => send('POST', '/api/esg/approve', { what: 'waste', fy }), 'Approved')}>Approve All</button>
      <button className="btn" onClick={() => rows && csv('Waste ' + fy, [['Month', 'Site', 'Category', 'Route', 'Tonnes', 'Handler', 'Status'], ...rows.map(r => [r.period, r.site ?? '', WCAT[r.category], ROUTE[r.route], r.tonnes, r.handler ?? '', r.status])])}>Export</button>
      <button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Entry</button></EsgHead>
    <section className="kp"><div><small>Waste (t)</small><b>{nf(tot, 3)}</b></div><div><small>Recovered (t)</small><b>{nf(rec, 3)}</b></div><div><small>Recovered Share</small><b>{tot ? pc(rec * 100 / tot) : '—'}</b></div><div><small>Entries</small><b>{rows?.length ?? 0}</b></div></section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Entries</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Category</th><th>Done With It</th><th>Site</th><th className="num">Tonnes</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF({ ...blank, ...r, site_id: r.site_id ?? '', handler: r.handler ?? '', note: r.note ?? '' }); }}><td>{mon(r.period)}</td><td>{WCAT[r.category]}</td><td>{ROUTE[r.route]}{r.handler ? <small>{r.handler}</small> : null}</td><td>{r.site ?? ''}</td><td className="num">{nf(r.tonnes, 3)}</td><td><EsgPill s={r.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{rows ? 'No waste entries for this year.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? 'Change Entry' : 'New Entry'}</h2><div className="fg">
        <label className="fld"><span>Month</span><select className="in" autoFocus value={f.period} onChange={e => setF({ ...f, period: e.target.value })}>{fyMonths(fy).map(m => <option key={m} value={m}>{mon(m)}</option>)}</select></label>
        <label className="fld"><span>Site</span><select className="in" value={f.site_id} onChange={e => setF({ ...f, site_id: e.target.value })}><option value="">Company level</option>{(sites ?? []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="fld"><span>Category</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(WCAT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Done With It</span><select className="in" value={f.route} onChange={e => setF({ ...f, route: e.target.value })}>{Object.entries(ROUTE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Tonnes</span><input className="in" value={f.tonnes} onChange={e => setF({ ...f, tonnes: e.target.value })} /></label>
        <label className="fld"><span>Handler (Recycler, TSDF)</span><input className="in" value={f.handler} onChange={e => setF({ ...f, handler: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <EsgErr msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/esg/waste/' + f.id), 'Deleted')}>Delete</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/waste/' + f.id, f) : send('POST', '/api/esg/waste', f), 'Saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- ESO1 ----------
function EsgPeople({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: m, reload: rm } = useLoad<any>('/api/esg/metrics?fy=' + fy); const { data: inc, reload } = useLoad<any[]>('/api/esg/safety?fy=' + fy); const { data: sites } = useLoad<any[]>('/api/esg/sites');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, t: string) => { setMsg(''); try { await fn(); toast(t); setF(null); reload(); rm(); } catch (e: any) { setMsg(e.message); } };
  const blank = { date: today(), site_id: '', person: 'employee', kind: 'near_miss', days_lost: '', what: '', action: '', status: 'open' };
  if (!m) return <p className="empty">Loading…</p>;
  const H = m.people.head;
  return <>
    <EsgHead title="Workforce and Safety" text="Headcount, gender, turnover, wages by gender, PF and ESI cover and training come straight from HRMS and payroll. Record every safety incident here, near misses too; LTIFR is per million person-hours.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Incident</button></EsgHead>
    <section className="kp"><div><small>People at Year End</small><b>{m.people.total}</b></div><div><small>Women</small><b>{pc(m.people.women_pct)}</b></div><div><small>LTIFR</small><b className={m.safety.ltifr ? 'neg-t' : ''}>{nf(m.safety.ltifr)}</b></div><div><small>Training Hours per Person</small><b>{nf(m.people.training.per_person, 1)}</b></div></section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Workforce at Year End</h2><div className="tw"><table className="rp"><thead><tr><th></th><th className="num">Male</th><th className="num">Female</th><th className="num">Other</th><th className="num">Total</th><th className="num">Permanent</th><th className="num">Turnover</th></tr></thead>
      <tbody>{(['employees', 'workers'] as const).map(k => <tr key={k}><td>{k === 'employees' ? 'Employees' : 'Workers'}</td><td className="num">{H[k].male}</td><td className="num">{H[k].female}</td><td className="num">{H[k].other}</td><td className="num">{H[k].total}</td><td className="num">{H[k].permanent}</td><td className="num">{pc(m.people.turnover[k].total)}</td></tr>)}</tbody></table></div>
      <p className="note">Workers are people in the departments named in ESG Settings; everyone else counts as an employee. Fixed-term staff count as other than permanent.</p></div>
      <div className="cd"><h2 data-sn="2">Pay, Benefits and Training</h2><div className="tw"><table className="rp"><tbody>
        <tr><td>Gross wages in the year (posted payroll)</td><td className="num">{rs(m.people.wages.gross)}</td></tr><tr><td>Paid to women</td><td className="num">{pc(m.people.wages.female_pct)}</td></tr>
        <tr><td>Median yearly pay, men</td><td className="num">{rs(m.people.wages.median_male)}</td></tr><tr><td>Median yearly pay, women</td><td className="num">{rs(m.people.wages.median_female)}</td></tr>
        <tr><td>Covered by PF</td><td className="num">{pc(m.people.pf_pct)}</td></tr><tr><td>Covered by ESI</td><td className="num">{pc(m.people.esi_pct)}</td></tr><tr><td>Training hours (attended)</td><td className="num">{nf(m.people.training.hours)}</td></tr></tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Safety Incidents</h2><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Date</th><th>Kind</th><th>Who</th><th className="num">Days Lost</th><th>Status</th></tr></thead>
        <tbody>{inc?.length ? inc.map(r => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF({ ...blank, ...r, site_id: r.site_id ?? '', action: r.action ?? '', days_lost: r.days_lost || '' }); }}><td className="mono">{r.number}</td><td>{ddmmyyyy(r.date)}</td><td>{SKIND[r.kind]}<small>{r.what}</small></td><td>{PERSON[r.person]}{r.employee ? <small>{r.employee}</small> : null}</td><td className="num">{r.days_lost || ''}</td><td><EsgPill s={r.status} /></td></tr>)
          : <tr><td colSpan={6} className="empty">{inc ? 'No incidents recorded this year.' : 'Loading…'}</td></tr>}</tbody></table></div>
        <p className="note">{nf(m.safety.hours, 0)} person-hours{m.safety.hours_estimated ? ' (estimated from headcount; type the real figure in ESG Settings)' : ''}. Recordable injuries {m.safety.recordable}, fatalities {m.safety.fatalities}, high-consequence {m.safety.high_consequence}.</p></div>
        {f && <div className="cd"><h2 data-sn="4">{f.id ? f.number : 'New Incident'}</h2><div className="fg">
          <label className="fld"><span>Date</span><DateInput className="in" autoFocus value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld"><span>Kind</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(SKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Who</span><select className="in" value={f.person} onChange={e => setF({ ...f, person: e.target.value })}>{Object.entries(PERSON).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Site</span><select className="in" value={f.site_id} onChange={e => setF({ ...f, site_id: e.target.value })}><option value="">—</option>{(sites ?? []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="fld"><span>Days Lost</span><input className="in" value={f.days_lost} onChange={e => setF({ ...f, days_lost: e.target.value })} /></label>
          <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="open">Open</option><option value="closed">Closed</option></select></label>
          <label className="fld wide"><span>What Happened</span><input className="in" value={f.what} onChange={e => setF({ ...f, what: e.target.value })} /></label>
          <label className="fld wide"><span>Action Taken</span><input className="in" value={f.action} onChange={e => setF({ ...f, action: e.target.value })} /></label></div>
          <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/safety/' + f.id, f) : send('POST', '/api/esg/safety', f), 'Incident saved')}>Save</button></div></div>}</div></div>
  </>;
}

// ---------- EGV1 ----------
function EsgPolicy({ p, reload, toast }: { p: any; reload: () => void; toast: (t: string) => void }) {
  const [x, setX] = useState<any>(p); const [msg, setMsg] = useState(''); useEffect(() => setX(p), [p]);
  const save = async () => { setMsg(''); try { await send('PUT', '/api/esg/policies/' + p.principle, x); toast(`Principle ${p.principle} saved`); reload(); } catch (e: any) { setMsg(e.message); } };
  const ch = JSON.stringify(x) !== JSON.stringify(p);
  return <tr><td>P{p.principle} {PRIN[p.principle - 1]}{msg ? <small className="neg-t">{msg}</small> : null}</td><td><input type="checkbox" aria-label="Policy" checked={!!x.has_policy} onChange={e => setX({ ...x, has_policy: e.target.checked })} /></td>
    <td><input type="checkbox" aria-label="Board approved" checked={!!x.board_ok} disabled={!x.has_policy} onChange={e => setX({ ...x, board_ok: e.target.checked })} /></td><td><input type="checkbox" aria-label="Value chain" checked={!!x.value_chain} disabled={!x.has_policy} onChange={e => setX({ ...x, value_chain: e.target.checked })} /></td>
    <td><input className="in" aria-label="Web link" value={x.web_link ?? ''} placeholder="https://" onChange={e => setX({ ...x, web_link: e.target.value })} /></td><td><button className="btn" onClick={save} disabled={!ch}>Save</button></td></tr>;
}
function EsgGovernance({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: rows, reload } = useLoad<any[]>('/api/esg/gov?fy=' + fy); const { data: pol, reload: rp } = useLoad<any[]>('/api/esg/policies'); const { data: m } = useLoad<any>('/api/esg/metrics?fy=' + fy);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, t: string) => { setMsg(''); try { await fn(); toast(t); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const blank = { kind: 'complaint', stakeholder: 'customers', date: today(), title: '', amount: '', authority: '', status: 'pending', resolved_on: '', note: '' };
  return <>
    <EsgHead title="Governance Register" text="Policies for the nine NGRBC principles; complaints from each stakeholder group, fines, bribery and conflict cases, cyber incidents, data breaches, recalls and green credits; and the fairness and openness figures straight from the books.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Entry</button></EsgHead>
    {m && <section className="kp"><div><small>Days Payable</small><b>{nf(m.book.payable_days, 0)}</b></div><div><small>Bought from MSMEs</small><b>{pc(m.book.msme_pct)}</b></div><div><small>Top 10 Suppliers' Share</small><b>{pc(m.book.top10_purchase_pct)}</b></div><div><small>Top 10 Customers' Share</small><b>{pc(m.book.top10_sales_pct)}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Policies (NGRBC Principles)</h2><div className="tw"><table className="rp"><thead><tr><th>Principle</th><th>Policy</th><th>Board</th><th>Value Chain</th><th>Web Link</th><th></th></tr></thead>
      <tbody>{(pol ?? []).map(p => <EsgPolicy key={p.principle} p={p} reload={rp} toast={toast} />)}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Register</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Kind</th><th>Title</th><th className="num">Amount</th><th>Status</th></tr></thead>
        <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF({ ...blank, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ''])) }); }}><td>{ddmmyyyy(r.date)}</td><td>{GKIND[r.kind]}{r.stakeholder ? <small>{HOLDER[r.stakeholder]}</small> : null}</td><td>{r.title}</td><td className="num">{r.amount != null ? nf(r.amount) : ''}</td><td><EsgPill s={r.status} /></td></tr>)
          : <tr><td colSpan={5} className="empty">{rows ? 'Nothing recorded this year.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
        {f && <div className="cd"><h2 data-sn="3">{f.id ? 'Change Entry' : 'New Entry'}</h2><div className="fg">
          <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(GKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Stakeholder</span><select className="in" value={f.stakeholder} onChange={e => setF({ ...f, stakeholder: e.target.value })}><option value="">—</option>{Object.entries(HOLDER).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld wide"><span>Title</span><input className="in" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
          <label className="fld"><span>{f.kind === 'green_credit' ? 'Credits' : 'Amount ₹'}</span><input className="in" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
          <label className="fld"><span>Authority</span><input className="in" value={f.authority} onChange={e => setF({ ...f, authority: e.target.value })} /></label>
          <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="pending">Pending</option><option value="resolved">Resolved</option><option value="appealed">Appealed</option></select></label>
          <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
          <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/gov/' + f.id, f) : send('POST', '/api/esg/gov', f), 'Saved')}>Save</button></div></div>}</div></div>
  </>;
}

// ---------- EVC1 ----------
function EsgPartners({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: d, reload } = useLoad<any>('/api/esg/partners?fy=' + fy); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { const r = await send('PUT', '/api/esg/partners/' + f.id, { fy, side: f.side, answers: f.answers, note: f.note }); toast(`Saved, score ${r.score ?? '—'}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const T = ({ list, side }: { list: any[]; side: string }) => <div className="tw"><table className="rp"><thead><tr><th>Party</th><th className="num">Amount</th><th className="num">Share</th><th className="num">Cumulative</th><th className="num">ESG Score</th></tr></thead>
    <tbody>{list.length ? list.map(p => <tr key={p.id} className="click" onClick={() => { setMsg(''); setF({ ...p, note: p.note ?? '' }); }}><td>{p.name}{p.msme_type ? <small>MSME ({p.msme_type})</small> : null}</td><td className="num">{rs(p.amount)}</td><td className="num">{pc(p.share)}</td><td className="num">{pc(p.cum)}</td><td className="num">{p.score ?? <span className="pill mute">not asked</span>}</td></tr>)
      : <tr><td colSpan={5} className="empty">No {side} with 2% or more of the year's total.</td></tr>}</tbody></table></div>;
  if (!d) return <p className="empty">Loading…</p>;
  return <>
    <EsgHead title="Value Chain Partners" text="Suppliers and customers that each make up 2% or more of purchases or sales, biggest first until 75% is covered (SEBI value chain rule), picked from the books. Ask each supplier the ESG questions and keep the answers and score here.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={() => csv('Value chain ' + fy, [['Side', 'Party', 'Amount', 'Share %', 'Score'], ...[...d.suppliers, ...d.customers].map((p: any) => [p.side, p.name, p.amount, p.share, p.score ?? ''])])}>Export</button></EsgHead>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Suppliers</h2><T list={d.suppliers} side="suppliers" /></div><div className="cd"><h2 data-sn="2">Customers</h2><T list={d.customers} side="customers" /></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.name}</h2><div className="tw"><table className="rp"><tbody>{d.questions.map((q: any, i: number) => <tr key={q.id}><td>{q.text}</td><td>
        <select className="in" aria-label={q.text} autoFocus={i === 0} value={f.answers[q.id] ?? ''} onChange={e => setF({ ...f, answers: { ...f.answers, [q.id]: e.target.value } })}><option value="">—</option><option value="yes">Yes</option><option value="partly">Partly</option><option value="no">No</option></select></td></tr>)}</tbody></table></div>
        <div className="fg"><label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- EBR1 ----------
function EsgAnswer({ q, fy, locked, toast, done }: { q: any; fy: string; locked: boolean; toast: (t: string) => void; done: () => void }) {
  const [v, setV] = useState(q.typed ?? ''); const [msg, setMsg] = useState(''); useEffect(() => setV(q.typed ?? ''), [q.typed]);
  const save = async () => { if (v === (q.typed ?? '')) return; setMsg(''); try { await send('PUT', '/api/esg/answers', { fy, qid: 'brsr.' + q.id, value: v }); toast('Answer saved'); done(); } catch (e: any) { setMsg(e.message); } };
  const label = q.type === 'auto' ? 'Add a note (optional)' : 'Answer';
  return <div className="brsr-q"><p><b>{q.sec === 'C' ? `P${q.principle} ${q.lead ? 'Leadership' : 'Essential'} ${q.no}` : `${q.sec}-${q.no}`}.</b> {q.text}{q.core ? <span className="pill ok">Core {q.core}</span> : null}{!q.done ? <span className="pill warn">To answer</span> : null}</p>
    {q.auto != null && (Array.isArray(q.auto) ? <EsgGrid rows={q.auto} /> : <p className="note">{q.auto}</p>)}
    {q.type === 'yesno' ? <select className="in" aria-label={label} disabled={locked} value={v} onChange={e => setV(e.target.value)} onBlur={save}><option value="">—</option><option>Yes</option><option>No</option></select>
      : <textarea className="in" aria-label={label} rows={q.type === 'number' ? 1 : 2} disabled={locked} placeholder={label} value={v} onChange={e => setV(e.target.value)} onBlur={save} />}
    {msg ? <ul className="errs"><li>{msg}</li></ul> : null}</div>;
}
function EsgBrsr({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: d, reload } = useLoad<any>('/api/esg/brsr?fy=' + fy); const [sec, setSec] = useState('A'); const [only, setOnly] = useState(false);
  if (!d) return <p className="empty">Loading…</p>;
  const secs: [string, string][] = [['A', 'Section A: General'], ['B', 'Section B: Management'], ...Array.from({ length: 9 }, (_, i) => [`P${i + 1}`, `Principle ${i + 1}`] as [string, string])];
  const list = d.questions.filter((q: any) => (sec.startsWith('P') ? q.sec === 'C' && q.principle === +sec.slice(1) : q.sec === sec) && (!only || !q.done));
  const cell = (a: any) => Array.isArray(a) ? a.slice(1).map((r: any[]) => r.map(x => x ?? '').join(': ')).join(' | ') : a ?? '';
  const exp = () => csv('BRSR ' + fy, [['Section', 'Principle', 'No.', 'Question', 'From Numera', 'Typed answer'], ...d.questions.map((q: any) => [q.sec, q.principle ?? '', q.no, q.text, cell(q.auto), q.typed])]);
  return <>
    <EsgHead title="BRSR Report" text={`Business Responsibility and Sustainability Report for FY ${fy} in the SEBI format. Numbers come from Numera; type the rest. Answers save when you leave the box.${d.locked ? ' This year is locked.' : ''}`}>
      <EsgFySel fy={fy} set={setFy} /><label className="chkl"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /><span>Only unanswered</span></label><button className="btn" onClick={exp}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></EsgHead>
    <section className="kp"><div><small>Answered</small><b>{d.done} of {d.total}</b></div><div><small>To Answer</small><b className={d.total - d.done ? 'neg-t' : ''}>{d.total - d.done}</b></div><div><small>Year</small><b>FY {fy}</b></div><div><small>Compared With</small><b>FY {d.prev}</b></div></section>
    <div className="cd no-print"><div className="tabs">{secs.map(([k, n], i) => <button key={k} data-sn={'T' + (i + 1)} className={k === sec ? 'on' : ''} onClick={() => setSec(k)}>{n}</button>)}</div></div>
    <div className="cd"><h2 data-sn="1">{secs.find(s => s[0] === sec)?.[1]}</h2>{list.length ? list.map((q: any) => <EsgAnswer key={q.id} q={q} fy={fy} locked={d.locked} toast={toast} done={reload} />) : <p className="empty">Every question here is answered.</p>}</div>
  </>;
}

// ---------- EBC1 ----------
function EsgCore(_: Ctx) {
  const [fy, setFy] = useFy(); const { data: d } = useLoad<any>('/api/esg/brsr-core?fy=' + fy);
  if (!d) return <p className="empty">Loading…</p>;
  const exp = () => csv('BRSR Core ' + fy, [['Attribute', 'KPI', 'FY ' + fy, 'FY ' + d.prev, 'Source'], ...d.attributes.flatMap((a: any) => a.rows.map((r: any) => [`${a.no} ${a.name}`, r.kpi, r.now ?? '', r.before ?? '', r.from]))]);
  return <>
    <EsgHead title="BRSR Core" text={`The nine BRSR Core attributes for reasonable assurance, FY ${fy} against FY ${d.prev}. Each number shows where it comes from, so the assurance provider can trace it.`}><EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={exp}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></EsgHead>
    {(d.drafts > 0 || d.months < 12 || !d.settings.ppp_rate || !d.settings.output) && <ul className="errs">{d.drafts > 0 && <li>{d.drafts} activity entries are not approved.</li>}{d.months < 12 && <li>Activity data covers {d.months} of 12 months.</li>}
      {!d.settings.ppp_rate && <li>No PPP rate in ESG Settings: PPP-adjusted intensities are blank.</li>}{!d.settings.output && <li>No output for the year in ESG Settings: intensity per output is blank.</li>}</ul>}
    <div className="cd"><h2 data-sn="1">Attributes</h2><div className="tw"><table className="rp"><thead><tr><th>Attribute</th><th>KPI</th><th className="num">FY {fy}</th><th className="num">FY {d.prev}</th><th>Source</th></tr></thead>
      <tbody>{d.attributes.flatMap((a: any) => a.rows.map((r: any, i: number) => <tr key={a.no + '-' + i}><td>{i === 0 ? <b>{a.no}. {a.name}</b> : ''}</td><td>{r.kpi}</td><td className="num">{typeof r.now === 'number' ? nf(r.now, 4) : r.now ?? '—'}</td><td className="num">{typeof r.before === 'number' ? nf(r.before, 4) : r.before ?? '—'}</td><td><small>{r.from}</small></td></tr>))}</tbody></table></div>
      <p className="note">Revenue used: {rs(d.revenue)}{d.revenue_typed ? ' (typed in ESG Settings)' : ' (from the books)'}.</p></div>
  </>;
}

// ---------- ESC1 ----------
const EsgPillar = ({ d, p, set }: { d: any; p: string; set: (id: string, v: string) => void }) => <div className="tw"><table className="rp"><thead><tr><th>Question</th><th>From Data</th><th>Your Answer</th></tr></thead>
  <tbody>{d.questions.filter((q: any) => q.pillar === p).map((q: any) => <tr key={q.id}><td>{q.text}<small>{q.tip}</small></td><td>{q.auto ? <EsgPill s={q.auto} /> : <span className="pill mute">ask</span>}</td>
    <td><select className="in" aria-label={q.text} value={q.typed} onChange={e => set(q.id, e.target.value)}><option value="">{q.auto ? 'Use data' : '—'}</option><option value="yes">Yes</option><option value="partly">Partly</option><option value="no">No</option></select></td></tr>)}</tbody></table></div>;
function EsgScorecard({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: d, reload } = useLoad<any>('/api/esg/scorecard?fy=' + fy); const [msg, setMsg] = useState('');
  const set = async (id: string, value: string) => { setMsg(''); try { await send('PUT', '/api/esg/answers', { fy, qid: 'msme.' + id, value }); toast('Saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  if (!d) return <p className="empty">Loading…</p>;
  return <>
    <EsgHead title="MSME ESG Scorecard" text="The questions banks, large buyers and rating agencies ask a small company, scored Environment 40, Social 30, Governance 30. Numera fills what its data can show; you answer the rest. A typed answer wins over the automatic one.">
      <EsgFySel fy={fy} set={setFy} /><button className="btn" onClick={() => csv('ESG scorecard ' + fy, [['Pillar', 'Question', 'Answer', 'From data'], ...d.questions.map((q: any) => [q.pillar, q.text, q.answer, q.auto ?? ''])])}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></EsgHead>
    <section className="kp"><div><small>Overall</small><b>{d.overall} / 100 · {d.grade}</b></div><div><small>Environment</small><b>{d.pillars.E}</b></div><div><small>Social</small><b>{d.pillars.S}</b></div><div><small>Governance</small><b>{d.pillars.G}</b></div></section>
    <p className="note">FY {d.prev.fy}: {d.prev.overall} ({d.prev.grade}).</p><EsgErr msg={msg} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Environment</h2><EsgPillar d={d} p="E" set={set} /></div><div className="cd"><h2 data-sn="2">Social</h2><EsgPillar d={d} p="S" set={set} /></div><div className="cd"><h2 data-sn="3">Governance</h2><EsgPillar d={d} p="G" set={set} /></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="4">What to Do Next</h2>{d.gaps.length ? <ol className="note">{d.gaps.map((g: any) => <li key={g.id}><b>{g.text}</b> (+{g.gain}){g.tip ? `: ${g.tip}` : ''}</li>)}</ol> : <p className="note">Full marks.</p>}</div></div></div>
  </>;
}

// ---------- ETG1 ----------
function EsgTargets({ toast }: Ctx) {
  const [fy, setFy] = useFy(); const { data: d, reload } = useLoad<any>('/api/esg/targets?fy=' + fy); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, t: string) => { setMsg(''); try { await fn(); toast(t); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const ys = fyList(); const blank = { metric: 'scope12', base_fy: ys[1], target_fy: `${+ys[0].slice(0, 4) + 3}-${String((+ys[0].slice(0, 4) + 4) % 100).padStart(2, '0')}`, target_value: '', note: '' };
  if (!d) return <p className="empty">Loading…</p>;
  const less = (k: string) => ['scope1', 'scope2', 'scope12', 'scope3', 'energy', 'water', 'waste', 'ltifr'].includes(k);
  return <>
    <EsgHead title="Targets" text={`Each target against its base year; progress is measured with FY ${fy}. For emissions, energy, water, waste and LTIFR the target is a % cut; for shares and training it is the level to reach.`}><EsgFySel fy={fy} set={setFy} /><button className="btn p" onClick={() => { setMsg(''); setF(blank); }}>New Target</button></EsgHead>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Targets</h2><div className="tw"><table className="rp"><thead><tr><th>Measure</th><th>Base → Target Year</th><th className="num">Base</th><th className="num">Goal</th><th className="num">Now</th><th className="num">Done</th><th>Status</th></tr></thead>
      <tbody>{d.targets.length ? d.targets.map((t: any) => <tr key={t.id} className="click" onClick={() => { setMsg(''); setF({ ...t, note: t.note ?? '' }); }}><td>{t.name}<small>{t.less ? `cut ${t.target_value}%` : `reach ${t.target_value}`} {t.unit}</small></td><td>{t.base_fy} → {t.target_fy}</td>
        <td className="num">{nf(t.base, 3)}</td><td className="num">{nf(t.goal, 3)}</td><td className="num">{nf(t.now, 3)}</td><td className="num">{t.done_pct == null ? '—' : `${nf(t.done_pct, 0)}%`}</td><td><EsgPill s={t.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">No targets yet. A first one: cut Scope 1 + 2 by 10% in three years.</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? 'Change Target' : 'New Target'}</h2><div className="fg">
        <label className="fld wide"><span>Measure</span><select className="in" autoFocus value={f.metric} onChange={e => setF({ ...f, metric: e.target.value })}>{Object.entries(d.metrics).map(([k, x]: any) => <option key={k} value={k}>{x.name} ({x.unit})</option>)}</select></label>
        <label className="fld"><span>Base Year</span><input className="in" value={f.base_fy} placeholder="2025-26" onChange={e => setF({ ...f, base_fy: e.target.value })} /></label>
        <label className="fld"><span>Target Year</span><input className="in" value={f.target_fy} placeholder="2029-30" onChange={e => setF({ ...f, target_fy: e.target.value })} /></label>
        <label className="fld"><span>{less(f.metric) ? '% to Cut' : 'Level to Reach'}</span><input className="in" value={f.target_value} onChange={e => setF({ ...f, target_value: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <EsgErr msg={msg} /><div className="foot">{f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/esg/targets/' + f.id), 'Target deleted')}>Delete</button>}<span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/targets/' + f.id, f) : send('POST', '/api/esg/targets', f), 'Target saved')}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- ESS1 ----------
function EsgSettings({ toast }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/esg/settings'); const { data: sites, reload: rs2 } = useLoad<any[]>('/api/esg/sites'); const { data: brs } = useLoad<any[]>('/api/branches');
  const [fy, setFy] = useFy(); const [s, setS] = useState<any>(null); const [site, setSite] = useState<any>(null); const [msg, setMsg] = useState(''); const [msg2, setMsg2] = useState('');
  useEffect(() => { if (d) setS({ ...d.settings, worker_departments: (d.settings.worker_departments ?? []).join(', ') }); }, [d]);
  if (!d || !s) return <p className="empty">Loading…</p>;
  const yv = (k: string) => s[k]?.[fy] ?? ''; const setY = (k: string, v: string) => setS({ ...s, [k]: { ...(s[k] ?? {}), [fy]: v } });
  const save = async () => { setMsg(''); try { await send('PUT', '/api/esg/settings', s); toast('Settings saved'); reload(); } catch (e: any) { setMsg(e.message); } };
  const saveSite = async () => { setMsg2(''); try { await (site.id ? send('PUT', '/api/esg/sites/' + site.id, site) : send('POST', '/api/esg/sites', site)); toast('Site saved'); setSite(null); rs2(); } catch (e: any) { setMsg2(e.message); } };
  const lock = async (unlock: boolean) => { setMsg(''); try { await send('POST', '/api/esg/lock', { fy, unlock, approve_all: true }); toast(unlock ? `FY ${fy} unlocked` : `FY ${fy} approved and locked`); reload(); } catch (e: any) { setMsg(e.message); } };
  const locked = d.locked.includes(fy); const F = (k: string, l: string, w = false) => <label className={'fld' + (w ? ' wide' : '')}><span>{l}</span><input className="in" value={s[k] ?? ''} onChange={e => setS({ ...s, [k]: e.target.value })} /></label>;
  return <>
    <EsgHead title="ESG Settings and Sites" text="Figures the reports need that are not in the books, the facts for BRSR Section A, the sites (plants, offices) you report on, and approving and locking a year once it is final."><EsgFySel fy={fy} set={setFy} />
      {locked ? <button className="btn" onClick={() => lock(true)}>Unlock FY {fy}</button> : <button className="btn" onClick={() => lock(false)}>Approve and Lock FY {fy}</button>}</EsgHead>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Settings</h2><div className="fg">
      <label className="fld"><span>PPP Rate (₹ per Intl $)</span><input className="in" autoFocus value={s.ppp_rate ?? ''} placeholder="IMF rate, like 20.4" onChange={e => setS({ ...s, ppp_rate: e.target.value })} /></label>{F('ppp_year', 'PPP Rate Year')}
      {F('output_unit', 'Output Unit (Tonne, Piece, FTE)')}<label className="fld"><span>Output in FY {fy}</span><input className="in" value={yv('output')} onChange={e => setY('output', e.target.value)} /></label>
      <label className="fld"><span>Revenue FY {fy} (Blank = Books)</span><input className="in" value={yv('revenue')} onChange={e => setY('revenue', e.target.value)} /></label>
      <label className="fld"><span>Person-hours FY {fy} (Blank = Estimate)</span><input className="in" value={yv('hours')} onChange={e => setY('hours', e.target.value)} /></label>
      {F('commute_km', 'Commute, km One Way')}{F('working_days', 'Working Days a Year')}{F('worker_departments', 'Departments Counted as Workers', true)}
      {F('website', 'Website')}{F('contact', 'BRSR Contact (Name, E-mail, Phone)', true)}<label className="chkl"><input type="checkbox" checked={!!s.listed} onChange={e => setS({ ...s, listed: e.target.checked })} /><span>Listed company</span></label>{F('exchanges', 'Stock Exchanges')}
      {F('paid_up', 'Paid-up Capital ₹')}<label className="fld"><span>Reporting Boundary</span><select className="in" value={s.boundary ?? 'standalone'} onChange={e => setS({ ...s, boundary: e.target.value })}><option value="standalone">Standalone</option><option value="consolidated">Consolidated</option></select></label>
      {F('assurance_by', 'Assessment / Assurance Provider')}{F('assurance_type', 'Type (Reasonable, Limited)')}{F('nic', 'Products and NIC Codes (% of Turnover)', true)}</div>
      <p className="note">CIN, name, address, e-mail and phone come from the company profile ({d.company?.cin || 'no CIN yet'}).{locked ? ` FY ${fy} is locked: its entries cannot change.` : ''}</p>
      <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn p" onClick={save}>Save</button></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Sites</h2><div className="tw"><table className="rp"><thead><tr><th>Site</th><th>Kind</th><th>Branch</th><th>State</th></tr></thead>
        <tbody>{sites?.length ? sites.map(x => <tr key={x.id} className="click" onClick={() => { setMsg2(''); setSite({ ...x, branch_id: x.branch_id ?? '', state_code: x.state_code ?? '', address: x.address ?? '' }); }}><td>{x.name}{!x.active ? <small>not in use</small> : null}</td><td>{x.kind}</td><td>{x.branch ?? ''}</td><td>{x.state_code ?? ''}</td></tr>)
          : <tr><td colSpan={4} className="empty">No sites yet: make them from the branches, or add one.</td></tr>}</tbody></table></div>
        <div className="foot"><button className="btn" onClick={async () => { const r = await send('POST', '/api/esg/sites/from-branches', {}); toast(`${r.added} sites made from branches`); rs2(); }}>Make from Branches</button><span className="r"></span><button className="btn" onClick={() => { setMsg2(''); setSite({ name: '', kind: 'plant', branch_id: '', state_code: '', address: '', active: true }); }}>New Site</button></div></div>
        {site && <div className="cd"><h2 data-sn="3">{site.id ? site.name : 'New Site'}</h2><div className="fg">
          <label className="fld"><span>Name</span><input className="in" autoFocus value={site.name} onChange={e => setSite({ ...site, name: e.target.value })} /></label>
          <label className="fld"><span>Kind</span><select className="in" value={site.kind} onChange={e => setSite({ ...site, kind: e.target.value })}>{['plant', 'office', 'warehouse', 'store', 'other'].map(k => <option key={k} value={k}>{k}</option>)}</select></label>
          <label className="fld"><span>Branch</span><select className="in" value={site.branch_id} onChange={e => setSite({ ...site, branch_id: e.target.value })}><option value="">—</option>{(brs ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="fld"><span>State Code</span><input className="in" value={site.state_code} onChange={e => setSite({ ...site, state_code: e.target.value })} /></label>
          <label className="fld wide"><span>Address</span><input className="in" value={site.address} onChange={e => setSite({ ...site, address: e.target.value })} /></label>
          <label className="chkl"><input type="checkbox" checked={site.active} onChange={e => setSite({ ...site, active: e.target.checked })} /><span>In use</span></label></div>
          <EsgErr msg={msg2} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setSite(null)}>Close</button><button className="btn p" onClick={saveSite}>Save</button></div></div>}</div></div>
  </>;
}

// ---------- EFL1 ----------
function EsgFactors({ toast }: Ctx) {
  const { data: fs, reload } = useLoad<any[]>('/api/esg/factors'); const { data: mp, reload: rm } = useLoad<any>('/api/esg/maps');
  const [f, setF] = useState<any>(null); const [im, setIm] = useState<any>(null); const [sm, setSm] = useState<any>(null); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, t: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(t(r)); setF(null); setIm(null); setSm(null); reload(); rm(); } catch (e: any) { setMsg(e.message); } };
  const open = (x: any) => { setMsg(''); setF(null); setIm(null); setSm(null); x(); };
  return <>
    <EsgHead title="Factors and Maps" text="Factors turn quantities into kg CO2e and GJ. They start with Indian defaults (CEA grid factor, IPCC fuel factors, AR5 refrigerant GWPs); change them when a newer source comes out. Map bought fuel and power items so purchase bills fill activity data, and map expense ledgers to Scope 3 categories.">
      <button className="btn" onClick={() => fs && csv('Emission factors', [['Code', 'Name', 'Kind', 'Scope', 'Unit', 'kg CO2e per unit', 'GJ per unit', 'Renewable', 'Source', 'Year'], ...fs.map(x => [x.code, x.name, CAT[x.category], x.scope, x.unit, x.kg_per_unit, x.gj_per_unit ?? '', x.renewable ? 'yes' : '', x.source ?? '', x.year ?? ''])])}>Export</button>
      <button className="btn" onClick={() => run(() => send('POST', '/api/esg/maps/suggest', {}), r => `${r.added} ledgers mapped`)}>Suggest Ledger Maps</button>
      <button className="btn p" onClick={() => open(() => setF({ code: '', name: '', category: 'fuel', scope: 1, unit: '', kg_per_unit: '', gj_per_unit: '', renewable: false, source: '', year: '', active: true }))}>New Factor</button></EsgHead>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Factors</h2><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Name</th><th>Scope</th><th className="num">kg CO2e per Unit</th><th className="num">GJ per Unit</th><th className="num">Used</th></tr></thead>
      <tbody>{(fs ?? []).map(x => <tr key={x.id} className="click" onClick={() => open(() => setF({ ...x, gj_per_unit: x.gj_per_unit ?? '', source: x.source ?? '', year: x.year ?? '' }))}><td className="mono">{x.code}</td><td>{x.name}<small>{CAT[x.category]} · {x.source}{x.year ? ` (${x.year})` : ''}</small></td><td>{x.scope}</td><td className="num">{x.kg_per_unit} / {x.unit}</td><td className="num">{x.gj_per_unit ?? ''}</td><td className="num">{x.used || ''}</td></tr>)}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Fuel and Power Items</h2><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>Factor</th><th className="num">Per Item Unit</th></tr></thead>
        <tbody>{mp?.items.length ? mp.items.map((x: any) => <tr key={x.item_id} className="click" onClick={() => open(() => setIm({ ...x }))}><td>{x.item}</td><td>{x.factor}</td><td className="num">{x.per_unit} {x.unit} per {x.uqc ?? 'unit'}</td></tr>) : <tr><td colSpan={3} className="empty">No items mapped. Map diesel, LPG, coal or power items you buy.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => open(() => setIm({ item_id: '', factor_id: '', per_unit: '1' }))}>Map an Item</button></div></div>
      <div className="cd"><h2 data-sn="3">Scope 3 Ledger Maps</h2><div className="tw"><table className="rp"><thead><tr><th>Ledger</th><th>Category</th><th>Factor</th></tr></thead>
        <tbody>{mp?.spend.length ? mp.spend.map((x: any) => <tr key={x.ledger_id} className="click" onClick={() => open(() => setSm({ ...x, factor_id: x.factor_id ?? '' }))}><td>{x.ledger}<small>{x.group_name}</small></td><td>{S3[x.category]}</td><td>{x.factor ?? ''}</td></tr>) : <tr><td colSpan={3} className="empty">No ledgers mapped. Press Suggest Ledger Maps.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => open(() => setSm({ ledger_id: '', category: 'c1', factor_id: '' }))}>Map a Ledger</button></div></div></div>
      {(f || im || sm) && <div className="col view">
        {f && <div className="cd"><h2 data-sn="4">{f.id ? f.code : 'New Factor'}</h2><div className="fg">
          <label className="fld"><span>Code</span><input className="in mono" autoFocus value={f.code} onChange={e => setF({ ...f, code: e.target.value })} /></label>
          <label className="fld wide"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
          <label className="fld"><span>Kind</span><select className="in" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(CAT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld"><span>Scope</span><select className="in" value={f.scope} onChange={e => setF({ ...f, scope: +e.target.value })}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option></select></label>
          <label className="fld"><span>Unit</span><input className="in" value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })} /></label>
          <label className="fld"><span>kg CO2e per Unit</span><input className="in" value={f.kg_per_unit} onChange={e => setF({ ...f, kg_per_unit: e.target.value })} /></label>
          <label className="fld"><span>GJ per Unit</span><input className="in" value={f.gj_per_unit} onChange={e => setF({ ...f, gj_per_unit: e.target.value })} /></label>
          <label className="fld wide"><span>Source</span><input className="in" value={f.source} onChange={e => setF({ ...f, source: e.target.value })} /></label>
          <label className="fld"><span>Year</span><input className="in" value={f.year} onChange={e => setF({ ...f, year: e.target.value })} /></label>
          <label className="chkl"><input type="checkbox" checked={f.renewable} onChange={e => setF({ ...f, renewable: e.target.checked })} /><span>Renewable</span></label>
          <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /><span>In use</span></label>
          {f.id && <label className="chkl"><input type="checkbox" checked={!!f.recalc} onChange={e => setF({ ...f, recalc: e.target.checked })} /><span>Work out again the entries of open years</span></label>}</div>
          <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => f.id ? send('PUT', '/api/esg/factors/' + f.id, f) : send('POST', '/api/esg/factors', f), r => r?.recalc ? `Saved; ${r.recalc} entries worked out again` : 'Factor saved')}>Save</button></div></div>}
        {im && <div className="cd"><h2 data-sn="5">Fuel or Power Item</h2><div className="fg">
          <label className="fld wide"><span>Item</span><select className="in" autoFocus value={im.item_id} onChange={e => setIm({ ...im, item_id: e.target.value })}><option value="">Choose…</option>{(mp?.item_list ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld wide"><span>Factor (Blank = Remove)</span><select className="in" value={im.factor_id} onChange={e => setIm({ ...im, factor_id: e.target.value })}><option value="">—</option>{(fs ?? []).filter(x => x.scope !== 3).map(x => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</select></label>
          <label className="fld"><span>Factor Units in One Item Unit</span><input className="in" value={im.per_unit} onChange={e => setIm({ ...im, per_unit: e.target.value })} /></label></div>
          <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setIm(null)}>Close</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/esg/maps/item', im), () => 'Item map saved')}>Save</button></div></div>}
        {sm && <div className="cd"><h2 data-sn="6">Scope 3 Ledger</h2><div className="fg">
          <label className="fld wide"><span>Ledger</span><select className="in" autoFocus value={sm.ledger_id} onChange={e => setSm({ ...sm, ledger_id: e.target.value })}><option value="">Choose…</option>{(mp?.ledger_list ?? []).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="fld wide"><span>Category (Blank = Remove)</span><select className="in" value={sm.category} onChange={e => setSm({ ...sm, category: e.target.value })}><option value="">—</option>{Object.entries(S3).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {sm.category && sm.category !== 'excluded' && <label className="fld wide"><span>Factor per Rupee</span><select className="in" value={sm.factor_id} onChange={e => setSm({ ...sm, factor_id: e.target.value })}><option value="">Choose…</option>{(fs ?? []).filter(x => x.scope === 3 && x.unit === 'rupee').map(x => <option key={x.id} value={x.id}>{x.name} ({x.kg_per_unit} kg/₹)</option>)}</select></label>}</div>
          <EsgErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setSm(null)}>Close</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/esg/maps/spend', sm), () => 'Ledger map saved')}>Save</button></div></div>}</div>}</div>
  </>;
}

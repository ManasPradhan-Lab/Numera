// LBR-01..10 Labour law compliance (Compliance menu): LBD1 dashboard, LBK1 labour code checks, LBE1 establishments and settings,
// LBP1 employee labour details, LBW1 minimum wages, LBC1 contract labour, LBR1 registers, LBF1 labour returns and dues,
// LBB1 bonus, LBG1 gratuity, LBM1 maternity benefit, LBA1 accidents and inspections. One screen key 'labour'; each code is a tab.
import { Fragment, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TITLES: Record<string, [string, string]> = {
  LBD1: ['Labour Laws', 'Labour Dashboard'], LBK1: ['Labour Laws', 'Labour Code Checks'], LBE1: ['Labour Laws', 'Establishments and Settings'], LBP1: ['Labour Laws', 'Employee Labour Details'],
  LBW1: ['Labour Laws', 'Minimum Wages'], LBC1: ['Labour Laws', 'Contract Labour'], LBR1: ['Labour Registers', 'Registers'], LBF1: ['Labour Registers', 'Labour Returns and Dues'],
  LBB1: ['Labour Registers', 'Bonus'], LBG1: ['Labour Registers', 'Gratuity'], LBM1: ['Labour Registers', 'Maternity Benefit'], LBA1: ['Labour Registers', 'Accidents and Inspections'] };
const SKILL: Record<string, string> = { unskilled: 'Unskilled', semi_skilled: 'Semi-skilled', skilled: 'Skilled', highly_skilled: 'Highly skilled' };
const CAT: Record<string, string> = { worker: 'Worker', employee: 'Employee (clerical)', supervisor: 'Supervisor', manager: 'Manager' };
const EKIND: Record<string, string> = { factory: 'Factory', shop: 'Shop', office: 'Office', warehouse: 'Warehouse', site: 'Site', other: 'Other' };
const MKIND: Record<string, string> = { delivery: 'Delivery', adoption: 'Adoption (child under 3 months)', commissioning: 'Commissioning mother', miscarriage: 'Miscarriage', tubectomy: 'Tubectomy' };
const AKIND: Record<string, string> = { injury: 'Injury', fatal: 'Fatal', dangerous_occurrence: 'Dangerous occurrence', occupational_disease: 'Occupational disease' };
const IKIND: Record<string, string> = { inspection: 'Inspection visit', notice: 'Notice', show_cause: 'Show cause notice', claim: 'Claim by worker', prosecution: 'Prosecution' };
const PILL: Record<string, [string, string]> = { done: ['Done', 'ok'], overdue: ['Overdue', 'bad'], due_soon: ['Due Soon', 'warn'], upcoming: ['Upcoming', 'mute'], ok: ['OK', 'ok'], below: ['Below Minimum', 'bad'], no_rate: ['No Rate', 'warn'], no_slip: ['No Payslip', 'mute'],
  high: ['High', 'bad'], medium: ['Medium', 'warn'], low: ['Low', 'mute'], draft: ['Draft', 'warn'], approved: ['Approved', 'ok'], paid: ['Paid', 'ok'], preview: ['Not Saved', 'mute'], open: ['Open', 'warn'], replied: ['Replied', 'ok'], closed: ['Closed', 'ok'], cancelled: ['Cancelled', 'mute'] };

const today = () => new Date().toLocaleDateString('en-CA');
const fyOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };
const fyList = () => { const s = +fyOf(today()).slice(0, 4); return [0, 1, 2, 3].map(k => `${s - k}-${String((s - k + 1) % 100).padStart(2, '0')}`); };
const monthList = () => { const out: string[] = []; const d = new Date(today().slice(0, 7) + '-01T00:00:00Z'); for (let i = 0; i < 18; i++) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() - 1); } return out; };
const mon = (m: string) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const rs = (n: number | null | undefined) => n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN');
const LabErr = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const LabPill = ({ s }: { s: string }) => { const [n, k] = PILL[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const LabHead = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar no-print">{children}</div></div>;
const MonthSel = ({ m, set }: { m: string; set: (v: string) => void }) => <select className="in" aria-label="Month" value={m} onChange={e => set(e.target.value)}>{monthList().map(x => <option key={x} value={x}>{mon(x)}</option>)}</select>;
const FySel = ({ fy, set }: { fy: string; set: (v: string) => void }) => <select className="in" aria-label="Year" value={fy} onChange={e => set(e.target.value)}>{fyList().map(y => <option key={y} value={y}>FY {y}</option>)}</select>;
function useStates() { return (useLoad<any>('/api/reference').data?.states || []).filter((s: any) => !['96', '97', '99'].includes(s.code)); }
/** Field helpers: text, date, number, select and checkbox bound to one form object. */
function useForm<T extends Record<string, any>>(init: T | null) {
  const [f, setF] = useState<T | null>(init);
  const txt = (k: string, label: string, o: { wide?: boolean; type?: string; auto?: boolean } = {}) => <label className={'fld' + (o.wide ? ' wide' : '')}><span>{label}</span><input className="in" type={o.type ?? 'text'} autoFocus={o.auto} value={f?.[k] ?? ''} onChange={e => setF({ ...f!, [k]: e.target.value })} /></label>;
  const sel = (k: string, label: string, opts: Record<string, string> | any[][], o: { blank?: string; auto?: boolean; wide?: boolean } = {}) => <label className={'fld' + (o.wide ? ' wide' : '')}><span>{label}</span><select className="in" autoFocus={o.auto} value={f?.[k] ?? ''} onChange={e => setF({ ...f!, [k]: e.target.value })}>
    {o.blank != null && <option value="">{o.blank}</option>}{(Array.isArray(opts) ? opts : Object.entries(opts)).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
  const chk = (k: string, label: string) => <label className="chkl"><input type="checkbox" checked={!!f?.[k]} onChange={e => setF({ ...f!, [k]: e.target.checked })} /><span>{label}</span></label>;
  return { f, setF, txt, sel, chk };
}
function useRun(toast: (t: string) => void, after: () => void) {
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); after(); return r; } catch (e: any) { setMsg(e.message); } };
  return { msg, setMsg, run };
}
const Table = ({ cols, rows, empty, onRow }: { cols: string[]; rows: any[][] | null | undefined; empty: string; onRow?: (i: number) => void }) => <div className="tw"><table className="rp"><thead><tr>{cols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
  <tbody>{rows?.length ? rows.map((r, i) => <tr key={i} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(i) : undefined}>{r.map((x, j) => <td key={j} className={typeof x === 'number' ? 'num' : ''}>{typeof x === 'number' ? x.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : x}</td>)}</tr>) : <tr><td colSpan={cols.length} className="empty">{rows ? empty : 'Loading…'}</td></tr>}</tbody></table></div>;

export function LabourScreens(c: Ctx) {
  const t = c.tab && TITLES[c.tab] ? c.tab : 'LBD1';
  return <div><div className="path no-print">Compliance › {TITLES[t][0]} › <b>{TITLES[t][1]}</b></div>
    {t === 'LBD1' && <LabDashboard {...c} />}{t === 'LBK1' && <LabChecks {...c} />}{t === 'LBE1' && <LabEstablishments {...c} />}{t === 'LBP1' && <LabPeople {...c} />}
    {t === 'LBW1' && <LabMinWages {...c} />}{t === 'LBC1' && <LabContract {...c} />}{t === 'LBR1' && <LabRegisters {...c} />}{t === 'LBF1' && <LabDues {...c} />}
    {t === 'LBB1' && <LabBonus {...c} />}{t === 'LBG1' && <LabGratuity {...c} />}{t === 'LBM1' && <LabMaternity {...c} />}{t === 'LBA1' && <LabAccidents {...c} />}</div>;
}

// ---------- LBD1 ----------
function LabDashboard({ go }: Ctx) {
  const { data: d } = useLoad<any>('/api/labour/dashboard'); if (!d) return <p className="empty">Loading…</p>;
  const tiles: [string, any, string, string?][] = [['Compliance Score', `${d.score} / 100`, 'LBK1', d.score < 70 ? 'neg-t' : ''], ['Open Issues', d.issues, 'LBK1', d.issues ? 'neg-t' : ''], ['Overdue', d.overdue.length, 'LBF1', d.overdue.length ? 'neg-t' : ''],
    ['Due in 30 Days', d.soon.length, 'LBF1'], ['People', `${d.people}${d.women ? ` · ${d.women} women` : ''}`, 'LBP1'], ['Contract Workers', `${d.contract} · ${d.contractors} contractors`, 'LBC1'], ['Establishments', d.ests, 'LBE1'],
    ['Maternity Cases Open', d.maternity, 'LBM1'], ['Accidents (12 Months)', d.accidents, 'LBA1', d.accidents ? 'neg-t' : ''], ['Notices Open', d.inspections, 'LBA1', d.inspections ? 'neg-t' : '']];
  return <>
    <LabHead title="Labour Dashboard" text="Labour code compliance across your establishments, worked out from HR, attendance, payroll and exits. Click a tile to open its screen." />
    <section className="kp">{tiles.map(([l, v, code, cls]) => <div key={l} className="click" tabIndex={0} role="button" onClick={() => go(code)} onKeyDown={e => e.key === 'Enter' && go(code)}><small>{l}</small><b className={cls}>{v}</b></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Issues to Fix</h2><Table cols={['Area', 'Issue', 'Count', 'Level']} empty="No issues found." rows={d.findings.map((f: any) => [f.area, f.text, f.count, <LabPill s={f.severity} />])} onRow={i => go(d.findings[i].go)} /></div>
      <div className="cd"><h2 data-sn="2">Overdue and Due Soon</h2><Table cols={['Due', 'What', 'Detail', 'Status']} empty="Nothing due." rows={[...d.overdue, ...d.soon].slice(0, 15).map((x: any) => [ddmmyyyy(x.date), x.title, x.detail, <LabPill s={x.status} />])} /></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Laws and Duties That Apply</h2><Table cols={['Duty']} empty="Add employees to see what applies." rows={d.duties.map((x: any) => [<>{x.text}<small>{x.law} · {x.why}</small></>])} /></div></div></div>
  </>;
}

// ---------- LBK1 ----------
function LabChecks({ go }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/labour/checks'); const [open, setOpen] = useState<string | null>(null);
  if (!d) return <p className="empty">Loading…</p>;
  const exp = () => csv('Labour code checks', [['Area', 'Check', 'Level', 'Count', 'Details'], ...d.findings.flatMap((f: any) => f.items.length ? f.items.map((x: string) => [f.area, f.text, f.severity, f.count, x]) : [[f.area, f.text, f.severity, 0, 'OK']])]);
  return <>
    <LabHead title="Labour Code Checks" text={`Checks under the Code on Wages, Social Security Code, IR Code and OSH Code. Score ${d.score} / 100: ${d.passed} of ${d.total} checks pass.${d.last_payroll ? ` Pay checks use the payroll of ${mon(d.last_payroll)}.` : ' Post a payroll to check pay.'}`}>
      <button className="btn" onClick={reload}>Check Again</button><button className="btn" onClick={exp}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></LabHead>
    <div className="cd"><h2 data-sn="1">Checks</h2><div className="tw"><table className="rp"><thead><tr><th>Area</th><th>Check</th><th>Level</th><th className="num">Found</th><th>Fix In</th></tr></thead>
      <tbody>{d.findings.map((f: any) => <Fragment key={f.key}>
        <tr className="click" onClick={() => setOpen(open === f.key ? null : f.key)}><td>{f.area}</td><td>{f.text}</td><td>{f.count ? <LabPill s={f.severity} /> : <LabPill s="ok" />}</td><td className="num">{f.count}</td>
          <td><button className="btn" onClick={e => { e.stopPropagation(); go(f.go); }}>{f.go}</button></td></tr>
        {open === f.key && f.items.length > 0 && <tr><td></td><td colSpan={4}><ul className="note">{f.items.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></td></tr>}</Fragment>)}</tbody></table></div></div>
  </>;
}

// ---------- LBE1 ----------
const blankE = { name: '', kind: 'office', state_code: '', zone: 'A', branch_id: '', address: '', se_reg_no: '', se_valid_to: '', osh_reg_no: '', factory_licence: '', factory_valid_to: '', lin: '', industrial: false, active: true };
function LabEstablishments({ toast }: Ctx) {
  const { data: es, reload } = useLoad<any[]>('/api/labour/establishments'); const { data: ap, reload: ra } = useLoad<any>('/api/labour/applicability'); const { data: st, reload: rst } = useLoad<any>('/api/labour/settings');
  const { data: brs } = useLoad<any[]>('/api/branches'); const states = useStates(); const F = useForm<any>(null); const G = useForm<any>(null);
  const { msg, run } = useRun(toast, () => { reload(); ra(); rst(); });
  const s = G.f ?? st?.settings;
  return <>
    <LabHead title="Establishments and Settings" text="Each place of work with its state, minimum wage zone and registrations (Shops and Establishments, OSH Code registration, factory licence, LIN). The laws that apply are worked out from headcount, including contract workers.">
      <button className="btn" onClick={() => run(() => send('POST', '/api/labour/establishments/from-branches', {}), r => r.added ? `${r.added} establishments added from branches` : 'Every branch already has an establishment')}>From Branches</button>
      <button className="btn p" onClick={() => F.setF({ ...blankE })}>New Establishment</button></LabHead>
    {!F.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Establishments</h2>
      <Table cols={['Name', 'Kind', 'State', 'Zone', 'S&E Reg', 'OSH Reg', 'Factory Licence', 'People']} empty="No establishments yet. Add one or bring in your branches." onRow={i => F.setF({ ...blankE, ...es![i], branch_id: es![i].branch_id ?? '' })}
        rows={es?.map(e => [<>{e.name}{!e.active && <small>inactive</small>}</>, EKIND[e.kind], e.state ?? e.state_code, e.zone, <>{e.se_reg_no ?? '—'}{e.se_valid_to && <small>to {ddmmyyyy(e.se_valid_to)}</small>}</>, e.osh_reg_no ?? '—', <>{e.factory_licence ?? '—'}{e.factory_valid_to && <small>to {ddmmyyyy(e.factory_valid_to)}</small>}</>, e.people])} /></div>
      {ap && <div className="cd"><h2 data-sn="2">What Applies (Company)</h2><p className="note">{ap.company.employees} employees ({ap.company.workers} workers, {ap.company.women} women) and {ap.company.contract} contract workers today.</p>
        <Table cols={['Applies', 'Duty', 'Why']} empty="" rows={ap.company.duties.map((d: any) => [d.applies ? <span className="pill ok">Yes</span> : <span className="pill mute">No</span>, <>{d.text}<small>{d.law}</small></>, d.why])} /></div>}</div>
      <div className="col view">
        {F.f && <div className="cd"><h2 data-sn="3">{F.f.id ? 'Change Establishment' : 'New Establishment'}</h2><div className="fg">
          {F.txt('name', 'Name', { auto: true })}{F.sel('kind', 'Kind', EKIND)}{F.sel('state_code', 'State', states.map((x: any) => [x.code, x.name]), { blank: 'Choose…' })}{F.txt('zone', 'Minimum Wage Zone')}
          {F.sel('branch_id', 'Branch', (brs ?? []).map(b => [b.id, b.name]), { blank: 'None' })}{F.txt('address', 'Address', { wide: true })}
          {F.txt('se_reg_no', 'S&E Registration No.')}{F.txt('se_valid_to', 'S&E Valid To', { type: 'date' })}{F.txt('osh_reg_no', 'OSH Code Registration No.')}{F.txt('lin', 'LIN')}
          {F.txt('factory_licence', 'Factory Licence No.')}{F.txt('factory_valid_to', 'Factory Licence Valid To', { type: 'date' })}
          {F.chk('industrial', 'Industrial establishment (IR Code)')}{F.chk('active', 'Active')}</div><LabErr msg={msg} />
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => F.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => F.f.id ? send('PUT', '/api/labour/establishments/' + F.f.id, F.f) : send('POST', '/api/labour/establishments', F.f), () => 'Establishment saved').then(r => r && F.setF(null))}>Save</button></div></div>}
        {s && <div className="cd"><h2 data-sn="4">Labour Settings</h2><div className="fg">
          <label className="fld"><span>Bonus % (8.33 to 20)</span><input className="in" value={s.bonus_pct} onChange={e => G.setF({ ...s, bonus_pct: e.target.value })} /></label>
          <label className="fld"><span>Overtime Cap (Hours a Quarter)</span><input className="in" value={s.ot_cap_quarter} onChange={e => G.setF({ ...s, ot_cap_quarter: e.target.value })} /></label>
          <label className="fld"><span>Maternity Medical Bonus ₹</span><input className="in" value={s.medical_bonus} onChange={e => G.setF({ ...s, medical_bonus: e.target.value })} /></label>
          <label className="fld"><span>Creche Allowance ₹ a Month</span><input className="in" value={s.creche_allowance} onChange={e => G.setF({ ...s, creche_allowance: e.target.value })} /></label>
          {[['creche_provided', 'Creche or allowance in place'], ['canteen', 'Canteen in place'], ['grievance_committee', 'Grievance redressal committee formed'], ['works_committee', 'Works committee formed'], ['standing_orders', 'Standing orders certified / adopted'], ['safety_committee', 'Safety committee formed']].map(([k, n]) =>
            <label key={k} className="chkl"><input type="checkbox" checked={!!s[k]} onChange={e => G.setF({ ...s, [k]: e.target.checked })} /><span>{n}</span></label>)}</div>
          {G.f && <><LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => G.setF(null)}>Undo</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/labour/settings', G.f), () => 'Settings saved').then(r => r && G.setF(null))}>Save Settings</button></div></>}</div>}</div></div>
  </>;
}

// ---------- LBP1 ----------
function LabPeople({ toast }: Ctx) {
  const { data: ps, reload } = useLoad<any[]>('/api/labour/people'); const { data: es } = useLoad<any[]>('/api/labour/establishments'); const F = useForm<any>(null); const [q, setQ] = useState('');
  const { msg, run } = useRun(toast, reload); const rows = (ps ?? []).filter(p => !q || (p.name + p.code).toLowerCase().includes(q.toLowerCase()));
  return <>
    <LabHead title="Employee Labour Details" text="What the labour registers need beyond HR: establishment, worker category, skill (for minimum wages), father's or spouse's name, address, appointment letter date, women's night-shift consent, children (for maternity weeks) and gratuity nominee.">
      <input className="in" placeholder="Find employee" aria-label="Find employee" value={q} onChange={e => setQ(e.target.value)} />
      <button className="btn" onClick={() => run(() => send('POST', '/api/labour/people/from-letters', {}), r => `${r.updated} appointment dates taken from HR letters`)}>Dates from HR Letters</button></LabHead>
    {!F.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Employees</h2>
      <Table cols={['Code', 'Name', 'Establishment', 'Category', 'Skill', 'Father / Spouse', 'Appointment Letter', 'Night Consent']} empty="No employees. Add them in HRMS > Employees." onRow={i => F.setF({ ...rows[i], establishment_id: rows[i].establishment_id ?? '' })}
        rows={ps ? rows.map(p => [p.code, p.name, p.establishment ?? <span className="pill warn">none</span>, CAT[p.category], SKILL[p.skill], p.relative ?? '—', p.appointment_on ? ddmmyyyy(p.appointment_on) : <span className="pill warn">missing</span>, p.gender === 'female' ? (p.night_consent ? 'Yes' : 'No') : '']) : null} /></div></div>
      {F.f && <div className="col view"><div className="cd"><h2 data-sn="2">{F.f.name}</h2><div className="fg">
        {F.sel('establishment_id', 'Establishment', (es ?? []).map(e => [e.id, e.name]), { blank: 'None', auto: true })}{F.sel('category', 'Category', CAT)}{F.sel('skill', 'Skill (Minimum Wage)', SKILL)}
        {F.txt('relative', "Father's or Spouse's Name")}{F.txt('address', 'Address', { wide: true })}{F.txt('appointment_on', 'Appointment Letter Given On', { type: 'date' })}
        {F.txt('children', 'Surviving Children')}{F.txt('nominee', 'Gratuity Nominee')}{F.f.gender === 'female' && F.chk('night_consent', 'Written consent for night shift (with transport)')}</div>
        <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => F.setF(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => send('PUT', '/api/labour/people/' + F.f.id, F.f), () => 'Labour details saved').then(r => r && F.setF(null))}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- LBW1 ----------
const blankW = { state_code: '', zone: 'A', skill: 'unskilled', from_date: '', basic: '', vda: '', source: '' };
function LabMinWages({ toast }: Ctx) {
  const [m, setM] = useState(today().slice(0, 7)); const { data: ws, reload } = useLoad<any[]>('/api/labour/min-wages'); const { data: ch, reload: rc } = useLoad<any>('/api/labour/min-wages/check?month=' + m);
  const states = useStates(); const F = useForm<any>(null); const [imp, setImp] = useState<string | null>(null); const { msg, setMsg, run } = useRun(toast, () => { reload(); rc(); });
  const stName = (c: string) => states.find((s: any) => s.code === c)?.name ?? c;
  const doImport = () => { const ls = (imp ?? '').split(/\r?\n/).map(l => l.split(/,|\t/).map(x => x.trim())).filter(l => l.some(Boolean)); const head = ls[0]?.[0]?.toLowerCase() === 'state' ? 1 : 0;
    return run(() => send('POST', '/api/labour/min-wages/import', { rows: ls.slice(head).map(([state_code, zone, skill, from_date, basic, vda, source]) => ({ state_code, zone, skill, from_date, basic, vda, source })) }), r => `${r.imported} rates imported`).then(r => r && setImp(null)); };
  return <>
    <LabHead title="Minimum Wages" text="State minimum wage rates by zone and skill (basic + VDA a month), with the date each revision applies from. Enter them from your state's notification. Every employee's pay is checked against the rate for their state, zone and skill.">
      <MonthSel m={m} set={setM} /><button className="btn" onClick={() => { setMsg(''); F.setF(null); setImp(''); }}>Import</button><button className="btn p" onClick={() => { setMsg(''); setImp(null); F.setF({ ...blankW }); }}>New Rate</button></LabHead>
    {!F.f && imp == null && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Pay Check for {mon(m)}</h2>
      <Table cols={['Code', 'Name', 'State / Zone', 'Skill', 'Minimum', 'Pay (Full Month)', 'Short', 'Status']} empty="No employees." rows={ch?.rows.map((r: any) => [r.code, r.name, `${r.state_code} / ${r.zone}`, SKILL[r.skill], rs(r.min_wage), rs(r.pay), r.short ? rs(r.short) : '', <LabPill s={r.status} />])} /></div>
      <div className="cd"><h2 data-sn="2">Rates</h2><Table cols={['State', 'Zone', 'Skill', 'From', 'Basic', 'VDA', 'Total', 'Source']} empty="No rates entered yet." onRow={i => F.setF({ ...ws![i], source: ws![i].source ?? '' })}
        rows={ws?.map(w => [stName(w.state_code), w.zone, SKILL[w.skill], ddmmyyyy(w.from_date), rs(w.basic), rs(w.vda), rs(w.basic + w.vda), w.source ?? ''])} /></div></div>
      {F.f && <div className="col view"><div className="cd"><h2 data-sn="3">{F.f.id ? 'Change Rate' : 'New Rate'}</h2><div className="fg">
        {F.sel('state_code', 'State', states.map((x: any) => [x.code, x.name]), { blank: 'Choose…', auto: true })}{F.txt('zone', 'Zone')}{F.sel('skill', 'Skill', SKILL)}{F.txt('from_date', 'Applies From', { type: 'date' })}
        {F.txt('basic', 'Basic ₹ a Month')}{F.txt('vda', 'VDA ₹ a Month')}{F.txt('source', 'Notification / Source', { wide: true })}</div><LabErr msg={msg} />
        <div className="foot">{F.f.id && <button className="btn" onClick={() => run(() => send('DELETE', '/api/labour/min-wages/' + F.f.id), () => 'Rate deleted').then(r => r && F.setF(null))}>Delete</button>}<span className="r"></span><button className="btn" onClick={() => F.setF(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => F.f.id ? send('PUT', '/api/labour/min-wages/' + F.f.id, F.f) : send('POST', '/api/labour/min-wages', F.f), () => 'Rate saved').then(r => r && F.setF(null))}>Save</button></div></div></div>}
      {imp != null && <div className="col view"><div className="cd"><h2 data-sn="4">Import Rates</h2><p className="note">Paste from Excel: state code, zone, skill (unskilled, semi_skilled, skilled, highly_skilled), from date, basic, VDA, source. Every row is checked before anything is saved.</p>
        <textarea className="in" rows={10} autoFocus value={imp} placeholder={'27,A,unskilled,2026-04-01,15000,2000,State notification'} onChange={e => setImp(e.target.value)} /><LabErr msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setImp(null)}>Close</button><button className="btn p" onClick={doImport} disabled={!imp.trim()}>Import</button></div></div></div>}</div>
  </>;
}

// ---------- LBC1 ----------
const blankK = { name: '', work: '', pan: '', establishment_id: '', max_workers: '', licence_no: '', licence_valid_to: '', pf_code: '', esic_code: '', start_on: '', end_on: '', active: true };
const blankCW = { name: '', relative: '', gender: 'male', skill: 'unskilled', uan: '', esic_no: '', monthly_wage: '', from_date: '', to_date: '' };
function LabContract({ toast }: Ctx) {
  const { data: ks, reload } = useLoad<any[]>('/api/labour/contractors'); const { data: es } = useLoad<any[]>('/api/labour/establishments'); const [sel, setSel] = useState<string | null>(null);
  const { data: ws, reload: rw } = useLoad<any[]>(sel ? `/api/labour/contractors/${sel}/workers` : null); const F = useForm<any>(null); const W = useForm<any>(null); const M = useForm<any>(null);
  const { msg, setMsg, run } = useRun(toast, () => { reload(); rw(); }); const k = ks?.find(x => x.id === sel);
  const openMonth = async (month: string) => { const ex = k?.months.find((x: any) => x.month === month); if (ex) return M.setF({ ...ex, paid_on: ex.paid_on ?? '', pf_ref: ex.pf_ref ?? '', esi_ref: ex.esi_ref ?? '', note: ex.note ?? '' });
    const s = await send('GET', `/api/labour/contractors/${sel}/months/${month}/suggest`); M.setF({ month, workers: s.workers, mandays: '', wages_due: s.wages_due, wages_paid: '', paid_on: '', pf_ref: '', esi_ref: '', principal_paid: '', note: '' }); };
  return <>
    <LabHead title="Contract Labour" text="Contractors and their workers, with the principal employer's duties under the OSH Code: a contractor licence at 50 or more workers, wages paid by the 7th (if not, we pay and recover), PF and ESI challans seen each month, licence renewal 90 to 30 days before it ends.">
      <button className="btn p" onClick={() => { setMsg(''); F.setF({ ...blankK }); }}>New Contractor</button></LabHead>
    {!F.f && !W.f && !M.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Contractors</h2>
      <Table cols={['Contractor', 'Work', 'Establishment', 'Workers', 'Licence', 'Issues']} empty="No contractors yet." onRow={i => { setSel(ks![i].id); F.setF(null); W.setF(null); M.setF(null); }}
        rows={ks?.map(x => [<>{x.name}{!x.active && <small>inactive</small>}</>, x.work, x.establishment ?? '', `${x.workers}${x.max_workers ? ' of ' + x.max_workers : ''}`, x.licence_no ? <>{x.licence_no}<small>to {ddmmyyyy(x.licence_valid_to)}</small></> : x.licence_needed ? <span className="pill bad">needed</span> : 'not needed',
          x.issues.length ? <span className="pill bad">{x.issues.length}</span> : <LabPill s="ok" />])} /></div>
      {k && <div className="cd"><h2 data-sn="2">{k.name}: Issues and Months</h2>{k.issues.length ? <ul className="note">{k.issues.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul> : <p className="note">No issues.</p>}
        <div className="tools"><MonthSel m="" set={v => openMonth(v)} /><button className="btn" onClick={() => F.setF({ ...blankK, ...k, establishment_id: k.establishment_id ?? '', pan: k.pan ?? '', licence_no: k.licence_no ?? '', licence_valid_to: k.licence_valid_to ?? '', pf_code: k.pf_code ?? '', esic_code: k.esic_code ?? '', start_on: k.start_on ?? '', end_on: k.end_on ?? '' })}>Change Contractor</button>
          <button className="btn" onClick={() => W.setF({ ...blankCW })}>Add Worker</button></div>
        <Table cols={['Month', 'Workers', 'Wages Due', 'Paid', 'Paid On', 'Paid by Us', 'PF / ESI', 'Status']} empty="No months entered. Pick a month above." onRow={i => openMonth(k.months[i].month)}
          rows={k.months.map((m: any) => [mon(m.month), m.workers, rs(m.wages_due), rs(m.wages_paid), m.paid_on ? ddmmyyyy(m.paid_on) : '—', rs(m.principal_paid), `${m.pf_ref ?? '—'} / ${m.esi_ref ?? '—'}`, m.ok ? <LabPill s="ok" /> : <span className="pill bad">{m.issues.length} issue{m.issues.length > 1 ? 's' : ''}</span>])} /></div>}
      {k && <div className="cd"><h2 data-sn="3">Contract Workers</h2><Table cols={['Name', 'Father / Spouse', 'Skill', 'UAN', 'ESIC', 'Wage a Month', 'From', 'To']} empty="No workers yet." onRow={i => W.setF({ ...blankCW, ...ws![i], relative: ws![i].relative ?? '', uan: ws![i].uan ?? '', esic_no: ws![i].esic_no ?? '', to_date: ws![i].to_date ?? '' })}
        rows={ws?.map(w => [w.name, w.relative ?? '', SKILL[w.skill], w.uan ?? '', w.esic_no ?? '', rs(w.monthly_wage), ddmmyyyy(w.from_date), w.to_date ? ddmmyyyy(w.to_date) : ''])} /></div>}</div>
      <div className="col view">
        {F.f && <div className="cd"><h2 data-sn="4">{F.f.id ? 'Change Contractor' : 'New Contractor'}</h2><div className="fg">
          {F.txt('name', 'Name', { auto: true })}{F.txt('pan', 'PAN')}{F.txt('work', 'Nature of Work', { wide: true })}{F.sel('establishment_id', 'Establishment', (es ?? []).map(e => [e.id, e.name]), { blank: 'None' })}{F.txt('max_workers', 'Maximum Workers (Licence)')}
          {F.txt('licence_no', 'Licence No.')}{F.txt('licence_valid_to', 'Licence Valid To', { type: 'date' })}{F.txt('pf_code', 'PF Code')}{F.txt('esic_code', 'ESIC Code')}{F.txt('start_on', 'Contract From', { type: 'date' })}{F.txt('end_on', 'Contract To', { type: 'date' })}{F.chk('active', 'Active')}</div>
          <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => F.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => F.f.id ? send('PUT', '/api/labour/contractors/' + F.f.id, F.f) : send('POST', '/api/labour/contractors', F.f), r => { if (r.id) setSel(r.id); return 'Contractor saved'; }).then(r => r && F.setF(null))}>Save</button></div></div>}
        {W.f && <div className="cd"><h2 data-sn="5">{W.f.id ? 'Change Worker' : 'Add Worker'}</h2><div className="fg">
          {W.txt('name', 'Name', { auto: true })}{W.txt('relative', "Father's or Spouse's Name")}{W.sel('gender', 'Gender', { male: 'Male', female: 'Female', other: 'Other' })}{W.sel('skill', 'Skill', SKILL)}
          {W.txt('uan', 'UAN')}{W.txt('esic_no', 'ESIC No.')}{W.txt('monthly_wage', 'Wage ₹ a Month')}{W.txt('from_date', 'From', { type: 'date' })}{W.txt('to_date', 'To', { type: 'date' })}</div>
          <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => W.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => W.f.id ? send('PUT', '/api/labour/contract-workers/' + W.f.id, W.f) : send('POST', `/api/labour/contractors/${sel}/workers`, W.f), () => 'Worker saved').then(r => r && W.setF(null))}>Save</button></div></div>}
        {M.f && <div className="cd"><h2 data-sn="6">{mon(M.f.month)}: Wages and Challans</h2><div className="fg">
          {M.txt('workers', 'Workers', { auto: true })}{M.txt('mandays', 'Man-days')}{M.txt('wages_due', 'Wages Due ₹')}{M.txt('wages_paid', 'Paid by Contractor ₹')}{M.txt('paid_on', 'Paid On', { type: 'date' })}
          {M.txt('pf_ref', 'PF Challan / TRRN')}{M.txt('esi_ref', 'ESI Challan')}{M.txt('principal_paid', 'Paid by Us ₹ (Recover from Contractor)')}{M.txt('note', 'Note', { wide: true })}</div>
          <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => M.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => send('PUT', `/api/labour/contractors/${sel}/months/${M.f.month}`, M.f), r => r.ok ? 'Month saved: all in order' : `Month saved: ${r.issues.length} issue(s)`).then(r => r && M.setF(null))}>Save</button></div></div>}</div></div>
  </>;
}

// ---------- LBR1 ----------
function LabRegisters({ company }: Ctx) {
  const { data: list } = useLoad<any[]>('/api/labour/registers'); const { data: es } = useLoad<any[]>('/api/labour/establishments');
  const [key, setKey] = useState('employees'); const [m, setM] = useState(today().slice(0, 7)); const [year, setYear] = useState(today().slice(0, 4)); const [fy, setFy] = useState(fyOf(today())); const [est, setEst] = useState('');
  const R = list?.find(r => r.key === key); const qs = `?month=${m}&year=${year}&fy=${fy}${est ? '&establishment_id=' + est : ''}`;
  const { data: d } = useLoad<any>(`/api/labour/registers/${key}${qs}`); const estName = es?.find(e => e.id === est)?.name;
  return <>
    <LabHead title="Registers" text="Statutory registers made from HR, attendance and payroll, in the columns the labour codes ask for. Print them or save them for Excel; keep them for five years.">
      <select className="in" aria-label="Register" autoFocus value={key} onChange={e => setKey(e.target.value)}>{list?.map(r => <option key={r.key} value={r.key}>{r.title}</option>)}</select>
      {R?.period === 'month' && <MonthSel m={m} set={setM} />}{R?.period === 'year' && <select className="in" aria-label="Year" value={year} onChange={e => setYear(e.target.value)}>{[0, 1, 2, 3].map(k => String(+today().slice(0, 4) - k)).map(y => <option key={y}>{y}</option>)}</select>}
      {R?.period === 'fy' && <FySel fy={fy} set={setFy} />}
      <select className="in" aria-label="Establishment" value={est} onChange={e => setEst(e.target.value)}><option value="">All establishments</option>{es?.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      <button className="btn" disabled={!d} onClick={() => csv(`${d.title} ${d.period}`, [d.cols, ...d.rows])}>Export</button><button className="btn" onClick={() => window.print()}>Print</button></LabHead>
    <div className="cd"><h2 data-sn="1">{d ? d.title : 'Register'}</h2>{d && <p className="note">{company?.name}{estName ? ` · ${estName}` : ''} · {d.form}{d.period && d.period !== 'all' ? ` · ${/^\d{4}-\d{2}$/.test(d.period) && +d.period.slice(5) <= 12 && R?.period === 'month' ? mon(d.period) : d.period}` : ''}{d.note ? ` · ${d.note}` : ''}</p>}
      <Table cols={d?.cols ?? []} rows={d?.rows} empty="Nothing to show for this period." /></div>
  </>;
}

// ---------- LBF1 ----------
function LabDues({ toast, go }: Ctx) {
  const [area, setArea] = useState(''); const { data: d, reload } = useLoad<any>('/api/labour/dues'); const F = useForm<any>(null); const { msg, run } = useRun(toast, reload);
  const items = (d?.items ?? []).filter((x: any) => !area || x.area === area); const areas = [...new Set((d?.items ?? []).map((x: any) => x.area))] as string[];
  return <>
    <LabHead title="Labour Returns and Dues" text="Wages by the 7th, PF and ESI by the 15th, contractor wage checks, the OSH annual return (Form XVII) by the end of February, bonus within 8 months of the year end, licence and registration renewals and replies to labour notices. Items known from the books mark themselves done; mark the rest with the date and acknowledgement.">
      <select className="in" aria-label="Area" value={area} onChange={e => setArea(e.target.value)}><option value="">All areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select>
      <button className="btn" disabled={!d} onClick={() => csv('Labour dues', [['Due', 'Area', 'What', 'Detail', 'Status', 'Done on', 'Ref'], ...items.map((x: any) => [x.date, x.area, x.title, x.detail, x.status, x.done_on ?? '', x.ref ?? ''])])}>Export</button></LabHead>
    {!F.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Dues {d ? `${ddmmyyyy(d.from)} to ${ddmmyyyy(d.to)}` : ''}</h2>
      <Table cols={['Due', 'Area', 'What', 'Detail', 'Status', 'Done']} empty="Nothing due in this window." onRow={i => { const x = items[i]; if (x.auto && x.go) go(x.go); else F.setF({ ...x, done_on: x.done_on ?? today(), ref: x.ref ?? '', note: '' }); }}
        rows={d ? items.map((x: any) => [ddmmyyyy(x.date), x.area, x.title, x.detail, <LabPill s={x.status} />, x.done_on ? <>{ddmmyyyy(x.done_on)}{x.ref && <small>{x.ref}</small>}</> : '']) : null} /></div></div>
      {F.f && <div className="col view"><div className="cd"><h2 data-sn="2">{F.f.title}</h2><p className="note">{F.f.detail} · due {ddmmyyyy(F.f.date)}</p><div className="fg">
        {F.txt('done_on', 'Filed / Done On', { type: 'date', auto: true })}{F.txt('ref', 'Acknowledgement / Ref')}{F.txt('note', 'Note', { wide: true })}</div><LabErr msg={msg} />
        <div className="foot">{F.f.status === 'done' && <button className="btn" onClick={() => run(() => send('PUT', '/api/labour/filings', { key: F.f.key, done: false }), () => 'Marked not done').then(r => r && F.setF(null))}>Not Done</button>}<span className="r"></span>
          <button className="btn" onClick={() => F.setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('PUT', '/api/labour/filings', { key: F.f.key, done_on: F.f.done_on, ref: F.f.ref, note: F.f.note }), () => 'Marked done').then(r => r && F.setF(null))}>Mark Done</button></div></div></div>}</div>
  </>;
}

// ---------- LBB1 ----------
function LabBonus({ toast }: Ctx) {
  const [fy, setFy] = useState(() => { const c = fyOf(today()); return `${+c.slice(0, 4) - 1}-${c.slice(2, 4)}`; }); const [pct, setPct] = useState('');
  const { data: d, reload } = useLoad<any>(`/api/labour/bonus?fy=${fy}${pct ? '&pct=' + pct : ''}`); const { msg, run } = useRun(toast, reload);
  const lines = d?.lines ?? [];
  return <>
    <LabHead title="Bonus" text="Bonus under the Code on Wages for employees drawing up to ₹21,000 a month who worked 30 days or more: 8.33% to 20% of wages counted up to ₹7,000 or the minimum wage, whichever is higher. Worked out from posted payroll; pay within 8 months of the year end.">
      <FySel fy={fy} set={setFy} />{d && !d.saved && <input className="in" aria-label="Bonus %" placeholder={`% (${d.pct})`} value={pct} onChange={e => setPct(e.target.value)} />}
      <button className="btn" disabled={!d} onClick={() => csv('Bonus ' + fy, [['Code', 'Name', 'Days', 'Highest monthly wage', 'Wages for bonus', 'Eligible', 'Bonus'], ...lines.map((l: any) => [l.code, l.name, l.days, l.top_rate, l.bonus_wages, l.eligible ? 'Yes' : 'No', l.amount])])}>Export</button>
      {d && !d.saved && <button className="btn p" onClick={() => run(() => send('POST', '/api/labour/bonus', { fy, pct: pct || d.pct }), r => `Bonus saved: ${rs(r.total)}`)}>Save Bonus</button>}
      {d?.status === 'draft' && <button className="btn p" onClick={() => run(() => send('POST', `/api/labour/bonus/${d.id}/approve`, {}), () => 'Bonus approved')}>Approve</button>}
      {d?.status === 'approved' && <button className="btn p" onClick={() => run(() => send('POST', `/api/labour/bonus/${d.id}/paid`, {}), () => 'Bonus marked paid')}>Mark Paid</button>}
      {d?.saved && d.status !== 'paid' && <button className="btn" onClick={() => run(() => send('POST', `/api/labour/bonus/${d.id}/cancel`, {}), () => 'Bonus cancelled')}>Cancel</button>}</LabHead>
    <LabErr msg={msg} />
    {d && <section className="kp"><div><small>Status</small><b><LabPill s={d.status} /></b></div><div><small>Bonus %</small><b>{d.pct}%</b></div><div><small>Eligible</small><b>{d.eligible} of {lines.length}</b></div><div><small>Total</small><b>{rs(d.total)}</b></div><div><small>Pay By</small><b>{ddmmyyyy(d.due)}</b></div>{d.paid_on && <div><small>Paid On</small><b>{ddmmyyyy(d.paid_on)}</b></div>}</section>}
    <div className="cd"><h2 data-sn="1">Employees</h2><Table cols={['Code', 'Name', 'Days', 'Highest Monthly Wage', 'Wages for Bonus', 'Eligible', 'Bonus']} empty="No posted payroll in this year."
      rows={d ? lines.map((l: any) => [l.code, l.name, l.days, rs(l.top_rate), rs(l.bonus_wages), l.eligible ? 'Yes' : <span className="pill mute">No</span>, rs(l.amount)]) : null} /></div>
  </>;
}

// ---------- LBG1 ----------
function LabGratuity(_: Ctx) {
  const { data: d } = useLoad<any>('/api/labour/gratuity');
  return <>
    <LabHead title="Gratuity" text="Gratuity under the Code on Social Security: 15 days' wages for each year of service (wages = basic + DA with the 50% rule), after 5 years or 1 year on a fixed term, up to ₹20 lakh; to be paid within 30 days of leaving. Today's amounts are the liability.">
      <button className="btn" disabled={!d} onClick={() => csv('Gratuity', [['Code', 'Name', 'Joined', 'Years', 'Wages', 'Gratuity', 'Eligible', 'Nominee'], ...d.rows.map((r: any) => [r.code, r.name, r.doj, r.years, r.wages, r.amount, r.eligible ? 'Yes' : 'No', r.nominee ?? ''])])}>Export</button></LabHead>
    {d && <section className="kp"><div><small>Liability Today</small><b>{rs(d.liability)}</b></div><div><small>Eligible Now</small><b>{d.eligible} of {d.rows.length}</b></div><div><small>Nominees Missing</small><b className={d.rows.some((r: any) => !r.nominee) ? 'neg-t' : ''}>{d.rows.filter((r: any) => !r.nominee).length}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Employees</h2><Table cols={['Code', 'Name', 'Joined', 'Years', 'Last Wages', 'Gratuity', 'Eligible', 'Nominee']} empty="No employees."
      rows={d?.rows.map((r: any) => [r.code, r.name, ddmmyyyy(r.doj), r.years, rs(r.wages), rs(r.amount), r.eligible ? 'Yes' : `after ${r.min_years} years`, r.nominee ?? <span className="pill warn">none</span>])} /></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Paid on Leaving</h2><Table cols={['Name', 'Last Day', 'Gratuity', 'Pay By', 'Paid On']} empty="No exits with gratuity."
        rows={d?.exits.filter((x: any) => x.gratuity > 0).map((x: any) => [x.name, ddmmyyyy(x.last_day), rs(x.gratuity), ddmmyyyy(x.due), x.paid_on ? ddmmyyyy(x.paid_on) : x.late ? <span className="pill bad">late</span> : '—'])} /></div></div></div>
  </>;
}

// ---------- LBM1 ----------
const blankM = { employee_id: '', kind: 'delivery', notice_on: '', expected_on: '', event_on: '', from_date: '', to_date: '', daily_wage: '', medical_bonus: '', note: '' };
function LabMaternity({ toast }: Ctx) {
  const { data: ms, reload } = useLoad<any[]>('/api/labour/maternity'); const { data: ps } = useLoad<any[]>('/api/labour/people'); const F = useForm<any>(null); const [pv, setPv] = useState<any>(null);
  const { msg, setMsg, run } = useRun(toast, reload); const women = (ps ?? []).filter(p => p.gender === 'female' || F.f?.kind === 'adoption' || F.f?.kind === 'commissioning');
  const preview = async () => { setMsg(''); try { setPv(await send('POST', '/api/labour/maternity/preview', F.f)); } catch (e: any) { setPv(null); setMsg(e.message); } };
  return <>
    <LabHead title="Maternity Benefit" text="26 weeks (12 weeks from the third child, for adoption of a child under 3 months and for a commissioning mother; 6 weeks for miscarriage; 2 weeks for tubectomy), up to 8 weeks before delivery, for women who worked 80 days in the 12 months before. Paid at the average daily wage of the last three months, from payroll, plus the medical bonus.">
      <button className="btn p" onClick={() => { setMsg(''); setPv(null); F.setF({ ...blankM }); }}>New Case</button></LabHead>
    {!F.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Cases</h2>
      <Table cols={['Name', 'Kind', 'Leave', 'Days Worked', 'Daily Wage', 'Benefit', 'Medical Bonus', 'Status']} empty="No maternity cases." onRow={i => { setPv(null); F.setF({ ...blankM, ...Object.fromEntries(Object.entries(ms![i]).map(([k, v]) => [k, v ?? ''])) }); }}
        rows={ms?.map(m => [m.name, MKIND[m.kind], `${ddmmyyyy(m.from_date)} to ${ddmmyyyy(m.to_date)}`, <>{m.days_worked}{!m.eligible && <small>under 80 days</small>}</>, rs(m.daily_wage), rs(m.benefit), rs(m.medical_bonus), <LabPill s={m.status} />])} /></div></div>
      {F.f && <div className="col view"><div className="cd"><h2 data-sn="2">{F.f.id ? F.f.name : 'New Case'}</h2><div className="fg">
        {F.sel('employee_id', 'Employee', women.map(p => [p.id, `${p.name} (${p.code})`]), { blank: 'Choose…', auto: true })}{F.sel('kind', 'Kind', MKIND)}{F.txt('notice_on', 'Notice Given On', { type: 'date' })}
        {F.txt('expected_on', 'Expected Date', { type: 'date' })}{F.txt('event_on', 'Actual Date', { type: 'date' })}{F.txt('from_date', 'Leave From (blank: worked out)', { type: 'date' })}{F.txt('to_date', 'Leave To (blank: worked out)', { type: 'date' })}
        {F.txt('daily_wage', 'Daily Wage ₹ (if no payroll)')}{F.txt('medical_bonus', 'Medical Bonus ₹ (blank: setting)')}{F.txt('note', 'Note', { wide: true })}</div>
        {pv && <p className="note">{pv.weeks} weeks: {ddmmyyyy(pv.from_date)} to {ddmmyyyy(pv.to_date)}. Worked {pv.days_worked} days in the last 12 months{pv.eligible ? '' : ' (needs 80: no benefit)'}. Daily wage {rs(pv.daily_wage)}, benefit {rs(pv.benefit)}, medical bonus {rs(pv.medical_bonus)}.</p>}
        <LabErr msg={msg} /><div className="foot">{F.f.id && F.f.status === 'open' && <button className="btn" onClick={() => run(() => send('PUT', '/api/labour/maternity/' + F.f.id, { status: 'paid' }), () => 'Marked paid').then(r => r && F.setF(null))}>Mark Paid</button>}
          {F.f.id && F.f.status !== 'cancelled' && <button className="btn" onClick={() => run(() => send('PUT', '/api/labour/maternity/' + F.f.id, { status: 'cancelled' }), () => 'Case cancelled').then(r => r && F.setF(null))}>Cancel Case</button>}
          <span className="r"></span><button className="btn" onClick={() => F.setF(null)}>Close</button><button className="btn" onClick={preview}>Work Out</button>
          {(!F.f.id || F.f.status === 'open') && <button className="btn p" onClick={() => run(() => F.f.id ? send('PUT', '/api/labour/maternity/' + F.f.id, F.f) : send('POST', '/api/labour/maternity', F.f), () => 'Case saved').then(r => r && F.setF(null))}>Save</button>}</div></div></div>}</div>
  </>;
}

// ---------- LBA1 ----------
const blankA = { establishment_id: '', employee_id: '', person: '', person_kind: 'employee', occurred_at: '', kind: 'injury', place: '', what: '', days_lost: '0', reported_on: '', report_ref: '' };
const blankI = { establishment_id: '', kind: 'inspection', law: '', authority: '', received_on: '', reply_due: '', replied_on: '', penalty: '', status: 'open', what: '' };
function LabAccidents({ toast }: Ctx) {
  const { data: as, reload } = useLoad<any[]>('/api/labour/accidents'); const { data: is, reload: ri } = useLoad<any[]>('/api/labour/inspections'); const { data: es } = useLoad<any[]>('/api/labour/establishments'); const { data: ps } = useLoad<any[]>('/api/labour/people');
  const A = useForm<any>(null); const I = useForm<any>(null); const { msg, setMsg, run } = useRun(toast, () => { reload(); ri(); }); const estOpts = (es ?? []).map(e => [e.id, e.name] as [string, string]);
  const clean = (x: any) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? '']));
  return <>
    <LabHead title="Accidents and Inspections" text="The accident and dangerous occurrence register (days lost, report to the authority) and every labour inspection, notice, claim and prosecution with the reply due date and penalty.">
      <button className="btn" onClick={() => { setMsg(''); I.setF(null); A.setF({ ...blankA }); }}>New Accident</button><button className="btn p" onClick={() => { setMsg(''); A.setF(null); I.setF({ ...blankI }); }}>New Inspection or Notice</button></LabHead>
    {!A.f && !I.f && <LabErr msg={msg} />}
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Inspections and Notices</h2>
      <Table cols={['Received', 'Kind', 'Law', 'What', 'Reply Due', 'Penalty', 'Status']} empty="No inspections or notices." onRow={i => { A.setF(null); I.setF({ ...blankI, ...clean(is![i]) }); }}
        rows={is?.map(x => [ddmmyyyy(x.received_on), IKIND[x.kind], x.law, x.what, x.reply_due ? <>{ddmmyyyy(x.reply_due)}{x.overdue && <small className="neg-t">overdue</small>}</> : '—', x.penalty ? rs(x.penalty) : '', <LabPill s={x.status} />])} /></div>
      <div className="cd"><h2 data-sn="2">Accidents</h2><Table cols={['When', 'Person', 'Kind', 'Where', 'What', 'Days Lost', 'Reported']} empty="No accidents recorded." onRow={i => { I.setF(null); A.setF({ ...blankA, ...clean(as![i]) }); }}
        rows={as?.map(x => [x.occurred_at.replace('T', ' '), x.person, AKIND[x.kind], x.establishment ?? x.place ?? '', x.what, x.days_lost, x.reported_on ? ddmmyyyy(x.reported_on) : <span className="pill warn">not yet</span>])} /></div></div>
      <div className="col view">
        {A.f && <div className="cd"><h2 data-sn="3">{A.f.id ? 'Change Accident' : 'New Accident'}</h2><div className="fg">
          {A.txt('occurred_at', 'Date and Time', { type: 'datetime-local', auto: true })}{A.sel('kind', 'Kind', AKIND)}{A.sel('person_kind', 'Who', { employee: 'Employee', contract: 'Contract worker', visitor: 'Visitor' })}
          {A.f.person_kind === 'employee' ? A.sel('employee_id', 'Employee', (ps ?? []).map(p => [p.id, p.name]), { blank: 'Choose…' }) : A.txt('person', 'Name')}{A.sel('establishment_id', 'Establishment', estOpts, { blank: 'None' })}{A.txt('place', 'Place')}
          {A.txt('what', 'What Happened', { wide: true })}{A.txt('days_lost', 'Days Lost')}{A.txt('reported_on', 'Reported to Authority On', { type: 'date' })}{A.txt('report_ref', 'Report Ref')}</div>
          <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => A.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => A.f.id ? send('PUT', '/api/labour/accidents/' + A.f.id, A.f) : send('POST', '/api/labour/accidents', A.f), () => 'Accident saved').then(r => r && A.setF(null))}>Save</button></div></div>}
        {I.f && <div className="cd"><h2 data-sn="4">{I.f.id ? 'Change Inspection' : 'New Inspection or Notice'}</h2><div className="fg">
          {I.sel('kind', 'Kind', IKIND, { auto: true })}{I.txt('law', 'Law')}{I.txt('authority', 'Authority / Inspector')}{I.sel('establishment_id', 'Establishment', estOpts, { blank: 'None' })}
          {I.txt('received_on', 'Received / Visited On', { type: 'date' })}{I.txt('reply_due', 'Reply Due', { type: 'date' })}{I.txt('replied_on', 'Replied On', { type: 'date' })}{I.txt('penalty', 'Penalty ₹')}
          {I.sel('status', 'Status', { open: 'Open', replied: 'Replied', closed: 'Closed' })}{I.txt('what', 'What It Is About', { wide: true })}</div>
          <LabErr msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => I.setF(null)}>Close</button>
            <button className="btn p" onClick={() => run(() => I.f.id ? send('PUT', '/api/labour/inspections/' + I.f.id, I.f) : send('POST', '/api/labour/inspections', I.f), () => 'Saved').then(r => r && I.setF(null))}>Save</button></div></div>}</div></div>
  </>;
}

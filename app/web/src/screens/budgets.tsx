// BU01 Budgets (ACC-10): a budget for the year with a monthly amount for each income or expense ledger or group, filled
// by hand or from last year's actuals, and Budget vs Actual.
import { useEffect, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f0 = (n: number) => Math.round(n).toLocaleString('en-IN');
const mon = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
const ST: Record<string, [string, string]> = { over: ['Over Budget', 'bad'], within: ['Within', 'ok'], short: ['Below Target', 'warn'], met: ['Target Met', 'ok'], no_budget: ['No Budget', 'mute'] };

export function Budgets({ toast }: Ctx) {
  const { data: list, reload: reList } = useLoad<any[]>('/api/budgets');
  const { data: cos } = useLoad<any[]>('/api/companies');
  const [sel, setSel] = useState(''); const [tab, setTab] = useState<'grid' | 'var'>('grid'); const [nat, setNat] = useState<'E' | 'I'>('E');
  const [name, setName] = useState(''); const [pct, setPct] = useState('10'); const [edit, setEdit] = useState<Record<string, Record<string, string>>>({}); const [ver, setVer] = useState(0);
  useEffect(() => { if (!sel && list?.length) setSel(list[0].id); }, [list]);
  const { data: g, reload: reG } = useLoad<any>(sel ? `/api/budgets/${sel}/lines` : null);
  const { data: v } = useLoad<any>(sel && tab === 'var' ? `/api/budgets/${sel}/variance?v=${ver}` : null);
  useEffect(() => setEdit({}), [g]);
  const run = async (f: () => Promise<any>, msg: (x: any) => string) => { try { const x = await f(); toast(msg(x)); return x; } catch (e: any) { toast(e.message); } };
  const create = async () => { const x = await run(() => send('POST', '/api/budgets', { name }), () => 'Budget created'); if (x) { setName(''); await reList(); setSel(x.id); } };
  const cell = (k: string, m: string, row: any) => edit[k]?.[m] ?? (row.months[m] != null ? String(row.months[m]) : '');
  const setCell = (k: string, m: string, val: string) => setEdit(e => ({ ...e, [k]: { ...(e[k] || {}), [m]: val } }));
  const save = () => run(() => send('PUT', `/api/budgets/${sel}/lines`, { rows: Object.keys(edit).map(k => { const row = g.rows.find((r: any) => r.key === k); return { key: k, months: Object.fromEntries(g.months.map((m: string) => [m, cell(k, m, row)])) }; }) }), x => `${x.saved} amounts saved`).then(() => { reG(); reList(); setVer(n => n + 1); });
  const fill = () => run(() => send('POST', `/api/budgets/${sel}/fill`, { pct: Number(pct) }), x => `${x.filled} amounts filled from last year`).then(() => { reG(); setVer(n => n + 1); });
  const rows = (g?.rows || []).filter((r: any) => r.nature === nat);
  const total = (k: string, row: any) => g.months.reduce((a: number, m: string) => a + (Number(cell(k, m, row)) || 0), 0);
  const exp = () => tab === 'var' && v ? csv(`Budget vs actual ${v.budget.name}`, [['Head', 'Budget', 'Actual', 'Difference', '% of budget', 'Status'], ...v.rows.map((r: any) => [r.name, r.budget, r.actual, r.diff, r.pct, ST[r.status][0]])])
    : g && csv(`Budget ${g.budget.name}`, [['Head', ...g.months, 'Total'], ...g.rows.filter((r: any) => Object.keys(r.months).length).map((r: any) => [r.name, ...g.months.map((m: string) => r.months[m] || ''), total(r.key, r)])]);
  return <div>
    <div className="path">Accounting › Planning › <b>Budgets</b></div>
    <div className="ph"><div><h1>Budgets</h1><p>Plan income and expenses month by month for a financial year, for each ledger or a whole group, and compare with the books. Start from last year's actuals plus a percentage, then change any month.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Budget</span><select className="in" value={sel} onChange={e => setSel(e.target.value)} style={{ width: 220 }}>{!list?.length && <option value="">None yet</option>}{list?.map(b => <option key={b.id} value={b.id}>{b.name} · {b.fy}</option>)}</select></label>
        <label className="rp-d"><span>New Budget</span><input className="in" value={name} maxLength={80} placeholder={`e.g. Plan ${cos?.[0]?.fy || ''}`} onChange={e => setName(e.target.value)} /></label><button className="btn" disabled={!name.trim()} onClick={create}>Create</button>
        <ExportMenu run={exp} disabled={!g} /></div></div>
    {sel && g && <div className="cd-stack">
      <div className="cd"><div className="tabs"><button data-sn="T1" className={tab === 'grid' ? 'on' : ''} onClick={() => setTab('grid')}>Amounts</button><button data-sn="T2" className={tab === 'var' ? 'on' : ''} onClick={() => setTab('var')}>Budget vs Actual</button></div>
        {tab === 'grid' && <>
          <div className="foot"><div className="tabs">{([['E', 'Expenses'], ['I', 'Income']] as const).map(([k, n], ti) => <button data-sn={'T' + (ti + 3)} key={k} className={nat === k ? 'on' : ''} onClick={() => setNat(k)}>{n}</button>)}</div><span className="r"></span>
            <label className="rp-d"><span>Last year +%</span><input className="in num" style={{ width: 70 }} value={pct} onChange={e => setPct(e.target.value)} /></label><button className="btn t" onClick={fill}>Fill from Last Year</button>
            <button className="btn p" disabled={!Object.keys(edit).length} onClick={save}>Save</button></div>
          <div className="tw"><table className="rp bu-g"><thead><tr><th>Head</th>{g.months.map((m: string) => <th key={m} className="num">{mon(m)}</th>)}<th className="num">Year</th></tr></thead>
            <tbody>{rows.map((r: any) => <tr key={r.key} className={r.kind === 'group' ? 'grp' : undefined}><td>{r.kind === 'group' ? <b>{r.name}</b> : r.name}{r.group && <small>{r.group}</small>}</td>
              {g.months.map((m: string) => <td key={m}><input className="in num" inputMode="decimal" value={cell(r.key, m, r)} onChange={e => setCell(r.key, m, e.target.value)} aria-label={`${r.name} ${mon(m)}`} /></td>)}
              <td className="num">{f0(total(r.key, r))}</td></tr>)}</tbody></table></div>
          <p className="note cd-pad">A group's amount covers all its ledgers; give either the group or its ledgers, not both.</p></>}
        {tab === 'var' && v && <>
          <div className="rp-cards cd-pad">{(['income', 'expense', 'profit'] as const).map(k => <div className="cd" key={k}><span>{k === 'income' ? 'Income' : k === 'expense' ? 'Expenses' : 'Profit'}: Actual / Budget</span><b>{f0(v.totals[k].actual)}</b><small className="note">Budget {f0(v.totals[k].budget)}</small></div>)}</div>
          <div className="tw"><table className="rp"><thead><tr><th>Head</th><th className="num">Budget ₹</th><th className="num">Actual ₹</th><th className="num">Difference ₹</th><th className="num">% of Budget</th><th>Status</th></tr></thead>
            <tbody>{v.rows.map((r: any) => <tr key={r.key}><td>{r.name}<small>{r.nature === 'I' ? 'Income' : 'Expense'}</small></td><td className="num">{f0(r.budget)}</td><td className="num">{f0(r.actual)}</td><td className="num">{f0(r.diff)}</td><td className="num">{r.pct ?? ''}{r.pct != null ? '%' : ''}</td><td><span className={'pill ' + ST[r.status][1]}>{ST[r.status][0]}</span></td></tr>)}
            {!v.rows.length && <tr><td colSpan={6} className="empty">No amounts in this budget yet.</td></tr>}</tbody></table></div></>}
      </div></div>}
    {list && !list.length && <div className="cd empty">No budget yet. Give it a name above and press Create.</div>}
  </div>;
}

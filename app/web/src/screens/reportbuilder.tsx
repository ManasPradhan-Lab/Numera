// RB01 Report Builder (PLT-07): choose a source, columns, filters, grouping and sort; run, export, save to run again.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { plain, inr, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

type Col = { key: string; label: string; type: 'text' | 'number' | 'date' };
const OPS: Record<string, [string, string[]]> = { eq: ['is', ['text', 'number', 'date']], ne: ['is not', ['text', 'number', 'date']], has: ['contains', ['text']], gt: ['more than', ['number']], ge: ['on or after', ['date', 'number']],
  lt: ['less than', ['number']], le: ['on or before', ['date', 'number']], blank: ['is blank', ['text', 'date']], notblank: ['is not blank', ['text', 'date']] };
const blankSpec = (src?: any) => ({ source: src?.key || 'entries', columns: src?.defaults || [], filters: [] as any[], group_by: [] as string[], sort: '', desc: false });

export function ReportBuilder({ toast }: Ctx) {
  const { data: sources } = useLoad<any[]>('/api/reports/builder/sources'); const { data: saved, reload } = useLoad<any[]>('/api/reports/saved');
  const [sp, setSp] = useState<any>(null); const [res, setRes] = useState<any>(null); const [msg, setMsg] = useState(''); const [name, setName] = useState(''); const [shared, setShared] = useState(false); const [openId, setOpenId] = useState('');
  useEffect(() => { if (sources && !sp) setSp(blankSpec(sources[0])); }, [sources]);
  const src = sources?.find(s => s.key === sp?.source); const cols: Col[] = src?.columns || [];
  const colOf = (k: string) => cols.find(c => c.key === k);
  const run = async (s = sp) => { setMsg(''); try { setRes(await send('POST', '/api/reports/builder/run', s)); } catch (e: any) { setMsg(e.message); setRes(null); } };
  const open = (r: any) => { const s = { source: r.source, ...r.spec }; setSp(s); setName(r.name); setShared(r.shared); setOpenId(r.own ? r.id : ''); run(s); };
  const save = async () => { setMsg(''); try { const { source, ...spec } = sp; const r = await send('POST', '/api/reports/saved', { name, source, spec, shared }); setOpenId(r.id); toast(`Saved "${r.name}"`); reload(); } catch (e: any) { setMsg(e.message); } };
  const del = async () => { try { await send('DELETE', '/api/reports/saved/' + openId); toast('Report deleted'); setOpenId(''); setName(''); reload(); } catch (e: any) { setMsg(e.message); } };
  const toggle = (k: string) => setSp({ ...sp, columns: sp.columns.includes(k) ? sp.columns.filter((x: string) => x !== k) : [...sp.columns, k] });
  const setF = (i: number, p: any) => setSp({ ...sp, filters: sp.filters.map((f: any, j: number) => j === i ? { ...f, ...p } : f) });
  const show = (c: Col, v: any) => v == null ? '' : c.key === 'count' ? String(v) : c.type === 'number' ? plain(v) : c.type === 'date' ? ddmmyyyy(v) : String(v);
  const exp = () => res && csv(name || res.name, [res.columns.map((c: Col) => c.label), ...res.rows.map((r: any) => res.columns.map((c: Col) => r[c.key]))]);
  if (!sp) return <div className="cd empty">Loading…</div>;
  return <div>
    <div className="path no-print">Reports › Custom › <b>Report Builder</b></div>
    <div className="ph"><div><h1>{name || 'Report Builder'}</h1><p>{src ? `${src.name}: ${src.help.toLowerCase()}.` : ''} Pick the columns, add filters, group to get totals, then run. Save it to run again; a shared report is seen by every user of this company.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!res}>Export</button><button className="btn" onClick={() => window.print()} disabled={!res}>Print</button>
        <button className="btn" onClick={() => { setSp(blankSpec(sources?.[0])); setRes(null); setName(''); setOpenId(''); setShared(false); }}>New Report</button></div></div>
    <div className="ent rb"><div className="col side no-print"><div className="cd"><h2 data-sn="1">Saved Reports</h2>
      <div className="tw"><table className="rp"><tbody>{saved?.length ? saved.map(r => <tr key={r.id} className={'click' + (r.name === name ? ' on' : '')} onClick={() => open(r)}><td>{r.name}<small>{sources?.find(s => s.key === r.source)?.name}{r.shared ? ' · shared' : ''}{!r.own ? ' · by ' + r.by_name : ''}</small></td></tr>)
        : <tr><td className="empty">{saved ? 'None yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view">
        <div className="cd no-print"><div className="fg">
          <label className="fld"><span>Report on</span><select className="in" value={sp.source} onChange={e => { setSp(blankSpec(sources?.find(s => s.key === e.target.value))); setRes(null); }}>{sources?.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}</select></label>
          <label className="fld"><span>Group by</span><select className="in" value={sp.group_by[0] || ''} onChange={e => setSp({ ...sp, group_by: e.target.value ? [e.target.value, ...sp.group_by.slice(1).filter((x: string) => x !== e.target.value)] : [] })}><option value="">No grouping (every row)</option>{cols.filter(c => c.type !== 'number').map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          {sp.group_by[0] && <label className="fld"><span>Then by</span><select className="in" value={sp.group_by[1] || ''} onChange={e => setSp({ ...sp, group_by: [sp.group_by[0], ...(e.target.value ? [e.target.value] : [])] })}><option value="">—</option>{cols.filter(c => c.type !== 'number' && c.key !== sp.group_by[0]).map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>}
          <label className="fld"><span>Sort by</span><select className="in" value={sp.sort || ''} onChange={e => setSp({ ...sp, sort: e.target.value })}><option value="">First column</option>{cols.filter(c => !sp.group_by.length || sp.group_by.includes(c.key) || c.type === 'number').map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          <label className="fld"><span>Largest or latest first</span><input type="checkbox" checked={sp.desc} onChange={e => setSp({ ...sp, desc: e.target.checked })} /></label></div>
          <h3 className="cd-pad">Columns{sp.group_by.length ? ' (grouped: amounts are totalled, other columns are left out)' : ''}</h3>
          <div className="rb-cols">{cols.map(c => <label key={c.key} className={'chip' + (sp.columns.includes(c.key) ? ' on' : '')}><input type="checkbox" checked={sp.columns.includes(c.key)} onChange={() => toggle(c.key)} />{c.label}</label>)}</div>
          <h3 className="cd-pad">Filters</h3>
          <div className="tw"><table className="rp"><tbody>{sp.filters.map((f: any, i: number) => { const c = colOf(f.column) || cols[0]; return <tr key={i}>
            <td><select className="in" aria-label={`Filter ${i + 1} column`} value={f.column} onChange={e => setF(i, { column: e.target.value, op: 'eq', value: '' })}>{cols.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select></td>
            <td><select className="in" aria-label={`Filter ${i + 1} test`} value={f.op} onChange={e => setF(i, { op: e.target.value })}>{Object.entries(OPS).filter(([, [, t]]) => t.includes(c.type)).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></td>
            <td>{!['blank', 'notblank'].includes(f.op) && <input className={'in' + (c.type === 'number' ? ' num' : '')} aria-label={`Filter ${i + 1} value`} type={c.type === 'date' ? 'date' : 'text'} inputMode={c.type === 'number' ? 'decimal' : undefined} value={f.value} onChange={e => setF(i, { value: e.target.value })} />}</td>
            <td className="row-act"><button className="btn t" onClick={() => setSp({ ...sp, filters: sp.filters.filter((_: any, j: number) => j !== i) })}>Remove</button></td></tr>; })}
            {!sp.filters.length && <tr><td className="empty">No filters: every row is shown.</td></tr>}</tbody></table></div>
          {msg && <ul className="errs"><li>{msg}</li></ul>}
          <div className="foot"><button className="btn t" onClick={() => setSp({ ...sp, filters: [...sp.filters, { column: cols[0]?.key, op: cols[0]?.type === 'text' ? 'has' : 'eq', value: '' }] })}>Add Filter</button>
            <span className="r"><input className="in" aria-label="Report name" placeholder="Name to save as" value={name} onChange={e => setName(e.target.value)} style={{ width: 200 }} />
              <label className="chkl"><input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} /> Shared</label></span>
            {openId && <button className="btn" onClick={del}>Delete</button>}<button className="btn" onClick={save} disabled={!name.trim()}>Save</button><button className="btn p" onClick={() => run()}>Run Report</button></div></div>
        {res && <div className="cd"><h2 data-sn="2">{res.rows.length === 1 ? '1 row' : res.rows.length.toLocaleString('en-IN') + ' rows'}{res.more ? ' (first 5,000: add a filter for the rest)' : ''}</h2><div className="tw"><table className="rp"><thead><tr>{res.columns.map((c: Col) => <th key={c.key} className={c.type === 'number' ? 'num' : ''}>{c.label}</th>)}</tr></thead>
          <tbody>{res.rows.map((r: any, i: number) => <tr key={i}>{res.columns.map((c: Col) => <td key={c.key} className={c.type === 'number' ? 'num' : ''}>{show(c, r[c.key])}</td>)}</tr>)}
            {!res.rows.length && <tr><td colSpan={res.columns.length} className="empty">Nothing matches these filters.</td></tr>}</tbody>
          {Object.keys(res.totals).length > 0 && res.rows.length > 0 && <tfoot><tr className="tot">{res.columns.map((c: Col, i: number) => <td key={c.key} className={c.type === 'number' ? 'num' : ''}>{c.key in res.totals ? (c.key === 'count' ? String(res.totals[c.key]) : inr(res.totals[c.key])) : i === 0 ? 'Total' : ''}</td>)}</tr></tfoot>}</table></div></div>}
      </div></div>
  </div>;
}

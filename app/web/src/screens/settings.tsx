// CO01 Company Settings (the owner changes those the app uses), GR01 Account Groups, RF01 GST reference data, US01 Roles.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const TABS = [['settings', 'Company Settings', 'CO01'], ['reference', 'GST States, Units, Rates', 'RF01'], ['roles', 'Users and Roles', 'US01']];
const N: Record<string, string> = { A: 'Asset', L: 'Liability', I: 'Income', E: 'Expense' };
const dmy = (d?: string) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

/** One setting's editor: yes/no, a number, a choice or text. Saved when changed. */
function SettingInput({ x, onSaved }: { x: any; onSaved: (msg: string, ok: boolean) => void }) {
  const [v, setV] = useState<any>(x.value);
  const save = (val: any) => send('PUT', `/api/settings/${x.key}`, { value: val }).then(() => onSaved(`${x.label} saved`, true)).catch((e: any) => { setV(x.value); onSaved(e.message, false); });
  if (typeof x.default_value === 'boolean') return <label className="chkl"><input type="checkbox" checked={!!v} onChange={e => { setV(e.target.checked); save(e.target.checked); }} />{v ? 'Yes' : 'No'}</label>;
  if (x.options) return <select className="in" value={v} onChange={e => { setV(e.target.value); save(e.target.value); }} aria-label={x.label}>{x.options.map((o: string) => <option key={o} value={o}>{o}</option>)}</select>;
  const isNum = typeof x.default_value === 'number';
  return <input className={'in' + (isNum ? ' num' : '')} inputMode={isNum ? 'decimal' : undefined} value={v ?? ''} aria-label={x.label} onChange={e => setV(e.target.value)}
    onBlur={() => { if (String(v) !== String(x.value)) save(isNum ? Number(v) : v); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} style={{ maxWidth: 260 }} />;
}

export function Settings({ tab = 'settings', company, go, toast }: Ctx) {
  const cur = TABS.find(t => t[0] === tab) || TABS[0];
  const [data, setData] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => {
    if (!company) return;
    setData(null);
    const url = cur[0] === 'settings' ? `/api/companies/${company.id}/settings` : cur[0] === 'groups' ? `/api/companies/${company.id}/groups` : '/api/reference';
    api(url).then(setData).catch(e => setErr(e.message));
  }, [cur[0], company?.id]);
  let last = '';
  return <>
    <div className="path">Settings › <b>{cur[1]}</b></div>
    <div className="ph"><div><h1>{cur[1]}</h1><p>{company?.name} · {cur[0] === 'settings' ? 'the owner can change the settings in use; the rest are coming with their features' : 'reference'}</p></div></div>
    <div className="cd"><div className="tabs">{TABS.map(t => <button key={t[0]} className={t[0] === cur[0] ? 'on' : ''} onClick={() => go(t[2])}>{t[1]}</button>)}</div>
      <div className="tw">{err ? <div className="empty">Could not load: {err}</div> : !data ? <div className="empty">Loading…</div> :
        cur[0] === 'settings' ? <table><thead><tr><th>Section</th><th>Setting</th><th>Value</th><th>Key</th></tr></thead><tbody>
          {data.map((x: any) => { const sec = x.section !== last ? (last = x.section) : ''; const v = typeof x.value === 'boolean' ? (x.value ? 'Yes' : 'No') : x.value === '' ? '—' : typeof x.value === 'object' ? 'Set on its own screen' : String(x.value);
            return <tr key={x.key}><td><b>{sec}</b></td><td className="wr">{x.label}{x.help && <><br /><small className="note">{x.help}</small></>}</td><td>{x.editable ? <SettingInput x={x} onSaved={(m) => toast(m)} /> : <>{v}<br />{x.key === 'acc.lock_date' ? <small className="note">Change in Lock Period (PC02)</small> : x.key === 'acc.closing_stock' ? null : <small className="note">Coming with its feature</small>}</>}</td><td className="code">{x.key}</td></tr>; })}</tbody></table>
        : cur[0] === 'groups' ? <table><thead><tr><th>Group</th><th>Under</th><th>Nature</th><th>Affects gross profit</th><th>Schedule III head</th></tr></thead><tbody>
          {data.map((g: any) => <tr key={g.id}><td>{g.parent ? <span style={{ paddingInlineStart: 14 }}>{g.name}</span> : <b>{g.name}</b>}</td><td>{g.parent || 'Primary'}</td><td>{N[g.nature]}</td><td>{g.affects_gross ? 'Yes' : 'No'}</td><td className="code">{g.schedule3}</td></tr>)}</tbody></table>
        : cur[0] === 'reference' ? <div className="g3" style={{ padding: 14 }}>
          <div className="cd"><h2 data-sn="1">GST states ({data.states.length})</h2><div className="tw"><table><thead><tr><th>Code</th><th>State</th></tr></thead><tbody>{data.states.map((x: any) => <tr key={x.code}><td className="code">{x.code}</td><td>{x.name}{x.is_ut && <> <span className="pill">UT</span></>}</td></tr>)}</tbody></table></div></div>
          <div className="cd"><h2 data-sn="2">GST rates ({data.gstRates.length})</h2><div className="tw"><table><thead><tr><th className="num">Rate</th><th>From</th><th>To</th><th>Note</th></tr></thead><tbody>{data.gstRates.map((g: any) => <tr key={g.rate + g.valid_from}><td className="num">{g.rate}%</td><td>{dmy(g.valid_from)}</td><td>{dmy(g.valid_to)}</td><td className="wr">{g.note}</td></tr>)}</tbody></table></div></div>
          <div className="cd"><h2 data-sn="3">Units, UQC ({data.units.length})</h2><div className="tw"><table><thead><tr><th>Code</th><th>Unit</th></tr></thead><tbody>{data.units.map((u: any) => <tr key={u.code}><td className="code">{u.code}</td><td>{u.name}</td></tr>)}</tbody></table></div></div></div>
        : <table><thead><tr><th>Role</th><th>What they can do</th></tr></thead><tbody>{data.roles.map((r: any) => <tr key={r.code}><td><b>{r.name}</b></td><td>{r.description}</td></tr>)}</tbody></table>}
      </div></div>
  </>;
}

// AUT1 Audit Trail Summary, AUT2 Entries Changed, AUT3 Masters and Settings, AUT4 Entered Late (PLT-33): the edit log
// as the statutory auditor needs it under the Companies Act (Accounts Rules 3(1), Audit Rules 11(g)), with an
// integrity check and one Excel workbook.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { AUT1: 'Audit Trail Summary', AUT2: 'Entries Changed', AUT3: 'Masters and Settings', AUT4: 'Entered Late' };
const today = () => new Date().toLocaleDateString('en-CA');
const fyStart = () => { const [y, m] = today().split('-').map(Number); return `${m >= 4 ? y : y - 1}-04-01`; };
const rs = (n: number) => (n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function AuditReportScreens({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'AUT1';
  const [from, setFrom] = useState(fyStart()); const [to, setTo] = useState(today()); const [late, setLate] = useState('7');
  const { data: r, err, reload } = useLoad<any>(`/api/audit-trail/report?from=${from}&to=${to}&late_days=${encodeURIComponent(late)}`);
  const [busy, setBusy] = useState(false);
  const verify = async () => { setBusy(true); try { const v = await send('POST', '/api/audit-trail/verify', {}); toast(v.ok ? `All ${v.rows} rows and ${v.seals} seals match` : 'Mismatch found: see the integrity box'); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const Fields = ({ f }: { f: any[] }) => <>{f.map((x, i) => <div key={i} className="dif"><small>{x.field}</small> <s>{x.from || '(blank)'}</s> → <b>{x.to || '(blank)'}</b></div>)}</>;

  return <div>
    <div className="path">Reports › Review › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'AUT1' ? 'The edit log as the auditor reports on it (Companies Act: Accounts Rules 3(1), Audit Rules 11(g)): it cannot be switched off, every change keeps the values before and after, and the integrity check shows the log has not been altered.'
      : t === 'AUT2' ? 'Every change to a voucher, invoice, order or stock entry after it was saved, field by field, and every cancellation and deletion with its reason.'
      : t === 'AUT3' ? 'Changes to ledgers, items, employees, GST registrations, users and access, number series, company settings, lock dates and year closing.'
      : 'Entries made long after the date they carry (back-dated), with who entered them and when.'}</p></div>
      <div className="tools rp-bar"><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} />
        {t === 'AUT4' && <input className="in num" title="Days after the entry date" inputMode="numeric" value={late} onChange={e => setLate(e.target.value)} />}
        <button className="btn" disabled={busy} onClick={verify}>Check Integrity</button>
        <a className="btn p" href={`/api/audit-trail/export?from=${from}&to=${to}&late_days=${encodeURIComponent(late)}`} download>Excel for Auditor</a></div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {!r && !err && <div className="cd empty">Loading…</div>}

    {r && t === 'AUT1' && <>
      <section className="kp"><div><small>Log rows</small><b>{rs(r.totals.rows)}</b></div><div><small>Entries created</small><b>{rs(r.totals.created)}</b></div><div><small>Changed after saving</small><b>{rs(r.totals.changed)}</b></div>
        <div><small>Cancelled or deleted</small><b>{rs(r.totals.cancelled)}</b></div><div><small>Entered late</small><b>{rs(r.totals.late)}</b></div><div><small>Integrity</small><b className={r.integrity.ok ? 'ok' : 'bad'}>{r.integrity.ok ? 'Matches' : 'Mismatch'}</b></div></section>
      <div className="cd"><h2 data-sn="1">Statement for the Auditor</h2><ul className="notes">{r.statement.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul></div>
      <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="2">By Record and Action</h2><div className="tw"><table className="rp"><thead><tr><th>Record</th><th>Action</th><th className="num">Rows</th></tr></thead>
        <tbody>{r.by_entity.length ? r.by_entity.map((x: any, i: number) => <tr key={i}><td>{x.record}</td><td>{x.action_name}</td><td className="num">{rs(x.n)}</td></tr>) : <tr><td colSpan={3} className="empty">Nothing in these dates.</td></tr>}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="3">By User</h2><div className="tw"><table className="rp"><thead><tr><th>User</th><th className="num">Rows</th><th className="num">Changes</th><th>From – to</th></tr></thead>
          <tbody>{r.by_user.map((x: any, i: number) => <tr key={i}><td>{x.name}{x.email && <small>{x.email}</small>}</td><td className="num">{rs(x.n)}</td><td className="num">{rs(x.changes)}</td><td>{ddmmyyyy(x.first)} – {ddmmyyyy(x.last)}</td></tr>)}</tbody></table></div></div>
          <div className="cd"><h2 data-sn="4">Integrity</h2><dl className="kv"><dt>Rows (all time)</dt><dd>{rs(r.integrity.rows)}</dd><dt>Seals</dt><dd>{r.integrity.seals}, up to row {r.integrity.sealed_upto}</dd>
            <dt>Rows not matching</dt><dd>{r.integrity.bad_rows.length}</dd><dt>Seals not matching</dt><dd>{r.integrity.broken_seals.length}</dd><dt>Vouchers without a log row</dt><dd>{r.missing.length}</dd></dl>
            {r.missing.length > 0 && <div className="tw"><table className="rp"><tbody>{r.missing.map((m: any) => <tr key={m.id}><td>{m.number ?? '(draft)'}</td><td>{m.type}</td><td>{ddmmyyyy(m.date)}</td></tr>)}</tbody></table></div>}</div></div></div>
    </>}

    {r && t === 'AUT2' && <div className="cd"><h2 data-sn="5">Entries Changed, Cancelled or Deleted</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>By</th><th>Entry</th><th>Action</th><th>What changed</th></tr></thead>
      <tbody>{r.changes.length ? r.changes.map((x: any) => <tr key={x.id}><td>{x.at.slice(0, 10).split('-').reverse().join('-')} {x.at.slice(11)}</td><td>{x.by}</td><td><b>{x.number ?? ''}</b><small>{[x.doc_type, x.doc_date && ddmmyyyy(x.doc_date)].filter(Boolean).join(' · ')}</small></td>
        <td>{x.action}{x.reason && <small>{x.reason}</small>}</td><td className="wr"><Fields f={x.fields} /></td></tr>) : <tr><td colSpan={5} className="empty">No entry was changed in these dates.</td></tr>}</tbody></table></div></div>}

    {r && t === 'AUT3' && <div className="cd"><h2 data-sn="6">Master and Setting Changes</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>By</th><th>Record</th><th>Action</th><th>What changed</th></tr></thead>
      <tbody>{r.masters.length ? r.masters.map((x: any) => <tr key={x.id}><td>{x.at.slice(0, 10).split('-').reverse().join('-')} {x.at.slice(11)}</td><td>{x.by}</td><td><b>{x.name}</b><small>{x.record}</small></td><td>{x.action}</td><td className="wr"><Fields f={x.fields} /></td></tr>)
        : <tr><td colSpan={5} className="empty">No master or setting was changed in these dates.</td></tr>}</tbody></table></div></div>}

    {r && t === 'AUT4' && <div className="cd"><h2 data-sn="7">Entered More Than {r.late_days} Days After Their Date</h2><div className="tw"><table className="rp"><thead><tr><th>Entry</th><th>Dated</th><th>Entered</th><th className="num">Days late</th><th>By</th><th className="num">Total</th></tr></thead>
      <tbody>{r.late.length ? r.late.map((x: any, i: number) => <tr key={i}><td><b>{x.number ?? ''}</b><small>{x.type}</small></td><td>{ddmmyyyy(x.date)}</td><td>{x.entered.slice(0, 10).split('-').reverse().join('-')} {x.entered.slice(11)}</td><td className="num">{x.days}</td><td>{x.by}</td><td className="num">{x.total != null ? rs(x.total) : ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">Nothing entered late in these dates.</td></tr>}</tbody></table></div></div>}
  </div>;
}

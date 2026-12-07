// AD01 Add-ons (PLT-19): ready-made sets of fields and reports for a trade, installed per company; install from a file; export this set-up.
import { Fragment, useRef, useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const KIND: Record<string, string> = { ledger: 'Ledgers', item: 'Items', voucher: 'Vouchers and invoices', trade_doc: 'Orders and challans', lead: 'Leads' };

export function Addons({ toast, company }: Ctx) {
  const { data, err, reload } = useLoad<any>('/api/addons'); const [msg, setMsg] = useState(''); const [open, setOpen] = useState(''); const file = useRef<HTMLInputElement>(null);
  const go = async (fn: () => Promise<any>, done: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(done(r)); reload(); } catch (e: any) { setMsg(e.message); } };
  const made = (r: any) => `${r.fields.length} field${r.fields.length === 1 ? '' : 's'} and ${r.reports.length} report${r.reports.length === 1 ? '' : 's'} added${r.skipped.length ? ` (${r.skipped.length} already there)` : ''}`;
  const fromFile = (f?: File) => { if (!f) return; if (f.size > 200_000) { setMsg('The file is too large for an add-on'); return; }
    f.text().then(t => go(() => send('POST', '/api/addons/file', { manifest: t }), r => 'Installed from file: ' + made(r))); if (file.current) file.current.value = ''; };
  const exportSetup = async () => { try { const m = await send('GET', '/api/addons/export'); const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(m, null, 1)], { type: 'application/json' })); a.download = `${m.key}.numera-addon.json`; a.click(); URL.revokeObjectURL(a.href); toast(`Exported ${m.fields.length} fields and ${m.reports.length} reports`); } catch (e: any) { setMsg(e.message); } };
  if (err) return <div className="cd empty">{err}</div>;
  return <div>
    <div className="path">Settings › Setup › <b>Add-ons</b></div>
    <div className="ph"><div><h1>Add-ons</h1><p>Ready-made sets of extra fields and reports for your trade. Installing one adds the fields to the screens (and to the invoice print where marked) and the reports to Report Builder; removing it takes them away again, keeping any values already filled in. Add-ons hold no program code, so a file from your CA or another branch is safe to install.</p></div>
      <div className="tools"><button className="btn" onClick={exportSetup}>Export {company?.name ? 'This Set-up' : 'Set-up'}</button><button className="btn" onClick={() => file.current?.click()}>Install from File</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Add-on file" onChange={e => fromFile(e.target.files?.[0])} /></div></div>
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    {data?.installed.length > 0 && <div className="cd"><h2 data-sn="1">Installed</h2><div className="tw"><table className="rp"><thead><tr><th>Add-on</th><th>From</th><th className="num">Fields</th><th className="num">Reports</th><th>Installed</th><th></th></tr></thead><tbody>
      {data.installed.map((a: any) => <tr key={a.id}><td><b>{a.name}</b><small>{a.description}{a.skipped.length ? ` · already there before: ${a.skipped.join('; ')}` : ''}</small></td><td>{a.source === 'file' ? 'File' : 'Catalogue'}</td><td className="num">{a.fields}</td><td className="num">{a.reports}</td>
        <td>{a.installed_on}<small>{a.installed_by}</small></td><td className="row-act"><button className="btn t" onClick={() => go(() => send('POST', `/api/addons/${a.id}/remove`, {}), r => `${a.name} removed${r.kept ? `; ${r.kept} field${r.kept > 1 ? 's' : ''} with values switched off, not deleted` : ''}`)}>Remove</button></td></tr>)}
    </tbody></table></div></div>}
    <div className="cd"><h2 data-sn="2">Catalogue</h2><div className="tw"><table className="rp"><thead><tr><th>Add-on</th><th>Adds</th><th></th></tr></thead><tbody>
      {data ? data.catalogue.map((m: any) => <Fragment key={m.key}><tr className="click" onClick={() => setOpen(open === m.key ? '' : m.key)}><td><b>{m.name}</b> <span className="note">· {m.for}</span><small>{m.description}</small></td>
        <td>{m.fields.length} fields{m.reports.length ? `, ${m.reports.length} report${m.reports.length > 1 ? 's' : ''}` : ''}</td>
        <td className="row-act">{m.installed ? <span className="pill ok">Installed</span> : <button className="btn t" onClick={e => { e.stopPropagation(); go(() => send('POST', '/api/addons/install/' + m.key, {}), r => `${m.name}: ${made(r)}`); }}>Install</button>}</td></tr>
        {open === m.key && <tr><td colSpan={3}><small>{Object.entries(m.fields.reduce((a: any, f: any) => { (a[f.entity] ??= []).push(f.label + (f.on_print ? ' (printed)' : '')); return a; }, {})).map(([k, v]: any) => `${KIND[k]}: ${v.join(', ')}`).join(' · ')}{m.reports.length ? ' · Reports: ' + m.reports.map((r: any) => r.name).join(', ') : ''}</small></td></tr>}</Fragment>)
        : <tr><td colSpan={3} className="empty">Loading…</td></tr>}
    </tbody></table></div></div>
  </div>;
}

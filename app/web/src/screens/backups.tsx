// BK01 Backup and Restore (PLT-12): automatic daily backups, backups on demand, download, and restore as a copy.
import { useState } from 'react';
import { send, useLoad } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const KIND: Record<string, string> = { auto: 'Automatic', manual: 'Made by hand', before_restore: 'Before restore' };
const size = (b: number) => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const when = (s: string) => new Date(s).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });

export function Backups({ toast, go, company }: Ctx) {
  const { data: list, reload, err } = useLoad<any[]>('/api/backups');
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState<any>(null);
  const [file, setFile] = useState<{ name: string; content: string } | null>(null); const [name, setName] = useState('');
  const act = async (k: string, f: () => Promise<any>) => { setBusy(k); setMsg(''); try { await f(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const now = () => act('now', async () => { const r = await send('POST', '/api/backups'); toast(`Backup made: ${r.rows.toLocaleString('en-IN')} records`); reload(); });
  const restore = (body: any) => act('restore', async () => { const r = await send('POST', '/api/backups/restore', { ...body, name: name.trim() || undefined }); setDone(r); setFile(null); setName(''); toast('Restored as ' + r.name); });
  const remove = (id: string) => act(id, async () => { await send('DELETE', `/api/backups/${id}`); reload(); });
  const open = (id: string) => send('POST', '/api/session/company', { company_id: id }).then(() => { location.hash = '#/home'; location.reload(); }).catch(e => setMsg(e.message));
  return <>
    <div className="path">Settings › Setup › <b>Backup and Restore</b></div>
    <div className="ph"><div><h1>Backup and Restore</h1><p>{company?.name}: a backup is made every day on its own. Restoring never overwrites these books: it adds a copy of the company beside them.</p></div>
      <div className="tools"><button className="btn" onClick={() => go('CO01')}>Backup Settings</button><button className="btn p" disabled={!!busy} onClick={now}>{busy === 'now' ? 'Backing Up…' : 'Back Up Now'}</button></div></div>
    {msg && <p className="err-line">{msg}</p>}
    {done && <div className="cd"><h2 data-sn="1">Restored</h2><p className="cd-pad">{done.name} was added with {done.rows.toLocaleString('en-IN')} records from the backup of {when(done.made_at)}. The books you were in are unchanged.</p>
      <p className="cd-pad"><button className="btn" onClick={() => open(done.company_id)}>Open {done.name}</button></p></div>}
    <div className="cd"><h2 data-sn="2">Backups of This Company</h2>
      {err ? <p className="cd-pad note">{err}</p> : !list ? <p className="cd-pad note">Loading…</p> : !list.length ? <p className="cd-pad note">No backup yet. The first automatic backup is made within the hour, or press Back Up Now.</p>
        : <div className="tw"><table className="rp"><thead><tr><th>Made On</th><th>Kind</th><th>By</th><th className="num">Records</th><th className="num">Size</th><th /></tr></thead>
          <tbody>{list.map(b => <tr key={b.id}><td>{when(b.created_at)}</td><td>{KIND[b.kind]}</td><td>{b.by || 'Numera'}</td><td className="num">{b.rows.toLocaleString('en-IN')}</td><td className="num">{size(b.bytes)}</td>
            <td className="row-act"><a className="btn t" href={`/api/backups/${b.id}/download`}>Download</a><button className="btn t" disabled={!!busy} onClick={() => restore({ backup_id: b.id })}>Restore as Copy</button>
              {b.kind !== 'auto' && <button className="btn t" disabled={!!busy} onClick={() => remove(b.id)}>Remove</button>}</td></tr>)}</tbody></table></div>}</div>
    <div className="cd"><h2 data-sn="3">Restore From a File</h2><div className="imp-f">
      <p className="note">Choose a .numera-backup file downloaded earlier from this account. It is added as a new company; switch to it from the company name at the top left.</p>
      <div className="imp-row"><label className="btn">{file ? 'Choose Another File' : 'Choose Backup File'}<input type="file" accept=".numera-backup,.gz" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFile({ name: f.name, content: await b64(f) }); }} /></label>
        {file && <span className="code">{file.name}</span>}</div>
      <label className="rp-d"><span>Name of the copy</span><input className="in" value={name} placeholder={`${company?.name || 'Company'} (restored …)`} onChange={e => setName(e.target.value)} style={{ width: 320 }} /></label>
      <div><button className="btn" disabled={!file || !!busy} onClick={() => file && restore({ content: file.content })}>{busy === 'restore' ? 'Restoring…' : 'Restore as New Company'}</button></div>
    </div></div>
  </>;
}

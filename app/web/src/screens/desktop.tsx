// DSK1 This Computer (EDN-03/04/05): desktop edition data folder, office server mode, AI key, cloud copy.
// SYN1 Desktop Sync Keys (EDN-05, cloud side): keys that let a desktop keep an encrypted copy here.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const kb = (n: number | null) => n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
const when = (s: string | null) => s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'never';
const DOWNLOAD = 'https://github.com/ManasPradhan-Lab/Numera/actions/workflows/desktop.yml';

function ThisComputer({ toast }: Ctx) {
  const { data: d, err, reload } = useLoad<any>('/api/desktop');
  const [url, setUrl] = useState(''); const [key, setKey] = useState(''); const [every, setEvery] = useState(''); const [ai, setAi] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const run = async (f: () => Promise<any>, ok: string) => { setBusy(true); setMsg(''); try { const r = await f(); toast(typeof ok === 'string' ? ok : 'Done'); reload(); return r; } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  if (err || (d && !d.desktop)) return <div>
    <div className="path">Settings › Setup › <b>This Computer</b></div>
    <div className="ph"><div><h1>This Computer</h1><p>You are using the online Numera. The desktop app keeps the books on your own computer, works without internet, and can serve the other computers in your office.</p></div></div>
    <div className="cd"><h2 data-sn="1">Desktop app</h2><dl className="kv"><dt>Windows and Mac</dt><dd>Installers are built from the Numera source on GitHub (<a href={DOWNLOAD} target="_blank" rel="noreferrer">desktop builds</a>).</dd>
      <dt>Keep a cloud copy</dt><dd>Make a sync key under Settings › Desktop Sync Keys and enter it in the desktop app.</dd></dl></div></div>;
  if (!d) return null;
  const s = d.sync;
  return <div>
    <div className="path">Settings › Setup › <b>This Computer</b></div>
    <div className="ph"><div><h1>This Computer</h1><p>Numera desktop {d.version} on {d.computer}. Your books are kept in the data folder below, in Numera's own database; nothing leaves this computer unless you turn on the cloud copy or use the AI helpers.</p></div></div>
    {msg && <div className="cd"><ul className="errs"><li>{msg}</li></ul></div>}
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="2">Data</h2><dl className="kv"><dt>Data folder</dt><dd className="code">{d.data_dir}</dd><dt>Backups</dt><dd>Settings › Backup and Restore makes daily backups inside Numera; copy the data folder too when you change computers.</dd></dl>
        {(window as any).numeraDesk && <div className="foot"><span className="r"></span><button className="btn" onClick={() => (window as any).numeraDesk.openData()}>Open Data Folder</button></div>}</div>
      <div className="cd"><h2 data-sn="3">Office server</h2>
        <p className="note cd-pad">{d.mode === 'server' ? 'Other computers on the office network can use these books. Install Numera on them and choose Use Office Server, or open the address below in a browser. Only office-network (private) addresses are allowed.' : 'Only this computer uses these books. Turn this on to let other computers in the office use them too.'}</p>
        {d.mode === 'server' && <dl className="kv"><dt>Address for other computers</dt><dd>{d.addresses.length ? d.addresses.map((a: string) => <div key={a} className="code"><b>{a}</b></div>) : 'No network found'}</dd></dl>}
        <div className="foot"><span className="r note">Takes effect when Numera is started again.</span>
          <button className="btn p" disabled={busy} onClick={() => run(() => send('PUT', '/api/desktop/mode', { mode: d.mode === 'server' ? 'local' : 'server' }), 'Saved: close and open Numera again')}>{d.mode === 'server' ? 'This Computer Only' : 'Make This the Office Server'}</button></div></div>
      <div className="cd"><h2 data-sn="4">AI helpers on this computer</h2><div className="fg one"><label className="fld"><span>Anthropic API key {d.ai_key_set ? '(set)' : '(not set)'}</span><input className="in" type="password" value={ai} placeholder={d.ai_key_set ? 'Leave empty to keep' : 'sk-ant-…'} onChange={e => setAi(e.target.value)} /></label></div>
        <div className="foot"><span className="r"></span>{d.ai_key_set && <button className="btn" disabled={busy} onClick={() => run(() => send('PUT', '/api/desktop/ai-key', { key: '' }), 'AI key removed')}>Remove</button>}<button className="btn p" disabled={busy || !ai} onClick={() => run(() => send('PUT', '/api/desktop/ai-key', { key: ai }).then(r => { setAi(''); return r; }), 'AI key kept on this computer')}>Keep Key</button></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="5">Cloud copy <span className={'pill ' + (s.on ? 'ok' : '')}>{s.on ? 'On' : 'Off'}</span></h2>
        <p className="note cd-pad">Off unless you turn it on. When on, an encrypted copy of this company's books goes to your online Numera every few hours if anything changed. Only this computer and the sync key can open it; the online service cannot read it. A new computer can restore the latest copy.</p>
        {s.on && <dl className="kv"><dt>Cloud</dt><dd>{s.url}</dd><dt>Key</dt><dd className="code">{s.key_hint}</dd><dt>Last copy</dt><dd>{when(s.last_at)}{s.last_size ? `, ${kb(s.last_size)}` : ''}</dd>{s.last_error && <><dt>Last problem</dt><dd className="bad">{s.last_error}</dd></>}</dl>}
        <div className="fg"><label className="fld"><span>Online Numera address</span><input className="in" value={url} placeholder={s.url || 'https://…'} onChange={e => setUrl(e.target.value)} /></label>
          <label className="fld"><span>Sync key</span><input className="in" type="password" value={key} placeholder={s.key_set ? 'Leave empty to keep' : 'nsk_…'} onChange={e => setKey(e.target.value)} /></label>
          <label className="fld"><span>Every (hours)</span><input className="in" type="number" min={1} max={168} value={every} placeholder={String(s.every_hours)} onChange={e => setEvery(e.target.value)} /></label></div>
        <div className="foot"><span className="r"></span>
          {s.on && <><button className="btn" disabled={busy} onClick={() => run(() => send('PUT', '/api/desktop/sync', { on: false }), 'Cloud copy off')}>Turn Off</button><button className="btn" disabled={busy} onClick={() => run(() => send('POST', '/api/desktop/sync/now'), 'Copy uploaded')}>Copy Now</button></>}
          <button className="btn p" disabled={busy || (!s.on && (!url || !key))} onClick={() => run(() => send('PUT', '/api/desktop/sync', { url, key, every_hours: Number(every) || undefined }), 'Cloud copy on for this company')}>{s.on ? 'Save' : 'Turn On'}</button></div></div>
        <div className="cd"><h2 data-sn="6">Restore from the cloud</h2><p className="note cd-pad">On a new computer: enter the address and sync key above (or the ones in use), and the latest copy is put back here as a new company.</p>
          <div className="foot"><span className="r"></span><button className="btn" disabled={busy || (!s.key_set && (!url || !key))} onClick={() => run(() => send('POST', '/api/desktop/sync/restore', { url, key }), 'Restored: choose it under Select Company')}>Restore Latest Copy</button></div></div></div></div>
  </div>;
}

function SyncKeys({ toast }: Ctx) {
  const { data: keys, reload } = useLoad<any[]>('/api/sync/keys'); const { data: copies, reload: reC } = useLoad<any[]>('/api/sync/copies');
  const [label, setLabel] = useState(''); const [made, setMade] = useState<any>(null);
  const make = async () => { try { setMade(await send('POST', '/api/sync/keys', { label })); setLabel(''); reload(); } catch (e: any) { toast(e.message); } };
  const revoke = async (id: string) => { try { await send('DELETE', `/api/sync/keys/${id}`); reload(); reC(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Settings › Setup › <b>Desktop Sync Keys</b></div>
    <div className="ph"><div><h1>Desktop Sync Keys</h1><p>A desktop Numera can keep an encrypted copy of its books here. Make a key, then enter this site's address and the key in the desktop app (Settings › This Computer). The key is shown once; only its fingerprint is kept, so the copies cannot be read here.</p></div></div>
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="7">New key</h2><div className="fg one"><label className="fld"><span>Which computer is it for?</span><input className="in" value={label} placeholder="Shop counter PC" onChange={e => setLabel(e.target.value)} /></label></div>
      {made && <dl className="kv"><dt>Key for {made.label}</dt><dd className="code"><b>{made.key}</b><small>Copy it now: it will not be shown again.</small></dd><dt>Address</dt><dd className="code">{location.origin}</dd></dl>}
      <div className="foot"><span className="r"></span><button className="btn p" onClick={make}>Make Key</button></div></div>
      <div className="cd"><h2 data-sn="8">Keys</h2><div className="tw"><table className="rp"><thead><tr><th>Computer</th><th>Made</th><th>Last used</th><th className="n">Copies</th><th></th></tr></thead>
        <tbody>{keys?.length ? keys.map(k => <tr key={k.id}><td>{k.label}{k.revoked && <span className="pill">Revoked</span>}</td><td>{k.created}</td><td>{k.last_seen ?? ''}</td><td className="n">{k.copies}</td><td>{!k.revoked && <button className="btn" onClick={() => revoke(k.id)}>Revoke</button>}</td></tr>)
          : <tr><td colSpan={5} className="empty">No keys yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="9">Copies kept</h2><div className="tw"><table className="rp"><thead><tr><th>Uploaded</th><th>From</th><th className="n">Size</th></tr></thead>
        <tbody>{copies?.length ? copies.map(c => <tr key={c.id}><td>{c.uploaded}</td><td>{c.source_name}<small>{c.label}{c.device ? ` · ${c.device}` : ''}</small></td><td className="n">{kb(c.size)}</td></tr>) : <tr><td colSpan={3} className="empty">No copies yet. The last 10 per key are kept.</td></tr>}</tbody></table></div></div></div></div>
  </div>;
}

export function DesktopScreens(c: Ctx) { return c.tab === 'SYN1' ? <SyncKeys {...c} /> : <ThisComputer {...c} />; }

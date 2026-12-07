// API1 API and Webhooks (PLT-08): keys for other apps, webhooks for events, and the API reference. Owner only.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const ST: Record<string, string> = { sent: 'ok', pending: 'warn', failed: 'bad' };

export function Integrations({ toast }: Ctx) {
  const { data, err, reload } = useLoad<any>('/api/integrations');
  const [k, setK] = useState({ name: '', scope: 'read' }); const [shown, setShown] = useState<{ label: string; value: string } | null>(null);
  const [w, setW] = useState<{ url: string; events: string[] }>({ url: '', events: ['voucher.insert'] }); const [msg, setMsg] = useState('');
  const go = async (fn: () => Promise<any>, done?: string) => { setMsg(''); try { const r = await fn(); if (done) toast(done); reload(); return r; } catch (e: any) { setMsg(e.message); } };
  const addKey = () => go(async () => { const r = await send('POST', '/api/integrations/keys', k); setShown({ label: `API key "${k.name}"`, value: r.token }); setK({ name: '', scope: 'read' }); });
  const addHook = () => go(async () => { const r = await send('POST', '/api/integrations/webhooks', w); setShown({ label: 'Webhook signing secret', value: r.secret }); setW({ url: '', events: ['voucher.insert'] }); });
  const act = (id: string, a: string) => go(() => send('POST', `/api/integrations/webhooks/${id}/${a}`, {}), a === 'test' ? 'Test event sent' : undefined);
  if (err) return <div className="cd empty">{err}</div>;
  const origin = location.origin;
  return <div>
    <div className="path">Settings › Setup › <b>API and Webhooks</b></div>
    <div className="ph"><div><h1>API and Webhooks</h1><p>Connect a shop website, a bank feed or any other app. An API key lets the app read (or also write) this company's books as you; a webhook tells the app the moment an invoice, voucher, customer or item is saved.</p></div></div>
    {shown && <div className="cd"><h2 data-sn="1">{shown.label}</h2><p className="note cd-pad">Copy it now and keep it safe: it is not shown again. Anyone with it can use the books as allowed.</p>
      <div className="fg"><label className="fld"><span>Copy this</span><input className="in code" readOnly value={shown.value} onFocus={e => e.target.select()} /></label></div>
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => navigator.clipboard?.writeText(shown.value).then(() => toast('Copied'))}>Copy</button><button className="btn" onClick={() => setShown(null)}>Close</button></div></div>}
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="cd"><h2 data-sn="2">API Keys</h2>
      <div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Key starts</th><th>Can</th><th>Made by</th><th>Last used</th><th></th></tr></thead>
        <tbody>{data?.keys.length ? data.keys.map((x: any) => <tr key={x.id} className={x.revoked ? 'mute' : ''}><td>{x.name}<small>made {x.created}</small></td><td className="code">{x.prefix}…</td><td>{x.scope === 'write' ? 'Read and write' : 'Read only'}</td><td>{x.user_name}</td>
          <td>{x.last_used || 'Never'}</td><td className="row-act">{x.revoked ? <span className="pill mute">Revoked</span> : <button className="btn t" onClick={() => go(() => send('POST', `/api/integrations/keys/${x.id}/revoke`, {}), 'Key revoked')}>Revoke</button>}</td></tr>)
          : <tr><td colSpan={6} className="empty">{data ? 'No keys yet.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <div className="fg"><label className="fld"><span>App name</span><input className="in" value={k.name} onChange={e => setK({ ...k, name: e.target.value })} placeholder="Shop website" /></label>
        <label className="fld"><span>It can</span><select className="in" value={k.scope} onChange={e => setK({ ...k, scope: e.target.value })}><option value="read">Read only</option><option value="write">Read and write (add invoices, receipts…)</option></select></label></div>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={addKey} disabled={!k.name.trim()}>Make Key</button></div></div>
    <div className="cd"><h2 data-sn="3">Webhooks</h2>
      <div className="tw"><table className="rp"><thead><tr><th>Address</th><th>Events</th><th className="num">Sent</th><th className="num">Waiting</th><th className="num">Failed</th><th></th></tr></thead>
        <tbody>{data?.hooks.length ? data.hooks.map((x: any) => <tr key={x.id} className={x.active ? '' : 'mute'}><td className="code">{x.url}</td><td>{x.events.map((e: string) => data.events[e] || e).join(', ')}</td><td className="num">{x.sent}</td><td className="num">{x.pending}</td><td className="num">{x.failed}</td>
          <td className="row-act"><button className="btn t" onClick={() => act(x.id, 'test')}>Test</button>{x.failed > 0 && <button className="btn t" onClick={() => act(x.id, 'retry')}>Retry</button>}<button className="btn t" onClick={() => act(x.id, x.active ? 'pause' : 'resume')}>{x.active ? 'Pause' : 'Resume'}</button><button className="btn t" onClick={() => act(x.id, 'delete')}>Delete</button></td></tr>)
          : <tr><td colSpan={6} className="empty">{data ? 'No webhooks yet.' : 'Loading…'}</td></tr>}</tbody></table></div>
      <div className="fg"><label className="fld wide"><span>Send to (https address)</span><input className="in" value={w.url} onChange={e => setW({ ...w, url: e.target.value })} placeholder="https://shop.example.com/numera-events" /></label></div>
      <div className="rb-cols">{data && Object.entries(data.events).map(([e, n]: any) => <label key={e} className={'chip' + (w.events.includes(e) ? ' on' : '')}><input type="checkbox" checked={w.events.includes(e)} onChange={() => setW({ ...w, events: w.events.includes(e) ? w.events.filter(x => x !== e) : [...w.events, e] })} />{n}</label>)}</div>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={addHook} disabled={!w.url.trim() || !w.events.length}>Add Webhook</button></div>
      {data?.deliveries.length > 0 && <><h3 className="cd-pad">Recent Deliveries</h3><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Event</th><th>Address</th><th>Status</th><th>Reply</th></tr></thead>
        <tbody>{data.deliveries.map((d: any) => <tr key={d.id}><td>{d.created}</td><td className="code">{d.event}</td><td className="code">{d.url}</td><td><span className={'pill ' + ST[d.status]}>{d.status === 'sent' ? 'Sent' : d.status === 'pending' ? `Retrying (${d.attempts})` : 'Failed'}</span></td><td>{d.http_status || ''} {d.error || ''}</td></tr>)}</tbody></table></div></>}</div>
    <div className="cd"><h2 data-sn="4">API Reference</h2>
      <p className="note cd-pad">Send the key in the header <span className="code">Authorization: Bearer nmk_…</span>. Requests and answers are JSON. Each webhook carries <span className="code">X-Numera-Signature: t=time,v1=HMAC-SHA256(secret, time + "." + body)</span>; check it before trusting the event.</p>
      <div className="tw"><table className="rp"><thead><tr><th>Method</th><th>Address</th><th>What it does</th></tr></thead>
        <tbody>{data?.docs.map(([m, p, t]: string[]) => <tr key={m + p}><td className="code">{m}</td><td className="code">{origin}{p}</td><td>{t}</td></tr>)}</tbody></table></div>
      <p className="note cd-pad code">curl -H "Authorization: Bearer nmk_…" {origin}/api/invoices?kind=sales</p></div>
  </div>;
}

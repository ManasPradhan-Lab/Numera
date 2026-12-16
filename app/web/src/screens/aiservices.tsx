// AIK1 AI Services (Settings › Setup): which AI APIs the company uses for Ask Numera answers, search by meaning and the AI helpers.
// Free by default; Claude, GPT, a local model (Ollama) or free tiers (Gemini, Groq, OpenRouter) are added and edited in a dialog.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Head = ({ title, text, children }: { title: string; text: string; children?: any }) => <div className="ph"><div><h1>{title}</h1><p>{text}</p></div><div className="tools rp-bar">{children}</div></div>;
const row = (fn: () => void) => ({ className: 'click', tabIndex: 0, onClick: fn, onKeyDown: (e: any) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } } });

const KIND: Record<string, string> = { anthropic: 'Claude (Anthropic)', openai: 'OpenAI-compatible', voyage: 'Voyage AI' };
export function AiServices({ toast }: Ctx) {
  const { data: d, reload } = useLoad<any>('/api/ai-services'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  if (!d) return <p className="empty">Loading…</p>;
  const pick = (p: any) => setF({ preset: p.key, name: p.name, kind: p.kind, base_url: p.base_url || '', chat_model: p.chat_model || '', embed_model: p.embed_model || '', free: p.free, key: '', note: p.note, needs_key: p.needs_key });
  const other = { key: 'other', name: 'Other (OpenAI-compatible)', kind: 'openai', base_url: '', chat_model: '', embed_model: '', free: false, note: 'Any service with an OpenAI-style /chat/completions address.' };
  const presets = [...d.presets, other];
  const close = () => { setF(null); setMsg(''); };
  const save = async () => { setMsg(''); try { const body: any = { ...f }; delete body.preset; delete body.note; delete body.needs_key; if (f.id && !f.key) delete body.key; const r = f.id ? await send('PUT', `/api/ai-services/${f.id}`, body) : await send('POST', '/api/ai-services', body); close(); reload(); toast('Saved'); test(r.id); } catch (e: any) { setMsg(e.message); } };
  const test = async (id: string) => { setBusy(id); try { const r = await send('POST', `/api/ai-services/${id}/test`); toast(r.ok ? 'Works: ' + r.note : 'Did not work: ' + r.note); } catch (e: any) { toast(e.message); } finally { setBusy(''); reload(); } };
  const del = async (id: string) => { try { await send('DELETE', `/api/ai-services/${id}`); close(); reload(); toast('Removed'); } catch (e: any) { toast(e.message); } };
  const job = async (purpose: string, v: string) => { try { await send('PUT', `/api/ai-services/jobs/${purpose}`, v === 'auto' || v === 'off' ? { mode: v } : { mode: 'provider', provider_id: v }); reload(); toast('Saved'); } catch (e: any) { toast(e.message); } };
  const fits = (j: string, s: any) => j === 'answers' ? s.kind !== 'voyage' && !!s.chat_model : j === 'embeddings' ? s.kind !== 'anthropic' && !!s.embed_model : s.kind === 'anthropic';
  const edit = (s: any) => d.owner && setF({ ...s, key: '' });
  return <div>
    <div className="path">Settings › Setup › <b>AI Services</b></div>
    <Head title="AI Services" text="Choose which AI does each job. With none, Ask Numera searches for free. Keys are stored encrypted.">
      {d.owner && <button className="btn p" onClick={() => pick(d.presets[0])}>Add a Service</button>}</Head>
    <div className="cd"><h2 data-sn="1">Who Does Each Job</h2><div className="tw"><table className="rp"><thead><tr><th>Job</th><th>Use</th><th>Now using</th></tr></thead><tbody>
      {d.jobs.map((j: any) => <tr key={j.key}><td><b>{j.name}</b><small>{j.about}</small></td>
        <td><select className="in" disabled={!d.owner} aria-label={j.name} value={j.mode === 'provider' ? j.provider_id : j.mode} onChange={e => job(j.key, e.target.value)}>
          <option value="auto">Automatic (free first)</option>{d.services.filter((s: any) => s.active && fits(j.key, s)).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="off">Off</option></select></td>
        <td>{j.using ? <>{j.using.name}<small>{j.using.model}{j.using.free ? ' · free' : ' · paid'}{j.using.from === 'env' ? ' · from server settings' : ''}</small></> : <span className="pill ok">{j.key === 'answers' ? 'Search only (free)' : j.key === 'embeddings' ? 'Words only (free)' : 'Not available'}</span>}</td></tr>)}
    </tbody></table></div></div>
    <div className="cd"><h2 data-sn="2">Services</h2><div className="tw"><table className="rp"><thead><tr><th>Service</th><th>Models</th><th>Key</th><th>Last test</th><th /></tr></thead><tbody>
      {d.services.length ? d.services.map((s: any) => <tr key={s.id} {...row(() => edit(s))} className={'click' + (s.active ? '' : ' off')}>
        <td><b>{s.name}</b><small>{KIND[s.kind]}{s.free ? ' · free' : ' · paid'}{s.active ? '' : ' · not in use'}</small></td>
        <td>{s.chat_model && <>Answers: {s.chat_model}</>}{s.embed_model && <small>Search: {s.embed_model}</small>}</td>
        <td>{s.key_set ? (s.key_ok ? s.key_hint : <span className="pill bad">Enter again</span>) : <small>none</small>}</td>
        <td>{s.tested_at ? <span className={'pill ' + (s.test_ok ? 'ok' : 'bad')}>{s.test_ok ? 'Works' : 'Failed'}</span> : <small>not tested</small>}{s.test_note && <small className="aik-note">{s.test_note}</small>}</td>
        <td className="num aik-acts">{d.owner && <button className="btn t" onClick={e => { e.stopPropagation(); edit(s); }}>Edit</button>}<button className="btn t" disabled={busy === s.id} onClick={e => { e.stopPropagation(); test(s.id); }}>{busy === s.id ? 'Testing…' : 'Test'}</button></td></tr>)
        : <tr><td colSpan={5} className="empty">No services yet: Ask Numera searches for free.</td></tr>}
      {d.env.map((s: any) => <tr key={s.name}><td>{s.name}<small>{KIND[s.kind]}{s.free ? ' · free' : ' · paid'} · server .env</small></td><td>{s.chat_model && <>Answers: {s.chat_model}</>}{s.embed_model && <small>Search: {s.embed_model}</small>}</td><td colSpan={3}><small>Used when nothing here fits</small></td></tr>)}
    </tbody></table></div></div>
    {f && <div className="aik-bg" onClick={close}><div className="aik-dlg" role="dialog" aria-modal="true" aria-label={f.id ? 'Edit service' : 'Add a service'} onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <h2 data-sn="3">{f.id ? 'Edit Service' : 'Add a Service'}</h2>
      <div className="fg">
        {!f.id && <label className="fld wide"><span>Service</span><select className="in" autoFocus value={f.preset} onChange={e => pick(presets.find(p => p.key === e.target.value))}>
          {presets.map((p: any) => <option key={p.key} value={p.key}>{p.name}{p.free ? ' (free)' : ''}</option>)}</select>{f.note && <small className="note">{f.note}</small>}</label>}
        <label className="fld"><span>Name</span><input className="in" autoFocus={!!f.id} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Cost</span><select className="in" value={String(!!f.free)} onChange={e => setF({ ...f, free: e.target.value === 'true' })}><option value="true">Free (used first)</option><option value="false">Paid</option></select></label>
        {(f.preset === 'other' || f.id) && f.kind !== 'anthropic' && <label className="fld wide"><span>Address</span><input className="in" value={f.base_url || ''} onChange={e => setF({ ...f, base_url: e.target.value })} placeholder="https://…/v1" /></label>}
        <label className="fld wide"><span>API key {f.id && f.key_set ? `(saved ${f.key_hint}; leave empty to keep)` : ''}</span><input className="in" type="password" autoComplete="off" value={f.key} onChange={e => setF({ ...f, key: e.target.value })} /></label>
        {f.kind !== 'voyage' && <label className="fld"><span>Model for answers</span><input className="in" value={f.chat_model || ''} onChange={e => setF({ ...f, chat_model: e.target.value })} /></label>}
        {f.kind !== 'anthropic' && <label className="fld"><span>Model for search</span><input className="in" value={f.embed_model || ''} onChange={e => setF({ ...f, embed_model: e.target.value })} /></label>}
        {f.id && <label className="fld"><span>In use</span><select className="in" value={String(f.active)} onChange={e => setF({ ...f, active: e.target.value === 'true' })}><option value="true">Yes</option><option value="false">No</option></select></label>}
      </div>
      <Err msg={msg} /><div className="foot">{f.id && <button className="btn t" onClick={() => del(f.id)}>Remove</button>}<span className="r" /><button className="btn" onClick={close}>Cancel</button><button className="btn p" onClick={save}>Save and Test</button></div>
    </div></div>}
  </div>;
}

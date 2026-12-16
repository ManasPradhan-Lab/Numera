// AIK1 AI Services (Settings › Setup): which AI APIs the company uses for Ask Numera answers, search by meaning and the AI helpers.
// Free by default; Claude, a local model (Ollama) or free tiers (Gemini, Groq, OpenRouter) can be added and chosen per job.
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
  const pick = (p: any) => setF({ name: p.name, kind: p.kind, base_url: p.base_url || '', chat_model: p.chat_model || '', embed_model: p.embed_model || '', free: p.free, key: '', note: p.note, needs_key: p.needs_key });
  const save = async () => { setMsg(''); try { const body: any = { ...f }; if (f.id && !f.key) delete body.key; const r = f.id ? await send('PUT', `/api/ai-services/${f.id}`, body) : await send('POST', '/api/ai-services', body); setF(null); reload(); toast('Saved'); test(r.id); } catch (e: any) { setMsg(e.message); } };
  const test = async (id: string) => { setBusy(id); try { const r = await send('POST', `/api/ai-services/${id}/test`); toast(r.ok ? 'Works: ' + r.note : 'Did not work: ' + r.note); } catch (e: any) { toast(e.message); } finally { setBusy(''); reload(); } };
  const del = async (id: string) => { try { await send('DELETE', `/api/ai-services/${id}`); setF(null); reload(); toast('Removed'); } catch (e: any) { toast(e.message); } };
  const job = async (purpose: string, v: string) => { try { await send('PUT', `/api/ai-services/jobs/${purpose}`, v === 'auto' || v === 'off' ? { mode: v } : { mode: 'provider', provider_id: v }); reload(); toast('Saved'); } catch (e: any) { toast(e.message); } };
  const fits = (j: string, s: any) => j === 'answers' ? s.kind !== 'voyage' && !!s.chat_model : j === 'embeddings' ? s.kind !== 'anthropic' && !!s.embed_model : s.kind === 'anthropic';
  return <div>
    <div className="path">Settings › Setup › <b>AI Services</b></div>
    <Head title="AI Services" text="Connect the AI services Numera may use and choose which one does each job. Everything works without one: Ask Numera then searches at no cost. Free choices: a model on your own server (Ollama), or the free tiers of Gemini, Groq and OpenRouter. Claude gives the best answers and is the only one that reads bill photos and PDFs. Keys are stored encrypted and never shown again.">
      {d.owner && !f && <button className="btn p" onClick={() => pick(d.presets[0])}>Add a Service</button>}</Head>
    <div className="ent"><div className="col view">
      <div className="cd"><h2 data-sn="1">Who Does Each Job</h2><div className="tw"><table className="rp"><thead><tr><th>Job</th><th>Use</th><th>Now using</th></tr></thead><tbody>
        {d.jobs.map((j: any) => <tr key={j.key}><td><b>{j.name}</b><small>{j.about}</small></td>
          <td><select className="in" disabled={!d.owner} aria-label={j.name} value={j.mode === 'provider' ? j.provider_id : j.mode} onChange={e => job(j.key, e.target.value)}>
            <option value="auto">Automatic (free first)</option>{d.services.filter((s: any) => s.active && fits(j.key, s)).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="off">Off</option></select></td>
          <td>{j.using ? <>{j.using.name}<small>{j.using.model}{j.using.free ? ' · free' : ' · paid'}{j.using.from === 'env' ? ' · from server settings' : ''}</small></> : <span className="pill ok">{j.key === 'answers' ? 'Search only (free)' : j.key === 'embeddings' ? 'Words only (free)' : 'Not available'}</span>}</td></tr>)}
      </tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Services</h2><div className="tw"><table className="rp"><thead><tr><th>Service</th><th>Models</th><th>Key</th><th>Last test</th><th /></tr></thead><tbody>
        {d.services.length ? d.services.map((s: any) => <tr key={s.id} {...row(() => d.owner && setF({ ...s, key: '' }))} className={'click' + (s.active ? '' : ' off')}>
          <td><b>{s.name}</b><small>{KIND[s.kind]}{s.free ? ' · free' : ' · paid'}{s.base_url ? ' · ' + s.base_url : ''}</small></td>
          <td>{s.chat_model && <>Answers: {s.chat_model}</>}{s.embed_model && <small>Embeddings: {s.embed_model}</small>}</td>
          <td>{s.key_set ? (s.key_ok ? s.key_hint : <span className="pill bad">Enter again</span>) : <small>none</small>}</td>
          <td>{s.tested_at ? <span className={'pill ' + (s.test_ok ? 'ok' : 'bad')}>{s.test_ok ? 'Works' : 'Failed'}</span> : <small>not tested</small>}{s.test_note && <small>{s.test_note}</small>}</td>
          <td className="num"><button className="btn t" disabled={busy === s.id} onClick={e => { e.stopPropagation(); test(s.id); }}>{busy === s.id ? 'Testing…' : 'Test'}</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No services added. Numera uses the server's settings, if any, else free search only.</td></tr>}
        {d.env.map((s: any) => <tr key={s.name}><td>{s.name}<small>{KIND[s.kind]}{s.free ? ' · free' : ' · paid'} · set in the server's .env file</small></td><td>{s.chat_model && <>Answers: {s.chat_model}</>}{s.embed_model && <small>Embeddings: {s.embed_model}</small>}</td><td colSpan={3}><small>Used when nothing here fits</small></td></tr>)}
      </tbody></table></div></div></div>
      <div className="col view">{f ? <div className="cd"><h2 data-sn="3">{f.id ? 'Change Service' : 'Add a Service'}</h2>
        {!f.id && <div className="ask-presets">{d.presets.map((p: any) => <button key={p.key} className={'btn t' + (f.name === p.name ? ' on' : '')} onClick={() => pick(p)}>{p.name}{p.free ? ' · free' : ''}</button>)}</div>}
        {f.note && <p className="note cd-pad">{f.note}</p>}
        <div className="fg">
          <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
          <label className="fld"><span>Kind</span><select className="in" value={f.kind} disabled={!!f.id} onChange={e => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {f.kind !== 'anthropic' && <label className="fld wide"><span>Address (base URL)</span><input className="in" value={f.base_url || ''} onChange={e => setF({ ...f, base_url: e.target.value })} placeholder="http://localhost:11434/v1" /></label>}
          <label className="fld wide"><span>API key {f.id && f.key_set ? `(saved ${f.key_hint}; leave empty to keep)` : f.kind === 'openai' ? '(not needed for Ollama)' : ''}</span><input className="in" type="password" autoComplete="off" value={f.key} onChange={e => setF({ ...f, key: e.target.value })} /></label>
          {f.kind !== 'voyage' && <label className="fld"><span>Model for answers</span><input className="in" value={f.chat_model || ''} onChange={e => setF({ ...f, chat_model: e.target.value })} /></label>}
          {f.kind !== 'anthropic' && <label className="fld"><span>Model for embeddings</span><input className="in" value={f.embed_model || ''} onChange={e => setF({ ...f, embed_model: e.target.value })} /></label>}
          <label className="fld"><span>Cost</span><select className="in" value={String(!!f.free)} onChange={e => setF({ ...f, free: e.target.value === 'true' })}><option value="true">Free (used first on Automatic)</option><option value="false">Paid</option></select></label>
          {f.id && <label className="fld"><span>In use</span><select className="in" value={String(f.active)} onChange={e => setF({ ...f, active: e.target.value === 'true' })}><option value="true">Yes</option><option value="false">No</option></select></label>}
        </div>
        <Err msg={msg} /><div className="foot">{f.id && <button className="btn t" onClick={() => del(f.id)}>Remove</button>}<span className="r" /><button className="btn" onClick={() => { setF(null); setMsg(''); }}>Cancel</button><button className="btn p" onClick={save}>Save and Test</button></div></div>
        : <div className="cd"><h2 data-sn="4">How to Keep It Free</h2><div className="ask-a">{`1. Leave it as it is: Ask Numera finds the right help, screens, documents and notes by words, at no cost.
2. For written answers at no cost, install Ollama on the server (ollama pull qwen2.5:7b and nomic-embed-text) and add "Ollama on our server". A small server answers slowly; search by meaning works well.
3. Or use a free tier. Google Gemini is the easiest: get a free key at aistudio.google.com, press Google Gemini above and paste it; it does both written answers and search by meaning. Groq and OpenRouter (models ending in :free) do answers only. All have daily limits, and free tiers may use what is sent to improve their products.
4. Choose Claude where quality matters, and keep the monthly limit in AI Helpers.`}</div></div>}</div></div>
  </div>;
}

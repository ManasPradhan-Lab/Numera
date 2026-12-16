// AIK1 AI services: the AI APIs a company can use, chosen per job (Manas, 16 Dec 2026: configure AI APIs on a screen and
// use them as needed; keep cost low: free by default). Jobs ("purposes"):
//  - answers    : Ask Numera writes the answer (Claude, or any OpenAI-compatible chat model: Ollama, Groq, Gemini, OpenRouter...)
//  - embeddings : meaning-based search for Ask Numera (Ollama nomic-embed-text, Gemini, OpenAI, Voyage)
//  - helpers    : bill scanning, invoice by voice, paper books, notice assistant (Claude only: they read photos and PDFs)
// Automatic choice: a free service first, then a paid one, else nothing (Ask Numera then searches only, at no cost).
// Services come from the screen (ai_provider, key sealed with the server secret) or from the server's .env as a fallback:
//   ANTHROPIC_API_KEY (Claude), LOCAL_AI_URL + LOCAL_AI_MODEL / LOCAL_EMBED_MODEL (+ LOCAL_AI_KEY), VOYAGE_API_KEY (+ VOYAGE_MODEL).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';
import { Bad } from '../routes/common.ts';

type Db = pg.Pool | pg.PoolClient;
export type Purpose = 'answers' | 'embeddings' | 'helpers';
export type Kind = 'anthropic' | 'openai' | 'voyage';
export type Service = { id: string | null; name: string; kind: Kind; base_url: string | null; key: string | null; chat_model: string | null; embed_model: string | null; free: boolean; from: 'screen' | 'env' };

// ---------- keys at rest ----------
const keyOf = () => createHash('sha256').update(String(process.env.SESSION_SECRET || 'numera-local') + '|ai-keys').digest();
export function sealKey(plain: string) { const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', keyOf(), iv); const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]); }
export function openKey(sealed: Buffer | null): string | null {
  if (!sealed || sealed.length < 29) return null;
  try { const d = createDecipheriv('aes-256-gcm', keyOf(), sealed.subarray(0, 12)); d.setAuthTag(sealed.subarray(12, 28)); return Buffer.concat([d.update(sealed.subarray(28)), d.final()]).toString('utf8'); }
  catch { return null; }   // the server secret changed: the key must be entered again
}

/** Ready-made starting points for the screen (all fields stay editable). */
export const PRESETS = [
  { key: 'claude', name: 'Claude (Anthropic)', kind: 'anthropic', base_url: null, chat_model: 'claude-opus-5-5', embed_model: null, free: false, needs_key: true, note: 'Best answers; reads bill photos and PDFs. Paid.' },
  { key: 'claude-light', name: 'Claude Haiku (Anthropic)', kind: 'anthropic', base_url: null, chat_model: 'claude-haiku-5-5', embed_model: null, free: false, needs_key: true, note: 'Cheaper, faster Claude. Paid.' },
  { key: 'ollama', name: 'Ollama on our server', kind: 'openai', base_url: 'http://localhost:11434/v1', chat_model: 'qwen2.5:7b', embed_model: 'nomic-embed-text', free: true, needs_key: false, note: 'Free, runs on your own server (ollama pull qwen2.5:7b nomic-embed-text).' },
  { key: 'gemini', name: 'Google Gemini', kind: 'openai', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', chat_model: 'gemini-3.5-flash-lite', embed_model: 'gemini-embedding-001', free: true, needs_key: true, note: 'Free key from aistudio.google.com. Answers and search. On the free tier Google may use what is sent.' },
  { key: 'groq', name: 'Groq', kind: 'openai', base_url: 'https://api.groq.com/openai/v1', chat_model: 'llama-3.3-70b-versatile', embed_model: null, free: true, needs_key: true, note: 'Free tier, fast answers. No search.' },
  { key: 'openrouter', name: 'OpenRouter', kind: 'openai', base_url: 'https://openrouter.ai/api/v1', chat_model: 'meta-llama/llama-3.3-70b-instruct:free', embed_model: null, free: true, needs_key: true, note: 'One key, many models; models ending :free cost nothing.' },
  { key: 'openai', name: 'OpenAI (GPT)', kind: 'openai', base_url: 'https://api.openai.com/v1', chat_model: 'gpt-5-mini', embed_model: 'text-embedding-3-small', free: false, needs_key: true, note: 'GPT. Paid.' },
  { key: 'voyage', name: 'Voyage AI (embeddings)', kind: 'voyage', base_url: 'https://api.voyageai.com/v1', chat_model: null, embed_model: 'voyage-4-lite', free: true, needs_key: true, note: 'Search (embeddings) only. Large free allowance.' },
] as const;

/** Services set up in .env (no screen needed). */
export function envServices(): Service[] {
  const out: Service[] = [];
  if (process.env.LOCAL_AI_URL && (process.env.LOCAL_AI_MODEL || process.env.LOCAL_EMBED_MODEL))
    out.push({ id: null, name: 'Local model (.env)', kind: 'openai', base_url: process.env.LOCAL_AI_URL, key: process.env.LOCAL_AI_KEY || null, chat_model: process.env.LOCAL_AI_MODEL || null, embed_model: process.env.LOCAL_EMBED_MODEL || null, free: true, from: 'env' });
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
    out.push({ id: null, name: 'Claude (.env)', kind: 'anthropic', base_url: null, key: process.env.ANTHROPIC_API_KEY || null, chat_model: process.env.NUMERA_AI_MODEL || 'claude-opus-5-5', embed_model: null, free: false, from: 'env' });
  if (process.env.VOYAGE_API_KEY)
    out.push({ id: null, name: 'Voyage AI (.env)', kind: 'voyage', base_url: 'https://api.voyageai.com/v1', key: process.env.VOYAGE_API_KEY, chat_model: null, embed_model: process.env.VOYAGE_MODEL || 'voyage-4-lite', free: true, from: 'env' });
  return out;
}

export async function companyServices(db: Db, c: string): Promise<Service[]> {
  const rows = (await db.query(`select * from ai_provider where company_id = $1 and active order by free desc, created_at`, [c])).rows;
  return rows.map((r: any) => ({ id: r.id, name: r.name, kind: r.kind, base_url: r.base_url, key: openKey(r.key_sealed), chat_model: r.chat_model, embed_model: r.embed_model, free: r.free, from: 'screen' as const }));
}

const fits = (s: Service, p: Purpose) => p === 'answers' ? !!s.chat_model && s.kind !== 'voyage' : p === 'embeddings' ? !!s.embed_model && s.kind !== 'anthropic' : s.kind === 'anthropic';
const usable = (s: Service) => s.kind === 'openai' ? !!s.base_url : !!s.key || (s.kind === 'anthropic' && s.from === 'env');

/** The service that does a job for a company, or null (= search only / no embeddings / helpers unavailable). */
export async function serviceFor(db: Db, c: string, p: Purpose): Promise<Service | null> {
  const a = (await db.query(`select mode, provider_id from ai_assignment where company_id = $1 and purpose = $2`, [c, p])).rows[0];
  if (a?.mode === 'off') return null;
  const mine = await companyServices(db, c);
  if (a?.mode === 'provider' && a.provider_id) { const s = mine.find(x => x.id === a.provider_id); return s && fits(s, p) && usable(s) ? s : null; }
  // automatic: the company's own services first (free before paid), then .env (free before paid)
  const all = [...mine, ...envServices()].filter(s => fits(s, p) && usable(s));
  return all.find(s => s.free) || all[0] || null;
}

/** Name of an embedding model as stored with vectors: the same model from two places shares vectors. */
export const embedId = (s: Service) => `${s.kind}:${s.embed_model}`;

// ---------- calls ----------
type Fetch = (url: string, init: any) => Promise<{ ok: boolean; status: number; json: () => Promise<any>; text: () => Promise<string> }>;
let fakeFetch: Fetch | null = null;
/** Tests replace outside calls (OpenAI-compatible and Voyage) with a stand-in. */
export const setAiFetchForTests = (f: Fetch | null) => { fakeFetch = f; };
// Google Gemini: AI Studio keys now start "AQ." (older ones "AIza"). Google's OpenAI-compatible address refuses the new keys
// ("Please pass a valid API key"), so any service at generativelanguage.googleapis.com is called on Gemini's own API with the
// key in the x-goog-api-key header, which takes both kinds. Saved services keep working: the address decides, not the kind.
const GEMINI = /^https:\/\/generativelanguage\.googleapis\.com\b/i;
export const isGemini = (s: Service) => s.kind === 'openai' && GEMINI.test(String(s.base_url || ''));
const geminiBase = (s: Service) => (String(s.base_url || '').replace(/\/+$/, '').replace(/\/openai$/i, '').match(/^https:\/\/generativelanguage\.googleapis\.com\/v1(beta)?/i)?.[0]) || 'https://generativelanguage.googleapis.com/v1beta';
async function post(s: Service, path: string, body: any, timeoutMs = 120_000) {
  const g = isGemini(s);
  const url = (g ? geminiBase(s) : String(s.base_url || '').replace(/\/+$/, '')) + path;
  const auth: Record<string, string> = !s.key ? {} : g ? { 'x-goog-api-key': s.key } : { authorization: `Bearer ${s.key}` };
  const init = { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) };
  let r: Awaited<ReturnType<Fetch>>;
  try { r = await (fakeFetch || (fetch as any))(url, init); }
  catch (e: any) { throw new Bad(`Could not reach ${s.name} (${e?.name === 'TimeoutError' ? 'it took too long' : e?.cause?.code || e?.message || 'no answer'}).`, 503); }
  if (!r.ok) { const t = (await r.text().catch(() => '')).slice(0, 300); if (r.status === 429) throw new Bad(`${s.name} says too many requests: its free limit for now (or for today) is used up. Numera keeps answering with search only; try again later or choose another service.`, 429);
    throw new Bad(`${s.name} refused (${r.status})${t ? ': ' + t.replace(/\s+/g, ' ') : ''}`, 502); }
  return r.json();
}

/** Vectors for texts. kind 'query' or 'document' (some models need to know). */
export async function embed(s: Service, texts: string[], kind: 'query' | 'document'): Promise<number[][]> {
  if (!texts.length) return [];
  if (s.kind === 'voyage') {
    const j = await post(s, '/embeddings', { input: texts, model: s.embed_model, input_type: kind });
    return (j.data || []).sort((a: any, b: any) => a.index - b.index).map((d: any) => d.embedding);
  }
  if (isGemini(s)) {
    const m = String(s.embed_model).replace(/^models\//, '');
    const j = await post(s, `/models/${m}:batchEmbedContents`, { requests: texts.map(t => ({ model: `models/${m}`, content: { parts: [{ text: t }] }, taskType: kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT' })) });
    return (j.embeddings || []).map((e: any) => e.values);
  }
  const pre = /nomic/i.test(s.embed_model || '') ? (kind === 'query' ? 'search_query: ' : 'search_document: ') : '';
  const j = await post(s, '/embeddings', { model: s.embed_model, input: texts.map(t => pre + t) });
  return (j.data || []).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0)).map((d: any) => d.embedding);
}

export type ChatTool = { name: string; description: string; input_schema: any; run: (input: any) => Promise<any> };
/** A question answered by an OpenAI-compatible chat model with tools (Ollama, Groq, Gemini, OpenRouter, OpenAI...). */
export async function openaiAsk(s: Service, system: string, messages: { role: 'user' | 'assistant'; content: string }[], tools: ChatTool[], maxRounds = 6) {
  if (isGemini(s)) return geminiAsk(s, system, messages, tools, maxRounds);
  const defs = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  const msgs: any[] = [{ role: 'system', content: system }, ...messages]; const used: { tool: string; input: any; result: any }[] = []; const tokens = { input: 0, output: 0 };
  for (let round = 0; round < maxRounds; round++) {
    const j = await post(s, '/chat/completions', { model: s.chat_model, messages: msgs, ...(defs.length ? { tools: defs, tool_choice: 'auto' } : {}), temperature: 0.2 }, 180_000);
    tokens.input += j.usage?.prompt_tokens || 0; tokens.output += j.usage?.completion_tokens || 0;
    const m = j.choices?.[0]?.message || {}; const calls = m.tool_calls || [];
    if (!calls.length) return { answer: String(m.content || '').trim(), used, tokens };
    msgs.push({ role: 'assistant', content: m.content || '', tool_calls: calls });
    for (const call of calls) {
      const t = tools.find(x => x.name === call.function?.name); let out: string;
      if (!t) out = 'No such tool';
      else { try { let input: any = {}; try { input = JSON.parse(call.function.arguments || '{}'); } catch { input = {}; } const r = await t.run(input); used.push({ tool: t.name, input, result: r }); out = JSON.stringify(r).slice(0, 30000); } catch (e: any) { out = 'Error: ' + String(e?.message || e); } }
      msgs.push({ role: 'tool', tool_call_id: call.id, content: out });
    }
  }
  return { answer: 'That needed too many steps. Ask a narrower question (one party, one month).', used, tokens };
}

/** Gemini's schema for tool inputs is a subset of JSON Schema: keep only what it reads. */
function gSchema(x: any): any {
  if (!x || typeof x !== 'object') return x;
  const o: any = {};
  for (const k of ['type', 'description', 'enum', 'format', 'nullable', 'required']) if (x[k] != null) o[k] = x[k];
  if (x.items) o.items = gSchema(x.items);
  if (x.properties) o.properties = Object.fromEntries(Object.entries(x.properties).map(([k, v]) => [k, gSchema(v)]));
  return o;
}
/** The same question on Gemini's own API (generateContent with function calling). The model's turns go back exactly as
 *  received, so Gemini 3's thought signatures on function calls are kept. */
async function geminiAsk(s: Service, system: string, messages: { role: 'user' | 'assistant'; content: string }[], tools: ChatTool[], maxRounds: number) {
  const m = String(s.chat_model).replace(/^models\//, '');
  const decl = tools.map(t => { const p = gSchema(t.input_schema); return { name: t.name, description: t.description, ...(p?.properties && Object.keys(p.properties).length ? { parameters: p } : {}) }; });
  const contents: any[] = messages.map(x => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] }));
  const used: { tool: string; input: any; result: any }[] = []; const tokens = { input: 0, output: 0 };
  for (let round = 0; round < maxRounds; round++) {
    const j = await post(s, `/models/${m}:generateContent`, { systemInstruction: { parts: [{ text: system }] }, contents, ...(decl.length ? { tools: [{ functionDeclarations: decl }] } : {}), generationConfig: { temperature: 0.2 } }, 180_000);
    tokens.input += j.usageMetadata?.promptTokenCount || 0; tokens.output += (j.usageMetadata?.candidatesTokenCount || 0) + (j.usageMetadata?.thoughtsTokenCount || 0);
    const c = j.candidates?.[0]?.content || { role: 'model', parts: [] }; const parts: any[] = c.parts || [];
    const calls = parts.filter(p => p.functionCall);
    if (!calls.length) return { answer: parts.filter(p => typeof p.text === 'string' && !p.thought).map(p => p.text).join('').trim(), used, tokens };
    contents.push({ ...c, role: 'model' });
    const answers: any[] = [];
    for (const { functionCall: call } of calls) {
      const t = tools.find(x => x.name === call.name); let result: any;
      if (!t) result = { error: 'No such tool' };
      else { try { const input = call.args || {}; const r = await t.run(input); used.push({ tool: t.name, input, result: r }); result = JSON.parse(JSON.stringify(r ?? null).slice(0, 30000) || 'null'); } catch (e: any) { result = { error: String(e?.message || e).slice(0, 500) }; } }
      answers.push({ functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: { result } } });
    }
    contents.push({ role: 'user', parts: answers });
  }
  return { answer: 'That needed too many steps. Ask a narrower question (one party, one month).', used, tokens };
}

/** A small live check of a service for the screen's Test button. */
export async function testService(s: Service, anthropicPing: (s: Service) => Promise<string>) {
  const t0 = Date.now(); const said: string[] = [];
  if (s.kind === 'anthropic') said.push(`answers: ${await anthropicPing(s)}`);
  if (s.kind === 'openai' && s.chat_model) { const r = await openaiAsk(s, 'Reply with one word.', [{ role: 'user', content: 'Say OK' }], [], 1); said.push(`answers: "${r.answer.slice(0, 40)}"`); }
  if (s.kind !== 'anthropic' && s.embed_model) { const v = await embed(s, ['test'], 'query'); if (!v[0]?.length) throw new Bad(`${s.name} sent no vector back`, 502); said.push(`embeddings: ${v[0].length} numbers each`); }
  return { ok: true, note: `${said.join('; ')} (${((Date.now() - t0) / 1000).toFixed(1)} s)` };
}

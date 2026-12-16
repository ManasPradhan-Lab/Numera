// AI helpers on Anthropic's Claude API (Manas approved the paid AI service, 6 Dec 2026).
// One place for: the key check, the company switch (ai.on), the monthly token limit, the usage log, structured (JSON) answers,
// pictures and PDFs as input, and the tool loop for questions about the books. The key is read from .env (ANTHROPIC_API_KEY);
// it is never stored in the database or shown on a screen.
import Anthropic from '@anthropic-ai/sdk';
import type pg from 'pg';
import { Bad } from '../routes/common.ts';
import { setting } from '../routes/settings.ts';
import { serviceFor, type Service } from './aiservices.ts';

export const AI_MODEL = process.env.NUMERA_AI_MODEL || 'claude-opus-5-5';
type Create = (p: any) => Promise<any>;
let fake: Create | null = null;
/** Tests replace the service with a function that answers like it. */
export const setAiForTests = (f: Create | null) => { fake = f; };
const clients = new Map<string, Anthropic>();
export const aiKeySet = () => !!(fake || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
/** The Claude service for the AI helpers: chosen on AIK1 AI Services, else the .env key. In tests: a stand-in. */
async function claudeFor(db: pg.Pool | pg.PoolClient, c: string): Promise<Service | null> {
  const s = await serviceFor(db, c, 'helpers');
  if (s) return s;
  return fake ? { id: null, name: 'Claude', kind: 'anthropic', base_url: null, key: null, chat_model: AI_MODEL, embed_model: null, free: false, from: 'env' } : null;
}

async function create(p: any, svc?: Service | null) {
  if (fake) return fake(p);
  const k = svc?.key || ''; let real = clients.get(k);
  if (!real) { real = new Anthropic({ maxRetries: 2, timeout: 180_000, ...(k ? { apiKey: k } : {}) }); clients.set(k, real); }
  // Server-side fallback: if the model declines a request, the service retries it on a suitable model in the same call.
  return real.beta.messages.create({ ...p, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as any);
}

export async function usedThisMonth(db: pg.Pool | pg.PoolClient, c: string) {
  return Number((await db.query(`select coalesce(sum(input_tokens + output_tokens), 0) n from ai_usage where company_id = $1 and at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'`, [c])).rows[0].n);
}

/** Can AI be used now for this company? Returns the reason when not. */
export async function aiStatus(db: pg.Pool | pg.PoolClient, c: string, svc?: Service | null) {
  const on = (await setting(db, c, 'ai.on')) !== false; const cap = Number(await setting(db, c, 'ai.monthly_tokens') ?? 0); const used = await usedThisMonth(db, c);
  const s = svc !== undefined ? svc : await claudeFor(db, c);
  const reason = !s ? 'No Claude service is set up yet. Add one in Settings › AI Services (or ANTHROPIC_API_KEY in the app\'s .env).'
    : !on ? 'AI helpers are switched off for this company (Settings, AI).'
    : cap > 0 && used >= cap ? `This month's AI limit of ${cap.toLocaleString('en-IN')} tokens is used up. The owner can raise it in Settings, AI.` : null;
  const out = { ready: !reason, reason, key: !!s, on, model: s?.chat_model || AI_MODEL, service: s?.name ?? null, used, cap } as { ready: boolean; reason: string | null; key: boolean; on: boolean; model: string; service: string | null; used: number; cap: number; svc?: Service | null };
  // the service (with its key) is for this process only: not enumerable, so spreading or sending the status never carries the key
  Object.defineProperty(out, 'svc', { value: s, enumerable: false });
  return out;
}

/** One call to the service, with the checks before and the usage written after. */
export async function aiCall(db: pg.Pool | pg.PoolClient, req: any, feature: string, params: any, svc?: Service | null) {
  const c = req.user.company_id; const st = await aiStatus(db, c, svc);
  if (!st.ready) throw new Bad(st.reason!, 503);
  const model = st.svc?.chat_model || AI_MODEL;
  let r: any;
  try { r = await create({ model, max_tokens: 16000, ...params }, st.svc); }
  catch (e: any) {
    await db.query(`insert into ai_usage (company_id, user_id, feature, model, ok) values ($1,$2,$3,$4,false)`, [c, req.user.id, feature, model]);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Bad('The Claude key was not accepted. Check it in Settings › AI Services.', 503);
    if (e instanceof Anthropic.RateLimitError) throw new Bad('The AI service is busy. Try again in a minute.', 429);
    if (e instanceof Anthropic.APIConnectionError) throw new Bad('Could not reach the AI service. Check the internet connection.', 503);
    if (e instanceof Anthropic.APIError) throw new Bad(`The AI service could not answer (${e.status ?? 'no status'}). Try again.`, 502);
    throw e;
  }
  const u = r.usage || {};
  const tin = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  await db.query(`insert into ai_usage (company_id, user_id, feature, model, input_tokens, output_tokens) values ($1,$2,$3,$4,$5,$6)`, [c, req.user.id, feature, r.model || model, tin, u.output_tokens || 0]);
  if (r.stop_reason === 'refusal') throw new Bad('The AI service declined to read this. Enter it by hand.', 422);
  r._tokens = { input: tin, output: u.output_tokens || 0 };
  return r;
}

const textOf = (r: any) => (r.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');

/** Ask for an answer that must fit a JSON schema. */
export async function aiJson<T = any>(db: pg.Pool | pg.PoolClient, req: any, feature: string, o: { system: string; content: any[]; schema: any; effort?: string }) {
  const r = await aiCall(db, req, feature, {
    system: o.system, messages: [{ role: 'user', content: o.content }],
    output_config: { format: { type: 'json_schema', schema: o.schema }, effort: o.effort || 'medium' },
  });
  if (r.stop_reason === 'max_tokens') throw new Bad('The document is too long to read in one go. Split it into fewer pages.', 422);
  let out: T; try { out = JSON.parse(textOf(r)); } catch { throw new Bad('The AI answer could not be read. Try again.', 502); }
  return { out, model: r.model || AI_MODEL, tokens: r._tokens as { input: number; output: number } };
}

const IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const FILE_MAX = 10 * 1024 * 1024;
/** A photo or PDF sent by the screen (base64) as a content block. */
export function fileBlock(b64: string, mime: string) {
  const data = String(b64 || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
  if (!data) throw new Bad('Choose a photo or PDF');
  const size = Math.floor(data.length * 3 / 4); if (size > FILE_MAX) throw new Bad('That file is larger than 10 MB. Take a smaller photo or split the PDF.');
  const m = String(mime || '').toLowerCase();
  if (m === 'application/pdf') return { block: { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }, data };
  if (IMAGE.includes(m)) return { block: { type: 'image', source: { type: 'base64', media_type: m, data } }, data };
  throw new Bad('Use a JPG, PNG or WebP photo, or a PDF');
}

export type AiTool = { name: string; description: string; input_schema: any; run: (input: any) => Promise<any> };
/** A question answered with read-only tools over the books. Returns the answer text and every tool result used. */
export async function aiAsk(db: pg.Pool | pg.PoolClient, req: any, feature: string, system: string, messages: any[], tools: AiTool[], maxRounds = 8, svc?: Service | null) {
  const defs = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.input_schema }));
  const used: { tool: string; input: any; result: any }[] = []; const msgs = [...messages]; let tokens = { input: 0, output: 0 };
  for (let round = 0; round < maxRounds; round++) {
    const r = await aiCall(db, req, feature, { system, messages: msgs, tools: defs, output_config: { effort: 'medium' } }, svc);
    tokens = { input: tokens.input + r._tokens.input, output: tokens.output + r._tokens.output };
    if (r.stop_reason === 'pause_turn') { msgs.push({ role: 'assistant', content: r.content }); continue; }
    const calls = (r.content || []).filter((b: any) => b.type === 'tool_use');
    if (r.stop_reason !== 'tool_use' || !calls.length) return { answer: textOf(r).trim(), used, tokens };
    msgs.push({ role: 'assistant', content: r.content });
    const results = await Promise.all(calls.map(async (call: any) => {
      const t = tools.find(x => x.name === call.name);
      if (!t) return { type: 'tool_result', tool_use_id: call.id, content: 'No such tool', is_error: true };
      try { const out = await t.run(call.input || {}); used.push({ tool: call.name, input: call.input, result: out }); return { type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(out).slice(0, 60000) }; }
      catch (e: any) { return { type: 'tool_result', tool_use_id: call.id, content: String(e?.message || e), is_error: true }; }
    }));
    msgs.push({ role: 'user', content: results });
  }
  return { answer: 'That needed too many steps. Ask a narrower question (one party, one month).', used, tokens };
}

/** Words for matching names typed or read by the AI with names in the books. */
export const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/\b(m\/s|messrs|pvt|private|ltd|limited|llp|co|company|the)\b/g, ' ').replace(/[^a-z0-9ऀ-෿]+/g, ' ').trim();
/** Best match of a name among rows {id, name, alias?}; score 0..1. */
export function bestMatch<T extends { name: string; alias?: string | null }>(name: unknown, rows: T[]): { row: T | null; score: number } {
  const n = norm(name); if (!n) return { row: null, score: 0 };
  const nw = new Set(n.split(' '));
  let best: T | null = null, score = 0;
  for (const r of rows) {
    for (const cand of [r.name, r.alias]) {
      const m = norm(cand); if (!m) continue;
      let s: number;
      if (m === n) s = 1;
      else { const mw = m.split(' '); const hit = mw.filter(w => nw.has(w)).length; s = hit ? (2 * hit) / (mw.length + nw.size) : 0; if (s < 1 && (m.includes(n) || n.includes(m)) && Math.min(m.length, n.length) >= 4) s = Math.max(s, 0.75); }
      if (s > score) { score = s; best = r; }
    }
  }
  return { row: score >= 0.5 ? best : null, score: Math.round(score * 100) / 100 };
}

/** AIK1 Test button: a one-word Claude call with the service's own key (not counted against the monthly limit). */
export async function claudePing(s: Service) {
  const r = await create({ model: s.chat_model || AI_MODEL, max_tokens: 20, messages: [{ role: 'user', content: 'Reply with the word OK.' }] }, s).catch((e: any) => {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Bad('The key was not accepted', 400);
    if (e instanceof Anthropic.NotFoundError) throw new Bad(`No model called ${s.chat_model}`, 400);
    throw new Bad('Claude did not answer: ' + (e?.message || e), 502);
  });
  return `"${(r.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim().slice(0, 30)}" from ${r.model || s.chat_model}`;
}

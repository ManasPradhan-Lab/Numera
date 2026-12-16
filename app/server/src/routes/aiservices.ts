// AIK1 AI Services (Settings › Setup): set up the AI APIs this company may use and choose which one does each job:
// Ask Numera answers, meaning-based search (embeddings), and the AI helpers (bill scanning and the rest, Claude only).
// The owner changes them; owner and accountant can see them. Keys are sealed in the database and never sent back.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str } from './common.ts';
import { PRESETS, sealKey, serviceFor, envServices, companyServices, testService, openKey, type Purpose } from '../lib/aiservices.ts';
import { claudePing } from '../lib/ai.ts';

const PURPOSES: { key: Purpose; name: string; about: string }[] = [
  { key: 'answers', name: 'Ask Numera answers', about: 'Writes the answer from what was found and looks up figures in the books. With none, Ask Numera shows what it found (free).' },
  { key: 'embeddings', name: 'Search by meaning', about: 'Finds passages that mean the same thing in other words. With none, search matches words only (free, works well).' },
  { key: 'helpers', name: 'AI helpers', about: 'Bill photos, invoice by voice, paper books, notice assistant, month-end notes. Needs Claude, which reads photos and PDFs.' },
];
const URL_OK = /^https?:\/\/[^\s]+$/i;

export function registerAiServices(app: FastifyInstance, db: pg.Pool) {
  const owner = (req: FastifyRequest) => { if (req.user?.role !== 'owner') throw new Bad('Only the owner can change AI services', 403); };
  const see = (req: FastifyRequest) => { if (!['owner', 'accountant'].includes(req.user?.role || '')) throw new Bad('Only the owner or an accountant can see AI services', 403); };
  const row = async (c: string, id: string) => { const r = (await db.query(`select * from ai_provider where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!r) throw new Bad('No such AI service', 404); return r; };
  const out = (r: any) => ({ id: r.id, name: r.name, kind: r.kind, base_url: r.base_url, chat_model: r.chat_model, embed_model: r.embed_model, free: r.free, active: r.active,
    key_set: !!r.key_sealed, key_hint: r.key_hint, key_ok: !r.key_sealed || openKey(r.key_sealed) != null, tested_at: r.tested_at, test_ok: r.test_ok, test_note: r.test_note });
  const clean = (b: any, old?: any) => {
    const kind = ['anthropic', 'openai', 'voyage'].includes(b.kind) ? b.kind : old?.kind; if (!kind) throw new Bad('Choose the kind of service');
    const name = str(b.name ?? old?.name, 80); if (!name) throw new Bad('Give the service a name');
    let base = str(b.base_url ?? old?.base_url ?? '', 300).replace(/\/+$/, '') || null;
    if (kind === 'openai' && !base) throw new Bad('Enter the address of the service (base URL), e.g. http://localhost:11434/v1 for Ollama');
    if (kind === 'anthropic') base = null; if (kind === 'voyage') base = base || 'https://api.voyageai.com/v1';
    if (base && !URL_OK.test(base)) throw new Bad('The address must start with http:// or https://');
    const chat = kind === 'voyage' ? null : str(b.chat_model ?? old?.chat_model ?? '', 120) || null;
    const embm = kind === 'anthropic' ? null : str(b.embed_model ?? old?.embed_model ?? '', 120) || null;
    if (!chat && !embm) throw new Bad(kind === 'voyage' ? 'Enter the embedding model, e.g. voyage-4-lite' : 'Enter a model for answers, embeddings or both');
    return { name, kind, base, chat, embm, free: b.free == null ? !!old?.free : !!b.free, active: b.active == null ? old?.active ?? true : !!b.active };
  };

  app.get('/api/ai-services', h(async (req) => {
    see(req); const c = companyOf(req);
    const rows = (await db.query(`select * from ai_provider where company_id = $1 order by active desc, free desc, name`, [c])).rows.map(out);
    const asg = (await db.query(`select purpose, mode, provider_id from ai_assignment where company_id = $1`, [c])).rows;
    const jobs = await Promise.all(PURPOSES.map(async p => { const a = asg.find((x: any) => x.purpose === p.key); const s = await serviceFor(db, c, p.key);
      return { ...p, mode: a?.mode || 'auto', provider_id: a?.provider_id || null, using: s ? { name: s.name, model: p.key === 'embeddings' ? s.embed_model : s.chat_model, free: s.free, from: s.from } : null }; }));
    const env = envServices().map(s => ({ name: s.name, kind: s.kind, chat_model: s.chat_model, embed_model: s.embed_model, free: s.free }));
    return { services: rows, jobs, env, presets: PRESETS, owner: req.user?.role === 'owner' };
  }));

  app.post('/api/ai-services', h(async (req) => {
    owner(req); const c = companyOf(req); const b: any = req.body || {}; const v = clean(b); const key = str(b.key, 500);
    if (v.kind !== 'openai' && !key) throw new Bad('Paste the API key');
    if ((await db.query(`select 1 from ai_provider where company_id = $1 and lower(name) = lower($2)`, [c, v.name])).rowCount) throw new Bad('There is already a service with that name');
    const r = (await db.query(`insert into ai_provider (company_id, name, kind, base_url, key_sealed, key_hint, chat_model, embed_model, free, active, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
      [c, v.name, v.kind, v.base, key ? sealKey(key) : null, key ? '…' + key.slice(-4) : null, v.chat, v.embm, v.free, v.active, req.user.id])).rows[0];
    await audit(db, req, 'ai_provider', r.id, 'insert', null, { name: v.name, kind: v.kind, base_url: v.base, chat_model: v.chat, embed_model: v.embm, key: key ? 'set' : 'none' });
    return out(r);
  }));
  app.put('/api/ai-services/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const old = await row(c, req.params.id); const b: any = req.body || {}; const v = clean(b, old);
    const key = b.key === undefined ? undefined : str(b.key, 500);
    if (v.name.toLowerCase() !== old.name.toLowerCase() && (await db.query(`select 1 from ai_provider where company_id = $1 and lower(name) = lower($2) and id <> $3`, [c, v.name, old.id])).rowCount) throw new Bad('There is already a service with that name');
    const r = (await db.query(`update ai_provider set name = $2, kind = $3, base_url = $4, chat_model = $5, embed_model = $6, free = $7, active = $8, updated_at = now(),
        key_sealed = case when $9::boolean then $10::bytea else key_sealed end, key_hint = case when $9::boolean then $11 else key_hint end, tested_at = null, test_ok = null, test_note = null where id = $1 returning *`,
      [old.id, v.name, v.kind, v.base, v.chat, v.embm, v.free, v.active, key !== undefined, key ? sealKey(key) : null, key ? '…' + key.slice(-4) : null])).rows[0];
    await audit(db, req, 'ai_provider', old.id, 'update', { name: old.name, base_url: old.base_url, chat_model: old.chat_model, embed_model: old.embed_model, active: old.active }, { name: v.name, base_url: v.base, chat_model: v.chat, embed_model: v.embm, active: v.active, key: key === undefined ? 'unchanged' : key ? 'changed' : 'removed' });
    return out(r);
  }));
  app.delete('/api/ai-services/:id', h(async (req) => {
    owner(req); const c = companyOf(req); const old = await row(c, req.params.id);
    await db.query(`delete from ai_provider where id = $1`, [old.id]); await audit(db, req, 'ai_provider', old.id, 'delete', { name: old.name }, null); return { ok: true };
  }));
  app.post('/api/ai-services/:id/test', h(async (req) => {
    see(req); const c = companyOf(req); const r = await row(c, req.params.id);
    const s = (await companyServices(db, c)).find(x => x.id === r.id) || { id: r.id, name: r.name, kind: r.kind, base_url: r.base_url, key: openKey(r.key_sealed), chat_model: r.chat_model, embed_model: r.embed_model, free: r.free, from: 'screen' as const };
    if (r.key_sealed && !s.key) throw new Bad('The saved key can no longer be read (the server secret changed). Enter the key again.', 409);
    let res: { ok: boolean; note: string };
    try { res = await testService(s, claudePing); } catch (e: any) { res = { ok: false, note: String(e?.message || e).slice(0, 300) }; }
    await db.query(`update ai_provider set tested_at = now(), test_ok = $2, test_note = $3 where id = $1`, [r.id, res.ok, res.note]);
    return res;
  }));

  // which service does which job
  app.put('/api/ai-services/jobs/:purpose', h(async (req) => {
    owner(req); const c = companyOf(req); const p = PURPOSES.find(x => x.key === req.params.purpose); if (!p) throw new Bad('No such job', 404);
    const mode = ['auto', 'provider', 'off'].includes(req.body?.mode) ? req.body.mode : null; if (!mode) throw new Bad('Choose automatic, a service, or off');
    let pid: string | null = null;
    if (mode === 'provider') {
      const r = await row(c, str(req.body?.provider_id, 40));
      if (p.key === 'helpers' && r.kind !== 'anthropic') throw new Bad('The AI helpers need a Claude service: they read photos and PDFs');
      if (p.key === 'answers' && !r.chat_model) throw new Bad(`${r.name} has no model for answers`);
      if (p.key === 'embeddings' && !r.embed_model) throw new Bad(`${r.name} has no embedding model`);
      pid = r.id;
    }
    await db.query(`insert into ai_assignment (company_id, purpose, provider_id, mode, updated_by) values ($1,$2,$3,$4,$5)
      on conflict (company_id, purpose) do update set provider_id = excluded.provider_id, mode = excluded.mode, updated_by = excluded.updated_by, updated_at = now()`, [c, p.key, pid, mode, req.user.id]);
    await audit(db, req, 'ai_assignment', p.key, 'update', null, { mode, provider_id: pid });
    const s = await serviceFor(db, c, p.key);
    return { ok: true, using: s ? { name: s.name, free: s.free } : null };
  }));
}

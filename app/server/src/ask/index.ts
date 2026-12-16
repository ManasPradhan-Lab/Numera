// ASK-01..08 Ask Numera: an assistant on every screen (Alt Q) that answers from the company's own books, documents,
// helpdesk articles and "Teach Numera" notes, and from Numera's help (RAG: lib/rag.ts). Guardrail from the plan: AI
// prepares, a person approves: Ask Numera reads only, and offers screens to open; it never saves, posts or sends anything.
// Answers come from the service chosen in AIK1 AI Services (free local model, Claude, Gemini, Groq...). With none set up it
// still works at no cost: it shows the best passages, screens and documents it found ("search only").
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str } from '../routes/common.ts';
import { setting } from '../routes/settings.ts';
import { booksTools } from '../routes/ai.ts';
import { aiAsk, aiStatus } from '../lib/ai.ts';
import { serviceFor, openaiAsk, embedId, type Service, type ChatTool } from '../lib/aiservices.ts';
import { search, syncHelp, syncCompany, embedMissing, pgvectorOn, forgetSync, type Hit } from '../lib/rag.ts';
import { modulesOff } from '../lib/console.ts';
import { groupsOff } from '../../../shared/modules.ts';
import { CODES, hashFor } from '../../../web/src/lib/menu.ts';

const MANAGERS = ['owner', 'accountant'];
const KIND_NAME: Record<string, string> = { help: 'Numera help', screen: 'Screen', document: 'Document Vault', kb: 'Help article', note: 'Company note' };
const LINK_CODE = new Map<string, string>(); for (const it of Object.values(CODES)) if (it.screen && !LINK_CODE.has(hashFor(it))) LINK_CODE.set(hashFor(it), it.code);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export function registerAskNumera(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    let body: any = null; try { body = x.body ? JSON.parse(x.body) : null; } catch { body = null; }
    return { status: x.statusCode, body };
  };
  const manager = (req: FastifyRequest) => MANAGERS.includes(req.user?.role || '');
  const mustManage = (req: FastifyRequest) => { if (!manager(req)) throw new Bad('Only the owner or an accountant can change what Ask Numera reads', 403); };

  /** Make sure the index is fresh for this company (help once per start; company sources every few minutes), then embed in the background. */
  async function ready(c: string, force = false) {
    await syncHelp(db);
    const docs = (await setting(db, c, 'ask.documents')) !== false; const off = await modulesOff(db, c);
    const r = await syncCompany(db, c, { force, documents: docs && !off.includes('documents'), kb: !off.includes('helpdesk') });
    const emb = await serviceFor(db, c, 'embeddings');
    if (emb) embedMissing(db, emb, c).catch(e => { if (process.env.ASK_DEBUG) console.error("embed", e); /* retried on the next question */ });
    return { ...r, emb };
  }

  /** Which passages this user may see: screens and help of modules switched on; documents through the vault's own rules; notes by audience. */
  async function visible(req: any, c: string, hits: Hit[]) {
    const off = new Set(groupsOff(await modulesOff(db, c))); const docOk = new Map<string, boolean>(); let kbOk: boolean | null = null;
    const out: Hit[] = [];
    for (const x of hits) {
      if (x.kind === 'screen') { const it = CODES[x.ref_id]; if (!it || [...off].some(g => g === `${it.module}/${it.group}`)) continue; }
      if (x.kind === 'help' && x.link) { const it = CODES[LINK_CODE.get(x.link) || '']; if (it && off.has(`${it.module}/${it.group}`)) continue; }
      if (x.kind === 'document') { if (!docOk.has(x.ref_id)) docOk.set(x.ref_id, (await inject(req, 'GET', `/api/documents/${x.ref_id}`)).status === 200); if (!docOk.get(x.ref_id)) continue; }
      if (x.kind === 'kb') { if (kbOk == null) kbOk = (await inject(req, 'GET', '/api/hd/kb/articles')).status === 200; if (!kbOk) continue; }
      if (x.kind === 'note' && x.audience === 'managers' && !manager(req)) continue;
      out.push(x);
    }
    return out;
  }
  const find = async (req: any, c: string, q: string, k = 6, kinds?: string[], emb?: Service | null) =>
    (await visible(req, c, await search(db, c, q, { k: k * 2, kinds, svc: emb }))).slice(0, k);

  // ---------- status ----------
  app.get('/api/ask/status', h(async (req) => {
    const c = companyOf(req); const on = (await setting(db, c, 'ask.on')) !== false; await ready(c);
    const ans = await serviceFor(db, c, 'answers'); const emb = await serviceFor(db, c, 'embeddings');
    const ix = (await db.query(`select s.kind, count(distinct s.id)::int sources, coalesce(sum(s.chunks), 0)::int chunks, count(*) filter (where s.status = 'no_text')::int no_text
      from rag_source s where s.company_id is null or s.company_id = $1 group by s.kind`, [c])).rows;
    const vec = emb ? (await db.query(`select count(*)::int n from rag_vec where model = $1 and (company_id is null or company_id = $2)`, [embedId(emb), c])).rows[0].n : 0;
    const total = ix.reduce((a: number, r: any) => a + r.chunks, 0);
    return { on, mode: !on ? 'off' : ans ? (ans.kind === 'anthropic' ? 'claude' : 'model') : 'search', answers: ans ? { name: ans.name, model: ans.chat_model, free: ans.free } : null,
      embeddings: emb ? { name: emb.name, model: emb.embed_model, free: emb.free, done: vec, of: total } : null, pgvector: await pgvectorOn(db), index: ix, manager: manager(req) };
  }));

  // ---------- ASK-01 ask ----------
  app.post('/api/ask', h(async (req) => {
    const c = companyOf(req); const t0 = Date.now();
    if ((await setting(db, c, 'ask.on')) === false) throw new Bad('Ask Numera is switched off for this company (Settings › AI Services).', 409);
    const question = str(req.body?.question, 1500); if (question.length < 2) throw new Bad('Type or say a question');
    const here = str(req.body?.screen, 12).toUpperCase(); const screen = here && CODES[here] ? CODES[here] : null;
    let chat = req.body?.chat_id ? (await db.query(`select * from ask_chat where id = $1 and company_id = $2 and user_id = $3`, [req.body.chat_id, c, req.user.id])).rows[0] : null;
    if (req.body?.chat_id && !chat) throw new Bad('That conversation is not yours or no longer there', 404);
    const prev = chat ? (await db.query(`select question, answer from ask_message where chat_id = $1 order by at desc limit 4`, [chat.id])).rows.reverse() : [];

    const { emb } = await ready(c);
    const svc = await serviceFor(db, c, 'answers');
    const co = (await db.query(`select name from company where id = $1`, [c])).rows[0];
    const fy = (await db.query(`select to_char(starts_on,'YYYY-MM-DD') s, to_char(ends_on,'YYYY-MM-DD') e from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, today()]).catch(() => ({ rows: [] as any[] }))).rows[0];

    // passages found up front (classic RAG), numbered for citations; tools may add more
    const cited: (Hit & { n: number })[] = []; const actions = new Map<string, { code: string; title: string; link: string; why?: string }>();
    const cite = (hs: Hit[]) => hs.map(x => { let e = cited.find(y => y.chunk_id === x.chunk_id); if (!e) { e = { ...x, n: cited.length + 1 }; cited.push(e); } return e; });
    const first = cite(await find(req, c, prev.length ? `${prev.at(-1).question} ${question}` : question, 6, undefined, emb));
    const offer = (code: string, why?: string) => { const it = CODES[String(code || '').toUpperCase()]; if (!it || !it.screen) return null; actions.set(it.code, { code: it.code, title: it.title, link: hashFor(it), why }); return it; };
    for (const x of first) if (actions.size < 3 && (x.kind === 'screen' ? offer(x.ref_id) : x.kind === 'help' && x.link && x.n <= 3 ? offer(LINK_CODE.get(x.link) || '') : null)) { /* offered */ }

    let answer = ''; let mode = 'search'; let model: string | null = null; let tokens = { input: 0, output: 0 }; let used: { tool: string }[] = []; let entries: any[] = []; let note = '';
    // search only (no model, or the model's service is out of its limit or down): the best passages, plainly, at no cost
    const searchOnly = () => { const top = first.filter(x => x.kind !== 'screen').slice(0, 3); const scr = first.filter(x => x.kind === 'screen').slice(0, 3);
      return !first.length ? `I could not find anything on that in Numera's help or your documents. Try other words, or a screen name.`
        : [top.length ? `Here is what I found:` : '', ...top.map(x => `[${x.n}] ${x.title}${x.heading && x.heading !== x.title ? ` › ${x.heading.split(' › ').pop()}` : ''}: ${x.snippet.replace(/[«»]/g, '').replace(/\s+/g, ' ').trim()}`),
          scr.length ? `Screens: ${scr.map(x => x.title).join(', ')}.` : ''].filter(Boolean).join('\n\n'); };
    if (svc) {
      const { tools: bt, sources } = booksTools(db, req, inject, c, fy);
      const pass = (hs: (Hit & { n: number })[]) => hs.map(x => ({ ref: `[${x.n}]`, from: KIND_NAME[x.kind] || x.kind, title: x.title, section: x.heading, text: x.body.slice(0, 2500) }));
      const tools: ChatTool[] = [
        { name: 'search_knowledge', description: "Search Numera's help (how to do things, which screen) and this company's own documents, help articles and notes. Returns numbered passages to cite as [n].",
          input_schema: { type: 'object', properties: { query: { type: 'string' }, only: { type: 'string', enum: ['help', 'company', 'any'] } }, required: ['query'] },
          run: async (i) => pass(cite(await find(req, c, str(i.query, 300), 6, i.only === 'help' ? ['help', 'screen'] : i.only === 'company' ? ['document', 'kb', 'note'] : undefined, emb))) },
        { name: 'open_screen', description: 'Offer the user a button to open a Numera screen by its code (e.g. SI01, G3B1, DOC1). Use when the answer involves doing something there. It only opens the screen; the user does the work.',
          input_schema: { type: 'object', properties: { code: { type: 'string' }, why: { type: 'string' } }, required: ['code'] },
          run: async (i) => { const it = offer(i.code, str(i.why, 120)); if (!it) throw new Error(`No screen ${i.code}; search_knowledge for the screen first`); return { offered: it.code, title: it.title }; } },
        { name: 'whats_due', description: 'Things needing attention now: overdue dues, compliance deadlines, stock to reorder, expiring licences and documents.', input_schema: { type: 'object', properties: {} },
          run: async () => { const r = await inject(req, 'GET', '/api/alerts'); if (r.status !== 200) throw new Error('Not available'); return { on: r.body.on, alerts: (r.body.alerts || []).filter((a: any) => !a.snoozed_until).slice(0, 30).map((a: any) => ({ level: a.level, area: a.area, text: a.text || a.title, go: a.go })) }; } },
        ...bt,
      ];
      const system = `You are Ask Numera, the assistant inside Numera, an accounting, GST and business app for Indian businesses. You help ${co?.name || 'this business'}'s owner and staff. Today is ${today()}${fy ? `; the financial year runs ${fy.s} to ${fy.e}` : ''}.${screen ? ` The user is on the screen ${screen.title} (${screen.code}), in ${screen.module} › ${screen.group}.` : ''}
How to answer:
- Figures (sales, dues, stock, cash, profit, entries) come only from the books tools; never estimate one. Say which period a figure is for and name voucher numbers the user can open.
- How-to, where-is and policy questions come from the numbered passages (below, or from search_knowledge). Cite them inline as [1], [2]. If the passages do not cover it, say you could not find it in Numera's help or the company's documents; do not invent screens, rules or legal provisions.
- When the user should go somewhere to act, call open_screen with that screen's code. You only read: you never save, post, file or send anything; the user does that on the screen.
- Reply in the language and script of the question (Hindi in Devanagari, Hinglish in Latin letters, and so on), short and plain, as a helpful accountant would. Amounts as ₹12,34,567.00.

Passages found for this question:
${JSON.stringify(pass(first))}`;
      const msgs = [...prev.flatMap((t: any) => [{ role: 'user' as const, content: t.question }, { role: 'assistant' as const, content: t.answer }]), { role: 'user' as const, content: question }];
      if (svc.kind === 'anthropic') {
        const r = await aiAsk(db, req, 'asknumera', system, msgs, tools, 8, svc); answer = r.answer; tokens = r.tokens; used = r.used; mode = 'claude';
      } else {
        let r; try { r = await openaiAsk(svc, system, msgs, tools); }
        catch (e: any) {
          if ([429, 502, 503].includes(e?.code) && !/tool|function/i.test(String(e?.message))) r = null, note = `${e.message} This answer is from search only.`;
          else if (!/tool|function/i.test(String(e?.message))) throw e;
          else { r = await openaiAsk(svc, system, msgs, []); note = 'This model cannot use tools, so figures from the books were not looked up.'; }
        }
        if (r) { answer = r.answer; tokens = r.tokens; used = r.used; mode = 'model'; } else answer = searchOnly();
      }
      if (mode !== 'search') model = svc.chat_model; entries = [...sources.values()].slice(0, 40);
      if (!answer) answer = 'I could not find an answer to that. Try asking it another way, or open one of the passages below.';
    } else {
      answer = searchOnly();
      note = 'Search only: no AI model is set up, so this costs nothing. For written answers and figures from your books, add a service in Settings › AI Services.';
    }

    const usedIds = new Set((answer.match(/\[(\d+)\]/g) || []).map(s => Number(s.slice(1, -1))));
    const src = cited.filter(x => mode === 'search' || usedIds.has(x.n) || x.n <= 3).map(x => ({ n: x.n, kind: x.kind, kind_name: KIND_NAME[x.kind], title: x.title, heading: x.heading, link: x.link, snippet: x.snippet?.replace(/\s+/g, ' ').trim(), how: x.how }));
    if (!chat) chat = (await db.query(`insert into ask_chat (company_id, user_id, title) values ($1,$2,$3) returning *`, [c, req.user.id, question.slice(0, 80)])).rows[0];
    else await db.query(`update ask_chat set updated_at = now() where id = $1`, [chat.id]);
    const ms = Date.now() - t0;
    const m = (await db.query(`insert into ask_message (chat_id, company_id, question, answer, mode, model, sources, entries, actions, tools, input_tokens, output_tokens, ms)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at`,
      [chat.id, c, question, answer, mode, model, JSON.stringify(src), JSON.stringify(entries), JSON.stringify([...actions.values()]), JSON.stringify(used.map(u => u.tool)), tokens.input, tokens.output, ms])).rows[0];
    return { chat_id: chat.id, id: m.id, at: m.at, question, answer, mode, model, service: svc?.name ?? null, free: svc ? svc.free : true, sources: src, entries, actions: [...actions.values()], tools: used.map(u => u.tool), tokens, ms, note: note || null };
  }));

  // ---------- conversations ----------
  app.get('/api/ask/chats', h(async (req) => (await db.query(`select ch.id, ch.title, to_char(ch.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated, (select count(*)::int from ask_message m where m.chat_id = ch.id) questions
    from ask_chat ch where ch.company_id = $1 and ch.user_id = $2 order by ch.updated_at desc limit 60`, [companyOf(req), req.user.id])).rows));
  app.get('/api/ask/chats/:id', h(async (req) => {
    const c = companyOf(req); const ch = (await db.query(`select id, title from ask_chat where id = $1 and company_id = $2 and user_id = $3`, [req.params.id, c, req.user.id])).rows[0];
    if (!ch) throw new Bad('No such conversation', 404);
    const messages = (await db.query(`select id, question, answer, mode, model, sources, entries, actions, tools, feedback, ms, input_tokens, output_tokens, to_char(at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from ask_message where chat_id = $1 order by at`, [ch.id])).rows;
    return { ...ch, messages };
  }));
  app.delete('/api/ask/chats/:id', h(async (req) => {
    const r = await db.query(`delete from ask_chat where id = $1 and company_id = $2 and user_id = $3`, [req.params.id, companyOf(req), req.user.id]); if (!r.rowCount) throw new Bad('No such conversation', 404); return { ok: true };
  }));
  app.post('/api/ask/messages/:id/feedback', h(async (req) => {
    const v = Number(req.body?.value); if (![1, -1, 0].includes(v)) throw new Bad('Feedback is 1 (helpful) or -1 (not helpful)');
    const r = await db.query(`update ask_message m set feedback = $4 from ask_chat ch where m.id = $1 and ch.id = m.chat_id and ch.company_id = $2 and ch.user_id = $3`, [req.params.id, companyOf(req), req.user.id, v || null]);
    if (!r.rowCount) throw new Bad('No such answer', 404); return { ok: true };
  }));

  // ---------- ASK-02 search and the index ----------
  app.get('/api/ask/search', h(async (req) => {
    const c = companyOf(req); const q = str(req.query?.q, 300); if (q.length < 2) return [];
    const { emb } = await ready(c);
    return (await find(req, c, q, 10, undefined, emb)).map(x => ({ kind: x.kind, kind_name: KIND_NAME[x.kind], title: x.title, heading: x.heading, link: x.link, snippet: x.snippet?.replace(/\s+/g, ' ').trim(), how: x.how, score: x.score }));
  }));
  app.get('/api/ask/sources', h(async (req) => {
    const c = companyOf(req); await ready(c);
    const rows = (await db.query(`select s.id, s.kind, s.ref_id, s.title, s.link, s.status, s.note, s.chunks, to_char(s.indexed_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') indexed, n.audience
      from rag_source s left join ask_note n on s.kind = 'note' and n.id::text = s.ref_id where s.company_id = $1 order by s.kind, s.title`, [c])).rows;
    return visible(req, c, rows.map((r: any) => ({ ...r, chunk_id: r.id, source_id: r.id, body: '', snippet: '', score: 0, how: [], heading: null, company_id: c })))
      .then(v => { const ok = new Set(v.map(x => x.source_id)); return rows.filter((r: any) => ok.has(r.id)).map((r: any) => ({ ...r, kind_name: KIND_NAME[r.kind] })); });
  }));
  app.post('/api/ask/reindex', h(async (req) => {
    mustManage(req); const c = companyOf(req);
    if (req.body?.all) await db.query(`update rag_source set sha256 = '' where company_id = $1`, [c]);
    forgetSync(c); const r = await ready(c, true);
    await audit(db, req, 'ask_index', c, 'update', null, { read: r.read });
    return { ok: true, read: r.read, embeddings: r.emb ? r.emb.name : null };
  }));

  // ---------- ASK-04 Teach Numera (notes) ----------
  const noteIn = (b: any) => { const title = str(b?.title, 160); const body = str(b?.body, 8000); if (!title) throw new Bad('Give the note a title'); if (body.length < 5) throw new Bad('Write what Numera should know');
    const audience = b?.audience === 'managers' ? 'managers' : 'all'; return { title, body, audience }; };
  app.get('/api/ask/notes', h(async (req) => (await db.query(`select n.id, n.title, n.body, n.audience, n.active, u.name by_name, to_char(n.updated_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') updated
    from ask_note n left join app_user u on u.id = n.created_by where n.company_id = $1 and ($2 or n.audience = 'all') order by n.active desc, n.title`, [companyOf(req), manager(req)])).rows));
  app.post('/api/ask/notes', h(async (req) => {
    mustManage(req); const c = companyOf(req); const n = noteIn(req.body);
    const r = (await db.query(`insert into ask_note (company_id, title, body, audience, created_by) values ($1,$2,$3,$4,$5) returning id`, [c, n.title, n.body, n.audience, req.user.id])).rows[0];
    await audit(db, req, 'ask_note', r.id, 'insert', null, n); forgetSync(c); return { id: r.id };
  }));
  app.put('/api/ask/notes/:id', h(async (req) => {
    mustManage(req); const c = companyOf(req); const old = (await db.query(`select * from ask_note where id = $1 and company_id = $2`, [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such note', 404);
    const n = req.body?.active === false || req.body?.active === true ? { title: old.title, body: old.body, audience: old.audience } : noteIn(req.body); const active = req.body?.active ?? old.active;
    await db.query(`update ask_note set title = $2, body = $3, audience = $4, active = $5, updated_at = now() where id = $1`, [old.id, n.title, n.body, n.audience, !!active]);
    await audit(db, req, 'ask_note', old.id, 'update', { title: old.title, active: old.active }, { ...n, active }); forgetSync(c); return { ok: true };
  }));

  // ---------- ASK-07 use and feedback ----------
  app.get('/api/ask/usage', h(async (req) => {
    const c = companyOf(req);
    const month = (await db.query(`select mode, coalesce(model, '') model, count(*)::int questions, sum(input_tokens)::int input, sum(output_tokens)::int output, round(avg(ms))::int ms,
        count(*) filter (where feedback = 1)::int helpful, count(*) filter (where feedback = -1)::int not_helpful
      from ask_message where company_id = $1 and at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' group by 1, 2 order by 3 desc`, [c])).rows;
    const misses = manager(req) ? (await db.query(`select m.question, m.answer, to_char(m.at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') at from ask_message m where m.company_id = $1 and (m.feedback = -1 or jsonb_array_length(m.sources) = 0) order by m.at desc limit 20`, [c])).rows : [];
    const claude = await aiStatus(db, c);
    return { month, misses, claude: { used: claude.used, cap: claude.cap } };
  }));
}

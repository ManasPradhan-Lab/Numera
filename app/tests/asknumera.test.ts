// ASK-01..08 Ask Numera and AIK1 AI Services. Outside services are replaced by stand-ins (no keys, no cost):
// an OpenAI-compatible model and embeddings through setAiFetchForTests, Claude through setAiForTests.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { signedIn } from './session.ts';
import { setAiForTests } from '../server/src/lib/ai.ts';
import { setAiFetchForTests, sealKey, openKey, openaiAsk, embed, testService, type Service } from '../server/src/lib/aiservices.ts';
import { chunk, setPgvectorForTests, forgetSync, setEmbedPauseForTests } from '../server/src/lib/rag.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const ENV = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'LOCAL_AI_URL', 'LOCAL_AI_MODEL', 'LOCAL_EMBED_MODEL', 'VOYAGE_API_KEY'];
const saved: Record<string, string | undefined> = {};
let asSales: (method: string, url: string, payload?: unknown) => Promise<{ status: number; body: any }>;

// a tiny "meaning" model: words hashed into 64 numbers, with a few synonyms mapped together
const SYN: Record<string, string> = { udhaar: 'credit', baaki: 'credit', payment: 'credit', days: 'terms', rent: 'lease', premises: 'lease' };
const vec = (t: string) => { const v = new Array(64).fill(0); for (const w of t.toLowerCase().match(/[a-z]+/g) || []) { const x = SYN[w] || w; let h = 0; for (const ch of x) h = (h * 31 + ch.charCodeAt(0)) % 64; v[h] += 1; } return v; };
const calls: any[] = []; let chatScript: ((body: any) => any)[] = []; let tooMany = 0;
const fakeFetch = async (url: string, init: any) => {
  const body = JSON.parse(init.body); calls.push({ url, body, auth: init.headers.authorization });
  const json = (j: any) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  if (url.endsWith('/embeddings') && tooMany > 0) { tooMany--; return { ok: false, status: 429, json: async () => ({}), text: async () => 'Resource exhausted' }; }
  if (url.endsWith('/embeddings')) return json({ data: body.input.map((t: string, i: number) => ({ index: i, embedding: vec(t) })) });
  if (url.endsWith('/chat/completions')) { const f = chatScript.shift(); if (!f) return { ok: false, status: 500, json: async () => ({}), text: async () => 'no answer queued' }; return json(f(body)); }
  return { ok: false, status: 404, json: async () => ({}), text: async () => 'not found' };
};
const say = (text: string) => () => ({ choices: [{ message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 900, completion_tokens: 60 } });
const callTool = (name: string, args: any) => () => ({ choices: [{ message: { role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random(), type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }], usage: { prompt_tokens: 800, completion_tokens: 20 } });
async function pdf(text: string) { const d = await PDFDocument.create(); const p = d.addPage(); const f = await d.embedFont(StandardFonts.Helvetica); text.split('\n').forEach((l, i) => p.drawText(l, { x: 30, y: 760 - i * 16, size: 11, font: f })); return Buffer.from(await d.save()).toString('base64'); }

before(async () => {
  for (const k of ENV) { saved[k] = process.env[k]; delete process.env[k]; }
  setAiForTests(null); setAiFetchForTests(fakeFetch); setEmbedPauseForTests(0);
  S = await signedIn('owner');
  // a second person in the same company with the sales role
  const u = (await S.db.query(`insert into app_user (tenant_id, email, name) select tenant_id, $2, 'Sales Person' from company where id = $1 returning id`, [S.company, `sales${Date.now()}@numera.test`])).rows[0].id;
  await S.db.query(`insert into user_company (user_id, company_id, role_id) values ($1,$2,(select id from role where tenant_id is null and code='sales'))`, [u, S.company]);
  const tok = randomBytes(32).toString('base64url');
  await S.db.query(`insert into app_session (token_hash, user_id, company_id, expires_at) values ($1,$2,$3, now() + interval '1 hour')`, [createHash('sha256').update(tok).digest('hex'), u, S.company]);
  asSales = async (method, url, payload) => { const r = await S.app.inject({ method: method as any, url, payload: payload as any, headers: { cookie: 'nm_sid=' + tok } }); let body: any; try { body = r.body ? JSON.parse(r.body) : null; } catch { body = r.body; } return { status: r.statusCode, body }; };
});
after(async () => { setEmbedPauseForTests(1500); setAiFetchForTests(null); setAiForTests(null); setPgvectorForTests(null); for (const k of ENV) if (saved[k] != null) process.env[k] = saved[k]; await S.done(); });

test('ask02.chunks: passages split under their headings', () => {
  const parts = chunk('# Guide\n\nIntro text that is long enough to keep.\n\n## Steps\n\nFirst do this and then do that, all of it.\n\n' + 'Long sentence here. '.repeat(120), 'Doc');
  assert.ok(parts.length >= 3); assert.equal(parts[1].heading, 'Doc › Steps'); assert.ok(parts.every(p => p.body.length <= 1200));
});

test('aik01.keys: keys are sealed and come back only inside the server', () => {
  const s = sealKey('sk-secret-1234'); assert.ok(!s.toString('utf8').includes('secret')); assert.equal(openKey(s), 'sk-secret-1234'); assert.equal(openKey(Buffer.from('junk-junk-junk-junk-junk-junk-junk')), null);
});

test('ask01.search: free search-only mode finds Numera help and screens, with no AI set up', async () => {
  const st = ok(await S.call('GET', '/api/ask/status')); assert.equal(st.mode, 'search'); assert.equal(st.answers, null);
  assert.ok(st.index.find((x: any) => x.kind === 'help').sources > 100, 'feature guides are indexed'); assert.ok(st.index.find((x: any) => x.kind === 'screen').sources > 300);
  const r = ok(await S.call('POST', '/api/ask', { question: 'How do I file GSTR-1?', screen: 'HOME' }));
  assert.equal(r.mode, 'search'); assert.equal(r.free, true); assert.match(r.note, /no AI model/i); assert.ok(r.sources.length > 0);
  assert.ok(r.sources.some((s: any) => /GSTR-1/i.test(s.title)), JSON.stringify(r.sources.map((s: any) => s.title)));
  assert.ok(r.actions.some((a: any) => a.code === 'G101'), 'offers the GSTR-1 screen: ' + JSON.stringify([r.actions, r.sources.map((s: any) => [s.kind, s.title, s.link])]));
  assert.equal(calls.length, 0, 'nothing was sent out');
  // the conversation is kept, for this user only
  const chats = ok(await S.call('GET', '/api/ask/chats')); assert.equal(chats[0].id, r.chat_id);
  assert.equal((await asSales('GET', `/api/ask/chats/${r.chat_id}`)).status, 404);
  ok(await S.call('POST', `/api/ask/messages/${r.id}/feedback`, { value: 1 }));
  assert.equal(ok(await S.call('GET', `/api/ask/chats/${r.chat_id}`)).messages[0].feedback, 1);
});

test('ask04.notes: Teach Numera notes and Document Vault files are searched; managers-only notes and confidential files stay hidden (ask06)', async () => {
  ok(await S.call('POST', '/api/ask/notes', { title: 'Credit terms for dealers', body: 'Dealers get 45 days credit. Above Rs 5 lakh outstanding, stop dispatch until the owner approves.' }));
  ok(await S.call('POST', '/api/ask/notes', { title: 'Bank signing limits', body: 'Cheques above Rs 2 lakh need two signatures: Manas and the accountant.', audience: 'managers' }));
  assert.equal((await asSales('POST', '/api/ask/notes', { title: 'x', body: 'something' })).status, 403);
  ok(await S.call('POST', '/api/documents', { title: 'Godown lease', category: 'agreement', party: 'Mehta Estates', file: await pdf('Leave and licence agreement for the Bhiwandi godown.\nMonthly licence fee Rs 85,000 payable by the 7th.\nLock-in 24 months.'), name: 'lease.pdf' }));
  ok(await S.call('POST', '/api/documents', { title: 'Director salary letter', category: 'contract', confidential: true, file: await pdf('Director remuneration Rs 4,00,000 per month with Bhiwandi allowance.'), name: 'salary.pdf' }));
  forgetSync();
  const hits = ok(await S.call('GET', '/api/ask/search?q=' + encodeURIComponent('godown licence fee monthly')));
  const lease = hits.find((h: any) => h.kind === 'document'); assert.ok(lease && hits.indexOf(lease) < 3, JSON.stringify(hits.slice(0, 3))); assert.match(lease.snippet, /85,000/);
  assert.ok(ok(await S.call('GET', '/api/ask/search?q=signatures cheques')).some((h: any) => h.kind === 'note'));
  // the sales person sees the shared note and the lease, but not the managers' note or the confidential letter
  assert.ok(ok(await asSales('GET', '/api/ask/search?q=dealers credit days')).some((h: any) => h.title === 'Credit terms for dealers'));
  assert.ok(!ok(await asSales('GET', '/api/ask/search?q=signatures cheques')).some((h: any) => h.kind === 'note'));
  assert.ok(!ok(await asSales('GET', '/api/ask/search?q=director remuneration Bhiwandi')).some((h: any) => /Director/.test(h.title)));
  assert.ok(ok(await S.call('GET', '/api/ask/search?q=director remuneration')).some((h: any) => /Director/.test(h.title)));
  const src = ok(await S.call('GET', '/api/ask/sources')); assert.ok(src.some((x: any) => x.kind === 'document' && x.status === 'ok' && x.chunks > 0));
  assert.equal(ok(await asSales('GET', '/api/ask/sources')).filter((x: any) => x.kind === 'note').length, 1);
});

test('aik01.services: set up a free OpenAI-compatible service; key never comes back; test; owner only', async () => {
  assert.equal((await asSales('GET', '/api/ai-services')).status, 403);
  assert.equal((await S.call('POST', '/api/ai-services', { name: 'Ollama', kind: 'openai', chat_model: 'qwen2.5:7b' })).status, 400);   // no address
  const sv = ok(await S.call('POST', '/api/ai-services', { name: 'Ollama here', kind: 'openai', base_url: 'http://localhost:11434/v1/', chat_model: 'qwen2.5:7b', embed_model: 'nomic-embed-text', free: true, key: 'ollama-key-9876' }));
  assert.equal(sv.base_url, 'http://localhost:11434/v1'); assert.equal(sv.key_hint, '…9876'); assert.equal(sv.key, undefined);
  const raw = (await S.db.query(`select key_sealed from ai_provider where id = $1`, [sv.id])).rows[0].key_sealed; assert.ok(!raw.toString().includes('9876'));
  const list = ok(await S.call('GET', '/api/ai-services')); assert.ok(!JSON.stringify(list).includes('ollama-key'));
  assert.equal(list.jobs.find((j: any) => j.key === 'answers').using.name, 'Ollama here', 'automatic picks the free service');
  assert.equal(list.jobs.find((j: any) => j.key === 'helpers').using, null, 'helpers need Claude');
  assert.equal((await S.call('PUT', '/api/ai-services/jobs/helpers', { mode: 'provider', provider_id: sv.id })).status, 400);
  chatScript.push(say('OK'));
  const t = ok(await S.call('POST', `/api/ai-services/${sv.id}/test`)); assert.equal(t.ok, true); assert.match(t.note, /64 numbers/);
  assert.equal(calls.at(-1).auth, 'Bearer ollama-key-9876');
  // switched off for a job
  ok(await S.call('PUT', '/api/ai-services/jobs/answers', { mode: 'off' })); assert.equal(ok(await S.call('GET', '/api/ask/status')).mode, 'search');
  ok(await S.call('PUT', '/api/ai-services/jobs/answers', { mode: 'auto' }));
});

test('ask05.model: a local model answers with tools, citations and screens; meaning search with and without pgvector (ask03)', async () => {
  const gem = ok(await S.call('GET', '/api/ai-services')).presets.find((p: any) => p.key === 'gemini');
  assert.equal(gem.base_url, 'https://generativelanguage.googleapis.com/v1beta/openai'); assert.equal(gem.free, true); assert.ok(gem.chat_model && gem.embed_model, 'Gemini does answers and meaning search');
  const st = ok(await S.call('GET', '/api/ask/status')); assert.equal(st.mode, 'model'); assert.equal(st.answers.free, true); assert.equal(st.embeddings.name, 'Ollama here');
  await S.db.query(`update rag_chunk set embedded = '{}' where company_id = $1`, [S.company]);
  tooMany = 1;   // a free tier says "too many requests" once: the background embedding waits and carries on
  ok(await S.call('POST', '/api/ask/reindex', {}));
  // wait for the background embedding of help + company passages
  for (let i = 0; i < 100; i++) { const s = ok(await S.call('GET', '/api/ask/status')); if (s.embeddings.done >= s.embeddings.of) break; await new Promise(r => setTimeout(r, 200)); }
  assert.equal(tooMany, 0, "the too-many-requests answer was met and waited out");
  calls.length = 0;
  chatScript.push(callTool('search_knowledge', { query: 'how many days udhaar for dealers', only: 'company' }), callTool('open_screen', { code: 'DLR1', why: 'Dealer credit limits' }),
    (b: any) => { const sys = b.messages[0].content; assert.match(sys, /Dealer|dealer/); const tool = b.messages.filter((m: any) => m.role === 'tool'); assert.ok(tool.length === 2);
      const n = JSON.parse(tool[0].content).find((p: any) => /Credit terms/.test(p.title)).ref; return say(`Dealers get 45 days of credit ${n}. Above ₹5 lakh, dispatch stops until the owner approves ${n}.`)(); });
  const r = ok(await S.call('POST', '/api/ask', { question: 'Dealers ko kitne din ka udhaar milta hai?', screen: 'DLR1' }));
  assert.equal(r.mode, 'model'); assert.equal(r.model, 'qwen2.5:7b'); assert.match(r.answer, /45 days/); assert.deepEqual(r.tools, ['search_knowledge', 'open_screen']);
  assert.ok(r.sources.some((s: any) => s.kind === 'note' && s.title === 'Credit terms for dealers'));
  assert.deepEqual(r.actions.map((a: any) => a.code).includes('DLR1'), true);
  assert.ok(calls.some(c => c.url.endsWith('/embeddings') && c.body.input[0].startsWith('search_query: ')), 'question embedded as a query');
  assert.match(calls.find(c => c.url.endsWith('/chat/completions')).body.messages[0].content, /Dealers \(DLR1\)|screen Dealers/);
  // meaning search finds the lease for "premises" (a word not in it), with and without pgvector
  for (const pgv of [true, false]) {
    setPgvectorForTests(pgv);
    const hits = ok(await S.call('GET', '/api/ask/search?q=' + encodeURIComponent('premises')));
    assert.ok(hits.some((h: any) => h.kind === 'document' && h.how.includes('meaning')), `pgvector ${pgv}: ${JSON.stringify(hits.slice(0, 3))}`);
  }
  setPgvectorForTests(null);
  // the books tools work through the same loop
  chatScript.push(callTool('cash_and_bank', {}), say('Cash in hand is ₹0.00.'));
  const r2 = ok(await S.call('POST', '/api/ask', { question: 'How much cash do we have?', chat_id: r.chat_id }));
  assert.deepEqual(r2.tools, ['cash_and_bank']); assert.equal(r2.chat_id, r.chat_id);
  assert.equal(ok(await S.call('GET', `/api/ask/chats/${r.chat_id}`)).messages.length, 2);
  // a model that cannot use tools still answers from the passages
  setAiFetchForTests(async (url, init) => { if (url.endsWith('/chat/completions') && JSON.parse(init.body).tools) return { ok: false, status: 400, json: async () => ({}), text: async () => 'model does not support tools' }; return fakeFetch(url, init); });
  chatScript.length = 0; chatScript.push(say('Dealers get 45 days [1].'));
  const r3 = ok(await S.call('POST', '/api/ask', { question: 'dealer credit days?' })); assert.match(r3.note, /cannot use tools/); assert.match(r3.answer, /45 days/);
  // a free tier out of its limit for today: the question is still answered, by search only, with a plain note
  setAiFetchForTests(async (url, init) => url.endsWith('/chat/completions') ? { ok: false, status: 429, json: async () => ({}), text: async () => 'RESOURCE_EXHAUSTED' } : fakeFetch(url, init));
  const r4 = ok(await S.call('POST', '/api/ask', { question: 'dealer credit days?' }));
  assert.equal(r4.mode, 'search'); assert.equal(r4.model, null); assert.match(r4.note, /too many requests.*search only/); assert.match(r4.answer, /Credit terms|found/);
  setAiFetchForTests(fakeFetch);
  // usage
  const u = ok(await S.call('GET', '/api/ask/usage')); assert.ok(u.month.find((m: any) => m.mode === 'model').questions >= 3);
});

test('ask05.claude: Claude answers when chosen; its use counts against the monthly AI limit', async () => {
  const sv = ok(await S.call('POST', '/api/ai-services', { name: 'Claude', kind: 'anthropic', chat_model: 'claude-haiku-5-5', key: 'sk-ant-test-0000' }));
  ok(await S.call('PUT', '/api/ai-services/jobs/answers', { mode: 'provider', provider_id: sv.id }));
  const seen: any[] = [];
  setAiForTests(async (p: any) => { seen.push(p); return seen.length === 1
    ? { model: p.model, stop_reason: 'tool_use', usage: { input_tokens: 2000, output_tokens: 40 }, content: [{ type: 'tool_use', id: 't1', name: 'open_screen', input: { code: 'G3B1' } }] }
    : { model: p.model, stop_reason: 'end_turn', usage: { input_tokens: 2100, output_tokens: 80 }, content: [{ type: 'text', text: 'File GSTR-3B from the GSTR-3B screen [1].' }] }; });
  const r = ok(await S.call('POST', '/api/ask', { question: 'Where do I file GSTR-3B?' }));
  assert.equal(r.mode, 'claude'); assert.equal(r.model, 'claude-haiku-5-5'); assert.equal(seen[0].model, 'claude-haiku-5-5'); assert.ok(r.actions.some((a: any) => a.code === 'G3B1'));
  assert.match(seen[0].system, /Passages found/); assert.ok(seen[0].tools.some((t: any) => t.name === 'search_knowledge'));
  const used = (await S.db.query(`select sum(input_tokens + output_tokens)::int n from ai_usage where company_id = $1 and feature = 'asknumera'`, [S.company])).rows[0].n; assert.equal(used, 4220);
  // AI helpers status now sees the Claude service from the screen, without a .env key
  ok(await S.call('PUT', '/api/ai-services/jobs/helpers', { mode: 'provider', provider_id: sv.id }));
  const st = ok(await S.call('GET', '/api/ai/status')); assert.equal(st.ready, true); assert.equal(st.service, 'Claude'); assert.equal(st.svc, undefined); assert.ok(!JSON.stringify(st).includes('sk-ant'));
  setAiForTests(null);
  ok(await S.call('PUT', '/api/settings/ask.on', { value: false })); assert.equal((await S.call('POST', '/api/ask', { question: 'hello there' })).status, 409);
  ok(await S.call('PUT', '/api/settings/ask.on', { value: true }));
  ok(await S.call('DELETE', `/api/ai-services/${sv.id}`));
});

test('aik01.gemini: Google keys of both kinds (AQ. and AIza) go to Gemini\'s own API in x-goog-api-key; tools and search work', async () => {
  const seen: any[] = []; let round = 0;
  setAiFetchForTests(async (url: string, init: any) => {
    const body = JSON.parse(init.body); seen.push({ url, body, h: init.headers });
    const json = (j: any) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
    if (url.endsWith(':batchEmbedContents')) return json({ embeddings: body.requests.map((r: any) => ({ values: vec(r.content.parts[0].text) })) });
    if (url.endsWith(':generateContent')) {
      if (round++ === 0) return json({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { id: 'f1', name: 'cash_and_bank', args: {} }, thoughtSignature: 'sig-1' }] } }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5 } });
      return json({ candidates: [{ content: { role: 'model', parts: [{ text: 'thinking', thought: true }, { text: 'Cash is ₹0.00.' }] } }], usageMetadata: { promptTokenCount: 70, candidatesTokenCount: 6 } });
    }
    return { ok: false, status: 400, json: async () => ({}), text: async () => 'Please pass a valid API key' };
  });
  try {
    for (const key of ['AQ.test-new-format', 'AIzaTestOldFormat']) {
      round = 0; seen.length = 0;
      const g: Service = { id: null, name: 'Google Gemini', kind: 'openai', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai/', key, chat_model: 'gemini-3.5-flash-lite', embed_model: 'gemini-embedding-001', free: true, from: 'screen' };
      const tools = [{ name: 'cash_and_bank', description: 'Balances', input_schema: { type: 'object', properties: {} }, run: async () => ({ cash: 0 }) },
        { name: 'stock', description: 'Stock', input_schema: { type: 'object', properties: { item: { type: 'string', default: 'x' } }, additionalProperties: false }, run: async () => ({}) }];
      const r = await openaiAsk(g, 'You help.', [{ role: 'user', content: 'cash?' }], tools);
      assert.equal(r.answer, 'Cash is ₹0.00.'); assert.deepEqual(r.used.map(u => u.tool), ['cash_and_bank']); assert.deepEqual(r.tokens, { input: 120, output: 11 });
      assert.equal(seen[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
      assert.equal(seen[0].h['x-goog-api-key'], key); assert.equal(seen[0].h.authorization, undefined, 'one credential only');
      const decl = seen[0].body.tools[0].functionDeclarations; assert.equal(decl[0].parameters, undefined); assert.deepEqual(decl[1].parameters, { type: 'object', properties: { item: { type: 'string' } } });
      const back = seen[1].body.contents; assert.equal(back[1].parts[0].thoughtSignature, 'sig-1', 'the model turn goes back as received');
      assert.deepEqual(back[2].parts[0].functionResponse, { id: 'f1', name: 'cash_and_bank', response: { result: { cash: 0 } } });
      const v = await embed(g, ['lease end', 'rent'], 'document'); assert.equal(v.length, 2); assert.equal(v[0].length, 64);
      assert.equal(seen.at(-1).body.requests[0].taskType, 'RETRIEVAL_DOCUMENT'); assert.equal(seen.at(-1).body.requests[0].model, 'models/gemini-embedding-001');
      round = 1; const t = await testService(g, async () => ''); assert.equal(t.ok, true); assert.match(t.note, /64 numbers/);
    }
  } finally { setAiFetchForTests(fakeFetch); }
});

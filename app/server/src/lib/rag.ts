// ASK-02 search index for Ask Numera (retrieval-augmented generation). What is read:
//  - Numera's help: every feature guide (docs/specs/*.md) and every screen in the menus (shared by all companies)
//  - the company's Document Vault files (PDF, Word, Excel: text only), published helpdesk articles, and "Teach Numera" notes
// Search = PostgreSQL full-text search (free, always on) fused with meaning-based search (embeddings) when an embedding
// service is set up (AIK1). Vectors are compared with pgvector when the database has it, else in the app.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type pg from 'pg';
import { MODULES, hashFor } from '../../../web/src/lib/menu.ts';
import { embed, embedId, type Service } from './aiservices.ts';

type Db = pg.Pool | pg.PoolClient;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

// ---------- chunks ----------
const MAX = 1100;
/** Split text into passages of about a paragraph or two, each with the heading it sits under. */
export function chunk(text: string, title = ''): { heading: string; body: string }[] {
  const out: { heading: string; body: string }[] = []; let heading = title; let buf = '';
  const flush = () => { const b = buf.trim(); if (b.length > 20 || (b && !out.length)) out.push({ heading, body: b }); buf = ''; };
  for (const raw of text.replace(/\r/g, '').split(/\n{2,}|\n(?=#)/)) {
    const para = raw.trim(); if (!para) continue;
    const h = /^#{1,4}\s+(.*)$/.exec(para.split('\n')[0]);
    if (h) { flush(); heading = title && !h[1].startsWith(title) ? `${title} › ${h[1].trim()}` : h[1].trim(); const rest = para.split('\n').slice(1).join('\n').trim(); if (rest) buf = rest; continue; }
    if (buf.length + para.length + 2 > MAX) flush();
    if (para.length > MAX) { for (const s of para.match(/[^.!?।\n]+[.!?।]?\s*/g) || [para]) { if (buf.length + s.length > MAX) flush(); buf += s; } }
    else buf += (buf ? '\n\n' : '') + para;
  }
  flush();
  return out;
}

// ---------- vectors ----------
let hasVector: boolean | null = null;
export async function pgvectorOn(db: Db) {
  if (hasVector == null) {
    // pgvector may have been installed after migration 1700 ran (e.g. brew install pgvector): switch it on once, quietly
    await db.query(`create extension if not exists vector`).catch(() => { /* not installed, or no right to: compare in the app */ });
    hasVector = !!(await db.query(`select 1 from pg_extension where extname = 'vector'`)).rowCount;
  }
  return hasVector;
}
const busy = new Set<string>();
/** Give every chunk in scope (help + the company's) a vector from this model. Runs in the background; safe to call often. */
let pauseMs = 1500;
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Tests: no waiting between batches. */
export function setEmbedPauseForTests(ms: number) { pauseMs = ms; }
export async function embedMissing(db: Db, svc: Service, company: string | null, limit = 2000) {
  const model = embedId(svc); const lock = model + '|' + company; if (busy.has(lock)) return 0; busy.add(lock); let done = 0; let waits = 0;
  try {
    for (;;) {
      const rows = (await db.query(`select id, coalesce(heading, '') || E'\\n' || body t from rag_chunk where (company_id is null or company_id = $1) and not ($2 = any(embedded)) order by company_id nulls last limit 64`, [company, model])).rows;
      if (!rows.length || done >= limit) break;
      let v: number[][];
      // Free tiers (Gemini, Voyage) allow a few requests a minute: go slowly, and wait out "too many requests" a few times.
      try { v = await embed(svc, rows.map((r: any) => r.t.slice(0, 6000)), 'document'); }
      catch (e: any) { if (e?.code !== 429 || ++waits > 4) throw e; await pause(pauseMs * 20); continue; }
      if (svc.free && pauseMs) await pause(pauseMs);
      for (let i = 0; i < rows.length; i++) {
        if (!v[i]?.length) continue;
        await db.query(`insert into rag_vec (chunk_id, model, company_id, embedding) select id, $2, company_id, $3 from rag_chunk where id = $1 on conflict (chunk_id, model) do update set embedding = excluded.embedding`, [rows[i].id, model, v[i]]);
        await db.query(`update rag_chunk set embedded = array_append(embedded, $2) where id = $1 and not ($2 = any(embedded))`, [rows[i].id, model]);
      }
      done += rows.length;
    }
  } finally { busy.delete(lock); }
  return done;
}

// ---------- sources ----------
export type SourceIn = { company_id: string | null; kind: 'help' | 'screen' | 'document' | 'kb' | 'note'; ref_id: string; title: string; link?: string | null; key: string; text: () => Promise<string | { text: string; status?: 'ok' | 'no_text' | 'error'; note?: string }> };
/** Read a source into the index unless its key (content fingerprint) is unchanged. Returns true when it was (re)read. */
export async function upsertSource(db: Db, s: SourceIn) {
  const old = (await db.query(`select id, sha256 from rag_source where coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce($1::uuid, '00000000-0000-0000-0000-000000000000'::uuid) and kind = $2 and ref_id = $3`, [s.company_id, s.kind, s.ref_id])).rows[0];
  if (old && old.sha256 === s.key) return false;
  let got: any; try { got = await s.text(); } catch (e: any) { got = { text: '', status: 'error', note: String(e?.message || e).slice(0, 200) }; }
  const text = typeof got === 'string' ? got : got.text; const status = typeof got === 'string' ? (text.trim() ? 'ok' : 'no_text') : (got.status || (got.text.trim() ? 'ok' : 'no_text'));
  const parts = status === 'ok' ? chunk(text, s.title) : [];
  const id = old ? old.id : (await db.query(`insert into rag_source (company_id, kind, ref_id, title, link, sha256) values ($1,$2,$3,$4,$5,'') returning id`, [s.company_id, s.kind, s.ref_id, s.title, s.link || null])).rows[0].id;
  await db.query(`delete from rag_chunk where source_id = $1`, [id]);
  for (let i = 0; i < parts.length; i++) await db.query(`insert into rag_chunk (source_id, company_id, n, heading, body) values ($1,$2,$3,$4,$5)`, [id, s.company_id, i, parts[i].heading.slice(0, 300), parts[i].body]);
  await db.query(`update rag_source set title = $2, link = $3, sha256 = $4, status = $5, note = $6, chunks = $7, indexed_at = now() where id = $1`,
    [id, s.title, s.link || null, s.key, status, typeof got === 'string' ? null : got.note || null, parts.length]);
  return true;
}
/** Drop sources of a kind that are no longer there. */
export async function dropMissing(db: Db, company: string | null, kinds: string[], keep: Set<string>) {
  const rows = (await db.query(`select id, kind, ref_id from rag_source where coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce($1::uuid, '00000000-0000-0000-0000-000000000000'::uuid) and kind = any($2)`, [company, kinds])).rows;
  const gone = rows.filter((r: any) => !keep.has(r.kind + ':' + r.ref_id)).map((r: any) => r.id);
  if (gone.length) await db.query(`delete from rag_source where id = any($1)`, [gone]);
  return gone.length;
}

/** Feature guides: docs/specs/<ID>.md without the technical "Where it is" part. */
export function helpDocs(): { id: string; title: string; text: string; path: string }[] {
  const dir = join(ROOT, 'docs/specs'); if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.md')).sort().map(f => {
    const raw = readFileSync(join(dir, f), 'utf8');
    const first = raw.split('\n')[0].replace(/^#\s*/, '').trim(); const m = /^(\S+)\s+(.*?)(?:\s+\(([^)]*)\))?$/.exec(first);
    const text = raw.split('\n').slice(1).join('\n').replace(/^_[^\n]*_\s*$/m, '').replace(/\n## (Where it is|Tests|Points for the CA panel|Points for review)[\s\S]*?(?=\n## |$)/g, '\n').trim();
    return { id: f.replace(/\.md$/, ''), title: m ? `${m[2]}` : first, path: m?.[3] || '', text };
  });
}
/** Every screen in the menus, as a short passage: where it is and its code. */
export function screenList() {
  const out: { code: string; title: string; path: string; link: string; text: string }[] = [];
  for (const m of MODULES) for (const g of m.groups) for (const it of g.items) if (it.screen)
    out.push({ code: it.code, title: it.title, path: `${m.name} › ${g.name}`, link: hashFor(it), text: `${it.title}: screen ${it.code}, in ${m.name} › ${g.name}. Type ${it.code} in the search box (Ctrl K) to open it.` });
  return out;
}

let helpDone: Promise<number> | null = null;
/** Numera's own help, read once per server start (only what changed is read again). */
export function syncHelp(db: Db) {
  if (!helpDone) helpDone = (async () => {
    const keep = new Set<string>(); let n = 0; const all = screenList(); const codes = new Map(all.map(s => [s.path.split(' › ').join('/'), s])); const codeMap = new Map(all.map(s => [s.code, s]));
    for (const d of helpDocs()) {
      keep.add('help:' + d.id); const byCode = [...(d.path.match(/\b[A-Z][A-Z0-9]{1,3}\d\b/g) || []), ...(d.text.match(/\b[A-Z][A-Z0-9]{1,3}\d\b/g) || [])].map(x => codeMap.get(x)).find(Boolean);
      const scr = byCode || codes.get(d.path.replace(/\s*›\s*/g, '/')) || [...codes.values()].find(s => d.path && s.path.startsWith(d.path.split(' › ')[0]) && d.title.toLowerCase().includes(s.title.toLowerCase()));
      const body = `${d.title}${d.path ? ` (${d.path})` : ''}\n\n${d.text}`;
      if (await upsertSource(db, { company_id: null, kind: 'help', ref_id: d.id, title: `${d.title}${d.path ? ` · ${d.path}` : ''}`, link: scr?.link || null, key: sha(body), text: async () => body })) n++;
    }
    for (const s of screenList()) { keep.add('screen:' + s.code); if (await upsertSource(db, { company_id: null, kind: 'screen', ref_id: s.code, title: `${s.title} (${s.code})`, link: s.link, key: sha(s.text), text: async () => s.text })) n++; }
    await dropMissing(db, null, ['help', 'screen'], keep);
    return n;
  })().catch(e => { helpDone = null; throw e; });
  return helpDone;
}
export const resetHelpForTests = () => { helpDone = null; hasVector = null; };
/** Tests compare vectors in the app as on a database without pgvector. */
export const setPgvectorForTests = (on: boolean | null) => { hasVector = on; };

// ---------- file text ----------
/** Text of a PDF, Word or Excel file; photos and scanned PDFs have none (they are listed as "no text"). */
export async function fileText(buf: Buffer, mime: string): Promise<{ text: string; status?: 'ok' | 'no_text' | 'error'; note?: string }> {
  if (mime === 'application/pdf') {
    const { getDocumentProxy, extractText } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf)); const r = await extractText(pdf, { mergePages: false });
    const pages = (r.text as unknown as string[]).map((t, i) => t.trim() ? `## Page ${i + 1}\n\n${t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')}` : '').filter(Boolean);
    return pages.length ? { text: pages.join('\n\n') } : { text: '', status: 'no_text', note: 'Scanned PDF: no text layer to read' };
  }
  if (mime.includes('wordprocessingml')) {
    const JSZip = (await import('jszip')).default; const z = await JSZip.loadAsync(buf); const xml = await z.file('word/document.xml')?.async('string') || '';
    const text = xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, p => p.replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '') + '\n\n').replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    return { text };
  }
  if (mime.includes('spreadsheetml')) {
    const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as any); const out: string[] = [];
    wb.eachSheet(ws => { out.push(`## ${ws.name}`); let n = 0; ws.eachRow(r => { if (n++ < 2000) out.push((r.values as any[]).slice(1).map(v => v == null ? '' : typeof v === 'object' ? (v.result ?? v.text ?? v.richText?.map((x: any) => x.text).join('') ?? '') : v).join(' | ')); }); });
    return { text: out.join('\n') };
  }
  return { text: '', status: 'no_text', note: 'Photo: no text to read' };
}

// ---------- company sources ----------
const lastSync = new Map<string, number>();
/** Read the company's documents, help articles and notes into the index (only what changed). At most every few minutes unless forced. */
export async function syncCompany(db: Db, c: string, o: { force?: boolean; documents?: boolean; kb?: boolean } = {}) {
  const now = Date.now(); if (!o.force && now - (lastSync.get(c) || 0) < 3 * 60_000) return { read: 0, skipped: true };
  lastSync.set(c, now); const keep = new Set<string>(); let read = 0;
  if (o.documents !== false) {
    const docs = (await db.query(`select d.id, d.number, d.title, d.category, d.party, d.ref_no, d.tags, d.note, to_char(d.expires_on,'YYYY-MM-DD') expires_on, to_char(d.issued_on,'YYYY-MM-DD') issued_on,
        v.version, v.mime, v.sha256 from doc_item d left join lateral (select version, mime, sha256 from doc_version where document_id = d.id order by version desc limit 1) v on true
      where d.company_id = $1 and d.status <> 'archived'`, [c])).rows;
    for (const d of docs) {
      keep.add('document:' + d.id);
      const head = `${d.title} (${d.number}). Category: ${d.category}.${d.party ? ` Party: ${d.party}.` : ''}${d.ref_no ? ` Reference: ${d.ref_no}.` : ''}${d.issued_on ? ` Issued ${d.issued_on}.` : ''}${d.expires_on ? ` Expires ${d.expires_on}.` : ''}${d.tags?.length ? ` Tags: ${d.tags.join(', ')}.` : ''}${d.note ? `\n\n${d.note}` : ''}`;
      if (await upsertSource(db, { company_id: c, kind: 'document', ref_id: d.id, title: `${d.title} (${d.number})`, link: '#/documents/DOC1', key: sha(head + '|' + (d.sha256 || '')),
        text: async () => { if (!d.sha256) return head; const f = (await db.query(`select data from doc_version where document_id = $1 and version = $2`, [d.id, d.version])).rows[0]; const t = await fileText(f.data, d.mime);
          return { text: `${head}\n\n${t.text}`, status: 'ok', note: t.status === 'no_text' ? t.note : undefined }; } })) read++;
    }
  }
  await dropMissing(db, c, ['document'], keep);
  if (o.kb !== false) {
    const arts = (await db.query(`select id, title, body, visibility, tags from hd_kb_article where company_id = $1 and status = 'published'`, [c]).catch(() => ({ rows: [] as any[] }))).rows;
    for (const a of arts) { keep.add('kb:' + a.id); const t = `${a.title}\n\n${a.body}${a.tags?.length ? `\n\nTags: ${a.tags.join(', ')}` : ''}`; if (await upsertSource(db, { company_id: c, kind: 'kb', ref_id: a.id, title: a.title, link: '#/helpdesk/HKB1', key: sha(t), text: async () => t })) read++; }
  }
  await dropMissing(db, c, ['kb'], keep);
  const notes = (await db.query(`select id, title, body, audience from ask_note where company_id = $1 and active`, [c])).rows;
  for (const n of notes) { keep.add('note:' + n.id); const t = `${n.title}\n\n${n.body}`; if (await upsertSource(db, { company_id: c, kind: 'note', ref_id: n.id, title: n.title, link: '#/asknumera/ANN1', key: sha(t + n.audience), text: async () => t })) read++; }
  await dropMissing(db, c, ['note'], keep);
  return { read, skipped: false };
}
export const forgetSync = (c?: string) => { if (c) lastSync.delete(c); else lastSync.clear(); };

// ---------- search ----------
export type Hit = { chunk_id: string; source_id: string; kind: string; ref_id: string; title: string; link: string | null; heading: string | null; body: string; snippet: string; score: number; how: string[]; company_id: string | null; audience?: string };
/** Query words: hyphenated compounds kept whole as well as split ("e-invoice", "gstr-1"), single letters dropped. */
const STOP = new Set(['the', 'and', 'for', 'how', 'what', 'where', 'when', 'who', 'which', 'can', 'does', 'add', 'new', 'make', 'create', 'set', 'kaise', 'kare', 'karna', 'kahan', 'kya', 'hai', 'mein', 'ka', 'ki', 'ke', 'to', 'do', 'my', 'our', 'with', 'from', 'this', 'that']);
const words = (q: string) => { const low = q.toLowerCase(); const comp = (low.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu) || []);
  return [...new Set([...comp, ...(low.match(/[\p{L}\p{N}]+/gu) || [])].filter(w => w.length >= 2))].slice(0, 20); };

/** Best passages for a question: full-text and (when set up) meaning-based search, fused by rank. */
export async function search(db: Db, c: string, q: string, o: { k?: number; kinds?: string[]; svc?: Service | null } = {}): Promise<Hit[]> {
  const k = o.k ?? 8; const ws = words(q); const kinds = o.kinds?.length ? o.kinds : ['help', 'screen', 'document', 'kb', 'note'];
  const lists: { id: string; how: string }[][] = [];
  if (ws.length) {
    // BM25-like: each word counts by how rare it is (idf) in that scope, so "e-invoice" outweighs "invoice"; whole-passage rank breaks ties
    const terms = ws.map(w => ({ w, q: w.includes('-') ? w : w + (w.length >= 4 ? ':*' : '') }));
    const tq = terms.map(t => `(${t.q})`).join(' | ');
    for (const own of [true, false]) {
      const scope = own ? 'ch.company_id = $1' : 'ch.company_id is null and $1::uuid is not null';
      const df = (await db.query(`select count(*)::int n, ${terms.map((_, i) => `count(*) filter (where ch.tsv @@ to_tsquery('english', $${i + 3}) or ch.simple_tsv @@ to_tsquery('simple', $${i + 3}))::int d${i}`).join(', ')}
        from rag_chunk ch join rag_source s on s.id = ch.source_id where ${scope} and s.kind = any($2)`, [c, kinds, ...terms.map(t => t.q)]).catch(() => null))?.rows[0];
      if (!df?.n) continue;
      const idf = terms.map((_, i) => { const d = df['d' + i] || 0; return d ? Math.log(1 + (df.n - d + 0.5) / (d + 0.5)) : 0; });
      const use = terms.map((t, i) => ({ ...t, idf: idf[i], i })).filter(t => t.idf > 0);
      if (!use.length) continue;
      const base = 3 + use.length;
      const sc = use.map((t, j) => `${t.idf.toFixed(4)} * ((ch.tsv @@ to_tsquery('english', $${j + 3}) or ch.simple_tsv @@ to_tsquery('simple', $${j + 3}))::int + 0.5 * (to_tsvector('english', coalesce(ch.heading, '')) @@ to_tsquery('english', $${j + 3}))::int)`).join(' + ');
      const lex = (await db.query(`select ch.id from rag_chunk ch join rag_source s on s.id = ch.source_id, to_tsquery('english', $${base}) qe, to_tsquery('simple', $${base}) qs
        where ${scope} and s.kind = any($2) and (ch.tsv @@ qe or ch.simple_tsv @@ qs)
        order by ${sc} + 0.3 * ts_rank_cd(ch.tsv, qe, 1) desc limit 30`, [c, kinds, ...use.map(t => t.q), tq]).catch(e => { if (process.env.ASK_DEBUG) console.error('word search', e); return { rows: [] as any[] }; })).rows;
      lists.push(lex.map((r: any) => ({ id: r.id, how: 'words' })));
    }
  }
  // screens by their title: "add a customer" should offer Customers (CU01) even though screen passages are short
  if (ws.length && kinds.includes('screen')) {
    const scr = (await db.query(`select ch.id, s.title from rag_chunk ch join rag_source s on s.id = ch.source_id where s.kind = 'screen' and s.company_id is null`)).rows;
    const stem = (w: string) => w.replace(/(ies|es|s|ing|ed)$/, '');
    const qs = new Set(ws.filter(w => w.length >= 3 && !STOP.has(w)).map(stem));
    const ranked = scr.map((r: any) => { const tw = (r.title.toLowerCase().replace(/\([^)]*\)/, '').match(/[\p{L}\p{N}-]+/gu) || []).map(stem); const hit = tw.filter((w: string) => qs.has(w)).length; return { id: r.id, s: hit ? hit / Math.sqrt(tw.length) : 0 }; })
      .filter((x: any) => x.s > 0).sort((a: any, b: any) => b.s - a.s).slice(0, 8);
    if (ranked.length) lists.push(ranked.map((x: any) => ({ id: x.id, how: 'words' })));
  }
  if (o.svc) {
    try {
      const [v] = await embed(o.svc, [q], 'query'); const model = embedId(o.svc);
      if (v?.length) {
        const pgv = await pgvectorOn(db);
        for (const own of [true, false]) {
        let ids: string[];
        if (pgv) ids = (await db.query(`select rv.chunk_id from rag_vec rv join rag_chunk ch on ch.id = rv.chunk_id join rag_source s on s.id = ch.source_id
            where rv.model = $2 and ${own ? 'rv.company_id = $1' : 'rv.company_id is null and $1::uuid is not null'} and s.kind = any($3) and array_length(rv.embedding, 1) = $5
            order by rv.embedding::vector <=> $4::real[]::vector limit 30`, [c, model, kinds, v, v.length])).rows.map((r: any) => r.chunk_id);
        else {
          const rows = (await db.query(`select rv.chunk_id, rv.embedding from rag_vec rv join rag_chunk ch on ch.id = rv.chunk_id join rag_source s on s.id = ch.source_id
            where rv.model = $2 and ${own ? 'rv.company_id = $1' : 'rv.company_id is null and $1::uuid is not null'} and s.kind = any($3) limit 20000`, [c, model, kinds])).rows;
          const nq = Math.hypot(...v) || 1;
          ids = rows.map((r: any) => { const e = r.embedding as number[]; let dot = 0, ne = 0; for (let i = 0; i < e.length; i++) { dot += e[i] * v[i]; ne += e[i] * e[i]; } return { id: r.chunk_id, s: dot / ((Math.sqrt(ne) || 1) * nq) }; })
            .sort((a: any, b: any) => b.s - a.s).slice(0, 30).map((x: any) => x.id);
        }
        lists.push(ids.map(id => ({ id, how: 'meaning' })));
        }
      }
    } catch (e: any) { if (process.env.ASK_DEBUG) console.error("vector search", e); /* the embedding service is down: words alone still answer */ }
  }
  // reciprocal rank fusion
  const score = new Map<string, { s: number; how: Set<string> }>();
  for (const l of lists) l.forEach((x, i) => { const e = score.get(x.id) || { s: 0, how: new Set<string>() }; e.s += 1 / (60 + i); e.how.add(x.how); score.set(x.id, e); });
  const top = [...score.entries()].sort((a, b) => b[1].s - a[1].s).slice(0, Math.max(k * 3, 20));
  if (!top.length) return [];
  const tq = ws.length ? ws.map(w => `(${w.includes('-') ? w : w + (w.length >= 4 ? ':*' : '')})`).join(' | ') : 'x';
  const rows = (await db.query(`select ch.id chunk_id, s.id source_id, s.kind, s.ref_id, s.title, s.link, ch.heading, ch.body, s.company_id, n.audience,
      ts_headline('english', ch.body, to_tsquery('english', $2), 'MaxWords=45, MinWords=18, MaxFragments=2, FragmentDelimiter=" … ", StartSel=«, StopSel=»') snippet
    from rag_chunk ch join rag_source s on s.id = ch.source_id left join ask_note n on s.kind = 'note' and n.id::text = s.ref_id where ch.id = any($1)`, [top.map(t => t[0]), tq]).catch(async () =>
      db.query(`select ch.id chunk_id, s.id source_id, s.kind, s.ref_id, s.title, s.link, ch.heading, ch.body, s.company_id, n.audience, left(ch.body, 300) snippet
        from rag_chunk ch join rag_source s on s.id = ch.source_id left join ask_note n on s.kind = 'note' and n.id::text = s.ref_id where ch.id = any($1)`, [top.map(t => t[0])]))).rows;
  const by = new Map(rows.map((r: any) => [r.chunk_id, r]));
  return top.map(([id, e]) => { const r: any = by.get(id); return r && { ...r, snippet: String(r.snippet || '').replace(/\*\*|__|`/g, '').replace(/\s*\|\s*(-{3,}\s*\|\s*)*/g, ' · ').replace(/\s+/g, ' ').trim(), score: Math.round(e.s * 10000) / 10000, how: [...e.how] }; }).filter(Boolean) as Hit[];
}

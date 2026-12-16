-- Numera 1700: ASK-01..08 Ask Numera, an assistant on every screen that answers from the company's own books,
-- documents, help articles and notes (retrieval-augmented generation, RAG) and from Numera's help.
-- Works at no cost by default: search uses PostgreSQL full-text search. Meaning-based search (embeddings) and written
-- answers are added when a free local model (Ollama or any OpenAI-compatible server) or a paid service is set in .env.
-- pgvector is used when the database has it (image pgvector/pgvector:pg17, or `brew install pgvector`); without it
-- the same embeddings are compared in the app, so nothing breaks.
do $$ begin create extension if not exists vector; exception when others then raise notice 'pgvector not installed: Ask Numera compares embeddings in the app'; end $$;

-- What was read into the index. company_id null = Numera's own help (feature guides and screens), shared by all companies.
create table if not exists rag_source (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid references company(id) on delete cascade,
  kind        text not null check (kind in ('help','screen','document','kb','note')),
  ref_id      text not null,                -- spec id, screen code, doc_item id, hd_kb_article id, ask_note id
  title       text not null,
  link        text,                         -- #/screen/tab to open it
  sha256      text not null,                -- of the text read; unchanged text is not read again
  status      text not null default 'ok' check (status in ('ok','no_text','error')),
  note        text,                         -- why there is no text (scanned PDF, photo...)
  chunks      int not null default 0,
  indexed_at  timestamptz not null default now()
);
create unique index if not exists rag_source_ref on rag_source (coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid), kind, ref_id);

create table if not exists rag_chunk (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references rag_source(id) on delete cascade,
  company_id  uuid references company(id) on delete cascade,
  n           int not null,
  heading     text,
  body        text not null,
  tsv         tsvector generated always as (setweight(to_tsvector('english', coalesce(heading, '')), 'A') || setweight(to_tsvector('english', body), 'B')) stored,
  simple_tsv  tsvector generated always as (to_tsvector('simple', coalesce(heading, '') || ' ' || body)) stored,
  embedded    text[] not null default '{}'   -- embedding models this chunk has a vector for (rag_vec)
);
create index if not exists rag_chunk_source on rag_chunk (source_id, n);
create index if not exists rag_chunk_tsv on rag_chunk using gin (tsv);
create index if not exists rag_chunk_simple on rag_chunk using gin (simple_tsv);
create index if not exists rag_chunk_company on rag_chunk (company_id);

-- One vector per chunk and embedding model ("kind:model"); help chunks can carry several, one per model in use.
-- Compared with pgvector (embedding::vector <=> query) when installed, else in the app.
create table if not exists rag_vec (
  chunk_id    uuid not null references rag_chunk(id) on delete cascade,
  model       text not null,
  company_id  uuid references company(id) on delete cascade,
  embedding   real[] not null,
  primary key (chunk_id, model)
);
create index if not exists rag_vec_model on rag_vec (model, company_id);

-- AIK1 AI services: the AI APIs a company can use, set up on a screen (Manas, 16 Dec 2026: "configure a ai api screen
-- we will use as per the need"). Keys are sealed (AES-256-GCM, key from the server secret) and never sent back to a screen.
-- kind: anthropic = Claude; openai = any OpenAI-compatible API (Ollama and LM Studio on own server, Groq, Gemini,
-- OpenRouter, OpenAI...); voyage = Voyage AI embeddings. Nothing here = the server's .env (ANTHROPIC_API_KEY, LOCAL_AI_URL...).
create table if not exists ai_provider (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  name         text not null,
  kind         text not null check (kind in ('anthropic','openai','voyage')),
  base_url     text,
  key_sealed   bytea,
  key_hint     text,                         -- last 4 characters, to recognise the key
  chat_model   text,
  embed_model  text,
  free         boolean not null default false,   -- shown as "free" so the cheaper choice is obvious
  active       boolean not null default true,
  tested_at    timestamptz,
  test_ok      boolean,
  test_note    text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists ai_provider_name on ai_provider (company_id, lower(name));

-- Which service does which job. No row = automatic (free local first, then paid, else search only).
create table if not exists ai_assignment (
  company_id   uuid not null references company(id) on delete cascade,
  purpose      text not null check (purpose in ('answers','embeddings','helpers')),
  provider_id  uuid references ai_provider(id) on delete cascade,
  mode         text not null default 'auto' check (mode in ('auto','provider','off')),
  updated_by   uuid references app_user(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (company_id, purpose)
);

-- ASK-04 "Teach Numera": short notes the owner writes (credit terms, SOPs, who approves what) that answers may use.
create table if not exists ask_note (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  title       text not null,
  body        text not null,
  audience    text not null default 'all' check (audience in ('all','managers')),   -- managers = owner and accountant
  active      boolean not null default true,
  created_by  uuid references app_user(id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- ASK-01 conversations: each question and answer, what it rests on, which model answered and its cost.
create table if not exists ask_chat (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  user_id     uuid references app_user(id) on delete cascade,
  title       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ask_chat_user on ask_chat (company_id, user_id, updated_at desc);

create table if not exists ask_message (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references ask_chat(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade,
  question    text not null,
  answer      text not null,
  mode        text not null,                -- claude | local | search (no model: passages only)
  model       text,
  sources     jsonb not null default '[]',  -- passages used: kind, title, link, heading, snippet
  entries     jsonb not null default '[]',  -- vouchers the figures come from
  actions     jsonb not null default '[]',  -- screens offered to open; Ask Numera never changes the books itself
  tools       jsonb not null default '[]',
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  ms          int not null default 0,
  feedback    smallint check (feedback in (-1, 1)),
  at          timestamptz not null default now()
);
create index if not exists ask_message_chat on ask_message (chat_id, at);
create index if not exists ask_message_company on ask_message (company_id, at desc);

insert into setting_default (key, value, section, label, help, options) values
('ask.on', 'true', 'AI', 'Ask Numera on', 'The assistant on every screen (Alt Q). With no model set up it still finds the right passages, screens and documents at no cost', null),
('ask.documents', 'true', 'AI', 'Read the Document Vault for Ask Numera', 'PDF, Word and Excel files in the vault are read into the search index (text only, kept in this database)', null)
on conflict (key) do nothing;
update setting_default set editable = true where key in ('ask.on', 'ask.documents');

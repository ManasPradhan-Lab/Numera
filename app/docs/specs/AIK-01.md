# AIK-01 AI Services: connect AI APIs and choose one per job (Settings › Setup: AIK1 AI Services)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
The owner adds AI services: Claude (Anthropic), any OpenAI-compatible API (Ollama or LM Studio on own server, Google Gemini, Groq, OpenRouter, OpenAI) or Voyage AI, from ready presets with every field editable: name, address, key, model for answers, model for embeddings, free or paid. A Test button makes a one-word call and a one-word embedding and shows the result. For each job the owner picks Automatic, a service, or Off: Ask Numera answers, search by meaning, and the AI helpers (bill scanning, invoice by voice, paper books, notice assistant; Claude only, as they read photos and PDFs). Automatic uses a free service first, then a paid one; with none, answers are search only and search is by words, at no cost. Services set in the server's .env (ANTHROPIC_API_KEY, LOCAL_AI_URL with LOCAL_AI_MODEL and LOCAL_EMBED_MODEL, VOYAGE_API_KEY) are used when nothing on the screen fits.

Google Gemini on a free AI Studio key covers both written answers and search by meaning: the preset uses gemini-3.5-flash-lite for answers (about 500 questions a day free as of Dec 2026; gemini-3.8-flash answers better but allows about 20 a day) and gemini-embedding-001 for embeddings. AI Studio keys now start "AQ." (older ones "AIza"); Google's OpenAI-compatible address refuses the new ones, so any service at generativelanguage.googleapis.com is called on Gemini's own API (generateContent with function calling, batchEmbedContents) with the key in the x-goog-api-key header, which takes both kinds. Services saved earlier with the OpenAI-compatible address keep working.

Services are added and edited in a dialog (AIK1-3): pick the service from a drop-down (Claude, Claude Haiku, Ollama, Google Gemini, Groq, OpenRouter, OpenAI (GPT), Voyage, or Other OpenAI-compatible), paste the key, Save and Test. Each service row has Edit and Test. When a free tier says "too many requests", indexing waits and carries on (up to four waits), and a question falls back to search only with a plain-words note. The preset's note warns that on free tiers Google may use what is sent to improve its products, so billing should be on before real books are used.

## Rules
- Keys are stored encrypted (AES-256-GCM, key from the server secret), shown only as the last 4 characters, and never sent back to a screen. If the server secret changes, the key must be entered again.
- Only the owner changes services; owner and accountants can see them and run Test.

## Where it is
- Tables: ai_provider, ai_assignment (migration 1700). API: GET /api/ai-services, POST /api/ai-services, PUT /api/ai-services/:id, DELETE /api/ai-services/:id, POST /api/ai-services/:id/test, PUT /api/ai-services/jobs/:purpose.
- Code: server/src/routes/aiservices.ts, server/src/lib/aiservices.ts; web/src/screens/asknumera.tsx (AiServices). Tests: aik01.services, aik01.keys.

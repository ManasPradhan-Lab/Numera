# AIK-01 AI Services: connect AI APIs and choose one per job (Settings › Setup: AIK1 AI Services)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
The owner adds AI services: Claude (Anthropic), any OpenAI-compatible API (Ollama or LM Studio on own server, Google Gemini, Groq, OpenRouter, OpenAI) or Voyage AI, from ready presets with every field editable: name, address, key, model for answers, model for embeddings, free or paid. A Test button makes a one-word call and a one-word embedding and shows the result. For each job the owner picks Automatic, a service, or Off: Ask Numera answers, search by meaning, and the AI helpers (bill scanning, invoice by voice, paper books, notice assistant; Claude only, as they read photos and PDFs). Automatic uses a free service first, then a paid one; with none, answers are search only and search is by words, at no cost. Services set in the server's .env (ANTHROPIC_API_KEY, LOCAL_AI_URL with LOCAL_AI_MODEL and LOCAL_EMBED_MODEL, VOYAGE_API_KEY) are used when nothing on the screen fits.

## Rules
- Keys are stored encrypted (AES-256-GCM, key from the server secret), shown only as the last 4 characters, and never sent back to a screen. If the server secret changes, the key must be entered again.
- Only the owner changes services; owner and accountants can see them and run Test.

## Where it is
- Tables: ai_provider, ai_assignment (migration 1700). API: GET /api/ai-services, POST /api/ai-services, PUT /api/ai-services/:id, DELETE /api/ai-services/:id, POST /api/ai-services/:id/test, PUT /api/ai-services/jobs/:purpose.
- Code: server/src/routes/aiservices.ts, server/src/lib/aiservices.ts; web/src/screens/asknumera.tsx (AiServices). Tests: aik01.services, aik01.keys.

# ASK-03 Search by meaning (embeddings, pgvector) (Ask Numera › Assistant: ANK1 Knowledge and Sources)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
When an embedding service is chosen in AIK1 (free: Ollama nomic-embed-text, or Gemini free tier; paid: OpenAI, Voyage), every passage gets a vector and questions are also matched by meaning ("premises" finds the godown lease). Results from words and from meaning are merged by rank (reciprocal rank fusion). Vectors are made in the background after the index changes; ANK1 shows how many are done. Several embedding models can sit side by side (one vector per passage per model), so switching services does not lose the old ones.

## Rules
- Vectors are compared by pgvector when the database has it (Docker image pgvector/pgvector:pg17, or brew install pgvector on the Mac); without it the same comparison runs in the app. Nothing breaks either way.
- If the embedding service is down, search falls back to words alone.

## Where it is
- Table: rag_vec (chunk, model, real[] vector). Migration 1700 tries create extension vector and carries on without it.
- Code: server/src/lib/rag.ts (embedMissing, search), server/src/lib/aiservices.ts (embed). Tests: ask05.model (with and without pgvector).

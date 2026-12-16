# ASK-01 Ask Numera on every screen (Ask Numera › Assistant: ANA1 Ask Numera)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
An assistant that opens on any screen with Alt Q (or the spark button in the top bar) and as a full page (ANA1) with past conversations. Ask in plain words, typed or spoken, in English, Hindi, Hinglish or another Indian language. Each answer shows where it comes from: numbered sources (Numera help, a Document Vault file, a help article, a company note), the voucher numbers behind figures, and buttons to open the right screen. It knows which screen it was opened on. Follow-up questions keep the conversation. Each answer can be marked helpful or not.

## Rules
- Ask Numera only reads. It never saves, posts, files or sends anything: it offers screens to open and the user does the work there (plan guardrail: AI prepares, a person approves).
- Works at no cost with no AI service: it then shows the best passages and screens it found ("Search only"). With a service chosen in AIK1 it writes the answer.
- Conversations are the user's own: other users cannot open them. Ask Numera can be switched off per company (setting ask.on).

## Where it is
- Tables: ask_chat, ask_message (migration 1700_ask_numera.sql).
- API: POST /api/ask, GET /api/ask/status, GET /api/ask/chats, GET /api/ask/chats/:id, DELETE /api/ask/chats/:id, POST /api/ask/messages/:id/feedback.
- Screen: web/src/screens/asknumera.tsx (AskPanel in the shell, ANA1). Server: server/src/ask/index.ts. Tests: tests/asknumera.test.ts (ask01).

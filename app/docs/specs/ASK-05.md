# ASK-05 The agent: answers with tools, any AI model (Ask Numera › Assistant: ANA1 Ask Numera)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
With an answer service chosen in AIK1, Ask Numera works as an agent. The passages found for the question are given up front, and it can use tools: search_knowledge (more passages, help or company only), open_screen (offer a screen button), whats_due (alerts: dues, compliance dates, stock to reorder, expiring licences), and the read-only books tools of Ask Your Books (profit and loss, outstanding, stock, ledger statement, find entries, sales by party, item or month, cash and bank). Figures come only from the books tools; how-to and policy answers cite passages as [1], [2]. It replies in the language and script of the question.

## Rules
- Works with Claude (paid, counted in the monthly AI limit of AI Helpers) or any OpenAI-compatible model: Ollama on own server (free), Gemini, Groq or OpenRouter free tiers, OpenAI. A model that cannot use tools still answers from the passages, with a note.
- Books tools go through the normal report routes with the user's own sign-in, so roles and permission profiles apply.

## Where it is
- Code: server/src/ask/index.ts, server/src/routes/ai.ts (booksTools), server/src/lib/aiservices.ts (openaiAsk), server/src/lib/ai.ts (aiAsk). Tests: ask05.model, ask05.claude.

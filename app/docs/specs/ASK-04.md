# ASK-04 Teach Numera (Ask Numera › Assistant: ANN1 Teach Numera)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
The owner or an accountant writes short notes for Ask Numera: credit terms, discount rules, who approves what, how a job is done here. Answers use and name them. A note is for everyone or for managers only (owner and accountants). Notes can be stopped and used again.

## Where it is
- Table: ask_note. API: GET /api/ask/notes, POST /api/ask/notes, PUT /api/ask/notes/:id. Tests: ask04.notes.

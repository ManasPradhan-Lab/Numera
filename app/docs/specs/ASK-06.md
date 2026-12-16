# ASK-06 Who sees what in Ask Numera (Ask Numera › Assistant)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
Every passage is checked for the person asking before it is used: screens and help of modules switched off for the company are left out; a Document Vault file is used only if that person can open it in the vault (confidential files stay with owner, accountants and their uploader; permission profiles apply); help articles only if the person can open the Helpdesk knowledge base; managers-only notes only for the owner and accountants. The Document Vault can be kept out of Ask Numera entirely (setting ask.documents).

## Where it is
- Code: server/src/ask/index.ts (visible). Tests: ask04.notes.

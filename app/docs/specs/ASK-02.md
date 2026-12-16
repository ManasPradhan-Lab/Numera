# ASK-02 Search index over help, screens and company knowledge (Ask Numera › Assistant: ANK1 Knowledge and Sources)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("make an agent like Ask Numera and make RAG as well"; "configure a ai api screen we will use as per the need"). For review: mark anything that is wrong or missing._

## What it does
Retrieval for Ask Numera (RAG). Read into the index: every Numera feature guide and every screen in the menus (shared by all companies, read again only when changed), and per company the Document Vault (text of PDF, Word and Excel files; scanned PDFs and photos are listed as "no text"), published helpdesk articles and Teach Numera notes. Text is cut into passages under their headings. Search by words uses PostgreSQL full-text search (English and plain word forms, prefix matches), free and always on; the company's own passages and Numera help are ranked apart and merged, so the company's best passage is never crowded out. ANK1 shows what was read, passages per source, files with no text, and a test search; the owner or an accountant can refresh the index or read everything again.

## Where it is
- Tables: rag_source, rag_chunk (generated tsvector columns, GIN indexes).
- API: GET /api/ask/search, GET /api/ask/sources, POST /api/ask/reindex.
- Code: server/src/lib/rag.ts (chunk, syncHelp, syncCompany, fileText, search). PDF text via unpdf. Tests: ask02, ask01.

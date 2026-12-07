# DOC-01 Document vault with expiry (screen DOC1 Document Vault, Finance > Documents)
_Written from the rules as built and tested, 7 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- Store contracts, agreements, licences, certificates, registrations, insurance policies, company policies and statutory records, numbered DOC/0001.
- Each has title, category, party or issuer, reference no., issue and expiry dates, days before expiry to remind (default 30), renewal owner, tags, note, and a confidential flag.
- Files: PDF, JPG, PNG, WEBP, Word (.docx) or Excel (.xlsx), up to 10 MB, type checked from the file's own bytes. Every version is kept with who uploaded it, when, and its SHA-256 fingerprint. Uploading the same file again is refused.
- New version (renewal) can bring new issue and expiry dates. Any approval still running on the old file is stopped.
- State: Expired, Renew Soon (inside the reminder window), Valid, No expiry, Archived. Search by title, party, reference or tag; filter by category and state; export.
- Alerts show documents expired and to renew soon.
- Archive with a reason (not while an approval is running); restore.
- Confidential documents are seen only by owners, accountants and the person who added them. Viewers, employees, guards and CA reviewers cannot add or change documents.

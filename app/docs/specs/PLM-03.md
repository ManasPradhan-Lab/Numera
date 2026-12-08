# PLM-03 Drawings and documents (PLM › Documents: PLF1 Drawings and Documents)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Numbered drawings, specifications, CAD models, datasheets, test reports and work instructions on a part, with a revision letter; every uploaded file kept as a version (up to 10 MB) and downloadable; check-out and check-in so two people do not work on the same file; release freezes a revision; a released document of a released part is revised or retired only by a change order.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_doc, plm_doc_file (migration 1100_plm.sql).
- API: GET /api/plm/docs, POST /api/plm/docs, POST /api/plm/docs/:id/checkout, POST /api/plm/docs/:id/files, POST /api/plm/docs/:id/release, POST /api/plm/docs/:id/revise.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm06).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

## Not covered yet
- No CAD plug-ins (SolidWorks, Inventor, NX) and no 3D viewer in the browser: files are uploaded and downloaded.

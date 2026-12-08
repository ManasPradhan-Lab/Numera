# PLM-07 Change stages and approvers (PLM › Setup: PLS1 Change Stages and Approvers)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Stages for each kind of change order (draft first), each with no approval, any one approver or every approver, and named approvers (none named = anyone who may edit); approve or reject with comments, reject sends the order back to draft; waiting-for-me list; a stage cannot be removed while an order sits on it.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_stage, plm_eco_event (migration 1100_plm.sql).
- API: GET /api/plm/stages, PUT /api/plm/stages/:kind, POST /api/plm/ecos/:id/approve, POST /api/plm/ecos/:id/reject, POST /api/plm/ecos/:id/move.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm05, plm04).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

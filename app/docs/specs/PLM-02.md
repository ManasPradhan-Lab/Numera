# PLM-02 BOM revisions, compare and where-used (PLM › Products: PLB1 BOM Revisions, PLW1 Where Used)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Engineering BOM per part kept as revisions (draft, in review, released, superseded; one released at a time); lines with quantity, wastage and position; loop and obsolete-part checks; first release direct, later revisions only by change order; release makes the default manufacturing BOM when the part has a stock item; compare two revisions with cost; indented multi-level view; where-used up to the top products.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_bom, plm_bom_line (migration 1100_plm.sql).
- API: GET /api/plm/boms, POST /api/plm/boms, PUT /api/plm/boms/:id, POST /api/plm/boms/:id/release, GET /api/plm/boms/compare, GET /api/plm/boms/:id/tree, GET /api/plm/where-used/:id.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm03).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

## Not covered yet
- Variants and configurable products (150% BOM) are not planned yet.
- Routings and operations stay in Manufacturing.

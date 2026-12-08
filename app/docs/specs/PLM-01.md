# PLM-01 Parts and products (PLM › Products: PLP1 Parts and Products)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo PLM, Arena (PTC), Siemens Teamcenter X, Autodesk Fusion Manage, Propel, SAP Business One, Zoho Inventory and Tally Prime (see "Numera PLM benchmark.xlsx"). For review: mark anything that is wrong or missing._

## What it does
Engineering part master: part number (own or PRT series), name, category, unit, make or buy, lifecycle (concept, design, prototype, released, obsolete) with revision letter, link to the stock item, owner, lead time, unit cost for parts not in stock, approved makers with maker part numbers, supplier and preferred maker, compliance tags (RoHS, REACH, BIS...); moves before release without a change order; take parts and BOMs from existing manufacturing BOMs.

## Rules
- Only owner, accountant and store roles change engineering data; everyone can view. Anyone can raise a change request.
- A released part changes only through a change order; an obsolete part cannot go into a BOM.
- Revision letters skip I, O, Q, S, X and Z (as on drawings): A, B ... Y, AA. Numbered prototype revisions (01, 02) are allowed.

## Where it is
- Tables: plm_part, plm_part_mfr, plm_part_rev (migration 1100_plm.sql).
- API: GET /api/plm/parts, POST /api/plm/parts, PUT /api/plm/parts/:id, POST /api/plm/parts/:id/lifecycle, POST /api/plm/parts/from-boms.
- Screen: web/src/screens/plm.tsx. Tests: tests/plm.test.ts (plm02, plm01).

## Built to be sold on its own
All PLM code is in server/src/plm/ with its own plm_* tables (module key "plm"). It works with no Manufacturing, Inventory or Costing; when those are on, releases reach the manufacturing BOM, production orders and standard cost.

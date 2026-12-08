# Product lifecycle management (PLM-01..08)

Top menu **PLM** (module key `plm`, app link `/app/plm/`). Sold alone, in bundles or in the full ERP.

| Code | Screen | What |
|---|---|---|
| PLD1 | PLM Dashboard | Parts by lifecycle, change orders by stage, waiting for me, past due, to apply, releases this month |
| PLP1 | Parts and Products | Part master, lifecycle, makers, tags, stock item link, full history; "Take from Manufacturing BOMs" |
| PLB1 | BOM Revisions | Draft, release (first time), compare, every level |
| PLW1 | Where Used | Assemblies a part goes into, level by level |
| PLF1 | Drawings and Documents | Numbered documents, file versions, check-out / check-in, release, revise |
| PLR1 | Change Requests | Raise, accept, reject, turn into a change order |
| PLE1 | Change Orders | BOM / document / lifecycle / obsolete; stages, approvals, redline BOM, apply |
| PLI1 | Change Impact | Cost now and after, per year, removed parts' stock and purchase orders, production orders |
| PLS1 | Change Stages and Approvers | Stages per kind of change, rule (none / any / all), named approvers |

## Flow
1. Parts start in concept, design or prototype. Their first BOM is released directly (PLB1).
2. A **lifecycle** change order releases the part. From then on its BOM and documents change only through change orders.
3. A **BOM** change order copies the released revision to the next letter; edit it inside the order (PLE1), check PLI1, send for review.
4. Each stage passes on its rule; a rejection sends the order back to Draft. After the last stage it is Approved.
5. **Apply** (on or after the effective date): the new revision is released and the old one superseded; when Manufacturing is on
   and every part has a stock item it becomes the default manufacturing BOM; open production orders not yet started move to it
   (if ticked); the standard cost is updated through the Costing API (if Costing is on).

## Code
- `db/migrations/1100_plm.sql` (range 1100-1149), `server/src/plm/` (core.ts rules, common.ts, release.ts, parts, boms, docs, changes, dashboard).
- Reads other modules only when they are on: `moduleOn(db, c, 'manufacturing' | 'purchase' | 'costing')`; standard cost through `app.inject`.
- Alerts: `/api/plm/alerts` is read by `/api/alerts` (skipped when PLM is off).
- Tests: `tests/plm.test.ts` (plm01..08).

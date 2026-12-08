# Government tenders (GeM, CPPP, state portals): GEM-01..10

Top menu **Tenders** (module key `tenders`, app link `/app/tenders/`, demo sign-in `tenders@numera.ai`). Sold alone, in a bundle
(Trading, Services presets) or inside the full ERP. Benchmark: project files `numera/tenders/Numera government tenders benchmark.xlsx`.

| Code | Screen | What |
|---|---|---|
| GTD1 | Tenders Dashboard | bids due, EMD blocked, CRAC and payments overdue, new matches, documents to renew |
| GTR1 | Tender Reports | win rate by buyer, category, value band, portal; loss reasons; months |
| GTF1 | Tender Finder | type or paste tenders from GeM/CPPP/state portals; watch-lists and match score |
| GTB1 | Bids | stages, dates, corrigenda, tasks, go/no-go, checklist and eligibility, price build-up, results, reverse auction |
| GTK1 | Results and Competitors | competitor register from bid results |
| GTE1 | EMD and Bid Security | EMD paid / exempt / declaration, refund, forfeit, adjust; BG in Treasury |
| GTP1 | Performance Security | PBG / ePBG / security deposit per order; release, invoke |
| GTO1 | GeM Orders and Contracts | orders, consignees, items, sales order in one step, consignee invoices |
| GTC1 | CRAC and Payments | delivery, CRAC, payment due, deductions, receipt in the books, MSMED interest |
| GTL1 | Bid Document Library | certificates with expiry, attached to bid checklists |
| GTS1 | Tender Profile and Settings | Udyam MSE, startup, Make in India class, turnover; CRAC/payment days, LD, bank rate |

## Code
- `db/migrations/1250_tenders.sql` (range 1250-1299; next free 1251). Tables `gt_*`.
- `server/src/tenders/`: `core.ts` (rules, no database), `common.ts`, `setup.ts`, `bids.ts`, `security.ts`, `orders.ts`, `dashboard.ts`, `index.ts`.
- `web/src/screens/tenders.tsx`, tests `tests/tenders.test.ts` (gem01..gem10), specs `docs/specs/GEM-01..10.md`.

## Links to other modules (each only when switched on)
- **Sales**: `POST /api/orders` makes the sales order; consignee invoices are picked from the buyer's sales invoices.
- **Books**: EMD payment / refund / forfeit vouchers; receipt with GST TDS, TDS, LD and other deductions (ledgers made on first use:
  EMD and Security Deposits, EMD and Security Forfeited, GST TDS Receivable (s.51), TDS Receivable, Liquidated Damages, Deductions by Government Buyers).
- **Treasury**: bank guarantees (EMD by BG, PBG, ePBG) are made and closed through `/api/treasury/instruments`.
- **Alerts**: `/api/tenders/alerts` feeds the common Alerts list.

## Rules worth knowing
- EMD exemption: Udyam micro/small or DPIIT startup, only where the tender allows (GFR 2017 rule 170). Submitting needs the EMD recorded.
- MSE purchase preference L1 + 15% (PPP-MSE Order 2012), Make in India Class-I L1 + 20% (PPP-MII Order 2017): shown, not enforced.
- CRAC due 10 days after delivery, payment 10 days after CRAC (GeM terms); both are settings. LD 0.5% a week up to 10% (settings, per order too).
- No live feed from GeM/CPPP (no open API; licensed feeds cost money).

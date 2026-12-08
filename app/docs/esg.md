# ESG and BRSR (ESG-01..10)

Menu **ESG** (module key `esg`, app link `/app/esg/`, demo sign-in esg@numera.ai). Sold alone, in a bundle or in the full ERP.

| Code | Screen | What |
|---|---|---|
| ESD1 | ESG Dashboard | Tiles, months with no data, BRSR progress, scorecard and quickest gains |
| EAC1 | Energy and Emissions | Scope 1 and 2 (and Scope 3 activity) entries; pull from purchase bills and fleet fuel; import; approve |
| EGH1 | GHG Inventory | By scope, source, site, month; intensities; year on year |
| ES31 | Scope 3 from Spend | Mapped ledgers × factor per rupee; commuting estimate |
| EWT1 / EWS1 | Water / Waste | BRSR categories, consumption, recovered and disposed |
| ESO1 | Workforce and Safety | From HRMS and payroll; safety incident register, LTIFR |
| EGV1 | Governance Register | NGRBC policies; complaints, fines, cases, breaches, green credits; book figures |
| EVC1 | Value Chain Partners | 2%+ / 75% partners from the books; supplier questionnaire and score |
| EBR1 / EBC1 | BRSR Report / BRSR Core | SEBI format, data-filled plus typed answers; nine Core attributes with sources |
| ESC1 | MSME ESG Scorecard | 24 questions, E 40 / S 30 / G 30, grade and gaps |
| ETG1 | Targets | Cut or reach targets against a base year |
| ESS1 / EFL1 | Settings and Sites / Factors and Maps | PPP rate, output, hours, Section A facts; factors; item and ledger maps; year lock |

## Code
- `db/migrations/1050_esg.sql` (esg_* tables; migrations 1050-1099 are this module's).
- `server/src/esg/`: `core.ts` (rules, Indian default factors, scorecard), `common.ts` (first-use setup, lock check), `setup.ts`, `data.ts`, `metrics.ts` (all figures for a year), `brsr.ts` (question list, data answers, Core), `report.ts`, `index.ts`.
- `web/src/screens/esg.tsx`; tests `tests/esg.test.ts` (esg01..esg10).

## Rules worth knowing
- Years are Indian financial years ('2026-27'); entries are monthly ('2026-04').
- Emissions are fixed at save time with the factor then in force; changing a factor recalculates only when asked, and never in a locked year.
- ESG only reads other modules (HR, payroll, fleet fuel, Helpdesk, books); it writes nothing outside esg_* tables, so switching any of them off leaves ESG working with typed data.
- Default factors: CEA grid 0.727 kg/kWh (v20, 2023-24), IPCC 2006 fuels, AR5 refrigerants. Spend factors per rupee are rough; the screens say so.

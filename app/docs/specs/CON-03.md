# CON-03 Module activation per company (CNS4 Module Activation; Shell; phone app)
_Written from the rules as built and tested, 8 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- Modules are defined in shared/modules.ts: 35 switchable modules plus Accounting Core (vouchers, masters, period, books and financial reports, outstanding, settings), which is always on.
- A company with no switches gets the modules of its plan; a company with no plan has everything on (companies made before the Console keep everything).
- Grid: one row per company, one column per module grouped by area; tick to switch on, untick to switch off; click a column title to tick or untick it for every row shown; Apply… per row: back to the plan, a ready set, or Accounting Core only. Arrows move, Space ticks, Ctrl S saves, Esc discards. Changes are outlined until saved; a dashed outline is a change made by a needed module.
- Needs: switching a module on switches on what it needs (Payroll needs HRMS; POS needs Sales and Inventory ...); switching one off switches off what needs it.
- Switched off: its menu groups, Ctrl K hits, recent and favourite entries and phone-app tabs disappear; opening its screen shows "not switched on"; its own API paths answer 403 naming the module. No data is deleted; switching back on shows it again.
- Tested: with every module off, every other GET API answers exactly as with everything on; with each module off alone, dashboard, alerts, search and phone home still work.

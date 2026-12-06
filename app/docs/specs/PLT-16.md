# PLT-16 Saved report views and filters

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Every report with a period bar (Day Book, Trial Balance, Ledger Account, P&L, Balance Sheet, Cash Flow, Exceptions, ITC, TDS register, GST checks, e-invoice and e-way bill lists) now has a **View** list next to the dates.
- Quick periods are always offered: Today, This month, Last month, This quarter, Last quarter, This financial year, Last financial year. Quarters and years follow the Indian financial year (April to March).
- **Save this view…** keeps the period and the report's own filters under a name. A view can keep the period as a moving one ("Last month" always means the month before today) or as the exact dates shown.
- A view is the user's own unless it is shared. Owners, admins and accountants can share a view with everyone in the company; others can only keep their own. Only the person who saved a view can remove it.
- Two views of the same report cannot have the same name for one user. Saving and removing views is written to the audit log.
- Views are kept per company: a view saved in one company is not seen in another.

## Points for the CA panel
- Which standard views should every new company get (for example "Last quarter" on GST reports, "This FY" on the Trial Balance)?
- Should a shared view be lockable so others cannot change its period when they open it?

## Not yet
- Choosing and ordering columns per view.
- Setting a view as the default when a report opens.
- Sending a saved view on a schedule by email.

# TSH-03 Utilisation (Helpdesk › Timesheets: TSU1 Utilisation)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Date range: the last 4 weeks to today by default, a year at most.
- Per person who logged time: available hours (expected hours a week × days ÷ 7), logged hours split into projects, tickets and activities, billable and non-billable hours, logged % and utilisation % (billable ÷ available). Utilisation is shown green from 70% and amber from 40%.
- Where the time went: hours and billable hours by project, by helpdesk customer and by activity, with the number of people.
- The cost of time (hours × each person's cost rate from Projects) is shown only to the owner and accountant.
- Only the owner, accountant and timesheet approver see this screen. Export CSV.

Tests: `tests/timesheets.test.ts` (tsh03.utilisation).

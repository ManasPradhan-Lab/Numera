# TSH-02 Submit and approve timesheet weeks (Helpdesk › Timesheets: TSA1 Timesheet Approvals)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- A person submits a week from its Friday on, if it has time. With approvals switched off, it is approved at once.
- A submitted or approved week is locked everywhere: the weekly grid, time on tickets, and project timesheets all refuse changes for that person and week.
- The owner, the accountant and the named approver see every week. They approve a submitted week, or send it back with a note saying what to correct; an approved week can be reopened the same way. Nobody but the owner approves their own week.
- A week sent back opens again for changes, and the person submits it again.
- "Last Week Not Done" lists people who logged time in the last 8 weeks and either have not submitted last week or logged fewer than the expected hours.
- Settings (owner or accountant): activities, expected hours a week (default 45), whether weeks need approval, and the approver.

Tests: `tests/timesheets.test.ts` (tsh02.flow).

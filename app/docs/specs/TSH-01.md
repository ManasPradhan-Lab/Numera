# TSH-01 Weekly timesheet and timers (Helpdesk › Timesheets: TSG1 My Week)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- One grid per person per week (Monday to Sunday). Each line is a project (with or without a task), a helpdesk ticket, or an activity such as a meeting, training or leave. The company sets its activities in TSA1.
- Projects are offered only when the Projects module is on, and tickets only when Helpdesk is on. Closed projects and merged tickets cannot take time.
- Cells take 0 to 24 hours in steps of 0.05 (3 minutes). A day cannot pass 24 hours, and future days cannot be filled.
- Arrow keys and Enter move between cells; Ctrl+S saves.
- Saving replaces that person's entries for a changed line and day with one entry, keeping the notes. Billed cells are locked. A line left out of the grid is cleared.
- Activities are never billable. Project and ticket time is billable unless marked otherwise.
- All time goes into the same timesheet as project billing and ticket billing (HDK-07), so it shows on the project and the ticket too.
- Timer: one running timer per person, on any line, with a note. Stop logs the time on the day it started, rounded to 3 minutes (at least 3 minutes, at most 24 hours). Starting a new timer stops and logs the old one; Discard drops it.
- The owner, accountant and the named approver can open anyone's week to read it.

Tests: `tests/timesheets.test.ts` (tsh01.calc, tsh01.flow).

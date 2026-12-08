# CON-07 Account gate on every request (every /api call)
_Written from the rules as built and tested, 8 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- Runs after sign-in on every request: on hold, closed or ended demo: 401 with the reason, also at sign-in; ended trial: changes answer 402; switched-off module: its own API paths answer 403 with module_off.
- /api/auth/me adds modules_off, groups_off, account (kind, plan, end date, days left, read-only reason) and console_role.
- Scheduler jobs and no-login pages use moduleOn(db, company, key) themselves (docs/modules.md).

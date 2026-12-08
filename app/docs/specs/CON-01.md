# CON-01 Console for Numera staff (Console (#/console): CNS1 Overview)
_Written from the rules as built and tested, 8 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- A separate portal above every customer account, opened at #/console or the Console button at the top right of the app. Only sign-ins marked as Numera staff can open it (app_user.console_role).
- Admin can change everything; Support can look at every screen but every change is refused.
- Staff are set by `npm run db:migrate`: demo@numera.local, OWNER_EMAIL, and CONSOLE_ADMINS (comma-separated emails).
- Overview: customers, trials, demos, on hold, companies, users, online in the last 30 minutes; what ends in the next 7 days; how many companies have each module on; the last 12 changes.

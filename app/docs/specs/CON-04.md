# CON-04 Plans and subscriptions (CNS5 Plans and Subscriptions)
_Written from the rules as built and tested, 8 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- Plans: code, name, description, modules (or every module, including ones added later), most companies, most users, trial days, offered or not. No prices yet (Manas, 8 Dec 2026).
- Ready plans: Accounting (1 company, 3 users), Accounting and HRMS (2, 10), Trading and Distribution (3, 25), Manufacturing (5, 100), Enterprise (every module, no limits).
- Subscription: plan, kind (paid, trial, demo, free), start, end (blank = no end), own limits (blank = the plan's), notes. Starting a new one closes the current one. A new plan clears the grid's switches unless asked to keep them.
- Limits: adding a company (New Company, restore, split) or a user beyond the limit is refused with "Your plan allows N ...".

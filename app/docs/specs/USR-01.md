# USR-01 Users and login settings (Settings › Users and Access: USR1 Users)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- One list of everyone who can open the company: name, e-mail, designation and department, access (system role or permission profile), status, limits, last sign-in, open sign-ins.
- New user: e-mail, name and first password (must change it at first sign-in by default). An e-mail that already has a Numera login gets an invitation instead (same rule as US02, so the screen cannot be used to find out who has a login).
- Work details: designation, department, employee code, kind of login (staff, temporary, service), menu language, start screen (opened once per sign-in).
- Sign-in limits (checked at sign-in, India time): login valid from / to, hours (both or neither; overnight ranges allowed), days of the week, allowed addresses (exact IPs or prefixes ending in a dot). Refusals are logged as "not_allowed".
- Access in this company: role or profile; access ends after a date (every request refused after it); back-dated entry limit in days (any change carrying a date older than today minus the limit is refused).
- Reset password (ends their other sign-ins; must-change on by default), Sign Out Everywhere, Switch Off / Switch On login, Unlock, Remove from Company.
- Logins of another business account (a CA firm) show only company access; their own owner manages their password and sign-in limits.
- Only the owner changes anything; accountant and CA/auditor may look. Owners cannot get an end date or back-dated limit; the last owner stays; you cannot change your own access or switch yourself off.

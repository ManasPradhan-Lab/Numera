# PLT-13 CA multi-client access

## What it does
- **My Clients (CA01, Settings > Practice)**: every company this login can open, across business accounts. For each one it shows the GSTIN,
  your role, the year, the next return due (from that company's Compliance Calendar), the count of overdue returns, entries held for approval,
  the last entry and the lock date. Totals at the top show how many clients have returns overdue, due this week or held entries. Press Open
  (or Enter on the row) to switch to that company.
- **Company Users (US02, Settings > Setup)**: the owner gives people access to this company:
  - a new login (name, e-mail, role and a first password that meets the password policy), or
  - an existing Numera login found by e-mail, such as a CA who already looks after other businesses. That login keeps its own business account
    and sees this company in My Clients.
  The owner can change a role, unlock a locked staff login, or remove access.

## Rules
- Only the owner can give, change or remove access. Owners and accountants can see the list.
- The owner cannot change their own role or remove themselves. The last owner cannot be removed or demoted.
- Removing someone, or changing their role, closes that company on their open sign-ins straight away. They pick it again from the company list
  with the new role.
- A login that belongs to another business account cannot be unlocked here. Its own owner unlocks it.
- These addresses sit under /api/users, which API keys cannot reach.
- Every change is written to the audit log.

## Not yet
- An e-mailed invitation link (needs an e-mail service) and a CA firm's own staff working across clients by assignment.

## Files
server/src/routes/practice.ts, web/src/screens/practice.tsx, tests/practice.test.ts.

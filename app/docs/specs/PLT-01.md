# PLT-01 Roles and permissions

## What it does
**Sign-in**
- Sign-in by e-mail and password. The session cookie keeps only a hash of the token.
- One login can open several companies, with a separate role in each (`user_company`).

**Roles**
Built-in roles: owner, accountant, CA reviewer, viewer, sales, purchase, store, guard and employee. Each role carries permissions by area (view or edit).
- Screens check edit rights before any change.
- Pay and staff records are for the owner, accountant and CA reviewer only.
- The employee and guard roles reach only their own things.

**Managing users**
- The owner manages users in Users and Roles (US01) and Company Users (US02). This covers inviting, changing a role and removing a user.
- A removed user's session for that company ends.
- API keys act as their user with read or write scope.

## Tests
- plat.auth
- plat.roles
- me: (pay privacy)
- approvals (multi-user)

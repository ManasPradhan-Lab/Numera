# USR-02 Permission profiles (USR2)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A profile = name, purpose, the system role it is based on, rights per top menu (Accounting, Finance, Sales, Purchase, Vendors, Inventory, Production, HRMS, Reports, Settings) and optionally per menu group, for six actions: View, Create, Edit, Delete/Cancel, Approve, Export/Print.
- A group's own rights replace its menu's; "As Menu" goes back to the menu's rights.
- A profile can only narrow its base role: boxes beyond the role are greyed and the server drops them on save.
- Enforcement on every API request of a non-owner with an active profile: the API path is mapped to its menu group (shared/access.ts), the method and path to an action (GET view, POST create, PUT edit, DELETE or /cancel delete, /approve approve, export or print paths export). Lists that forms need (ledgers, items, godowns, price lists ...) stay readable. Paths not in the map are left to the system role's own checks.
- Menus, side panel and dropdowns hide groups without View; opening a hidden screen shows "not included in your profile".
- Changing the base role moves the profile's users to that role and ends their open company sign-ins. A profile in use cannot be removed; switching it off makes its users work with the plain role.
- System roles are shown read-only with what they reach, and any can be the start of a new profile.

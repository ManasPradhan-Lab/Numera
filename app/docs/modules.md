# Modules: switching parts of Numera on and off (CON-03)

Every company has each module **on** or **off**, set from the Console (`#/console`, Module Activation grid CNS4).
A customer can buy only Accounting, Accounting + HRMS, a bundle, or everything. "Accounting Core" is always on.

## Where a module is defined

`shared/modules.ts`, `MODULE_DEFS`: one entry per module.

```ts
{ key: 'fleet', name: 'Fleet', area: 'Fleet', about: 'Vehicles, trips, fuel, service, renewals',
  groups: ['Fleet/Vehicles', 'Fleet/Trips and Fuel'],      // menu groups "Top/Group" exactly as in web/src/lib/menu.ts
  api: ['/api/fleet', '/api/fleet-driver'],                // /api path prefixes only this module's screens use
  needs: ['inventory'] }                                    // optional: modules that must be on for this one
```

Adding a module = adding its entry in the same PR that adds its menu groups. `tests/modules-static.test.ts` checks
that every group named exists in `menu.ts`, and that no screen outside the module calls one of its `api` prefixes.
A new module is on for companies with no plan and for plans set to "every module" (Enterprise, `{*}`); for other plans
Manas adds it to the plan in the Console (plans are data, not code).

## What switching off does (nothing breaks)

- **Menus, Ctrl K search, side panel, screen codes**: every menu item in the module's groups is hidden; opening its
  `#/screen/tab` shows "not switched on" instead of the screen (`Shell.tsx`, from `me.groups_off`).
- **API**: the request gate (`server/src/routes/console.ts`) answers **403** `{ error, module_off: key }` for any
  signed-in call to one of the module's `api` prefixes. Screens that stay on never call those prefixes (static test),
  and alerts/dashboard read other modules through `app.inject`, so a 403 there is simply skipped.
- **Phone app** (`#/m`): tabs of a switched-off module are hidden (`moduleOn` in `mobile.tsx`).
- **Data stays.** Switching a module back on shows everything as it was.
- Switching a module off also switches off the modules that `needs` it; switching one on switches on what it needs.

## What a module must do itself

The gate only covers signed-in `/api` calls. Two things it cannot see:

1. **Scheduler jobs** (renewals, reminders, invoice runs): skip companies where the module is off.
   ```ts
   import { moduleOn } from '../lib/console.ts';
   if (!(await moduleOn(db, companyId, 'fleet'))) continue;
   ```
2. **No-login public pages** (`/api/xxx-pub/...`, portals reached by a token): look up the token's company and answer
   403 when `moduleOn(...)` is false.

Reading another module's data (e.g. Fleet reading logistics trips): call `moduleOn(db, companyId, 'logistics')`
and leave that part out when it is off, or read through `app.inject` and treat a 403 as "not there".

## Account state (also from the Console)

`accountState(db, tenantId)` in `server/src/lib/console.ts`: `blocked` (on hold, closed, demo ended: no sign-in),
`read_only` (trial ended: GET works, changes answer **402**), plan limits `max_companies`, `max_users`
(`companyLimitProblem`, `userLimitProblem`). `/api/auth/me` returns `modules_off`, `groups_off`, `account`, `console_role`.

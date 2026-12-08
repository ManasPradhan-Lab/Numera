# One link per app (APP-01) and demo sign-ins (APP-02)

Every app is the same Numera with its own address, name, colour and icon, so each installs separately on a phone or computer.
The list lives in `shared/apps.ts` (`APPS`). Links: `<site>/app/<key>/`, for example `/app/gate/`, `/app/hrms/`, `/app/supplier/`.

- **Phone apps** (`kind: 'phone'`): owner, accountant, salesman, store, employee, gate, driver. They open the phone app (#/m) with only that app's tabs. A sign-in without the app's main tab sees a note on Home.
- **Module apps** (`kind: 'module'`): accounting, finance, sales, purchase, vendors, helpdesk, marketing, rental, inventory, fleet, production, hrms, reports, plm, esg, ecommerce, appointments (Sales › Appointments, opens ADB1), staffplan (HRMS › Staff Planning, opens SPB1). They open the full screens with only that module in the top menu.
- **erp** (everything), **console** (Numera staff), **supplier** (Supplier Portal, its own sign-in), **customer** (Customer Portal, its own sign-in, CPT-01).

The server (`server/src/routes/apps.ts`) serves `/app/<key>/` (the built page with that app's title, theme colour, icons and manifest), `/app/<key>/manifest.webmanifest` (own `id` and `scope`) and `/app/<key>/icon.svg`. PNG icons are in `web/public/apps/`.

Adding an app: add it to `APPS`, run `npm run apps:icons` (needs Playwright) and `npm run apps:xlsx`.

## Demo sign-ins

`DEMO_USERS` in `shared/apps.ts`, added to the demo company by `npm run db:migrate` (`db/demo-users.ts`) wherever `demo@numera.local` exists.
One per job and module (owner@, accounts@, hrms@, sales@, purchase@, store@, helpdesk@, marketing@, fleet@, auditor@, employee@, gate@, driver@, supplier@, customer@numera.ai).
Module sign-ins use a permission profile named "Demo: <module> only". The employee and driver sign-ins are linked to an employee (and a fleet driver), the salesman to a salesman, the supplier to a supplier ledger, the customer to a customer ledger (portal sign-in); demo records are added where none are free.
Password: `DEMO_USERS_PASSWORD` on the host, else the default in `DEMO_USERS_PASSWORD`. A sign-in that exists is left as it is. `DEMO_USERS=off` skips them.

## The list as Excel

`npm run apps:xlsx` writes `progress/out/Numera apps and links.xlsx` (apps with demo and Mac links, demo sign-ins, portal links made per party). `APPS_XLSX_OUT=<path>` writes a second copy; `DEMO_URL` and `LOCAL_URL` change the two bases.

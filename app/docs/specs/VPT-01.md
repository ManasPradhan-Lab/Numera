# VPT-01 Supplier logins (screen VPL1 Portal Logins, Purchase > Vendor Portal; supplier page #/vendor)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The buyer invites a person at a supplier (supplier ledger, name, e-mail). They get a one-time link (7 days) to set their password: 10 or more characters with letters and numbers. Only hashes of links, passwords and sessions are stored.
- The supplier signs in at #/vendor with e-mail and password. Someone who supplies more than one company of the same business chooses the company. 5 wrong passwords lock the login for 15 minutes. A session lasts 12 hours and ends after 60 minutes idle.
- A supplier login is not a staff login: it opens only /api/vp/*, and only for its own supplier ledger.
- The first person is the supplier's administrator and can add up to 10 colleagues (they get their own links) and remove them. The buyer can disable or re-enable any login (this ends its sessions) and make a new link.

## Not covered yet
- Two-factor sign-in; sending the invitation e-mail from the app (the link is copied and sent by mail or WhatsApp until e-mail sending is merged).

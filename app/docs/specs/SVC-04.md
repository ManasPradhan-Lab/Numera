# SVC-04 Complaints and CAPA (screen CPA1 Complaints and CAPA, Sales > Service)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Complaint CC/0001 onwards: customer, date received, item, batch or serial, service ticket if any, category (quality, delivery, billing, service, other), severity (minor, major, critical), description, containment, owner, target date (7 days for critical, else 30 by default).
- Investigation: containment, up to five whys, root cause, corrective action, preventive action, owner, target. Status moves to investigating, then action taken, as these are filled.
- Close: only with root cause, corrective and preventive action recorded, and a statement whether the action was checked and found effective (a note is needed if not). Days open are counted; past target shows overdue.

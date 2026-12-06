# EDN-05 Optional cloud sync for desktop (screens DSK1 on the desktop, SYN1 Desktop Sync Keys online)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Off unless the owner turns it on. In the online Numera the owner makes a sync key for a computer (SYN1); it is shown once and only its SHA-256 fingerprint is kept.
- On the desktop (DSK1) the owner enters the online address and the key; the key is checked with the online service before it is kept.
- Every 15 minutes the desktop checks: if the copy is due (every N hours, default 6) and the books changed since the last copy (audit trail), it uploads a full company backup, encrypted on the desktop with AES-256-GCM under a key derived from the sync key. The online service cannot read it. Copy Now uploads at once.
- The online app keeps the last 10 copies per key and lists them (size, time, computer). Revoking a key stops further uploads and downloads.
- A new computer can restore the latest copy with the address and key: it is put back as a new company in that computer's account, with the books unchanged.

## Points for the CA panel
- Is a full copy every 6 hours (when changed) often enough for a shop that works offline?

## Not yet
- Two-way sync (working on the same books online and on the desktop at once). The online copy is a safe store, not a second place to enter data.

# TDS-06 PAN checks and higher rate without PAN

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- PAN is entered on the ledger (LD01), checked for format (AAAAA9999A) and against the GSTIN; with a GSTIN it is filled from it.
- Without a valid PAN, TDS is at 20% or the normal rate if higher, and 5% for purchase of goods (section 397). TCS is at twice the rate or 5%, whichever is higher.
- LD01 warns when a TDS nature is set on a party with no PAN. The register marks such entries "No PAN: higher rate", counts them, and exports PANNOTAVBL in the PAN column.
- Lower deduction certificates need a valid PAN.

## Points for the CA panel
- Inoperative PAN (not linked with Aadhaar) also attracts the higher rate. Numera cannot check this without a paid service; should there be a tick on the ledger for it?

## Not yet
- PAN verification and PAN-Aadhaar link status through an online service (paid, needs approval).
- Rates for non-filers of returns, if notified again.

# GST-09 GSTIN validation

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Every GSTIN typed into Numera (party ledgers on LD01, the company's own registrations on GS01) is checked offline:
  - 15 characters, in the pattern state code (2 digits), PAN (10), entity number (1), Z, check character.
  - The state code must be a GST state or UT code (01 to 38, 97 other territory, 99 centre jurisdiction).
  - The PAN inside the GSTIN must match the PAN on the ledger, and the ledger's state is taken from the GSTIN.
  - The 15th character must equal the check character worked out from the first 14 the way the GST portal does it (each character's value 0 to 35, multiplied by 1 and 2 in turn, digits of each product in base 36 added, check = 36 minus the total mod 36). This catches almost every single mistyped character and most swapped pairs.
- A format or state-code error stops the save. A wrong check character does not stop it (old masters and sample data have such GSTINs) but the save returns a warning, the form shows it as you type, and GQ01 GST Checks lists every such GSTIN until it is corrected.
- For the company's own GSTIN the warning adds that a GSTIN cannot be changed once added, so it should be checked against the registration certificate first.
- Special GSTINs with other layouts (UN bodies, non-resident online service providers, TDS/TCS registrations) pass the length and state test and are left to the portal.

## Points for the CA panel
- Should a wrong check character block the save for new parties (with an override for the owner), rather than only warn?
- Is a mismatch between the GSTIN's state and the party's address state ever acceptable (for example a branch billing address)? Today the GSTIN's state always wins.

## Not yet
- Live status check on the GST portal (active, suspended, cancelled; legal and trade name; filing status of GSTR-1 and 3B). This needs a GST Suvidha Provider subscription, which is paid and waits for approval.
- Periodic re-check of all supplier GSTINs and a supplier compliance score built on filing history.

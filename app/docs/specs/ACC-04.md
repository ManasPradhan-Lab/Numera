# ACC-04 Multi-branch and multi-GSTIN

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- A company can hold several GST registrations; all must share the company's PAN. A GSTIN cannot be changed once saved.
- A branch belongs to one GSTIN and takes its state; the state must match the GSTIN's first two digits.
- A voucher can carry a branch; it then uses that branch's number series, else the GSTIN's, else the default.
- Only the owner can change GSTINs, branches and series.

## Screen
GS01 GSTINs and Branches.

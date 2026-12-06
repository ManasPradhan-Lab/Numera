# TDS-04 Lower or nil deduction certificates (section 395)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- Certificates are entered on TD01 (Lower Deduction Certificates): party, nature, certificate number, rate (0 for nil), valid from and to, and the amount it covers.
- The party must have a valid PAN, and the rate must be below the normal rate for that party. The same certificate number cannot be entered twice.
- On a bill dated within the validity, the certificate rate applies to the bill's TDS base up to what is left of the amount covered; any balance goes at the normal rate. The entry shows the certificate number and how much was at each rate.
- What is used is counted from posted bills only: changing or cancelling a bill gives the room back.
- A certificate already used on a bill cannot be removed.

## Points for the CA panel
- Should the certificate amount count the TDS base or the bill amount (for bills where the yearly limit caught up earlier bills)? Numera counts the base.

## Not yet
- Self-declarations for no deduction (Form 121, old 15G/15H) for interest and similar payments.
- Checking the certificate against the TRACES records.

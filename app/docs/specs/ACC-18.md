# ACC-18 Separate voucher number series

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Rules
- Each voucher type has one or more series (by branch or GSTIN). Numbers restart every financial year; {FY} in a prefix prints the year (SI/26-27/0001).
- GST invoice numbers: at most 16 characters, letters, digits, / and - only.
- The next number can only move forward. The format cannot change during a year once numbers are used.
- A number is unique per voucher type within a financial year (checked in the database). Drafts get a number only when posted.

## Screen
NS01 Number Series.

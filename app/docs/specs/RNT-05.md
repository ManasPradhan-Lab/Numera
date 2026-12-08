# RNT-05 Security deposits (Rental › Billing: RDP1 Security Deposits)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A security deposit is money owed back to the hirer, not income. It is kept in the ledger **Rental Security Deposits** under Current Liabilities (made on first use).
- **Deposits** lists each booking with the deposit asked, received, set off, refunded and still held.
- For each booking:
  - **Received**: a receipt voucher, bank or cash Dr, Rental Security Deposits Cr.
  - **Set off**: a journal, Rental Security Deposits Dr, customer Cr. It is matched against that booking's unpaid rent invoices, oldest first. Anything left over goes on account. It is refused when the booking has no unpaid rent invoice.
  - **Refunded**: a payment voucher, Rental Security Deposits Dr, bank or cash Cr.
- The amount held never goes below zero. A set-off or refund larger than the amount held is refused.
- Cancelled bookings take no deposit entries.
- A returned booking is **Closed** once its final rent bill is made and no deposit is held.
- Every entry is audited. Entries need accounts edit rights.

## Tests
tests/rent.test.ts: rnt05.flow.

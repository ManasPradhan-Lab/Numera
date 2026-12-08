# RNT-08 Customer self-service and phone (Rental › Bookings: RRQ1 Hire Requests; RBP1 public page; customer portal; phone Hire tab)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Public booking page (RBP1, #/rent-book/‹key›)
- Opened and closed from RRQ1. The welcome text is set there too. **New Link** makes a new key, and the old link stops working.
- Shows active rental items that have a list rate: day, week and month rates before GST, the GST rate, the minimum days and the deposit for each.
- **Live check**: for the dates asked it shows whether each item is free. This uses the same day-by-day stock check as bookings, with buffer days and kit parts. It also shows the estimate (the cheapest mix of rates) and the deposit.
  - The hire cannot start before today or more than a year ahead.
- **Request**: name, mobile (10 digits), e-mail, GSTIN (with the check digit verified) or state, site and site address, note, and acceptance of the hire terms when the company has terms.
  - Bots are stopped by a hidden field and by a limit of 30 requests an hour.
  - Each request gets a number, RRQ/0001.

## Customer portal (CPT1, the private link of SAL-13)
- **Equipment on Hire** shows each hire: items with quantity on site now and unit numbers, dates, days past the end, deposit held and rent bills.
- The customer can ask to:
  - **pick up** goods on a date (today or later);
  - **extend** a hire to a later end date;
  - **hire more** (dates and items).
- Only one open pickup or extension per hire. A request still with the team can be withdrawn.
- The customer sees the status and the team's reply.

## RRQ1 Hire Requests (team)
- New, done, declined and withdrawn requests, with counts.
- **Make Quote** (booking requests): for a customer chosen from the list, or a new customer made from the request (name, GSTIN, state, contact).
  - The dates move to today if the request waited past its start; the team may change them.
  - Each line is priced at the longest whole period the hire covers: month for 30 days or more, week for 7 or more, else day. Contract rates of an existing customer apply.
  - Billing is monthly for 30 days or more, else at the end.
  - The quote then follows the usual checks: KYC, credit and stock on hold or confirm.
- **Mark Done** (pickup or extension, after acting on the booking) and **Decline** both need a reply, which the customer sees.

## Phone Hire tab (MHR1, store role)
- Shows pickups asked, goods to deliver in the next two days (with a map link to the site), and goods on site (with days late).
- **Deliver**: pick free units by number, or give a quantity, plus vehicle, driver and received-by. This makes the challan.
- **Take Back**: tick units with the hour meter and condition, or give a quantity and condition. This makes the return note.
- Entries made with no signal are kept on the phone and sent when the signal is back.
- The yard (store role) may now make challans and return notes; before this, only owner, accountant and sales could.

## Module switch
- With the rental module off for the company, the public page and the portal's hires answer "not open" (404) and show nothing.

## Tests
tests/rent.test.ts: rnt08.flow.

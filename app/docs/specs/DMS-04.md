# DMS-04 Field force visits (screen FV01 Field Visits)
_Written from the rules as built and tested, 7 Dec 2026. Built from standard practice; to be matched to the earlier Fundflo notes once Manas shares them. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- A salesman checks in at a dealer (location taken from the phone when allowed); only one open visit per salesman. Check-out records the outcome: order taken (the order goes to Dealer Orders with its credit check), payment collected (amount needed), no order (reason needed), shop closed or complaint. Times are India time.
- The beat plan for a day lists the dealers on each salesman's beats that run that weekday (from Salesmen and Beats, SM01), with visited / not visited, plus visits outside the beat.
- The 7-day summary per salesman: planned calls, planned calls visited, compliance %, visits, productive % (order or collection), order value and collections.

## Not covered yet
- Collections booked as receipts directly from a visit; geo-fence check of check-in location against the dealer's address.

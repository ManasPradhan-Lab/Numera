# DMS-02 Secondary sales and dealer stock (screen SEC1 Secondary Sales; stock on DLR1)
_Written from the rules as built and tested, 7 Dec 2026. Built from standard practice; to be matched to the earlier Fundflo notes once Manas shares them. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Secondary sales (dealer to retailer or customer) are reported by the dealer on their link or entered in the office: date, sold to, items, quantity and value. Future dates are refused.
- Dealer stock count can be entered by date. Stock at the dealer = last count + what we billed them since (sales less credit notes, in base units) - what they reported sold since. Days of cover = stock / average daily sales of the last 30 days; more than 60 days is shown as slow.
- SEC1 lists for any period, per distributor and dealer: primary (our billing, before GST), secondary, sell-through %, last sale date, stock in hand and slow items.

## Not covered yet
- Retailer-level stock; sales imported from a distributor's own billing software.

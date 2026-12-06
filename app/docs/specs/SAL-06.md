# SAL-06 Price lists and customer-wise rates

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- PL02. Lists for sales or purchase; one list per side can be the default. A customer (or supplier) can be put on its own list.
- Rate for a party: its own list, else the default list, else the item's own sale or purchase rate. A unit with no rate of its own uses the base unit's rate times the conversion.
- Quantity breaks: a rate can start from a quantity ("50 boxes and more: 760").
- Revisions: new rates apply from a date; the rate on an earlier date stays as it was, so old invoices and orders are untouched.
- On SI01, orders and challans the rate fills in from the list (shown as "Rate from Standard") until the user types a rate.
- Setting "Selling below the price list": warn (default; saved with a warning), block (owner can allow), allow.

## Not yet
Price list in another currency, rates including GST (MRP-based), importing a price list from Excel.

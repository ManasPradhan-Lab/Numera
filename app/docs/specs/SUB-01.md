# SUB-01 Plans, add-ons and coupons (Sales › Subscriptions: SPP1 Plans and Add-ons, SCU1 Coupons)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- A **plan** or **add-on** has a code, a name, a billing period (monthly, quarterly, half-yearly, yearly, 2 or 3 years) and a **service item**, which gives the SAC and GST rate on the invoice. Goods items are refused; an item without a GST rate is refused.
- **Pricing**: flat price per period; per unit (users, machines...); **tiered** (each band of units at its own price, e.g. first 10 at ₹100, next 40 at ₹80); **volume** (all units at the price of the band the quantity falls in). Only the last band can be open-ended; two bands cannot share an upper limit.
- **Setup fee**: charged once, on the first bill. **Trial days**: the subscription is free for those days and billing starts the day after.
- A plan in use cannot change its billing period. A plan no longer sold stays on running subscriptions.
- **Coupons**: % or amount off each bill, for a number of bills or all, till a date, up to a number of uses. Shown on the invoice as a discount % on the recurring lines, so GST is on the net value. Not on setup fees.

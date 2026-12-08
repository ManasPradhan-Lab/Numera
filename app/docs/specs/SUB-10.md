# SUB-10 Subscription analytics (Sales › Subscriptions: SAN1 Subscription Analytics)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **MRR**: the recurring charge of live subscriptions at the agreed price, per month (a quarterly plan counts a third, a yearly one a twelfth), before GST and coupons. Usage (metered) charges are left out and shown apart as billed. **ARR** = MRR × 12.
- A subscription is **live** on a day when it has started, is past its free trial, is not paused (pause spans come from the pause and resume history) and has not been cancelled or expired.
- **Movement** each month, customer by customer between month ends: new (first time), expansion, contraction, churn (to nothing), reactivation (back after churn). Logo churn % = customers lost ÷ customers at the start of the month; revenue churn % = (churn + contraction) ÷ MRR at the start.
- **ARPU** = MRR ÷ paying customers. **Net revenue retention** = what customers paying 12 months ago pay now ÷ what they paid then; **gross** caps each customer at what they paid then.
- **Trial conversion**: trials that ended in the last 90 days and went on to pay. **Plan mix** today, **largest customers** and their share, **cohorts** by start month (share still live at each month end), renewals due in 30 and 90 days with value.
- Export of the monthly table to CSV.

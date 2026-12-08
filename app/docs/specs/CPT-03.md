# CPT-03 Pay online (customer side Pay; staff CPO1 Online Payments; CPG1 Portal Settings)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Customer
- Picks bills to pay, whole or part (**All**, **Pick All Due**), and may add an advance. A bill under dispute is marked.
- Cannot pay more than is due on a bill. The smallest payment is set in CPG1 (default ₹1); at most ₹50 lakh at a time.
- **Test gateway** (default): no money moves; the customer chooses "Pay by UPI (Test)" or "Bank Declines (Test)". The test sends the same signed event a real gateway sends, so the whole path is the real one.
- **Razorpay**: the Razorpay window opens with the order made for the amount; the receipt appears when Razorpay's webhook arrives.

## What Numera does on payment
- The gateway's webhook (payment.captured / payment.failed) is checked with HMAC-SHA256 of the raw body. A wrong signature is refused and logged.
- The same event twice is ignored; a payment is posted once only. An amount that does not match the order is flagged, not posted.
- **Receipt** dated the day paid: Dr the gateway's bank account (default "Payment Gateway Account", a Bank Accounts ledger) for the amount less charges, Dr "Payment Gateway Charges" (Indirect Expenses) for the gateway's charges, Cr the customer against the bills chosen (capped at what is still due then; the rest on account). Mode UPI, card or other with the gateway's payment id.
- Money moves from the gateway account to the real bank with a contra when the gateway settles.
- If posting fails (for example a locked period), the payment stays "Paid, receipt pending" with the reason; **Post Receipt** in CPO1 tries again.

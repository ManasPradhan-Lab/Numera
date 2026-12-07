# VMS-08 Early-payment discounts (Vendors › Payables: VED1 Early Payment Discounts; supplier's portal login: Get Paid Early tab)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Settings** (owner or accountant):
  - switch it on or off;
  - yearly rate % (default 18);
  - the least number of days early (default 7);
  - optional monthly budget for money paid early;
  - the bank and mode (NEFT, RTGS, IMPS) to pay from;
  - the income ledger for the discount. If none is chosen, "Early Payment Discount" is made under Indirect Incomes when it is first used.
- **Supplier side**:
  - The supplier chooses the date it wants the money (today or later).
  - It sees each of its pending bills that is due at least the set number of days after that date, with the discount and what it would get:
    - **discount** = bill amount × yearly rate × days early ÷ 365, to the paisa;
    - for example, ₹1,00,000 paid 40 days early at 18% is ₹1,972.60.
  - Bills on payment hold (VMS-04), bills already asked for or paid, and all bills of a blocked supplier (VMS-02) are not offered.
  - It asks for a bill, and can withdraw the request until it is decided. A declined bill can be asked for again.
- **Buyer side** (owner or accountant): VED1 lists the requests. Each one can be:
  - **Paid early:**
    1. The bill is read again. If it is already paid, it is refused. If the asked date has passed, it is paid today and the discount is worked out again for the days actually gained. If it is no longer early enough, it is refused.
    2. One payment voucher settles the whole bill: Dr supplier (bill amount, against the bill), Cr bank (bill less discount, with the payment mode), Cr discount ledger (the discount).
    3. The monthly budget (bill less discount, by payment date) is checked.
    4. Payment approval rules (PLT-03) still apply. If no approval is needed, the payment goes into an e-payment batch (ACC-21) for the bank file.
  - **Declined:** a reason is needed, and the supplier sees it.
- **Summary**: requests waiting, money paid early, discount earned, average days early, budget left this month. The list exports to Excel (CSV).
- Every request and decision goes to the audit trail.

## GST and income tax
- The discount is a cash discount given after the supply. The bill's taxable value and the buyer's ITC are not reduced (CGST Act s.15(3)(b) needs the discount to be agreed before the supply and linked to the invoice).
- The supplier may issue a financial credit note without GST.
- The discount is income of the buyer.

## Tests
tests/vmsearlypay.test.ts: vms08.rules, vms08.flow.

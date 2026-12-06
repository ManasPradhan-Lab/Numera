# TDS-01 TDS on bills (Income-tax Act 2025, section 393)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- The TDS nature of payment is set on the supplier's ledger (LD01). On each purchase bill from that party, PI01 works out TDS and shows it under the totals; it can be changed for one bill (another nature, or none).
- TDS is worked out on the value before GST (GST shown separately on the bill), and rounded to the rupee.
- Posting: purchase or expense Dr with the full value, input GST Dr, supplier Cr with the bill total less TDS, **TDS Payable** Cr with the TDS. The supplier's pending bill is the net amount.
- Natures and rates (tax year 2026-27):

  | Nature | Section (old) | Code | Rate | Limit |
  |---|---|---|---|---|
  | Contract work, labour supply | 393(1) Sl. 6(i) (194C) | 1023 / 1024 | 1% individual or HUF, 2% others | ₹30,000 a bill or ₹1,00,000 a year |
  | Professional fees | 393(1) Sl. 6(iii) (194J(b)) | 1027 | 10% | ₹50,000 a year |
  | Technical services, call centre | 393(1) Sl. 6(iii) (194J(a)) | 1026 | 2% | ₹50,000 a year |
  | Director's fees (not salary) | 393(1) Sl. 6(iii) (194J) | 1028 | 10% | None |
  | Commission or brokerage | 393(1) Sl. 1(ii) (194H) | 1006 | 2% | ₹20,000 a year |
  | Insurance commission | 393(1) Sl. 1(i) (194D) | 1005 | 2% individual, 10% others | ₹20,000 a year |
  | Rent of plant or machinery | 393(1) Sl. 2(ii) (194I(a)) | 1008 | 2% | ₹50,000 a month |
  | Rent of land, building, furniture | 393(1) Sl. 2(ii) (194I(b)) | 1009 | 10% | ₹50,000 a month |
  | Interest (not by a bank) | 393(1) Sl. 5(iii) (194A) | 1022 | 10% | ₹10,000 a year |
  | Business perquisite | 393(1) Sl. 8(iv) (194R) | 1033 | 10% | ₹20,000 a year |
  | Partner's salary, commission, interest | 393(3) Sl. 7 (194T) | 1067 | 10% | ₹20,000 a year |
  | Purchase of goods | 393(1) Sl. 8(ii) (194Q) | 1031 | 0.1% | Above ₹50 lakh a year from the seller |

- Individual or HUF is read from the 4th character of the PAN (P or H).
- A changed bill is worked out again, leaving itself out of the year's totals. A cancelled bill drops out of the register and the totals.
- Settings: "Deduct TDS on bills" (on by default) and "TDS on purchase of goods" (on only if last year's turnover was above ₹10 crore).
- Register on TD01: by period, totals by nature, every entry with the reason (normal, below limit, limit crossed, no PAN, lower certificate). Exports to Excel (CSV) with "PANNOTAVBL" where there is no PAN.

## Points for the CA panel
- Rent limit is applied per bill (one bill a month). Is that enough, or should Numera add up all rent bills of a month?
- Should TDS also be worked out on journal and payment vouchers (expenses booked without a purchase bill, advances paid)?
- TDS on the value before GST: correct when GST is shown separately on the bill. Any case where it should be on the total?

## Not yet
- TDS on journal and payment vouchers, and on advances (TDS at the earlier of credit or payment).
- Reversing TDS on debit notes and purchase returns.
- Payments to non-residents (Form 144) and salary (section 392, Form 138).
- TDS challan deposit, interest for late deduction or payment, quarterly statement (TDS-03).

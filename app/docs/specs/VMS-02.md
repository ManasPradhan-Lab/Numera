# VMS-02 Supplier compliance and risk (Vendors › Compliance and Risk: VCP1 Supplier Compliance, VAL1 Approved Vendor List; supplier's portal login: Documents tab)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Every supplier** (Sundry Creditors, or a party marked supplier) is listed with:
  - its documents: expired, expiring in 30 days, and missing. PAN and cancelled cheque are always needed, the GST certificate when registered, and the Udyam certificate when MSME. A renewed copy that is still valid replaces an expired one.
  - when re-KYC is due: one year after approval, or after the last review;
  - GSTIN status;
  - purchases in the last 12 months, and their share of all purchases;
  - the GST filing score (AI-08);
  - a risk rating.
- **Risk points**:

  | Finding | Points |
  |---|---|
  | Blocked | always high |
  | GSTIN cancelled on the GST portal | 60 |
  | GSTIN suspended | 40 |
  | Not registered under GST | 10 |
  | No PAN and no GSTIN | 20 |
  | Each expired document | 15 (at most 30) |
  | Each missing document | 10 (at most 30) |
  | Re-KYC overdue | 15 |
  | Related party declared at onboarding | 20 |
  | GST score C / B | 25 / 10 |
  | 40% or more of all purchases | 10 |

  50 points or more is high, 20 or more is medium, and less is low. The owner or accountant can set the rating by hand with a reason. The worked-out rating stays visible beside it.
- **GSTIN status.** The buyer searches the GSTIN on the GST portal and records active, suspended or cancelled, with the date. This is practice mode until a GSP is connected for live lookups.
- **Re-KYC review.** The outcome is all fine (next review in a year), issues to follow up (next in 90 days, note needed) or block. Only the owner or accountant can block. A block marks the vendor blocked with the reason, and takes it off the approved vendor list.
- **Documents asked.** The buyer asks for a document, for example a renewed Udyam or ISO certificate, with a note. The supplier sees it in the Documents tab of its portal login and uploads the file, with its valid-till date. Already-expired files are refused. The file reaches the vendor's documents as unverified, and the buyer marks it verified. Only one open request is allowed per kind, and a request can be withdrawn.
- **Categories and approved vendor list.** A supplier is given categories from the company's list, each approved or not. VAL1 lists the approved suppliers for each category, with their risk, GST score, purchases and re-KYC date. A blocked supplier cannot be put on the list.
- **Payments.** A payment voucher that pays a blocked supplier is refused until the block is lifted in VE01. E-payment batches are made from payment vouchers, so they are covered too.

## Not covered yet
- Live GSTIN status and return-filing data from a GSP; sanctions / debarment lists.
- Alerts on the bell for documents expiring (shown on VCP1 for now).

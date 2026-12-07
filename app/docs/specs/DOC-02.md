# DOC-02 Document approvals and sign-off (screen DOC2 Document Approvals, Finance > Documents)
_Written from the rules as built and tested, 7 Dec 2026. For review: mark anything that is wrong or missing._

## What it does
- Send a document's current version for approval to named users of the company, in order, with a purpose. Numbered DA/0001.
- One approval at a time per document. The sender cannot be on the route; a person can be on it once. Confidential documents go only to owners and accountants.
- Each approver, in turn, approves or rejects (a reason is needed to reject), with a note. The time of each decision is recorded. Only the person whose turn it is can decide.
- The approval records the file's SHA-256 fingerprint: it is proof of exactly what was approved. A new version stops the approval (Superseded) and needs a fresh one.
- The sender, an owner or an accountant can recall a running approval.
- Waiting for me / all approvals; the count waiting for the user shows on Alerts.

## Not covered yet
- Legally valid e-signature (Aadhaar e-sign or DSC on the PDF itself): DSC signing exists in Settings for returns; adding e-sign needs a paid provider and Manas's approval.

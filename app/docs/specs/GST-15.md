# GST-15 Bulk e-invoice

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- On EI01, pending documents can be ticked, or all pending selected at once, and their IRNs issued together. This works in practice mode today.
- Each document goes through the same checks as a single one (see GST-20): e-invoicing on for the GSTIN, the 30-day rule, addresses, PIN, HSN, document number, and no earlier IRN. Each succeeds or fails on its own, so one bad invoice does not hold back the rest.
- The result lists how many IRNs were issued and, for each one refused, the reason. Up to 500 documents per run.

## Points for the CA panel
- Should a bulk run skip documents with warnings (for example a buyer GSTIN that fails the check character) rather than fail them?

## Not yet
- Live bulk generation through a GST Suvidha Provider (paid, waiting for approval).
- Generating the IRN automatically when an invoice is saved.

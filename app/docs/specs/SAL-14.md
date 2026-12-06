# SAL-14 Digital signature on invoices (screen DS01, Settings > Setup; PDF and Signed PDF on each invoice)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The owner keeps the company's signing certificate: a .pfx or .p12 file with its private key. The app reads the signer's name, organisation, issuer, serial and validity; refuses a wrong password or an expired certificate; warns when 30 days or less are left.
- The file is kept encrypted (AES-256-GCM with a key from the server secret). Its password is never kept: it is asked each time someone signs.
- Every sales invoice, credit note and debit note has PDF (unsigned) and Signed PDF (posted only, needs the sales right and the password). The PDF shows supplier and buyer with GSTIN, place of supply, lines with HSN/SAC, taxable value, GST and total, amount in words, and a "Digitally signed by … Date … IST" block.
- The signature is a standard PDF signature (adbe.pkcs7.detached, SHA-256) over the whole file, so Adobe Reader and other readers can check it. A sample was checked independently with poppler's pdfsig: "Signature is Valid".
- Register of signed PDFs (number, signer, time, who, SHA-256).
- Check a PDF: is there a signature, is it intact (any change after signing is caught), and is it one this company signed.
- API: GET/POST/DELETE /api/dsc, POST /api/invoices/:id/pdf, GET /api/dsc/signed, POST /api/dsc/verify.

## Points for the CA panel
- Rule 48(4)/e-invoice rules accept invoices authenticated by digital signature; please confirm the wording in the signature block suits clients.
- A self-signed or company document-signing certificate shows "issuer unknown" in readers until the issuing CA is trusted; Class 3 certificates from a licensed CA show as valid.

## Not yet
- Certificates on USB tokens (cannot be exported): through the Windows app (EDN-03) with the token's driver.
- Signing reports and statements, and signing many invoices at once.

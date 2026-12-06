# GST-12 Return JSON and Excel export

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- G101 GSTR-1: "Portal JSON" makes the file the GST portal accepts for upload (Returns › GSTR-1 › Prepare offline › Upload), named GSTR1_<GSTIN>_<MMYYYY>.json. Sections: b2b (by buyer GSTIN, with invoice type R, SEWP, SEWOP, DE), b2cl (by place of supply), b2cs, exp (WPAY / WOPAY), nil, cdnr, cdnur, hsn (B2B and B2C tabs) and doc_issue. Dates are dd-mm-yyyy. Intra-state rows carry CGST and SGST; inter-state and SEZ rows carry IGST.
- "Excel (Offline Tool)": a workbook with the sheets of the GST offline tool's template (b2b, b2cl, b2cs, cdnr, cdnur, exp, exemp, hsn(b2b), hsn(b2c), docs) and its column headings, so it can be pasted into the tool or checked by the CA. Place of supply is written as "27-Maharashtra".
- G3B1 GSTR-3B: "Portal JSON" with 3.1 (osup_det, osup_zero, osup_nil_exmp, isup_rev, osup_nongst), 3.2 (unregistered and composition by place of supply), ITC (available by type, reversed, net, ineligible) and table 5.
- The figures in each file are exactly those on the screen; the same checks apply.
- The summary tables also export to CSV.

## Points for the CA panel
- Please try uploading a JSON file on the portal for a test month and tell us any section the portal rejects.
- Shipping bill number, date and port code for exports are not yet captured on the invoice; the exp section leaves them blank, to be filled in on the portal.

## Not yet
Shipping bill details on export invoices, GSTR-1 amendment sections, GSTR-1A, GSTR-9 annual return file, direct filing through a GSP.

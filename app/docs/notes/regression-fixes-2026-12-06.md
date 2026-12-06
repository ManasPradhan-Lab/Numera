# Fixes from the regression run, 6 Dec 2026

| ID | Fix |
|---|---|
| BUG-01, BUG-08 | On a new database the setting rows come from `db/seed/01_reference.sql`, after the migrations that mark them editable. The seed now sets `editable` and `options` itself, so CO01 accepts changes (allow negative stock and the rest). |
| BUG-02 | Invoice print shows both sides' names and addresses (company profile address; customer or supplier ledger address, taken from the ledger for invoices saved before the address was kept), with state names. |
| BUG-03 | "Tax payable on reverse charge: Yes/No" (Rule 46(p)). Sales invoices can print as Original for Recipient, Duplicate for Transporter, Triplicate for Supplier, or all three on separate pages (Rule 48). |
| BUG-04, BUG-05 | Print style: reports go on A4 landscape, tables wrap to the page width in a small print size (theme token `--fs-print`), titles and periods print; invoices and payslips use a portrait named page. Paper is white. |
| BUG-06 | `/api/voucher-types` returns `preview`: the next number from the default series for the current financial year (number_counter), with {FY} filled in. |
| BUG-07 | Enter on the last field of a card moves to the first field of the next card (header into the item lines), skipping fields with their own Enter (scan box). |
| BUG-09 | Top menu: Arrow Down opens a module's list and walks it, Left/Right move to the next module, Esc closes and returns to the module. |
| BUG-10 | `/api/health` `time` is UTC (ISO, Z); `ist` is India time with +05:30. |
| UX-01 | Item line boxes have a visible border before they are clicked. |
| UX-02 | A new ledger's opening side follows its group: Cr under liability and income groups. |
| UX-04 | Bank account (first bank ledger with an account number) printed on sales invoices. |
| UX-09 | F1, or ? outside a field, shows the keyboard shortcuts. |

Left for later: UX-03 godown after rate, UX-05 order print terms, UX-06 negative money style, UX-07 date input format (follows the browser's language), UX-08, UX-10.

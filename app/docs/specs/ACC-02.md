# ACC-02 All voucher types

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Types
Contra, Payment, Receipt, Journal, Sales, Purchase, Credit Note, Debit Note, Reversing Journal, Memorandum. Screens JV01 PV01 RV01 CV01 SA01 PA01 CN01 DN01 RJ01 share one entry form.

## Rules checked on saving
- Each line is debit or credit, never both, never negative. At least two lines; debit = credit to post. The database also refuses an unbalanced posted voucher.
- Contra: only cash and bank ledgers. Payment must credit cash/bank; receipt must debit cash/bank.
- Sales must credit a ledger under Sales Accounts; purchase must debit Purchase Accounts or Fixed Assets.
- Credit note credits a party; debit note debits a party. A journal cannot be all cash/bank (use contra).
- Bill-wise and cost centre splits must add up to the line. Cheque/transfer details only on a bank line.
- Date must fall in an open financial year and after the lock date.
- Posted vouchers are never deleted: they are cancelled with a reason and drop out of the books. Drafts may be deleted. Every change is in the audit log.

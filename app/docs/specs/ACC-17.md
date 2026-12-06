# ACC-17 Voucher templates

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- On every voucher screen (JV01, PV01, RV01, CV01, ...), card **Templates** on the right. API /api/voucher-templates.

## What it does
A template is a named set of lines for one voucher type. Each line is a ledger on the debit or credit side with either
- a fixed amount (rent ₹25,000),
- a percentage of the amount you enter (office salary 60%), or
- the balance (at most one such line on each side).

On the voucher screen, choose a template, enter the amount and press **Apply**: the lines are filled and can be checked and changed before saving.
Ordinary voucher checks apply when it is saved. **Save as Template** turns the current balanced lines into a template: by default each line becomes a
share of the total with the last line on each side as the balance; tick **Fixed amounts** to keep the amounts as entered. Saving under an existing name replaces it.

## Rules
- A template needs at least two lines, a debit and a credit, ledgers of this company, amounts above nil and percentages from 0 to 100.
- It must balance: fixed and percentage lines are checked against a sample amount when saved.
- If one side has no fixed or percentage line at all, that side's balance line takes the amount entered (e.g. the bank paying a salary split).
- Applying with fixed amounts larger than the amount entered is refused.
- Removing a template does not touch vouchers already made from it. Saves and removals are in the audit log.

## Points for the CA panel
- Is "percentage of the amount" enough, or do you also want formulas (e.g. PF at 12% of basic only)?
- Should templates be shared across companies of the same group?

## Not yet
- Item invoice templates (SI01/PI01 have their own copy-from-last).
- A separate master list screen for templates (they are managed from the voucher screen).

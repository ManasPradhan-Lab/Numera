# SUB-05 Usage and meter billing (Sales › Subscriptions: SUS1 Usage, SPP1 Plans)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- A plan can be **charged on usage** (metered): a price per unit, or bands (graduated or volume), with **units included** free each period and a **minimum charge** per period.
- A metered plan is either **counted** (each entry is units used) or **read from a meter** (each entry is a reading; units used = this reading less the last one). The first reading only sets the start. A reading below the last one is refused, and so is a reading before a later one.
- Usage can be entered one by one or imported from a CSV (subscription number, plan code, date, units or reading). Rows with errors are listed and the rest are saved.
- Billing in advance charges the **previous** period's usage with the next invoice; billing in arrears charges the same period. A period's usage is billed once: entries in a billed period are refused, and billed usage cannot be removed.
- The invoice line shows the units and the period. GST follows the plan's service item.

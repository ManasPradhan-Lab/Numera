# INV-08 Stock transfer

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- ST02, numbered ST/26-27/0001 per financial year. From one godown to another (not the same); any unit of the item, converted to its base unit.
- Not an accounting entry. Two stock movements per line: out of the "from" godown, into the "to" godown, on the same date. The company's total quantity and value do not change; the stock summary's In and Out columns leave transfers out, a single godown's view shows them.
- Refused if the "from" godown would go below nil on that date or any later date (unless negative stock is allowed).
- Cancelled with a reason, not deleted; cancelling is refused if the goods have since been sold from the "to" godown.

## Not yet
Transfer between branches with different GSTINs (that is a taxable supply: delivery challan / tax invoice), goods in transit, transfer at a value.

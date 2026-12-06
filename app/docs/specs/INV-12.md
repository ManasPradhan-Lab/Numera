# INV-12 Stock journal (conversion and consumption)

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- SJ01 Stock Journal records, on one date, goods consumed (out of stock) and goods produced (into stock). Used for making, repacking, mixing and assembly. Numbered SJ/YY-YY/0001.
- With nothing produced, it records consumption alone (own use, samples, damage written off); a reason is then required.
- Goods consumed are valued at each item's cost on that date (its valuation method: weighted average, FIFO, last purchase or standard).
- Goods produced take the total cost consumed plus any extra cost (labour, power, packing) entered on the journal. With more than one product the cost is split by the cost share % given for every line (must total 100%), else by quantity × purchase rate, else by quantity.
- No accounting entry is posted. Stock value moves from the materials to the products. The extra cost is already booked as an expense; carrying it into the products raises closing stock by the same amount (cost of conversion, AS 2).
- Consumption cannot take stock below nil (unless the company allows negative stock). The lock date applies. Batch and serial items follow the same rules as on bills.
- Cancelling removes both sides; refused if the goods produced have since been sold or used.

## Points for the CA panel
- Consumption for own use or samples lowers closing stock and so raises cost of goods sold. Should Numera also post a journal moving that cost to a named expense ledger (e.g. "Samples", "Repairs") so it does not sit inside purchases?
- Under GST, input tax credit on goods used for personal use, free samples or destroyed goods must be reversed (Section 17(5)(h) of the CGST Act). Should the journal offer that reversal?

## Not yet
Bill of materials (BOM1) to fill the consumed lines from a recipe, by-products and scrap at a set value, a job work register.

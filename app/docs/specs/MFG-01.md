# MFG-01 Bill of materials

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- BOM1 Bill of Materials: the recipe for one product. It says how much one batch makes (for example 1,000 blocks) and lists, per batch, the inputs, any by-products and any scrap. Quantities are in each item's main unit.
- Each input can carry a normal wastage %, added to what is issued: 25 bags with 4% wastage issues 26 bags.
- By-products and scrap carry a set rate. When produced they come into stock at that rate, and their value is taken off the cost of the main product (the usual "net realisable value" treatment of by-products and scrap in AS 2).
- A product cannot be its own input; an item cannot be listed twice on the same side; at least one input is required. Names are unique per company.
- A product can have several recipes; one can be marked default. Recipes can be made inactive; they are never deleted, since production entries point to them.
- The recipe shows its cost per unit now: inputs (with wastage) at today's stock rate, less by-products and scrap at their set rates, divided by the batch quantity.
- An input that has its own recipe is marked, so a sub-assembly can be made first.
- Production entries (SJ01) and production orders (PRD1) are filled from the recipe for any quantity; the quantities can then be changed to what was actually used.

## Points for the CA panel
- Is valuing by-products and scrap at a set rate (and reducing the main product's cost by it) the treatment you expect? Some businesses value scrap at nil until it is sold.
- Should abnormal wastage (above the recipe's normal %) be shown separately as a loss rather than staying in the product's cost?

## Not yet
Multi-level explosion (sub-assemblies made automatically), alternate items, recipe versions with dates, routing and machine or labour rates.

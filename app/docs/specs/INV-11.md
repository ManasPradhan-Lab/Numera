# INV-11 Kits and composite items

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Kits (KT01)** under Inventory, Stock.
- A kit is an ordinary item (its own name, price, HSN and GST rate) marked as a kit, with a list of component items and their quantity per kit.

## Rules
- A kit **holds no stock**. Billing a kit on a sales invoice or delivery challan takes its components out of stock. A sales return of a kit brings them back.
- Stock checks (no stock below nil, unless allowed) apply to each component.
- Kits are not bought. A purchase bill or goods receipt for a kit is refused; buy, or make, the components.
- A kit cannot contain itself or another kit, and its components must be goods, not services.
- A kit item cannot keep batches or serial numbers; its components can (they go out first-expiry-first as usual).
- An item that already has stock of its own cannot become a kit.
- A kit that has been billed stays a kit.
- **Cost of a kit** = the components' current stock rate × quantity (purchase rate where there is no stock). The Margin Guard (MG01) uses it to warn of kits sold below cost or below the minimum margin.
- KT01 shows how many kits the stock allows and which component runs out first.

## Points for the CA panel
- GST on a kit: one price for a set is a **mixed supply** (section 8(b), taxed at the highest rate among its parts) or a **composite supply** (taxed at the principal supply's rate). The rate is whatever is set on the kit item. Should Numera warn when the kit's rate is lower than its highest component rate?
- Should kits be assembled into stock in advance (pre-packed hampers)? This can be done with a Bill of Materials and a Production Order (MFG).

## Not yet
- A mixed-supply rate warning.
- Kits whose components the user picks at billing time (variable kits).

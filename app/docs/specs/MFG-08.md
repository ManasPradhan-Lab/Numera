# MFG-08 Product costing

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New report **Product Costing (CS01)** under Inventory, Manufacturing. For each product made in the period it shows:
  - **materials**: the stock value of what was consumed, at the valuation method's rate on the day;
  - **labour and overheads**: the "extra cost" added on the production entry;
  - **less scrap and by-products** at their set rate;
  - the total and the **cost per unit**.
- Where one entry makes several main products, costs are shared as the entry shared them (by cost share % or value).
- **Standard cost** is the product's default bill of materials at today's stock rates, less scrap credit. **Variance %** = (actual − standard) ÷ standard. Over +5% shows red, under −5% green.

## Points for the CA panel
- Overheads are added per entry by hand. Should Numera offer absorption rates (e.g. ₹ per machine hour) by product?
- Cost records under the Companies (Cost Records and Audit) Rules, 2014 need a set format (CRA-1). It is not produced yet.

## Not yet
- Absorption of overheads from the books into product cost.
- CRA-1 cost records.

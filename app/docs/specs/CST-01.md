# CST-01 Standard costing and variances (screen STC1 Standard Costing, Finance > Costing and MIS)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Standard cost per product from a date: materials for one unit (item, quantity, standard rate), labour a unit, overhead a unit. A later date's standard takes over from then.
- Materials can be taken from the product's bill of materials: input quantity / output quantity x (1 + wastage %), at the BOM line rate, else the item purchase rate, else stock value on the date. A product cannot be its own material. A nil standard is refused.
- Every posted production or conversion stock journal in the period whose product has a standard is compared with the standard for the quantity produced:
  - Material price variance = (standard rate - actual rate) x actual quantity.
  - Material usage variance = (standard quantity - actual quantity) x standard rate. A material used but not in the standard is valued at its actual cost.
  - Conversion variance = (standard labour + overhead) x output - extra cost entered on the journal.
  - Total = standard cost of output - actual cost. Positive is favourable; adverse shows in brackets.
- Summary by product with actual and standard cost a unit; products produced without a standard are listed.

## Points for the CA panel
- By-products and scrap credited at a set rate are not netted in the variance.
- Overhead absorption is one rate per unit; no split into fixed and variable overhead (volume variance).

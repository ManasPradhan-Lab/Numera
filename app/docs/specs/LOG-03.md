# LOG-03 Proof of delivery (screen POD1 Proof of Delivery, Inventory > Logistics)
_Written from the rules as built and tested, 7 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- For each drop of a trip that has left: delivered in full, short or damaged, or refused; who received it (not needed when refused), when (not before the vehicle left), and a photo of the signed copy (JPEG, PNG or WebP up to 2 MB).
- Short or damaged needs what was short and the claim value (more than 0, not more than the consignment value); refused needs the reason.
- When every drop is confirmed the trip becomes delivered. Shortage claims are taken off the transporter's freight bill (LOG-01). Deliveries not confirmed 3 days after leaving are counted on the summary.

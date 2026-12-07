# CRM-06 Campaigns and lead capture (screen CPN1 Campaigns; public form #/enquiry/<token>)
_Written from the rules as built and tested, 7 Dec 2026._

## What it does
- A campaign has a code, name, channel (exhibition, WhatsApp, SMS, e-mail, website, marketplace, ads, referral, other), dates, budget and actual cost.
- Each active campaign can have an enquiry form link (no sign-in). It asks for name, mobile, firm, city, e-mail and what is needed. Each entry becomes a lead with the campaign as its source and a follow-up today. A new link stops the old one. Closing the campaign closes the form. Up to 60 enquiries an hour are taken.
- A list can be pasted, for example exhibition visitors copied from Excel: up to 2,000 lines. Rows without a 10-digit mobile are reported and skipped.
- If a mobile number (last 10 digits) is already an open lead, a note "Enquired again through <campaign>" is added to that lead instead of making a second one.
- For each campaign the screen shows: leads, qualified or better, won, won value, open value, cost per lead, cost per win, conversion %, and ROI % ((won value − cost) ÷ cost).

## Not covered yet
- Sending the WhatsApp or e-mail blast itself; UTM tracking of website forms.

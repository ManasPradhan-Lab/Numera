# MKT-05 Campaigns (Marketing › Campaigns: MKC1 Campaigns)
_Written from the rules as built and tested, 8 Dec 2026._

- A campaign sends one template (email, SMS or WhatsApp) to one or more lists, less anyone on the "leave out" lists. Numbered MC/0001 on.
- **Estimate** before launch: how many people are on the lists, how many can get it now, and why the rest cannot (no consent, opted out, do-not-contact list, bounced, no mobile, weekly limit), the sending service and the likely cost (rate × SMS parts).
- **Launch now or at a set time** (within 180 days). A time in the past is refused. Scheduled campaigns start on their own.
- **Second-person approval**: when more people than "Approval Above" (Marketing Settings, default 500; 0 = always) would get it, launch only asks for approval. Someone other than the person who launched it approves (then it goes) or sends it back to draft with a reason.
- **Checked again at send time**: a person who opts out after launch is skipped. Promotional SMS and WhatsApp wait out quiet hours (21:00-10:00 IST by default). Each person gets it once per campaign.
- **A/B test**: pick a second template and a test group (5-50%). Half the group gets A, half B; after the test hours (1-72) the version with the better open, click or read rate (A on a tie) goes to the rest. The winner can be picked by hand earlier.
- **Pause, resume, cancel**: cancelling marks everything still queued as "campaign cancelled". Only drafts can be deleted; any campaign can be copied as a new draft.
- After launch only the results settings (other cost, CRM campaign, days counted, note) can change.
- WhatsApp templates must be approved by Meta, except in test mode. Archived templates cannot be used.
- Nothing paid is used unless the company sets up its own sending service; the default is test mode.

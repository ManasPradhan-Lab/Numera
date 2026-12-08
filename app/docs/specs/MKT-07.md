# MKT-07 Automation journeys (Marketing › Automation: MKJ1 Journeys)
_Written from the rules as built and tested, 8 Dec 2026._

- **Starts when**: a new lead comes in, a lead moves to a stage, a new customer ledger is added, a contact gets a tag, the contact's birthday, no purchase for N days (7-730), by hand or from a list. (Form and survey triggers come with MKT-08/09.)
- Only leads, customers and tags from after the journey is switched on start it. Leads and customers are brought into the marketing contacts on their own.
- **Steps**: wait (days and hours), send a template, add or remove a tag, make a CRM task (call, visit… due in N days; only when CRM is on and the person is a lead or customer), move the lead to contacted, qualified or quoted (never reopens won or lost), branch on whether the last message was opened, clicked or read (forward only, so no loops), end here. At most 30 steps.
- **Ready-made**: welcome new leads, win back customers who stopped buying (90 days), birthday wishes, nurture qualified leads. They are added as drafts; choose the templates, then switch on.
- **Once or again**: without "may go through again" a person goes through once. Birthdays run once a year; lapsed customers again only after the same number of days. Tags start a person once.
- Messages from journeys follow the same consent, do-not-contact, quiet-hour and weekly-limit rules as campaigns.
- A running journey must be paused to change it; steps people are waiting on cannot be removed. A journey people have been through cannot be deleted (pause it).
- Each person's path is logged (what was done at each step); anyone can be taken off by hand.

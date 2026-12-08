# HDK-02 SLA policies and working hours (Helpdesk › SLA and Automation: HDS1 SLA Policies, HDC1 Teams and Working Hours)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Working hours
- From and to time for each weekday (India time); a day with no time is closed. Default Mon to Fri 09:30-18:30, Sat 09:30-14:00. Holidays by date. Or "open all hours" (24x7).
- SLA times count only in working hours: a 2-hour target given at 17:30 on Friday is due 10:30 on Saturday.

## Policies
- Each policy gives first-response and resolution minutes for each priority. Resolution cannot be shorter than first response.
- Which policy: the customer's own, else the AMC customers' policy (if the ticket is under an AMC contract), else the default. With no policy: urgent 30 min / 4 h, high 1 h / 8 h, medium 4 h / 1 day, low 8 h / 2 days.
- An AMC contract's promised response hours win if they are sooner.

## Clock stopped
- Waiting on customer and on hold stop the clock. When the ticket opens again, the working minutes it was stopped are added to both due times.

## Breach and escalation (checked every 5 minutes)
- First response not given by its due time, or not resolved by its due time: flagged late, escalated to level 1 (the team's lead, else the agent). The note goes in the conversation.
- Still not resolved when overdue by half the time the ticket was given again: level 2 (the policy's second-level person, else the owner).
- Resolved after its due time is recorded as a resolution breach.
- Resolved tickets close by themselves after the set days (default 3; 0 = never).

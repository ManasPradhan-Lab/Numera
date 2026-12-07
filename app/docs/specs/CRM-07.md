# CRM-07 Forecast, targets and win/loss (screen FC01 Forecast and Targets)
_Written from the rules as built and tested, 7 Dec 2026._

## What it does
- An open lead can have an expected close date and a chance (0 to 100%). With no chance given, the stage decides it: new 10%, contacted 20%, qualified 40%, quoted 60%.
- The forecast covers the next 6 months from the chosen month. For each month it shows:
  - leads expected to close;
  - best case (full value);
  - weighted (value × chance);
  - commit (leads at 70% or more);
  - won (leads closed won in that month).
- The forecast is also split by salesman. Leads with no close date, or whose date has passed, are listed so they can be dated.
- Salesman targets are set per month. They are measured on invoiced sales before GST, less credit notes. The salesman is the invoice's, else the customer's. The screen also shows leads won that month and leads due to close.
- Win/loss for the financial year, by salesman: won, lost, win rate, value won, average days from lead to win, and the most common lost reason.

## Not covered yet
- Item-wise targets and commission on targets (commission stays in Salesmen and Beats).

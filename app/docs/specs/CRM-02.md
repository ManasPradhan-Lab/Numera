# CRM-02 Sales pipeline

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

- New screen **Sales Pipeline (PP01)** under Sales, CRM.
- **Stages:** New, Contacted, Qualified, Quoted, Won and Lost. Every stage change is kept on the lead's history.
- **Lost** needs a reason. Won and lost leads close, which clears the follow-up; a closed lead can be reopened.
- For leads made in the period, PP01 shows:
  - leads and expected value per stage;
  - **open pipeline value**: leads not yet won or lost;
  - **win rate**: won ÷ (won + lost);
  - follow-ups missed and due today;
  - leads and wins by source;
  - reasons deals were lost.

## Not yet
- A drag-and-drop board.
- Weighted pipeline (value × chance by stage).
- Targets per salesman.

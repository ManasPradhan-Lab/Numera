# SFC-02 Machine efficiency (OEE) (screen OEE1 Machine Efficiency, Production > Shop Floor)
_Written from the rules as built and tested, 7 Dec 2026. For review: mark anything that is wrong or missing._

## Rules
- Availability = running time / planned time (running = planned less stoppages).
- Performance = ideal time for all pieces made (good + rejected, at the ideal rate) / running time, capped at 100%.
- Quality = good / (good + rejected).
- OEE = availability x performance x quality. Groups add up minutes and pieces before dividing, so long shifts weigh more.
- Colours: 85% and above green, 60 to 85% amber, below 60% red.

## What it shows
- For a date range: OEE, availability, performance and quality overall, and by machine, shift, item or day.
- Stoppage losses ranked by minutes; rejection reasons ranked by quantity (rejections without a reason show as Not given); breakdowns logged in Maintenance for the same period.

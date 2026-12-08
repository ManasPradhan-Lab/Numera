# Labour law compliance (Compliance menu, module key `labour`)

Built 8 Dec 2026 (LBR-01..10). Follows the four labour codes in force from 21 Nov 2025 and the central rules of 8 May 2026.
States can set their own figures: overtime cap, bonus %, medical bonus and creche allowance are in Labour Settings (LBE1),
and every figure of the law sits in `LAW` in `server/src/labour/core.ts` so a change in the law is one edit.

| Code | Screen | What |
|---|---|---|
| LBD1 | Labour Dashboard | Score, issues, dues, headcount, duties that apply |
| LBK1 | Labour Code Checks | 17 checks across wages, hours, records, registrations, contractors, bonus, gratuity, notices |
| LBE1 | Establishments and Settings | Places of work, registrations, applicability, settings |
| LBP1 | Employee Labour Details | Category, skill, father/spouse, address, appointment letter, night consent, children, nominee |
| LBW1 | Minimum Wages | State rates by zone and skill; pay check |
| LBC1 | Contract Labour | Contractors, licences, workers, monthly wages and challans |
| LBR1 | Registers | Employees, wages, muster roll, overtime, deductions, leave, bonus, gratuity, maternity, accidents, contract workers |
| LBF1 | Labour Returns and Dues | Wages, PF, ESI, contractor wages, annual return, bonus, renewals, notice replies; mark filed |
| LBB1 | Bonus | Worked out from payroll, approve, paid |
| LBG1 | Gratuity | Liability, eligibility, nominees, exits paid within 30 days |
| LBM1 | Maternity Benefit | Weeks, eligibility, average daily wage, benefit, medical bonus |
| LBA1 | Accidents and Inspections | Accident register; inspections and notices |

Code: `server/src/labour/` (core rules, common, setup, registers, cases, checks), tables `lab_*` (migration 1350),
screen `web/src/screens/labour.tsx`, tests `tests/labour.test.ts` (prefix `lbr`). Needs HRMS; reads attendance, shifts,
payroll, exits and HR letters and never writes to them. App link `/app/compliance/`, demo sign-in compliance@numera.ai.
Numera ships no minimum wage rates: enter them from the state notification (LBW1, paste from Excel).

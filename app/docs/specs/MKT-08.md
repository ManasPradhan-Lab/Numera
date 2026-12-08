# MKT-08 Surveys and NPS (Marketing › Surveys and Forms: MKV1 Surveys; public page MSV1 #/survey/<token>)
_Written from the rules as built and tested, 8 Dec 2026._

- **Kinds**: NPS (0-10, "would you recommend us"), satisfaction (1-5) or your own questions. Up to 20 questions: score 0-10, rating 1-5, pick one, pick any (2-12 choices), written answer; each can be "must be answered". `{{company}}` in a question shows the company name.
- **Status**: draft (link does not open), open, closed (page says closed; no answers). Optional closing date.
- **Links**: the plain link and its QR code take anonymous answers (at most 20 an hour from one network). The personal link for a campaign email (`…/#/survey/<token>.{{contact_key}}`) ties the answer to the contact; they see their first name and their earlier answers, and answering again changes their answer.
- **On a named answer (first time)**: the contact gets the chosen tag; a low score (NPS 0-6, rating 1-2) makes a CRM call task due tomorrow for the lead or customer (CRM on); journeys started by "answers a survey" (this one or any) begin.
- **Results**: number of answers and named answers, NPS = % promoters (9-10) - % detractors (0-6), spread of scores, average and % satisfied (4-5) for ratings, counts per choice, written answers with name and time. Export all answers to CSV.
- After answers exist the wording can change but not the kind, order or choices of questions (make a new survey). A survey with answers cannot be deleted; close it.
- With Marketing switched off the public page is not found.

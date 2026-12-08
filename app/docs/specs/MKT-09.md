# MKT-09 Sign-up forms (Marketing › Surveys and Forms: MKF1 Sign-up Forms; public pages MSF1 #/signup/<token>, MSC1 #/confirm/<token>)
_Written from the rules as built and tested, 8 Dec 2026._

- **Fields**: name (always), email, mobile, firm, city, birthday, message; each can be required. An email or a mobile must be asked.
- **Consent tick boxes** for email, SMS and/or WhatsApp, with the company's name in the words; a channel needs its address field. Nothing is ticked in advance. Standard words say how to stop and that consent is recorded; they can be changed.
- **Proof**: each ticked channel is logged as consent with source "form" and proof "Form "<name>", time, network <hash>"; the entry keeps the data, channels ticked and network hash (no raw IP).
- **Double opt-in** (on by default): email consent counts only after the person presses Confirm on the page linked from a confirmation email (opening the link alone does not confirm, as mail scanners open links). The link works for 7 days. The confirmation email is a service email through the company's email service (test mode by default).
- New people are added (or the person with the same email/mobile is filled in, never overwritten) with source "form", the form's tags and its fixed list. The message field goes into the contact's note.
- Journeys started by "fills a sign-up form" (this one or any) begin.
- **Robots**: a hidden field filled means nothing is saved. At most 10 sign-ups an hour from one network per form.
- **Share**: link, QR code for the counter, and an iframe code to paste on a website.
- A closed form refuses sign-ups. A form with sign-ups cannot be deleted (the consent proof stays); close it.

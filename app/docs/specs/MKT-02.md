# MKT-02 Consent and compliance (Marketing › Audience: MKX1 Do-Not-Contact List; Setup: MKG1 Marketing Settings; public UNS1 Unsubscribe)
_Written from the rules as built and tested, 8 Dec 2026. For review by the CA/legal panel._

## Consent (DPDP Act 2023)
- Each contact has consent per channel: Agreed, Opted out, or Not asked.
- Setting "Agreed" needs how they agreed (form, call, shop counter) and may carry proof. Every change is written to a consent record that cannot be changed or deleted (database guard).
- Opting out puts the address on the do-not-contact list for that channel. Agreeing again lifts it.
- Who gets what (used by campaigns from MKT-05): SMS and WhatsApp only to people who agreed (Meta requires opt-in; TRAI for promotional SMS). Email also to "Not asked" unless the setting "only to people who agreed" is on; never to "Opted out".

## Do-not-contact list (MKX1)
- Reasons: unsubscribed, replied STOP, bounced, complained, erased, added by hand. Nothing is ever sent to these, even after a fresh import.
- Only addresses added by hand or bounced can be taken off; opt-outs only by the person agreeing again.

## Unsubscribe (UNS1, no login)
- Every marketing email carries a personal link and the mail-app one-click header (RFC 8058). The page shows the company and the masked address, and lets the person stop email, SMS or WhatsApp.
- A reply that is one of the STOP words (default STOP, UNSUBSCRIBE, STOP ALL, UNSUB, बंद) stops that channel.

## Data requests
- **Export Their Data**: everything held about the person (contact, lists, consent record, messages) as a file.
- **Erase**: type ERASE. The contact goes, message text is blanked, and the email and mobile stay on the do-not-contact list only as one-way codes, so they are never messaged again. The consent record stays without the link to the person.

## Settings (MKG1)
- Sender name and postal address (email footer), quiet hours for promotional SMS and WhatsApp (default 21:00 to 10:00, TRAI allows 10 am to 9 pm), most messages a week per person (default 3), DLT entity ID, STOP words, double opt-in for sign-up forms.

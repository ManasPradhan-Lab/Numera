# MKT-04 Sending services (Marketing › Setup: MKP1 Sending Services; Reports: MKM1 Message Log)
_Written from the rules as built and tested, 8 Dec 2026._

- **Test mode** is what every channel uses until a service is set up: messages are logged as sent, nothing leaves Numera, no cost.
- **Email**: the company's own mail server from Settings › Email Settings (no extra cost).
- **SMS**: MSG91, Gupshup Enterprise, Kaleyra, Twilio. **WhatsApp**: Meta Cloud API, Interakt, WATI, Gupshup. The company signs up with the provider itself and enters its keys; keys are kept locked (AES-GCM) and never shown again. Cost per message is entered for estimates.
- The first service of a channel becomes its default. A service can be switched off.
- **Check Set-up** lists what is missing without sending anything (sending costs money).
- **Send Test** (on a template) sends one message to your own email or mobile through the default service; at most 30 an hour.
- **Delivery reports and replies**: each service has its own link to give the provider as webhook. Sent → delivered → read never steps back. A STOP reply marks the person opted out on that channel.
- The provider calls follow each provider's published API; check against your account before the first live send.
- **Message Log** (MKM1): every message with channel, address, text, status, error and the service used. Export.

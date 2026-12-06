# EDN-04 LAN multi-user on an office server (screen DSK1 This Computer)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- The owner can make one desktop the office server (DSK1, Make This the Office Server; takes effect on the next start). Numera then listens on the office network and shows the addresses for other computers (like http://192.168.1.10:4320).
- Other computers: install Numera and choose Use Office Server on the first page (the address is remembered; if the server cannot be reached the app offers to try again or use its own books), or open the address in a browser.
- Each person signs in with their own user and role, as online; several people work at once on the same books.
- Only office-network (private) addresses may connect: 10.x, 172.16–31.x, 192.168.x, 100.64–127.x, link-local and IPv6 private; anything else is refused.
- The database itself still listens only on the server computer.

## Points for the CA panel
- Connections on the office network are not encrypted (http). Is that acceptable for a closed office LAN, or should HTTPS with a local certificate be the default?

## Not yet
- Finding the server automatically on the network; HTTPS on the LAN.

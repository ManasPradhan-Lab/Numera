# EDN-03 Desktop with local data (Windows and Mac app; screen DSK1 This Computer, Settings > Setup)
_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## What it does
- An installed app (Electron window) that runs Numera with its own PostgreSQL 16 database inside the app. The books are kept on the computer: Windows %APPDATA%\Numera, Mac ~/Library/Application Support/Numera. No internet is needed for accounting.
- First start: makes the data folder, a random database password and session secret (config.json, readable only by the user), creates the database, applies all database changes, and asks for the owner's name, email (sign-in), password (10+ characters), business name, state and type of business. No demo data.
- Every start applies new database changes, so updating is installing the new version over the old one. The database listens on this computer only.
- Same screens, rules and reports as the online app. Daily backups inside Numera work as online; the data folder can also be copied.
- The AI helpers work on the desktop when the owner enters an Anthropic key on DSK1 (kept in config.json on that computer).
- Installers: GitHub Actions builds the Windows installer (.exe) and the Mac (Apple silicon) disk image on request. Checked here: the Linux build of the app starts, creates its database and serves the first-run page.
- npm run desktop runs the same thing from the source folder.

## Points for the CA panel
- No password reset by email on the desktop: the owner can reset other users; if the owner forgets theirs, the books need a support step. Acceptable?

## Not yet
- Code signing of the installers (needs a paid certificate): Windows shows a SmartScreen warning, macOS needs right-click > Open the first time.
- Intel Macs; automatic updates; USB-token digital signatures.

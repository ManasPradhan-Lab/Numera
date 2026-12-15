#!/bin/bash
# Install the Mac's nightly pull of the online database (launchd, 02:45 every day). Run once from ~/Numera-local/app.
set -euo pipefail
cd "$(dirname "$0")/../.."
APP=$(pwd); PL="$HOME/Library/LaunchAgents/com.numera.cloudbackup.plist"; mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PL" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.numera.cloudbackup</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$APP/deploy/oracle/pull-backup.sh</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>45</integer></dict>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/numera-cloudbackup.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/numera-cloudbackup.log</string>
</dict></plist>
P
launchctl unload "$PL" 2>/dev/null || true; launchctl load "$PL"
echo "Installed: nightly 02:45 pull to Smart Accounting/Numera backups/online (log ~/Library/Logs/numera-cloudbackup.log)"

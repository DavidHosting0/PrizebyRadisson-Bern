#!/bin/bash
# Sets up a Debian or Ubuntu computer as the print computer of prizebern.com.
# The page Admin → Drucker shows the complete command with the pairing code.
# Run it again without a code to update the program.
# The USB stick (stick/) runs it with PRIZEBERN_FILES = folder with these files.
set -euo pipefail

SERVER="${1:-}"
CODE="${2:-}"
FILES="${PRIZEBERN_FILES:-}"
APP=/opt/prizebern-print
DATA=/var/lib/prizebern-print
RUN_AS=prizebern-print
SCREEN_AS=prizebern-screen

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

# Everything is in a function, so a download that breaks off half-way runs nothing.
main() {
  [ "$(id -u)" = 0 ] || fail "Bitte mit sudo ausführen."
  [ -n "$SERVER" ] || fail "Die Adresse fehlt. Bitte den Befehl von der Seite «Drucker» kopieren."
  command -v apt-get >/dev/null || fail "Dieses Programm braucht Debian oder Ubuntu."
  # A computer with its own desktop keeps it; only without one the screen belongs to us.
  local screen=1
  [ ! -e /etc/systemd/system/display-manager.service ] || screen=0

  say "1/5 Programme installieren (dauert ein paar Minuten)"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q </dev/null
  # "cups-browsed-" = leave it out: it would add every network printer of the hotel.
  apt-get install -y -q ca-certificates curl nodejs cups cups-client cups-filters ipp-usb avahi-daemon \
    printer-driver-all unattended-upgrades cups-browsed- </dev/null
  node -e 'process.exit(parseInt(process.versions.node, 10) >= 18 ? 0 : 1)' \
    || fail "Node.js ist zu alt. Bitte Debian 13 verwenden."

  say "2/5 Druckdienst einstellen"
  # Printed documents hold guest data: CUPS must not keep them. Only this computer may print.
  # A printer without paper is tried again instead of being switched off for good.
  cupsctl --no-share-printers --no-remote-admin --no-remote-any \
    PreserveJobFiles=No PreserveJobHistory=3600 ErrorPolicy=retry-current-job
  systemctl enable --now cups ipp-usb avahi-daemon >/dev/null 2>&1 || true
  # Security updates by themselves, every day. Without this file Debian only installs the program for it.
  printf '%s\n' 'APT::Periodic::Update-Package-Lists "1";' 'APT::Periodic::Unattended-Upgrade "1";' >/etc/apt/apt.conf.d/20auto-upgrades
  # The computer must never go to sleep.
  systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target >/dev/null 2>&1

  say "3/5 Druckprogramm installieren"
  id "$RUN_AS" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$RUN_AS"
  install -d -m 755 "$APP"
  install -d -m 700 -o "$RUN_AS" -g "$RUN_AS" "$DATA"
  local file
  for file in agent.mjs screen.mjs screen.html control.sh; do fetch "$file"; done
  node --check "$APP/new.agent.mjs" && node --check "$APP/new.screen.mjs" && bash -n "$APP/new.control.sh" \
    || fail "Das Druckprogramm wurde nicht richtig geladen. Bitte nochmals versuchen."
  for file in agent.mjs screen.mjs screen.html control.sh; do mv "$APP/new.$file" "$APP/$file"; done
  write_units
  systemctl daemon-reload

  say "4/5 Mit prizebern.com koppeln"
  if [ -n "$CODE" ]; then
    runuser -u "$RUN_AS" -- env PRINT_SERVER="$SERVER" node "$APP/agent.mjs" pair "$SERVER" "$CODE" </dev/null || fail "Das Koppeln hat nicht geklappt."
  elif [ -f "$DATA/station.json" ]; then
    echo "Schon gekoppelt."
  elif [ -n "$FILES" ] && [ -f "$FILES/druck-pc.json" ]; then
    # The program pairs itself, and tries again as long as there is no internet.
    install -m 600 -o "$RUN_AS" -g "$RUN_AS" "$FILES/druck-pc.json" "$DATA/verbindung.json"
    echo "Verbindet sich mit der Datei vom USB-Stick."
  else
    echo "Noch kein Code. Er lässt sich am Bildschirm dieses PCs eingeben."
  fi

  say "5/5 Drucker einrichten"
  systemctl enable prizebern-print prizebern-control.path prizebern-control.timer prizebern-restart.timer >/dev/null 2>&1
  systemctl restart prizebern-print
  sleep 5
  bash "$APP/control.sh"
  systemctl restart prizebern-control.path prizebern-control.timer prizebern-restart.timer

  # Last, and never fatal: the computer prints without a screen too.
  if [ "$screen" = 1 ]; then set_up_screen || echo "Die Anzeige konnte nicht eingerichtet werden. Drucken geht trotzdem."; fi
  say "Fertig. Auf der Seite «Drucker» sollte dieser PC jetzt online sein."
}

fetch() {
  if [ -n "$FILES" ]; then
    install -m 644 "$FILES/$1" "$APP/new.$1"
  else
    curl -fsSL "$SERVER/print/station/$1" -o "$APP/new.$1" </dev/null
    chmod 644 "$APP/new.$1"
  fi
}

write_units() {
  cat >/etc/systemd/system/prizebern-print.service <<UNIT
[Unit]
Description=PrizeBern print computer
After=network-online.target cups.service
Wants=network-online.target cups.service
StartLimitIntervalSec=0

[Service]
User=$RUN_AS
Environment=PRINT_SERVER=$SERVER
ExecStart=/usr/bin/node $APP/agent.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
UNIT

  # The part that needs root: new printers, restart, switch off. See control.sh.
  cat >/etc/systemd/system/prizebern-control.service <<UNIT
[Unit]
Description=PrizeBern print computer: printers and power
After=cups.service
StartLimitIntervalSec=0

[Service]
Type=oneshot
ExecStart=/bin/bash $APP/control.sh
UNIT
  cat >/etc/systemd/system/prizebern-control.path <<UNIT
[Unit]
Description=PrizeBern print computer: requests from its screen

[Path]
PathExistsGlob=$DATA/request-*

[Install]
WantedBy=multi-user.target
UNIT
  cat >/etc/systemd/system/prizebern-control.timer <<UNIT
[Unit]
Description=PrizeBern print computer: look for new printers

[Timer]
OnActiveSec=60
OnUnitInactiveSec=60

[Install]
WantedBy=timers.target
UNIT

  # It runs day and night. A restart once a week also puts updates of the system core to use.
  # Not in the middle of a print: waits up to 15 minutes for the printers.
  cat >/etc/systemd/system/prizebern-restart.service <<'UNIT'
[Unit]
Description=PrizeBern print computer: weekly restart

[Service]
Type=oneshot
ExecStartPre=-/usr/bin/timeout 900 /bin/sh -c 'while lpstat -o | grep -q .; do sleep 10; done'
ExecStart=/usr/bin/systemctl --no-block reboot
UNIT
  cat >/etc/systemd/system/prizebern-restart.timer <<'UNIT'
[Unit]
Description=PrizeBern print computer: weekly restart

[Timer]
OnCalendar=Tue 05:00
AccuracySec=1min

[Install]
WantedBy=timers.target
UNIT
}

# A monitor is optional: with one plugged in, it shows the page of screen.mjs.
set_up_screen() {
  say "Anzeige einrichten"
  apt-get install -y -q --no-install-recommends cage chromium fonts-inter fonts-dejavu-core libgl1-mesa-dri </dev/null || return 1
  id "$SCREEN_AS" >/dev/null 2>&1 || useradd --system --user-group --create-home --home-dir "/var/lib/$SCREEN_AS" --shell /usr/sbin/nologin "$SCREEN_AS" || return 1
  cat >/etc/systemd/system/prizebern-screen.service <<UNIT
[Unit]
Description=PrizeBern print computer: its screen
After=prizebern-print.service prizebern-setup.service systemd-user-sessions.service systemd-logind.service getty@tty1.service
Wants=systemd-logind.service
Conflicts=getty@tty1.service
StartLimitIntervalSec=0

[Service]
User=$SCREEN_AS
PAMName=login
TTYPath=/dev/tty1
TTYReset=yes
TTYVHangup=yes
TTYVTDisallocate=yes
StandardInput=tty-fail
StandardOutput=journal
StandardError=journal
UtmpIdentifier=tty1
UtmpMode=user
Environment=XKB_DEFAULT_LAYOUT=ch
ExecStartPre=/usr/bin/curl -fs --retry 60 --retry-delay 1 --retry-all-errors -o /dev/null http://127.0.0.1:8640/
ExecStart=/usr/bin/cage -s -- /usr/bin/chromium --kiosk --ozone-platform=wayland --incognito --no-first-run --password-store=basic --disable-features=Translate http://127.0.0.1:8640/
Restart=always
RestartSec=10
# Printing comes first if memory runs out.
OOMScoreAdjust=800

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable prizebern-screen >/dev/null 2>&1
  systemctl --no-block restart prizebern-screen
}

main

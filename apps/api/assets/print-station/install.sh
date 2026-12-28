#!/bin/bash
# Sets up a Debian or Ubuntu computer as the print computer of prizebern.com.
# The page Admin → Drucker shows the complete command with the pairing code.
# Run it again without a code to update the program.
set -euo pipefail

SERVER="${1:-}"
CODE="${2:-}"
APP=/opt/prizebern-print
DATA=/var/lib/prizebern-print
RUN_AS=prizebern-print

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

# Everything is in a function, so a download that breaks off half-way runs nothing.
main() {
  [ "$(id -u)" = 0 ] || fail "Bitte mit sudo ausführen."
  [ -n "$SERVER" ] || fail "Die Adresse fehlt. Bitte den Befehl von der Seite «Drucker» kopieren."
  command -v apt-get >/dev/null || fail "Dieses Programm braucht Debian oder Ubuntu."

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
  # The computer must never go to sleep.
  systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target >/dev/null 2>&1

  say "3/5 Druckprogramm installieren"
  id "$RUN_AS" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$RUN_AS"
  install -d -m 755 "$APP"
  install -d -m 700 -o "$RUN_AS" -g "$RUN_AS" "$DATA"
  curl -fsSL "$SERVER/print/station/agent.mjs" -o "$APP/new.mjs" </dev/null
  node --check "$APP/new.mjs" || fail "Das Druckprogramm wurde nicht richtig geladen. Bitte nochmals versuchen."
  chmod 644 "$APP/new.mjs"
  mv "$APP/new.mjs" "$APP/agent.mjs"

  cat >/etc/systemd/system/prizebern-print.service <<UNIT
[Unit]
Description=PrizeBern print computer
After=network-online.target cups.service
Wants=network-online.target cups.service
StartLimitIntervalSec=0

[Service]
User=$RUN_AS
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
  systemctl daemon-reload

  say "4/5 Mit prizebern.com koppeln"
  if [ -n "$CODE" ]; then
    runuser -u "$RUN_AS" -- node "$APP/agent.mjs" pair "$SERVER" "$CODE" </dev/null || fail "Das Koppeln hat nicht geklappt."
  elif [ ! -f "$DATA/station.json" ]; then
    fail "Der Kopplungscode fehlt. Bitte den Befehl von der Seite «Drucker» kopieren."
  else
    echo "Schon gekoppelt."
  fi

  say "5/5 USB-Drucker einrichten"
  add_usb_printers

  systemctl enable prizebern-print >/dev/null 2>&1
  systemctl restart prizebern-print
  say "Fertig. Auf der Seite «Drucker» sollte dieser PC jetzt online sein."
}

# Modern USB printers need no driver: ipp-usb shows them like a network printer, "(USB)" in
# the name. Printers elsewhere in the hotel are left alone.
add_usb_printers() {
  sleep 5
  local uri name found=0
  while read -r uri; do
    [ -n "$uri" ] || continue
    name="$(printf '%s' "$uri" | sed -E 's#^ipps?://##; s#\._ipps?\..*$##; s#%20# #g; s#%[0-9A-Fa-f]{2}#_#g; s#\(USB\)##; s#[^A-Za-z0-9]+#_#g; s#^_+|_+$##g')"
    if lpstat -v "$name" >/dev/null 2>&1; then
      echo "Schon da: $name"
    elif lpadmin -p "$name" -E -v "$uri" -m everywhere -o media=iso_a4_210x297mm </dev/null; then
      echo "Eingerichtet: $name"
    else
      echo "Konnte $name nicht einrichten."
      continue
    fi
    found=$((found + 1))
  done < <(driverless 2>/dev/null | grep -iE '(\(|%28)USB(\)|%29)' || true)

  if [ "$found" = 0 ]; then
    echo "Kein Drucker wurde automatisch erkannt. Diese USB-Geräte sind angeschlossen:"
    lpinfo --include-schemes usb,hp,hpfax -v 2>/dev/null || true
    echo "Bitte diese Ausgabe weitergeben, dann braucht der Drucker einen eigenen Treiber."
  fi
}

main

#!/bin/bash
# The part of the print computer that needs root. Runs every minute, and at once when the
# program asks for something with a file request-<what> (it runs without any rights itself).
set -uo pipefail

DATA=/var/lib/prizebern-print
UNKNOWN="$DATA/ohne-treiber"

take() {
  [ -e "$DATA/request-$1" ] || return 1
  rm -f "$DATA/request-$1"
}

main() {
  if take poweroff; then systemctl poweroff; return; fi
  if take reboot; then systemctl reboot; return; fi
  if take printers; then resume_printers; fi
  add_driverless_printers
  add_driver_printers
}

queue_name() { printf '%s' "$1" | sed -E 's#%20# #g; s#%[0-9A-Fa-f]{2}#_#g; s#\(USB\)##; s#[^A-Za-z0-9]+#_#g; s#^_+|_+$##g'; }
have_queue() { lpstat -v "$1" >/dev/null 2>&1; }

resume_printers() {
  local name
  while read -r name; do
    [ -n "$name" ] && cupsenable "$name" && cupsaccept "$name"
  done < <(lpstat -e 2>/dev/null)
}

# Modern USB printers need no driver: ipp-usb shows them like a network printer, "(USB)" in
# the name. Printers elsewhere in the hotel are left alone.
add_driverless_printers() {
  local uri name
  while read -r uri; do
    [ -n "$uri" ] || continue
    name="$(queue_name "$(printf '%s' "$uri" | sed -E 's#^ipps?://##; s#\._ipps?\..*$##; s#%28USB%29#(USB)#I')")"
    have_queue "$name" && continue
    if lpadmin -p "$name" -E -v "$uri" -m everywhere -o media=iso_a4_210x297mm </dev/null; then
      echo "Eingerichtet: $name"
    else
      echo "Konnte $name nicht einrichten."
    fi
  done < <(driverless 2>/dev/null | grep -iE '(\(|%28)USB(\)|%29)')
}

# Serial numbers of the USB printers above, which the older way must not add a second time.
driverless_serials() {
  udevadm info --export-db 2>/dev/null | awk -v RS= '/ID_USB_INTERFACES=[^\n]*:070104:/ && match($0, /ID_SERIAL_SHORT=[^\n]+/) { print substr($0, RSTART + 16, RLENGTH - 16) }' | sort -u
}

# Older USB printers: with the driver that fits best among those Debian has.
add_driver_printers() {
  local uri info id name driver serial skip known unknown=""
  known="$(driverless_serials)"
  while IFS=$'\t' read -r uri info id; do
    [ -n "$uri" ] || continue
    skip=0
    while read -r serial; do
      if [ -n "$serial" ] && [[ "$uri" == *"serial=$serial"* ]]; then skip=1; fi
    done <<<"$known"
    [ "$skip" = 0 ] || continue
    name="$(queue_name "$info")"
    have_queue "$name" && continue
    driver="$(lpinfo --device-id "$id" -m 2>/dev/null | awk '$1 != "everywhere" && $1 != "raw" { print $1; exit }')"
    if [ -n "$driver" ] && lpadmin -p "$name" -E -v "$uri" -m "$driver" -o PageSize=A4 </dev/null; then
      echo "Eingerichtet: $name mit $driver"
    else
      unknown+="$info"$'\n'
    fi
  done < <(lpinfo --include-schemes usb -l -v 2>/dev/null | awk '
    function out() { if (uri ~ /^usb:/) printf "%s\t%s\t%s\n", uri, info, id }
    /^Device: uri = / { out(); uri = substr($0, 15); info = id = "" }
    /^ +info = / { sub(/^ +info = /, ""); info = $0 }
    /^ +device-id = / { sub(/^ +device-id = /, ""); id = $0 }
    END { out() }')

  # For the screen: plugged in, but Debian has no driver for it.
  if [ -n "$unknown" ]; then
    [ "$(cat "$UNKNOWN" 2>/dev/null)" = "${unknown%$'\n'}" ] || echo "Kein Treiber: $unknown"
    printf '%s' "$unknown" >"$UNKNOWN.neu" && chmod 644 "$UNKNOWN.neu" && mv "$UNKNOWN.neu" "$UNKNOWN"
  else
    rm -f "$UNKNOWN"
  fi
}

main

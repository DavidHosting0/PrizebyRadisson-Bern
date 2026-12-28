#!/bin/sh
# Runs in the installer, before anything is changed: stops on the computer the stick was
# made on (gesperrt.txt: its mainboard number and its disks). Without the list it stops too.
LIST=/cdrom/druck-pc/gesperrt.txt
lower() { tr 'A-Z' 'a-z' | tr -d ' \r'; }

locked() {
  [ -s "$LIST" ] || return 0
  lower <"$LIST" >/tmp/gesperrt
  for file in /sys/class/dmi/id/product_uuid /sys/block/*/wwid /sys/block/*/device/wwid; do
    [ -r "$file" ] || continue
    id="$(lower <"$file")"
    [ -n "$id" ] || continue
    grep -qxF "$id" /tmp/gesperrt && return 0
  done
  return 1
}

if locked; then
  . /cdrom/druck-pc/meldung.sh
  stop_here "Dieser PC ist geschützt" "Der Stick wurde auf diesem PC gemacht und installiert hier nichts."
fi

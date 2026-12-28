#!/bin/sh
# Runs in the installer just before the disk is divided up. One built-in disk: takes it.
# Several: the installer asks which one. Disks on USB are never chosen.
sh /cdrom/druck-pc/sperre.sh

disks=""
count=0
for disk in $(list-devices disk); do
  name="${disk#/dev/}"
  case "$(readlink -f "/sys/block/$name")" in */usb[0-9]*) continue ;; esac
  [ "$(cat "/sys/block/$name/removable" 2>/dev/null)" != 1 ] || continue
  # 512-byte blocks; Debian with everything needs about 6 GB.
  [ "$(cat "/sys/block/$name/size")" -ge 16000000 ] || continue
  disks="$disks $disk"
  count=$((count + 1))
done
logger -t druck-pc "built-in disks:$disks"

if [ "$count" = 0 ]; then
  . /cdrom/druck-pc/meldung.sh
  stop_here "Keine Festplatte gefunden" "In diesem PC wurde keine eingebaute Festplatte mit genug Platz gefunden."
elif [ "$count" = 1 ]; then
  debconf-set partman-auto/disk "${disks# }"
fi

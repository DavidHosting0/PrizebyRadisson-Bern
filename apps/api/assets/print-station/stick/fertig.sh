#!/bin/sh
# Runs at the end of the installer: puts our files on the new system, which sets itself up at
# its first start (setup.sh), and marks the stick as used.
set -e
FROM=/cdrom/druck-pc
TO=/target/opt/prizebern-setup

# Otherwise the installer may ask for the "CD" when it adds a last package after this script.
sed -i '/^deb.* cdrom:/d' /target/etc/apt/sources.list

mkdir -p "$TO"
chmod 700 "$TO"
for file in install.sh agent.mjs screen.mjs screen.html control.sh setup.sh server.txt; do cp "$FROM/$file" "$TO/$file"; done
# The newest one: a browser calls the second download "druck-pc (1).json".
file="$(ls -t /cdrom/druck-pc*.json 2>/dev/null | head -n 1)"
if [ -n "$file" ]; then cp "$file" "$TO/druck-pc.json"; fi
cp "$FROM/prizebern-setup.service" /target/etc/systemd/system/prizebern-setup.service
chmod 644 /target/etc/systemd/system/prizebern-setup.service
in-target systemctl enable prizebern-setup.service

mount -o remount,rw /cdrom && date >/cdrom/druck-pc/benutzt.txt && sync && mount -o remount,ro /cdrom || logger -t druck-pc "could not mark the stick as used"

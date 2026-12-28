#!/bin/bash
# First start of the new print computer: installs the print program, and tries again until it works.
HERE=/opt/prizebern-setup
printf '\n\nDer Druck-PC richtet sich fertig ein. Bitte nicht ausschalten.\n'
until PRIZEBERN_FILES="$HERE" bash "$HERE/install.sh" "$(cat "$HERE/server.txt")"; do
  printf '\nDas hat noch nicht geklappt. Ist das Netzwerkkabel eingesteckt? Nächster Versuch in 30 Sekunden.\n'
  sleep 30
done
systemctl disable prizebern-setup.service
# Holds the one-time code for the website.
rm -rf "$HERE" /etc/systemd/system/prizebern-setup.service

# Shows a message in the installer and switches the computer off. Nothing was changed on it.
# Use: . /cdrom/druck-pc/meldung.sh; stop_here "title" "text"
stop_here() {
  debconf-loadtemplate druck-pc /cdrom/druck-pc/meldung.templates
  . /usr/share/debconf/confmodule
  db_subst druck-pc/meldung TITEL "$1"
  db_subst druck-pc/meldung TEXT "$2 Es wurde nichts gelöscht. Mit der Eingabetaste schaltet der PC aus. Danach den Stick herausziehen."
  db_fset druck-pc/meldung seen false
  db_input critical druck-pc/meldung || true
  db_go || true
  poweroff
  # The installer must not go on while the computer switches off.
  while :; do sleep 60; done
}

#!/bin/sh
# Instala Mandy Ligera para tu usuario, sin sudo: la copia a ~/apps/mandy-ligera y pone su icono en el menú y el escritorio.
# Tus perfiles están en ~/.config/Mandy Ligera y no se tocan. Para actualizarla, ejecuta el de la versión nueva.
#
#   ./instalar.sh                    instala o actualiza
#   ./instalar.sh --traer-perfiles   además copia aquí los perfiles que ya tienes en Mandy (los de Mandy se quedan como están)
set -eu
from="$(cd "$(dirname "$0")" && pwd)"
to="$HOME/apps/mandy-ligera"
config="${XDG_CONFIG_HOME:-$HOME/.config}"
if [ "${1:-}" = --traer-perfiles ]; then
  if [ ! -f "$config/Mandy/chord.db" ]; then
    echo "No hay perfiles de Mandy en $config/Mandy." >&2
    exit 1
  fi
  if [ -e "$config/Mandy Ligera" ]; then
    echo "Mandy Ligera ya tiene sus propios perfiles en $config/Mandy Ligera: no los sustituyo." >&2
    exit 1
  fi
  # Chromium deja este enlace mientras está abierta: nombre-del-equipo-<proceso>.
  open="$(readlink "$config/Mandy/SingletonLock" 2> /dev/null || true)"
  if [ -n "$open" ] && kill -0 "${open##*-}" 2> /dev/null; then
    echo 'Mandy está abierta: ciérrala y vuelve a ejecutar esto.' >&2
    exit 1
  fi
fi
if [ "$from" != "$to" ]; then
  if pgrep -u "$(id -u)" -f "^$to/mandy-ligera" > /dev/null; then
    echo 'Mandy Ligera está abierta: ciérrala y vuelve a ejecutar esto.' >&2
    exit 1
  fi
  mkdir -p "$HOME/apps"
  rm -rf "$to.nueva"
  cp -a "$from" "$to.nueva"
  rm -rf "$to"
  mv "$to.nueva" "$to"
fi
if [ "${1:-}" = --traer-perfiles ]; then
  cp -a "$config/Mandy" "$config/Mandy Ligera.copia"
  rm -f "$config/Mandy Ligera.copia"/Singleton*
  mv "$config/Mandy Ligera.copia" "$config/Mandy Ligera"
  echo 'Perfiles copiados.'
fi
id=com.mandyos.MandyLigera.desktop
menu="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$menu"
cat > "$menu/$id" <<EOF
[Desktop Entry]
Type=Application
Name=Mandy Ligera
Comment=Perfiles antidetect
Exec="$to/mandy-ligera"
Icon=$to/mandy-ligera.png
StartupWMClass=com.mandyos.MandyLigera
Categories=Network;WebBrowser;
Terminal=false
EOF
chmod +x "$menu/$id"
desktop="$(xdg-user-dir DESKTOP 2> /dev/null || echo "$HOME/Desktop")"
if [ -d "$desktop" ] && [ "$desktop" != "$HOME" ]; then
  cp "$menu/$id" "$desktop/$id"
  chmod +x "$desktop/$id"
  # XFCE pregunta si te fías del icono, salvo que lleve su propia suma.
  gio set -t string "$desktop/$id" metadata::xfce-exe-checksum "$(sha256sum "$desktop/$id" | cut -d' ' -f1)" 2> /dev/null || true
fi
echo "Lista: $to/mandy-ligera"

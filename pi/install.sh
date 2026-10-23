#!/usr/bin/env bash
# Sets up the CareLink services on the Raspberry Pi (no sudo needed).
# Run from the folder holding carelink_env.py and the two .service files:
#   MQTT_PASSWORD='mosquitto-password' bash install.sh
set -euo pipefail

: "${MQTT_PASSWORD:?Set MQTT_PASSWORD to the Mosquitto password for user carelink}"
SRC="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/carelink"
UNITS="$HOME/.config/systemd/user"

mkdir -p "$APP" "$UNITS"
[ "$SRC" = "$APP" ] || cp "$SRC/carelink_env.py" "$APP/"

# Python environment for the DHT22 publisher.
[ -d "$APP/venv" ] || python3 -m venv --system-site-packages "$APP/venv"
"$APP/venv/bin/pip" install -q adafruit-blinka adafruit-circuitpython-dht paho-mqtt

# Secrets stay out of the unit file.
umask 077
printf 'MQTT_PASSWORD=%s\n' "$MQTT_PASSWORD" > "$APP/carelink-env.env"
umask 022

cp "$SRC/carelink-env.service" "$SRC/zigbee2mqtt.service" "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable --now zigbee2mqtt carelink-env

# User services keep running after logout and start at boot.
loginctl enable-linger "$USER"

systemctl --user --no-pager status zigbee2mqtt carelink-env | grep -E '●|Active:'
echo "Logs: journalctl --user -u carelink-env -f"

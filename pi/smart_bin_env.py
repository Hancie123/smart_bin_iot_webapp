#!/usr/bin/env python3
"""
Smart Bin environment publisher for the Raspberry Pi.

Reads a DHT22 every few seconds and publishes the median of the last minute to MQTT as
    topic:   smart_bin/env/<ROOM>
    payload: {"temperature": 21.4, "humidity": 48.2}
which `php artisan smart_bin:mqtt-listen` stores as device "dht22_<ROOM>".

Configuration comes from environment variables (see smart-bin-env.service):
    MQTT_HOST, MQTT_PORT, MQTT_USERNAME, MQTT_PASSWORD, ROOM, DHT_PIN, PUBLISH_SECONDS
"""

import json
import os
import signal
import statistics
import sys
import time

import adafruit_dht
import board
import paho.mqtt.client as mqtt

MQTT_HOST = os.environ.get("MQTT_HOST", "localhost")
MQTT_PORT = int(os.environ.get("MQTT_PORT", "1883"))
MQTT_USERNAME = os.environ.get("MQTT_USERNAME", "smart_bin")
MQTT_PASSWORD = os.environ.get("MQTT_PASSWORD", "")
ROOM = os.environ.get("ROOM", "bedroom")
DHT_PIN = os.environ.get("DHT_PIN", "D4")
PUBLISH_SECONDS = int(os.environ.get("PUBLISH_SECONDS", "60"))
READ_SECONDS = 3  # the DHT22 can't be read faster than every 2 seconds

TOPIC = f"smart_bin/env/{ROOM}"

# Readings outside these limits are glitches, not weather.
VALID_TEMPERATURE = (-20.0, 60.0)
VALID_HUMIDITY = (0.0, 100.0)

running = True


def stop(*_):
    global running
    running = False


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)


def log(message):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), message, flush=True)


def connect():
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"smart-bin-env-{ROOM}")
    client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD)
    client.on_connect = lambda c, u, f, rc, p: log(f"MQTT connected to {MQTT_HOST}:{MQTT_PORT} ({rc})")
    client.on_disconnect = lambda c, u, f, rc, p: log(f"MQTT disconnected ({rc}), retrying")
    client.reconnect_delay_set(min_delay=1, max_delay=30)
    client.connect_async(MQTT_HOST, MQTT_PORT, keepalive=60)
    client.loop_start()  # background thread; reconnects automatically
    return client


def main():
    dht = adafruit_dht.DHT22(getattr(board, DHT_PIN), use_pulseio=False)
    client = connect()
    log(f"Publishing {TOPIC} every {PUBLISH_SECONDS}s")

    temperatures, humidities = [], []
    failures = 0
    next_publish = time.monotonic() + PUBLISH_SECONDS

    while running:
        try:
            t, h = dht.temperature, dht.humidity
            if t is not None and h is not None and VALID_TEMPERATURE[0] <= t <= VALID_TEMPERATURE[1] and VALID_HUMIDITY[0] <= h <= VALID_HUMIDITY[1]:
                temperatures.append(t)
                humidities.append(h)
        except RuntimeError:
            # Checksum errors and "sensor not found" happen now and then on a DHT22.
            failures += 1
        except Exception as e:  # the driver can get stuck; recreate it
            log(f"DHT22 error, reinitialising: {e}")
            dht.exit()
            time.sleep(2)
            dht = adafruit_dht.DHT22(getattr(board, DHT_PIN), use_pulseio=False)

        if time.monotonic() >= next_publish:
            if temperatures:
                # The median ignores the odd spike from a bad read.
                payload = {
                    "temperature": round(statistics.median(temperatures), 1),
                    "humidity": round(statistics.median(humidities), 1),
                }
                result = client.publish(TOPIC, json.dumps(payload), qos=1)
                log(f"{TOPIC} {payload} ({len(temperatures)} reads, {failures} failed, mqtt rc={result.rc})")
            else:
                log(f"No valid readings in the last {PUBLISH_SECONDS}s ({failures} failed). Check the wiring.")

            temperatures, humidities, failures = [], [], 0
            next_publish += PUBLISH_SECONDS

        time.sleep(READ_SECONDS)

    log("Stopping")
    dht.exit()
    client.loop_stop()
    client.disconnect()
    return 0


if __name__ == "__main__":
    sys.exit(main())

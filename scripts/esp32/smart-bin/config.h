#pragma once

/*
 * Build-time settings for the Smart Bin firmware. Things that differ per site (server URL,
 * enrollment key, Wi-Fi, network mode, SIM APN) are set on the phone setup page instead.
 * Pin defaults suit a LilyGO T-SIM7600 (ESP32-WROVER); check them against your board.
 */

// ---- Firmware ------------------------------------------------------------------------------
#define FIRMWARE_VERSION "1.0.0"
#define DEVICE_MODEL "ESP32"

// ---- Timing --------------------------------------------------------------------------------
#define READING_INTERVAL_SECONDS 300      // deep sleep between readings
#define GPS_EVERY_N_READINGS 12           // bins don't move; a GPS fix every hour saves power
#define WIFI_CONNECT_TIMEOUT_MS 15000
#define CELL_NETWORK_TIMEOUT_MS 60000
#define HTTP_TIMEOUT_MS 20000

// ---- Setup portal --------------------------------------------------------------------------
// Opens on first boot, or when SETUP_BUTTON_PIN is held low while the board resets.
#define SETUP_BUTTON_PIN 0                // the BOOT button on most boards
#define SETUP_AP_PASSWORD "smartbin-setup" // 8+ characters; change it
#define SETUP_PORTAL_TIMEOUT_SECONDS 300

// ---- Cellular modem ------------------------------------------------------------------------
// Pick exactly one. It must be defined before TinyGsmClient.h is included.
#define TINY_GSM_MODEM_SIM7600            // 4G LTE
// #define TINY_GSM_MODEM_SIM7080         // LTE-M / NB-IoT
// #define TINY_GSM_MODEM_SIM7000         // LTE-M / NB-IoT
#define TINY_GSM_RX_BUFFER 1024

#define MODEM_BAUD 115200
#define MODEM_TX_PIN 27
#define MODEM_RX_PIN 26
#define MODEM_PWRKEY_PIN 4
#define MODEM_PWRKEY_ACTIVE HIGH          // LilyGO boards drive PWRKEY through a transistor
#define MODEM_PWRKEY_PULSE_MS 1000
#define MODEM_POWER_ON_PIN 12             // -1 when the board has no modem power switch
#define DEFAULT_APN "internet"

// ---- Sensors: comment out any the bin doesn't have -----------------------------------------
#define HAS_ULTRASONIC                    // HC-SR04 / JSN-SR04T
#define ULTRASONIC_TRIG_PIN 18
#define ULTRASONIC_ECHO_PIN 19            // a 5 V echo needs a divider (1k / 2k) to 3.3 V

#define HAS_DS18B20                       // temperature
#define DS18B20_PIN 21                    // 4.7k pull-up to 3.3 V

#define HAS_GAS                           // MQ-135 analog output
#define GAS_ADC_PIN 39                    // ADC1 only: ADC2 pins stop working while Wi-Fi is on
#define GAS_DIVIDER 1.5f                  // divider on AO to keep it under 3.3 V (e.g. 10k / 20k)
#define GAS_SUPPLY_V 5.0f
#define GAS_RL_KOHM 10.0f                 // load resistor on the module
#define GAS_R0_KOHM 76.63f                // calibrate in clean air for real numbers

#define HAS_GPS                           // NEO-6M or similar on UART2
#define GPS_RX_PIN 33
#define GPS_TX_PIN 32
#define GPS_BAUD 9600
#define GPS_FIX_TIMEOUT_MS 30000

#define HAS_TILT                          // tilt/tamper switch to GND
#define TILT_PIN 22

#define HAS_BATTERY
#define BATTERY_ADC_PIN 35
#define BATTERY_DIVIDER 2.0f
#define BATTERY_EMPTY_V 3.3f
#define BATTERY_FULL_V 4.2f

/*
 * Smart Bin firmware for ESP32, over Wi-Fi or a cellular modem (SIM7600 / SIM7080 / SIM7000).
 *
 * Both links talk to the same server API:
 *   POST /api/v1/devices/register   X-Enrollment-Key: <DEVICE_ENROLLMENT_KEY>, once
 *   POST /api/v1/device/readings    Authorization: Bearer <device token>, every wake
 *
 * Network mode (set on the setup page):
 *   auto - Wi-Fi when a saved network is in range, otherwise the SIM. Starts with whichever
 *          link worked last time, so a bin with no Wi-Fi nearby doesn't wait for it every wake.
 *   wifi - Wi-Fi only.   cell - SIM only.
 *
 * Setup: on first boot (or hold BOOT while pressing reset) the board opens a hotspot named
 * SmartBin-XXXXXX. Join it from a phone and fill in the server URL, the enrollment key (or a
 * device token issued on the bin's page), the network mode and the SIM APN, then the Wi-Fi
 * network. A cellular-only bin can leave Wi-Fi out: the settings are kept even when no
 * network connects. After registering, assign the device to a bin on the Devices page.
 *
 * Libraries (Arduino Library Manager): WiFiManager (tzapu), TinyGSM, ArduinoHttpClient,
 * ArduinoJson 7, ESP_SSLClient (mobizt), TinyGPSPlus, OneWire, DallasTemperature.
 */

#include "config.h"  // first: it picks the TinyGSM modem

#include <Arduino.h>
#include <algorithm>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <TinyGsmClient.h>
#include <ESP_SSLClient.h>
#include <ArduinoHttpClient.h>
#include <ArduinoJson.h>

#ifdef HAS_GPS
#include <TinyGPSPlus.h>
#endif
#ifdef HAS_DS18B20
#include <OneWire.h>
#include <DallasTemperature.h>
#endif

/*
 * Paste your server's root CA certificate (PEM) here to verify it, e.g. ISRG Root X1 for a
 * Let's Encrypt certificate. Left empty, HTTPS is still encrypted but the server is not verified.
 */
static const char ROOT_CA[] = "";

enum class Link : uint8_t { None, Wifi, Cellular };
enum class NetworkMode : uint8_t { Auto, WifiOnly, CellOnly };

struct Settings {
  String serverUrl;
  String enrollmentKey;
  String networkMode;
  String apn;
  String apnUser;
  String apnPass;
  String token;
};

struct ServerUrl {
  bool valid = false;
  bool secure = false;
  String host;
  uint16_t port = 0;
  String basePath;
};

// Kept through deep sleep.
RTC_DATA_ATTR Link lastWorkingLink = Link::None;
RTC_DATA_ATTR uint32_t wakeCount = 0;

Preferences prefs;
Link link = Link::None;

HardwareSerial ModemSerial(1);
TinyGsm modem(ModemSerial);
TinyGsmClient gsmClient(modem);
ESP_SSLClient cellSecure;
WiFiClient wifiPlain;
WiFiClientSecure wifiSecure;

#ifdef HAS_GPS
HardwareSerial GpsSerial(2);
TinyGPSPlus gps;
#endif
#ifdef HAS_DS18B20
OneWire oneWire(DS18B20_PIN);
DallasTemperature temperatureSensor(&oneWire);
#endif

// ---- Settings ------------------------------------------------------------------------------

Settings loadSettings() {
  prefs.begin("smartbin", true);
  Settings s;
  s.serverUrl = prefs.getString("server", "");
  s.enrollmentKey = prefs.getString("enroll", "");
  s.networkMode = prefs.getString("mode", "auto");
  s.apn = prefs.getString("apn", DEFAULT_APN);
  s.apnUser = prefs.getString("apnUser", "");
  s.apnPass = prefs.getString("apnPass", "");
  s.token = prefs.getString("token", "");
  prefs.end();
  return s;
}

void saveSettings(const Settings& s) {
  prefs.begin("smartbin", false);
  prefs.putString("server", s.serverUrl);
  prefs.putString("enroll", s.enrollmentKey);
  prefs.putString("mode", s.networkMode);
  prefs.putString("apn", s.apn);
  prefs.putString("apnUser", s.apnUser);
  prefs.putString("apnPass", s.apnPass);
  prefs.putString("token", s.token);
  prefs.end();
}

NetworkMode parseMode(String mode) {
  mode.trim();
  mode.toLowerCase();
  if (mode == "wifi") return NetworkMode::WifiOnly;
  if (mode == "cell" || mode == "cellular" || mode == "sim") return NetworkMode::CellOnly;
  return NetworkMode::Auto;
}

ServerUrl parseUrl(String url) {
  ServerUrl out;
  url.trim();
  if (url.startsWith("https://")) {
    out.secure = true;
    url = url.substring(8);
  } else if (url.startsWith("http://")) {
    url = url.substring(7);
  } else {
    return out;
  }

  int slash = url.indexOf('/');
  String hostPort = slash < 0 ? url : url.substring(0, slash);
  out.basePath = slash < 0 ? "" : url.substring(slash);
  while (out.basePath.endsWith("/")) {
    out.basePath.remove(out.basePath.length() - 1);
  }

  int colon = hostPort.indexOf(':');
  out.host = colon < 0 ? hostPort : hostPort.substring(0, colon);
  out.port = colon < 0 ? (out.secure ? 443 : 80) : hostPort.substring(colon + 1).toInt();
  out.valid = out.host.length() > 0 && out.port > 0;
  return out;
}

String deviceUid() {
  char uid[24];
  snprintf(uid, sizeof(uid), "esp32-%012llX", ESP.getEfuseMac());
  return String(uid);
}

// ---- Setup portal --------------------------------------------------------------------------

String trimmed(const char* value) {
  String s(value);
  s.trim();
  return s;
}

void runSetupPortal(Settings& s) {
  WiFiManager wm;
  WiFiManagerParameter server("server", "Server URL (https://your-domain)", s.serverUrl.c_str(), 120);
  WiFiManagerParameter enroll("enroll", "Enrollment key", s.enrollmentKey.c_str(), 80);
  WiFiManagerParameter token("token", "Device token (optional, from the bin's page)", "", 64);
  WiFiManagerParameter mode("mode", "Network: auto, wifi or cell", s.networkMode.c_str(), 8);
  WiFiManagerParameter apn("apn", "SIM APN", s.apn.c_str(), 40);
  WiFiManagerParameter apnUser("apnUser", "APN user (usually blank)", s.apnUser.c_str(), 32);
  WiFiManagerParameter apnPass("apnPass", "APN password (usually blank)", s.apnPass.c_str(), 32);

  wm.addParameter(&server);
  wm.addParameter(&enroll);
  wm.addParameter(&token);
  wm.addParameter(&mode);
  wm.addParameter(&apn);
  wm.addParameter(&apnUser);
  wm.addParameter(&apnPass);
  wm.setConfigPortalTimeout(SETUP_PORTAL_TIMEOUT_SECONDS);
  wm.setBreakAfterConfig(true);  // keep the settings even when no Wi-Fi connects (SIM-only bins)

  String apName = "SmartBin-" + deviceUid().substring(12);
  Serial.printf("Setup: join Wi-Fi \"%s\" (password %s) from a phone\n", apName.c_str(), SETUP_AP_PASSWORD);
  wm.startConfigPortal(apName.c_str(), SETUP_AP_PASSWORD);

  String newServer = trimmed(server.getValue());
  if (newServer.length() > 0) {
    if (newServer != s.serverUrl) {
      s.token = "";  // a token only works on the server that issued it
    }
    s.serverUrl = newServer;
  }
  s.enrollmentKey = trimmed(enroll.getValue());
  s.networkMode = trimmed(mode.getValue());
  s.apn = trimmed(apn.getValue());
  s.apnUser = trimmed(apnUser.getValue());
  s.apnPass = trimmed(apnPass.getValue());
  String newToken = trimmed(token.getValue());
  if (newToken.length() > 0) {
    s.token = newToken;
  }
  saveSettings(s);
  lastWorkingLink = Link::None;
}

// ---- Network -------------------------------------------------------------------------------

bool connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin();  // the network saved by the setup page
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < WIFI_CONNECT_TIMEOUT_MS) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("Wi-Fi: connected to %s, %d dBm\n", WiFi.SSID().c_str(), WiFi.RSSI());
    return true;
  }
  Serial.println("Wi-Fi: no saved network in range");
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  return false;
}

void powerModem(bool on) {
  if (MODEM_POWER_ON_PIN >= 0) {
    pinMode(MODEM_POWER_ON_PIN, OUTPUT);
    digitalWrite(MODEM_POWER_ON_PIN, on ? HIGH : LOW);
  }
}

bool connectCellular(const Settings& s) {
  powerModem(true);
  pinMode(MODEM_PWRKEY_PIN, OUTPUT);
  digitalWrite(MODEM_PWRKEY_PIN, !MODEM_PWRKEY_ACTIVE);
  delay(100);
  digitalWrite(MODEM_PWRKEY_PIN, MODEM_PWRKEY_ACTIVE);
  delay(MODEM_PWRKEY_PULSE_MS);
  digitalWrite(MODEM_PWRKEY_PIN, !MODEM_PWRKEY_ACTIVE);

  ModemSerial.begin(MODEM_BAUD, SERIAL_8N1, MODEM_RX_PIN, MODEM_TX_PIN);
  if (!modem.testAT(20000) || !modem.init()) {
    Serial.println("Cellular: modem not responding");
    return false;
  }
  if (modem.getSimStatus() != 1) {
    Serial.println("Cellular: SIM missing or locked");
    return false;
  }
  Serial.println("Cellular: waiting for the network...");
  if (!modem.waitForNetwork(CELL_NETWORK_TIMEOUT_MS)) {
    Serial.println("Cellular: no network");
    return false;
  }
  if (!modem.gprsConnect(s.apn.c_str(), s.apnUser.c_str(), s.apnPass.c_str())) {
    Serial.printf("Cellular: data connection failed (APN \"%s\")\n", s.apn.c_str());
    return false;
  }
  Serial.printf("Cellular: connected on %s\n", modem.getOperator().c_str());
  return true;
}

bool connectNetwork(const Settings& s) {
  NetworkMode mode = parseMode(s.networkMode);
  bool cellularFirst = mode == NetworkMode::CellOnly
    || (mode == NetworkMode::Auto && lastWorkingLink == Link::Cellular);

  for (int attempt = 0; attempt < 2; attempt++) {
    bool tryCellular = (attempt == 0) == cellularFirst;
    if (tryCellular && mode != NetworkMode::WifiOnly && connectCellular(s)) {
      link = Link::Cellular;
    } else if (!tryCellular && mode != NetworkMode::CellOnly && connectWifi()) {
      link = Link::Wifi;
    }
    if (link != Link::None) {
      lastWorkingLink = link;
      return true;
    }
  }
  return false;
}

int signalDbm() {
  if (link == Link::Wifi) {
    return WiFi.RSSI();
  }
  int csq = modem.getSignalQuality();  // 0-31, 99 = unknown
  return (csq > 0 && csq < 32) ? -113 + 2 * csq : 0;
}

// ---- HTTP ----------------------------------------------------------------------------------

Client& clientFor(const ServerUrl& url) {
  if (link == Link::Wifi) {
    if (!url.secure) return wifiPlain;
    if (strlen(ROOT_CA) > 0) {
      wifiSecure.setCACert(ROOT_CA);
    } else {
      wifiSecure.setInsecure();
    }
    return wifiSecure;
  }

  if (!url.secure) return gsmClient;
  // TLS runs on the ESP32 over the modem's plain TCP socket, so any modem works the same way.
  cellSecure.setClient(&gsmClient);
  cellSecure.setBufferSizes(16384, 512);
  if (strlen(ROOT_CA) > 0) {
    cellSecure.setCACert(ROOT_CA);
  } else {
    cellSecure.setInsecure();
  }
  return cellSecure;
}

int postJson(const ServerUrl& url, const String& path, const String& body,
             const char* headerName, const String& headerValue, String& response) {
  HttpClient http(clientFor(url), url.host.c_str(), url.port);
  http.setHttpResponseTimeout(HTTP_TIMEOUT_MS);

  http.beginRequest();
  if (http.post((url.basePath + path).c_str()) != 0) {
    http.stop();
    return -1;
  }
  http.sendHeader("Content-Type", "application/json");
  http.sendHeader("Accept", "application/json");
  http.sendHeader("Content-Length", (int) body.length());
  http.sendHeader(headerName, headerValue.c_str());
  http.beginBody();
  http.print(body);
  http.endRequest();

  int status = http.responseStatusCode();
  response = status > 0 ? http.responseBody() : "";
  http.stop();
  return status;
}

void addDeviceBlock(JsonObject device) {
  device["name"] = "SmartBin " + deviceUid().substring(12);
  device["model"] = String(DEVICE_MODEL) + (link == Link::Cellular ? " / cellular" : " / Wi-Fi");
  device["version"] = FIRMWARE_VERSION;
  JsonArray sensors = device["sensors"].to<JsonArray>();
#ifdef HAS_ULTRASONIC
  sensors.add("distance");
#endif
#ifdef HAS_DS18B20
  sensors.add("temperature");
#endif
#ifdef HAS_GAS
  sensors.add("gas");
#endif
#ifdef HAS_GPS
  sensors.add("gps");
#endif
#ifdef HAS_TILT
  sensors.add("tilt");
#endif
#ifdef HAS_BATTERY
  sensors.add("battery");
#endif
}

bool registerDevice(Settings& s, const ServerUrl& url) {
  if (s.enrollmentKey.isEmpty()) {
    Serial.println("Register: no enrollment key or device token; open setup to add one");
    return false;
  }

  JsonDocument request;
  request["uid"] = deviceUid();
  addDeviceBlock(request["device"].to<JsonObject>());
  String body;
  serializeJson(request, body);

  String response;
  int status = postJson(url, "/api/v1/devices/register", body, "X-Enrollment-Key", s.enrollmentKey, response);
  JsonDocument reply;
  deserializeJson(reply, response);

  if (status == 201 && reply["token"].is<const char*>()) {
    s.token = reply["token"].as<String>();
    saveSettings(s);
    Serial.println("Register: done; assign this device to a bin on the Devices page");
    return true;
  }
  if (status == 409) {
    Serial.println("Register: already registered but the token was lost; delete it on the Devices page");
  } else if (status == 403) {
    Serial.println("Register: enrollment key wrong, or registration is off on the server");
  } else {
    Serial.printf("Register: failed (%d) %s\n", status, response.c_str());
  }
  return false;
}

// ---- Sensors -------------------------------------------------------------------------------

#ifdef HAS_ULTRASONIC
float readDistanceCm() {
  pinMode(ULTRASONIC_TRIG_PIN, OUTPUT);
  pinMode(ULTRASONIC_ECHO_PIN, INPUT);
  float samples[5];
  int count = 0;
  for (int i = 0; i < 5; i++) {
    digitalWrite(ULTRASONIC_TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(ULTRASONIC_TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(ULTRASONIC_TRIG_PIN, LOW);
    unsigned long echoUs = pulseIn(ULTRASONIC_ECHO_PIN, HIGH, 30000UL);
    if (echoUs > 0) {
      samples[count++] = echoUs * 0.0343f / 2.0f;
    }
    delay(60);
  }
  if (count == 0) return -1;
  std::sort(samples, samples + count);
  return samples[count / 2];  // median: one bad echo off a bag doesn't swing the fill level
}
#endif

#ifdef HAS_GAS
float readGasPpm() {
  uint32_t millivolts = 0;
  for (int i = 0; i < 10; i++) {
    millivolts += analogReadMilliVolts(GAS_ADC_PIN);
    delay(5);
  }
  float sensorVolts = millivolts / 10.0f / 1000.0f * GAS_DIVIDER;
  if (sensorVolts < 0.05f) return -1;
  float rs = (GAS_SUPPLY_V - sensorVolts) / sensorVolts * GAS_RL_KOHM;
  return 116.6020682f * powf(rs / GAS_R0_KOHM, -2.769034857f);  // MQ-135 curve
}
#endif

#ifdef HAS_GPS
bool readGps(double& latitude, double& longitude) {
  GpsSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  unsigned long start = millis();
  while (millis() - start < GPS_FIX_TIMEOUT_MS) {
    while (GpsSerial.available()) {
      gps.encode(GpsSerial.read());
    }
    if (gps.location.isValid() && gps.location.age() < 2000) {
      latitude = gps.location.lat();
      longitude = gps.location.lng();
      return true;
    }
    delay(10);
  }
  return false;
}
#endif

/** Reads sensors before any radio is on: less noise on the ADC and less time with the radio powered. */
void readSensors(JsonDocument& doc) {
#ifdef HAS_ULTRASONIC
  float distance = readDistanceCm();
  if (distance > 0) doc["distance_cm"] = roundf(distance * 10) / 10;
#endif
#ifdef HAS_DS18B20
  temperatureSensor.begin();
  temperatureSensor.requestTemperatures();
  float celsius = temperatureSensor.getTempCByIndex(0);
  if (celsius != DEVICE_DISCONNECTED_C) doc["temperature"] = roundf(celsius * 10) / 10;
#endif
#ifdef HAS_GAS
  float ppm = readGasPpm();
  if (ppm >= 0) doc["gas"] = roundf(ppm);
#endif
#ifdef HAS_TILT
  pinMode(TILT_PIN, INPUT_PULLUP);
  doc["tilt"] = digitalRead(TILT_PIN) == LOW;
#endif
#ifdef HAS_BATTERY
  float volts = analogReadMilliVolts(BATTERY_ADC_PIN) / 1000.0f * BATTERY_DIVIDER;
  float percent = (volts - BATTERY_EMPTY_V) / (BATTERY_FULL_V - BATTERY_EMPTY_V) * 100;
  doc["battery"] = (int) constrain(percent, 0, 100);
#endif
#ifdef HAS_GPS
  double latitude, longitude;
  if (wakeCount % GPS_EVERY_N_READINGS == 1 && readGps(latitude, longitude)) {
    doc["lat"] = serialized(String(latitude, 6));
    doc["lng"] = serialized(String(longitude, 6));
  }
#endif
}

void sendReading(Settings& s, const ServerUrl& url, JsonDocument& doc) {
  doc["rssi"] = signalDbm();
  addDeviceBlock(doc["device"].to<JsonObject>());
  String body;
  serializeJson(doc, body);

  String response;
  int status = postJson(url, "/api/v1/device/readings", body, "Authorization", "Bearer " + s.token, response);

  if (status == 201 || status == 202) {
    Serial.printf("Reading sent (%d): %s\n", status, response.c_str());
  } else if (status == 401) {
    // Deleted on the Devices page: register again on the next wake.
    Serial.println("Reading refused: device token unknown, will register again");
    s.token = "";
    saveSettings(s);
  } else {
    Serial.printf("Reading failed (%d) %s\n", status, response.c_str());
  }
}

// ---- Main ----------------------------------------------------------------------------------

[[noreturn]] void sleepUntilNextReading() {
  if (link == Link::Cellular) {
    modem.gprsDisconnect();
    modem.poweroff();
  }
  powerModem(false);
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  Serial.printf("Sleeping %d s\n", READING_INTERVAL_SECONDS);
  Serial.flush();
  esp_sleep_enable_timer_wakeup((uint64_t) READING_INTERVAL_SECONDS * 1000000ULL);
  esp_deep_sleep_start();
}

void setup() {
  Serial.begin(115200);
  delay(200);
  wakeCount++;
  Serial.printf("\nSmart Bin %s, firmware %s, wake %lu\n", deviceUid().c_str(), FIRMWARE_VERSION, (unsigned long) wakeCount);

  Settings settings = loadSettings();
  pinMode(SETUP_BUTTON_PIN, INPUT_PULLUP);
  if (settings.serverUrl.isEmpty() || digitalRead(SETUP_BUTTON_PIN) == LOW) {
    runSetupPortal(settings);
  }

  ServerUrl url = parseUrl(settings.serverUrl);
  if (!url.valid) {
    Serial.println("No valid server URL; hold BOOT while pressing reset to open setup");
    sleepUntilNextReading();
  }

  JsonDocument reading;
  readSensors(reading);

  if (!connectNetwork(settings)) {
    Serial.println("No network; trying again next wake");
    sleepUntilNextReading();
  }

  if (settings.token.isEmpty() && !registerDevice(settings, url)) {
    sleepUntilNextReading();
  }

  sendReading(settings, url, reading);
  sleepUntilNextReading();
}

void loop() {}

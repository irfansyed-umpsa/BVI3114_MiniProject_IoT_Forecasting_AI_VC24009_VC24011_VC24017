#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <time.h>
#include <esp_system.h>
#include <esp_task_wdt.h>
#include "GoogleRootCA.h"

// ==========================================
// WiFi Configuration
// ==========================================
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* scriptURL = "YOUR_APPS_SCRIPT_WEB_APP_URL";

// ==========================================
// DHT11 Configuration
// ==========================================
#define DHTPIN 16
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

// ==========================================
// Timing Configuration
// ==========================================
const unsigned long sampleInterval = 60000;
const unsigned long retryInterval = 15000;
const unsigned long reconnectInterval = 15000;
const unsigned long connectionTimeout = 15000;
const unsigned long healthInterval = 60000;
unsigned long previousSample = 0;
unsigned long previousRetry = 0;
unsigned long lastReconnectAttempt = 0;
unsigned long connectionStart = 0;
unsigned long previousHealth = 0;
bool wasConnected = false;
bool timeInitialized = false;
bool watchdogEnabled = false;

// ==========================================
// Watchdog Configuration
// ==========================================
const uint32_t WDT_TIMEOUT = 60000;

// ==========================================
// WiFi State Machine
// ==========================================
enum WiFiState {
  WIFI_IDLE,
  WIFI_SCANNING,
  WIFI_CONNECTING,
  WIFI_CONNECTED
};
WiFiState wifiState = WIFI_IDLE;

// ==========================================
// Local Data Buffer
// ==========================================
const int BUFFER_SIZE = 120;
const int BATCH_SIZE = 20;
struct SensorRecord {
  time_t timestamp;
  float temperature;
  float humidity;
  char id[64];
};
SensorRecord dataBuffer[BUFFER_SIZE];
int bufferHead = 0;
int bufferCount = 0;
unsigned long recordSequence = 0;
uint32_t bootId;

// ==========================================
// Function Declarations
// ==========================================
void monitorWiFi();
void startWiFiScan();
void monitorTime();
void collectSensorData();
void addToBuffer(SensorRecord record);
void sendBufferedData();
void initializeWatchdog();
void feedWatchdog();
void monitorSystemHealth();
String formatTimestamp(time_t timestamp);
bool validateSensorReading(float value, float minimum, float maximum);

// ==========================================
// Setup
// ==========================================
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("ESP32 IoT Monitoring V3.5");
  dht.begin();
  bootId = esp_random();
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true, true);
  delay(1000);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(false);
  WiFi.onEvent([](WiFiEvent_t event, WiFiEventInfo_t info) {
    Serial.printf("[WIFI] Disconnect reason: %d\n", info.wifi_sta_disconnected.reason);
  }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  startWiFiScan();
  Serial.println("[SYSTEM] Initialized.");
  initializeWatchdog();
}

// ==========================================
// Main Loop
// ==========================================
void loop() {
  feedWatchdog();
  monitorWiFi();
  monitorTime();
  monitorSystemHealth();
  unsigned long now = millis();
  if (now-previousSample >= sampleInterval) {
    previousSample = now;
    collectSensorData();
  }
  if (WiFi.status() == WL_CONNECTED && bufferCount>0 && now-previousRetry >= retryInterval) {
    previousRetry = now;
    sendBufferedData();
  }
  delay(10);
}

// ==========================================
// Initialize Watchdog
// ==========================================
void initializeWatchdog() {
  esp_task_wdt_config_t config = {
    .timeout_ms = WDT_TIMEOUT,
    .idle_core_mask = 0,
    .trigger_panic = true
  };
  esp_err_t result = esp_task_wdt_init(&config);
  if (result == ESP_ERR_INVALID_STATE) {
    result = esp_task_wdt_reconfigure(&config);
  }
  if (result == ESP_OK && esp_task_wdt_status(NULL) != ESP_OK) {
    result = esp_task_wdt_add(NULL);
  }
  watchdogEnabled = (result == ESP_OK);
  if (watchdogEnabled) {
    Serial.println("[WDT] Watchdog Timer initialized. Timeout: 60 seconds.");
  }
  else {
    Serial.println(esp_err_to_name(result));
  }
}

// ==========================================
// Feed Watchdog
// ==========================================
void feedWatchdog() {
  if (watchdogEnabled) {
    esp_task_wdt_reset();
  }
}

// ==========================================
// Asynchronous WiFi Scan
// ==========================================
void startWiFiScan() {
  Serial.println("[WIFI] Scanning networks...");
  WiFi.scanDelete();
  wifiState = WiFi.scanNetworks(true, true) == WIFI_SCAN_FAILED ? WIFI_IDLE : WIFI_SCANNING;
  lastReconnectAttempt = millis();
}

// ==========================================
// WiFi Monitoring and Reconnection
// ==========================================
void monitorWiFi() {
  unsigned long now = millis();
  if (WiFi.status() == WL_CONNECTED) {
    if (!wasConnected) {
      wasConnected = true;
      wifiState = WIFI_CONNECTED;
      Serial.println("[WIFI] Connected!");
      Serial.println(WiFi.SSID());
      Serial.println(WiFi.localIP());
      Serial.printf("[WIFI] RSSI: %d dBm\n", WiFi.RSSI());
      configTime(0, 0,"time.google.com","pool.ntp.org","time.cloudflare.com");
      previousRetry = millis()-retryInterval;
    }
    return;
  }
  if (wasConnected) {
    wasConnected = false;
    wifiState = WIFI_IDLE;
    Serial.println("[WIFI] Connection lost. Offline mode.");
    lastReconnectAttempt = now-reconnectInterval;
  }
  switch (wifiState) {
    case WIFI_IDLE:
      if (now - lastReconnectAttempt >= reconnectInterval) {
        startWiFiScan();
      }
      break;
    case WIFI_SCANNING: {
      int n = WiFi.scanComplete();
      if (n == WIFI_SCAN_RUNNING) {
        break;
      }
      bool found = false;
      for (int i = 0;i<n;i++) if (WiFi.SSID(i) == ssid) {
        found = true;
        Serial.printf("[WIFI] Target found. RSSI: %d dBm, Channel: %d\n", WiFi.RSSI(i), WiFi.channel(i));
        break;
      }
      WiFi.scanDelete();
      if (found) {
        WiFi.begin(ssid, password);
        connectionStart = millis();
        wifiState = WIFI_CONNECTING;
      }
      else {
        Serial.println("[WIFI] Target not found or scan failed.");
        wifiState = WIFI_IDLE;
        lastReconnectAttempt = millis();
      }
      break;
    }
    case WIFI_CONNECTING:
    if (now-connectionStart >= connectionTimeout) {
      Serial.println("[WIFI] Connection timeout.");
      WiFi.disconnect(true, false);
      WiFi.mode(WIFI_STA);
      WiFi.setSleep(false);
      WiFi.setAutoReconnect(false);
      wifiState = WIFI_IDLE;
      lastReconnectAttempt = millis();
    }
    break;
    case WIFI_CONNECTED:
      wifiState = WIFI_IDLE;
      break;
  }
}

// ==========================================
// NTP Monitoring
// ==========================================
void monitorTime() {
  if (!timeInitialized && time(nullptr)>1700000000) {
    timeInitialized = true;
    Serial.println("[NTP] Time synchronized.");
    Serial.println(formatTimestamp(time(nullptr)));
  }
}

// ==========================================
// Timestamp Formatting
// ==========================================
String formatTimestamp(time_t timestamp) {
  struct tm t;
  gmtime_r(&timestamp, &t);
  char output[25];
  strftime(output, sizeof(output),"%Y-%m-%dT%H:%M:%SZ", &t);
  return String(output);
}

// ==========================================
// Sensor Validation
// ==========================================
bool validateSensorReading(float value, float minimum, float maximum) {
  return isfinite(value) && value >= minimum && value <= maximum;
}

// ==========================================
// Collect Sensor Data
// ==========================================
void collectSensorData() {
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();
  if (!validateSensorReading(temperature, 0, 50) || !validateSensorReading(humidity, 20, 90)) {
    Serial.println("[SENSOR] Invalid reading.");
    return;
  }
  Serial.printf("Temperature: %.2f C\nHumidity: %.2f %%\n", temperature, humidity);
  if (!timeInitialized) {
    Serial.println("[NTP] Waiting for valid time. Record skipped.");
    return;
  }
  SensorRecord record;
  record.timestamp = time(nullptr);
  record.temperature = temperature;
  record.humidity = humidity;
  snprintf(record.id, sizeof(record.id),"%012llX-%08lX-%lu", (unsigned long long)ESP.getEfuseMac(), (unsigned long)bootId, ++recordSequence);
  Serial.println(formatTimestamp(record.timestamp));
  addToBuffer(record);
}

// ==========================================
// Local Data Buffer
// ==========================================
void addToBuffer(SensorRecord record) {
  if (bufferCount >= BUFFER_SIZE) {
    Serial.println("[BUFFER] Full. Oldest record removed.");
    bufferHead = (bufferHead+1)%BUFFER_SIZE;
    bufferCount--;
  }
  dataBuffer[(bufferHead+bufferCount)%BUFFER_SIZE] = record;
  bufferCount++;
  Serial.printf("[BUFFER] Stored records: %d/%d\n", bufferCount, BUFFER_SIZE);
}
// V3.5: Verify TLS certificates on both HTTPS requests.

// ==========================================
// Secure HTTPS Batch Transmission
// ==========================================
void sendBufferedData() {
  if (WiFi.status() != WL_CONNECTED || bufferCount == 0 || !timeInitialized) {
    return;
  }
  int recordsToSend = min(bufferCount, BATCH_SIZE);
  JsonDocument doc;
  JsonArray records = doc["records"].to<JsonArray>();
  for (int i = 0;i<recordsToSend;i++) {
    SensorRecord& r = dataBuffer[(bufferHead+i)%BUFFER_SIZE];
    JsonObject item = records.add<JsonObject>();
    item["id"] = r.id;
    item["timestamp"] = formatTimestamp(r.timestamp);
    item["temperature"] = r.temperature;
    item["humidity"] = r.humidity;
  }
  if (doc.overflowed()) {
    Serial.println("[JSON] Buffer overflow.");
    return;
  }
  String payload;
  serializeJson(doc, payload);
  WiFiClientSecure client;
  client.setCACert(GOOGLE_ROOT_CA);
  client.setHandshakeTimeout(10);
  HTTPClient http;
  if (!http.begin(client, scriptURL)) {
    Serial.println("[HTTPS] Initialization failed. Records retained.");
    return;
  }
  http.setConnectTimeout(10000);
  http.setTimeout(10000);
  http.setReuse(false);
  http.addHeader("Content-Type","application/json");
  Serial.printf("[HTTPS] Sending %d record(s)...\n", recordsToSend);
  int code = http.POST(payload);
  if (code == 302 || code == 303) {
    String redirect = http.getLocation();
    http.end();
    client.stop();
    // Only accept the expected Google HTTPS redirect host.
    if (!redirect.startsWith("https://script.googleusercontent.com/")) {
      Serial.println("[HTTPS] Unexpected redirect. Records retained.");
      return;
    }
    feedWatchdog();
    if (!http.begin(client, redirect)) {
      Serial.println("[HTTPS] Redirect failed. Records retained.");
      return;
    }
    http.setConnectTimeout(10000);
    http.setTimeout(10000);
    http.setReuse(false);
    code = http.GET();
  }
  if (code == 200) {
    String response = http.getString();
    Serial.println(response);
    JsonDocument result;
    DeserializationError error = deserializeJson(result, response);
    const char* status = result["status"]|"";
    int received = result["received"]|0;
    if (!error && strcmp(status,"success") == 0 && received == recordsToSend) {
      bufferHead = (bufferHead+recordsToSend)%BUFFER_SIZE;
      bufferCount-=recordsToSend;
      Serial.println("[HTTPS] TLS verified. Batch sent successfully.");
      Serial.printf("[BUFFER] Remaining records: %d\n", bufferCount);
    } else Serial.println("[HTTPS] Server confirmation failed. Records retained.");
  } else {
    Serial.printf("[HTTPS] Error code: %d. Records retained.\n", code);
  }
  http.end();
  client.stop();
}

// ==========================================
// System Health Monitoring
// ==========================================
void monitorSystemHealth() {
  unsigned long now = millis();
  if (now-previousHealth<healthInterval) {
    return;
  }
  previousHealth = now;
  Serial.println("================================\n      SYSTEM HEALTH REPORT\n================================");
  Serial.printf("System Uptime   : %lu seconds\n", now/1000);
  Serial.printf("Free Heap       : %u bytes\n", ESP.getFreeHeap());
  bool connected = WiFi.status() == WL_CONNECTED;
  Serial.printf("WiFi Status     : %s\n", connected?"Connected":"Disconnected");
  if (connected) {
    Serial.printf("WiFi RSSI       : %d dBm\n", WiFi.RSSI());
  }
  else {
    Serial.println("WiFi RSSI       : N/A");
  }
  Serial.printf("Buffer Usage    : %d/%d\n", bufferCount, BUFFER_SIZE);
  Serial.printf("Watchdog Timer  : %s\n", watchdogEnabled?"Enabled":"Disabled");
  Serial.printf("NTP Status      : %s\n", timeInitialized?"Synchronized":"Not Synchronized");
  Serial.println("================================");
}

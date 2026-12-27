# Software implementation and setup

## Firmware

Install Arduino IDE, an ESP32 Arduino board package compatible with the ESP32 watchdog API used by the sketch, ArduinoJson, Adafruit DHT sensor library and its Unified Sensor dependency. Select the actual ESP32 board and port. Keep `GoogleRootCA.h` alongside the .ino file.

Configure the local sketch's `ssid`, `password` and `scriptURL` before Verify and Upload. A 2.4 GHz Wi-Fi network compatible with the board is required. Do not publish local credentials.

| Function | Role |
| --- | --- |
| setup / loop | Initialize devices and execute scheduled tasks without a blocking permanent connection loop |
| monitorWiFi / startWiFiScan | Scan and reconnect when the target network is available |
| monitorTime / formatTimestamp | Synchronize NTP and format UTC timestamps |
| collectSensorData | Read DHT11 every 60 s, reject invalid readings, attach timestamp and ID |
| validateSensorReading | Accept finite readings within configured temperature 0–50 °C and humidity 20–90% |
| addToBuffer | Manage a bounded circular FIFO queue; discard oldest record if full |
| sendBufferedData | Serialize up to 20 records and POST using HTTPS; follow the response redirect and remove data only after acknowledged success |
| initializeWatchdog / feedWatchdog | Enable and service the 60 s watchdog |
| monitorSystemHealth | Log uptime, heap, connection, RSSI, buffer use, watchdog and time status |

The certificate header is required for TLS. The code has no persistent queue, so do not expect RAM-buffered data to survive power loss.

## Google Sheets and Apps Script

Create a spreadsheet with a sheet named `SensorData`. Set its timezone to GMT+8 for local display. Use the following headers:

| A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- |
| Timestamp | Temperature (°C) | Humidity (%) | Current Temp | Current Humid | Record ID |

The receiver populates A:C and F; D:E are reserved for dashboard formulas. For a fresh sheet, an example of a latest-timestamp lookup (enter only once per field, not on every row) is:

```text
D2: =IFERROR(INDEX(B2:B,MATCH(MAX(A2:A),A2:A,0)),"")
E2: =IFERROR(INDEX(C2:C,MATCH(MAX(A2:A),A2:A,0)),"")
```

Create a bound Apps Script project via Extensions → Apps Script. Paste the provided Code.gs and AI_Analysis.gs into separate script files. The receiver locks concurrent requests, validates values, deduplicates record IDs and acknowledges the batch with JSON fields including status, received, inserted and duplicates. The firmware keeps records if acknowledgment fails.

Deploy Code.gs as a web app using the permissions appropriate for the device. Copy its web-app URL into the local firmware only. Authorize required Google services. Do not expose the live write endpoint publicly: no per-device authentication is implemented by these supplied scripts.

Run generateForecasts manually once to initialize Forecasts (24 future timestamp rows and seven columns: timestamp, temperature point/upper/lower, humidity point/upper/lower). Set a time-driven trigger for generateForecasts every hour. For AI settings see AI_Integration.md. Verify configured triggers in Apps Script.

The live project also has DashboardData, CurrentForecast, ForecastHistory and ForecastAccuracy worksheets visible in screenshots. The supplied .gs files do not independently recreate those additional sheets or their formulas; their live configuration is not changed by this repository. The three core worksheets are documented here.

## Configuration verification

- Check Serial Monitor at 115200 baud and verify HTTPS success.
- Confirm new rows in SensorData and exact timestamps for queued records.
- Run generateForecasts and inspect Forecasts and cell notes.
- Set GROQ_API_KEY via Script Properties and run generateAIAnalysis.
- Verify report triggers and test dashboard connection in viewer mode.

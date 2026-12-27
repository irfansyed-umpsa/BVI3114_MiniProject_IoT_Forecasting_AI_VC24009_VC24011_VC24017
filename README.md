# Real-Time IoT Temperature and Humidity Forecasting System with AI-Powered Analysis

**BVI 3114 — Technology System Optimization II | Mini Project | UMPSA**

An ESP32-based indoor environmental monitoring prototype that collects DHT11 readings, transmits them to Google Sheets, forecasts temperature and relative humidity using Adaptive Exponential Moving Average (EMA), and generates concise AI insights with the Groq API. Looker Studio presents sensor readings, system status, historical trends, forecasts, uncertainty bounds and AI summaries.

## Team members

| Name | Matric ID |
| --- | --- |
| Syed Muhammad Irfan bin Syed Abd Razib | VC24009 |
| Mohamad Muhyiddin bin Hashim | VC24011 |
| Siti Nuriman Yasmin binti Yusrizal | VC24017 |

## Project links

- [Mini Project Report — Google Docs](https://docs.google.com/document/d/1CVpJ8hmtX3m8MEha9G_W4dUC7r6b24dRZJxH-WqHYlc/edit?usp=sharing)
- [Google Sheets — sensor data, forecasting and AI analysis](https://docs.google.com/spreadsheets/d/1EITiNYhvSup5A7L_W4hoiLt6WkYmj4RjyEu4q1eRsPY/edit?usp=sharing)
- [Looker Studio — interactive dashboard](https://datastudio.google.com/reporting/da2854dc-141f-4a97-a4e0-6aafe8f651a6)

Access to these external resources remains subject to their sharing permissions.

## Objectives

- Collect validated temperature and humidity measurements at one-minute intervals.
- Maintain reliable connectivity, temporarily buffer offline readings and prevent duplicate uploads.
- Implement and evaluate a responsive forecasting method for 1–24 hours ahead.
- Generate AI-assisted real-time analysis, predictive insights and daily/weekly historical summaries.
- Present information in a dashboard for environmental monitoring.

## System architecture

![System architecture — DHT11, ESP32, Apps Script, Google Sheets, forecasting, Groq and Looker Studio](Documentation/System_Architecture.webp)

*Project report architecture diagram. The forecasting block shows EMA and Linear Regression in the design illustration; the submitted Code.gs V3.3 implements Adaptive EMA without a linear-regression component. See [forecasting implementation](Documentation/Forecasting.md).*

## Hardware

| Component | Function |
| --- | --- |
| ESP32 development board | Sensor acquisition, Wi-Fi and processing |
| DHT11 three-pin module | Temperature and relative humidity measurement |
| Jumper wires | VCC, DATA and GND connections |
| USB cable / 5 V USB supply | Programming and power |

| DHT11 module pin | ESP32 connection |
| --- | --- |
| VCC | 3.3 V |
| DATA | GPIO16 |
| GND | GND |

The supplied circuit illustration uses a different ESP32 board representation. Use the **GPIO16 pin definition in the firmware and the actual board's pin labels**, not the illustration's physical pin positions. See [hardware assembly guide](Hardware/Assembly_Guide.md).

![Powered prototype](Hardware/Photos/Hardware_03.webp)

## Firmware and cloud software

| File | Version | Purpose |
| --- | --- | --- |
| [Arduino sketch](ESP32/MINI_PROJECT_BVI3114_VC24009_VC24011_VC24017/MINI_PROJECT_BVI3114_VC24009_VC24011_VC24017.ino) | V3.5 | Sensor acquisition, Wi-Fi, buffering, TLS, watchdog and health reports |
| [GoogleRootCA.h](ESP32/MINI_PROJECT_BVI3114_VC24009_VC24011_VC24017/GoogleRootCA.h) | Supplied CA header | TLS server certificate verification |
| [Code.gs](Google_Apps_Script/Code.gs) | V3.3 | Data receiver V3.1 and adaptive EMA forecasts |
| [AI_Analysis.gs](Google_Apps_Script/AI_Analysis.gs) | V2.4 | Groq-based unified AI reporting |

Firmware settings: sampling **60 s**, retry and reconnect intervals **15 s**, batch size **20**, RAM buffer capacity **120 records**, watchdog timeout **60 s**, serial baud **115200**. Data is removed from the buffer only after positive server confirmation. The original measurement timestamps and unique record IDs remain attached to delayed uploads.

See [software implementation and setup](Documentation/Software_Guide.md) for dependencies, sheet structure, deployment and triggers.

## Forecasting method

Adaptive EMA independently processes temperature and humidity using historical hourly aggregates. It selects a smoothing factor using recent past forecast errors when sufficient data is available. The default alpha is 0.3.

```text
EMA(t) = alpha * x(t) + (1 - alpha) * EMA(t-1)
```

The model produces point forecasts for each of the next 24 hours, including the required 1, 6 and 24 hour horizons. A level-only EMA may produce identical point forecasts across the horizons; this is expected.

Where sufficient errors exist for a specific horizon, approximate prediction bounds use the absolute mean error plus 1.96 times the sample error standard deviation. Otherwise, a provisional ±10% margin is used; **this fallback is not a statistical 95% prediction interval**. The sheet notes identify the method and error sample count. See [forecasting research and implementation](Documentation/Forecasting.md).

## AI-powered analysis

The project uses Groq instead of Gemini with lecturer approval. It sends validated statistical summaries (rather than the full raw dataset) and, for real-time analysis, available forecasts to the configured `openai/gpt-oss-120b` model.

- `generateAIAnalysis()`: latest condition, historical trend and predictive insights.
- `generateDailyReport()`: last 24 hours, including data coverage limitations.
- `generateWeeklyReport()`: last 7 days, including key historical findings.

The API key is read from Script Properties (`GROQ_API_KEY`); no key is embedded in the code. The prompt requests structured JSON, concise English and evidence-based interpretation. See [AI implementation](Documentation/AI_Integration.md).

## Dashboard

### Page 1 — Environmental monitoring

Current measurements, system status, temperature/humidity threshold indicators, historical trends, forecasting, accuracy metrics and upper/lower bounds.

![Environmental monitoring dashboard](Dashboard/Environmental_Monitoring.webp)

### Page 2 — AI analysis and reporting

AI insights with a record-type control and separate daily and weekly summary sections.

![AI reporting dashboard](Dashboard/AI_Analysis_Reporting.webp)

See [dashboard configuration and limitations](Dashboard/README.md).

## Testing and limitations

The project team demonstrated sensor logging, reconnection and buffered upload after a six-minute hotspot outage, watchdog recovery and AI report generation. Screenshots in this repository are project evidence, not a substitute for independent accuracy validation. See [test procedures and results](Documentation/Testing.md).

- The device requires valid NTP time at least once after each boot; readings before synchronization are skipped.
- The offline queue is volatile RAM. Long outages may overwrite the oldest records, and reboot/power loss clears unsent records.
- DHT11 accuracy and incomplete historical data limit forecasting quality.
- The Google Sheets connector can cache data (15-minute freshness in the demonstrated configuration); the dashboard is not a guaranteed instantaneous stream.
- Forecast and AI outputs are estimates, not safety-critical advice.
- TLS encrypts transport and verifies the server, but the supplied receiver does not authenticate the individual device. Do not expose the writable endpoint unnecessarily. Application-level authentication is a future improvement.

## Repository organization

```text
ESP32/                 Arduino sketch and Google root CA header
Google_Apps_Script/     Data receiver, forecasting and AI code
Hardware/              Wiring, assembly guide and five prototype photos
Dashboard/             Two dashboard screenshots and configuration notes
Documentation/         Software guide, algorithm research, AI guide and testing
README.md              Project overview and links
```

This public submission uses configuration placeholders in the Arduino source. Replace them locally before uploading to the board. Do not commit your Wi-Fi password, deployment endpoint or Groq secret key. The project's existing Google Sheets and dashboard are not modified by this repository.

# Dashboard configuration

[Open the Looker Studio report](https://datastudio.google.com/reporting/da2854dc-141f-4a97-a4e0-6aafe8f651a6).

Page 1 uses scorecards, historical charts, forecasts and bound charts. Page 2 displays all AI reports plus dedicated daily and weekly summary tables filtered by Record Type. Use wrap text and auto-height where available for the AI text.

Connect SensorData, Forecasts and AI_Analysis as separate Google Sheets data sources. The live report includes additional derived worksheet sources. Current readings should come from the latest timestamp, not the maximum historical value. Keep the current-status cards independent of historical date-range controls when possible. Source freshness visible in the project's editor is 15 minutes; a user may manually refresh data.

Prototype threshold definitions:

| Indicator | LOW | NORMAL | HIGH |
| --- | --- | --- | --- |
| Temperature | <25 °C | 25–35 °C | >35 °C |
| Humidity | <40% | 40–75% | >75% |

These are user-defined demonstration thresholds, not safety limits. Conditional formatting shows low/normal/high, alongside the connection status. The screenshots show the actual dashboard build; humidity chart titles should use (%) instead of (°C), and missing sensor periods should be displayed as gaps rather than zero measurements.

![Monitoring screenshot](Environmental_Monitoring.webp)

![AI reporting screenshot](AI_Analysis_Reporting.webp)

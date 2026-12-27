# Testing and optimization

The following records distinguish team-reported demonstrations from recommended validation. No independent hardware test was performed during repository preparation.

| Test | Procedure | Evidence/status |
| --- | --- | --- |
| Sensor reading | Connect DHT11 and inspect serial output | Team reported successful readings |
| Cloud logging | Connect Wi-Fi, wait for NTP and verify a new Sheet row | Demonstrated; hardware photo 4 |
| Network interruption | With NTP already synchronized, disconnect hotspot for six minutes; leave ESP32 powered | Team reported successful buffering and reconnect upload |
| Watchdog | Observe recovery during a controlled program stall | Team reported reboot/recovery |
| Buffer capacity | Inspect diagnostic report; verify up to 120 stored readings; data lost if capacity exceeded | Firmware behavior, extended test not supplied |
| Duplicate prevention | Re-send same valid record ID against a test sheet; verify row count unchanged | Implemented, dedicated test evidence not supplied |
| Forecast generation | Run generateForecasts and check 24 rows, values and interval notes | Dashboard screenshot shows forecasts and bounds |
| Forecast accuracy | Compare same target timestamps and horizons to later actuals | Dashboard includes error metrics; full horizon-by-horizon validation not supplied |
| AI reporting | Run AI functions; compare text with values and coverage | Dashboard shows actual real-time, daily and weekly rows |
| API error handling | In a separate test project, simulate failed request and check error log | Error handling is implemented; dedicated test not supplied |
| Mobile layout | Open both dashboard pages on phone and test filters | Mobile verification not supplied |

## Known challenges and solutions
- Hotspot unavailable: reconnection scanning and RAM buffering.
- Invalid timestamps: NTP synchronization is required before accepting sensor records.
- Transient server failures: retain records until acknowledgment; use record IDs to avoid duplicate rows.
- Program stalls: watchdog restart.
- Incomplete historical data: adaptive forecasting and clearly labeled fallback bounds; AI prompts mention gaps.
- API credentials: Script Properties; local network/deployment settings removed from public source.

## Future work
Persistent offline storage, device-level authentication, improved sensor accuracy (e.g. DHT22), formal interval validation, longer seasonal history, mobile testing and explicit rate-limit retry handling.

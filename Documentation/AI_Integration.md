# Groq AI integration and reporting

The lecturer approved Groq as the alternative to Gemini. The supplied script configures the model name openai/gpt-oss-120b. Model availability and API quotas may change; use the configured model when available.

## Setup
1. In Apps Script, open Project Settings → Script Properties.
2. Add GROQ_API_KEY with an authorized Groq API key. Never commit the actual key.
3. Run generateForecasts first to populate the forecasts.
4. Run generateAIAnalysis and authorize the script. Check AI_Analysis.
5. Configure time-driven triggers for generateDailyReport (daily) and generateWeeklyReport (weekly). Real-time analysis is manual in the submitted workflow.

## Function explanations

| Function | Purpose |
| --- | --- |
| generateAIAnalysis | Run a real-time report with relevant recent readings and forecasts |
| generateDailyReport | Analyze available readings from the past 24 hours |
| generateWeeklyReport | Analyze available readings from the past 7 days |
| generateUnifiedAIReport | Coordinate preprocessing, forecast retrieval, prompt generation, API call and sheet output |
| preprocessSensorData | Filter valid timestamped measurements to the requested time window and summarize coverage |
| calculateAIStatistics | Compute environmental statistics and observed changes |
| getForecastData | Retrieve available 1, 6 and 24 hour forecasts and bounds |
| buildAIPrompt | Request concise structured analysis, trends and predictions/key findings |
| callGroqAPI | Read API key from properties, send authenticated JSON request, handle HTTP errors and validate JSON response |
| saveUnifiedAIReport | Append Timestamp, Record Type, Record Period and AI Analysis into a single sheet |
| roundValue / validAIBound / safeAIText | Format numeric values, validate bounds and protect text output |
| generateMockAIAnalysis | Compatibility entry point in the supplied script; delegates to current analysis |

The prompt restricts AI to supplied measurements, asks it not to invent numbers or recommendations, requests concise English (30 words per section), and requires it to mention incomplete or outdated coverage. Real-time reports include forecast interpretation; historical reports do not generate future predictions. Temperature changes are expressed in °C and relative humidity changes in percentage points.

The result is stored in a four-column AI_Analysis worksheet. The real-time, daily and weekly rows have different headings inside the unified AI Analysis text. API failure is surfaced as an execution error; existing reports are retained. The code does not implement an automatic rate-limit retry policy. Validate AI summaries against underlying readings, rather than accepting unsupported claims.

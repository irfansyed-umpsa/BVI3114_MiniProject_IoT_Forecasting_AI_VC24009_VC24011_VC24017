# Forecasting algorithm research and selection

| Method | Advantages | Limitations |
| --- | --- | --- |
| Simple Moving Average (SMA) | Simple and robust smoothing | Equal weights; delayed response |
| Exponential Moving Average (EMA) | Larger weight on recent observations; inexpensive computation | Level-only multi-step prediction is flat |
| Linear Regression | Can model rising or falling trend | Can extrapolate unrealistic changes |
| Seasonal exponential smoothing | Can model recurring cycles | Needs enough representative seasonal observations |

Adaptive EMA was selected for low complexity and responsiveness, with data-dependent smoothing. It does not incorporate external weather or a fitted linear trend.

## Implementation
- A rolling history of up to seven days is converted to hourly aggregates, respecting gaps and coverage; 30 valid minute bins are used as the minimum hourly coverage threshold.
- Temperature and humidity are modeled independently.
- Candidate alpha values are 0.1–0.9, evaluated with available recent historical errors (48-hour selection window). A minimum of 12 eligible errors is required for selection; otherwise the default alpha is 0.3.
- EMA(t) = alpha x(t) + (1-alpha) EMA(t-1). Readings receive exponentially decreasing weights.
- generateForecasts writes forecasts for 1 through 24 hours after the reference timestamp. The current level is used for all horizons; different error histories can give different interval widths.

## Uncertainty bounds

With at least 20 historical forecast errors at the corresponding horizon, the approximate symmetric margin is |mean error| + 1.96 × sample standard deviation. Bounds are constrained to the configured physical range. These are approximate prediction intervals, not guaranteed coverage. If there are fewer than 20 errors, use ±10% of the point prediction, clipped to the allowed range. This provisional fallback is not a statistical confidence or prediction interval.

Forecasts includes notes reporting the bound method and the number of errors. The interval sample counts logged in Apps Script are counts of matched historical forecast errors, not the number of raw sensor samples.

## Accuracy evaluation

Compare forecasts with later observations for the same target timestamp and horizon. Report sample counts, MAE = mean(|actual - predicted|) and RMSE = sqrt(mean((actual - predicted)^2)) separately for temperature (°C) and humidity (percentage points). Exclude missing actual observations rather than treating them as zero. A single dashboard error score is not evidence of validated accuracy across all horizons.

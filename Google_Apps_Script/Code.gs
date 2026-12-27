// ==========================================
// ESP32 IoT Monitoring System V3.3
// Batch Data Receiver V3.1 + Adaptive EMA and Fallback Bounds
// ==========================================


// ==========================================
// HTTP Request Handler
// ==========================================

function doGet(e) {

  // Check deployment version
  if (!e || !e.parameter ||
      Object.keys(e.parameter).length === 0) {

    return jsonResponse({
      status: "online",
      version: "3.1",
      message: "Batch Data Receiver is running."
    });
  }

  return handleResponse(e);
}


function doPost(e) {
  return handleResponse(e);
}


// ==========================================
// Receive Sensor Data
// ==========================================

function handleResponse(e) {

  var lock = LockService.getScriptLock();

  try {

    lock.waitLock(10000);

    var sheet = SpreadsheetApp
      .getActiveSpreadsheet()
      .getSheetByName("SensorData");

    if (!sheet) {
      throw new Error("SensorData sheet not found.");
    }

    // Parse incoming data
    var payload;

    if (e && e.postData && e.postData.contents) {

      payload = JSON.parse(e.postData.contents);

    } else if (e && e.parameter) {

      payload = e.parameter;

    } else {

      throw new Error("No data received.");
    }

    // Support single and batch transmission
    var records;

    if (Array.isArray(payload.records)) {

      records = payload.records;

    } else {

      records = [payload];
    }

    if (records.length === 0) {

      throw new Error("No sensor records received.");
    }

    // ======================================
    // Record ID Header
    // ======================================

    var header = sheet.getRange("F1").getValue();

    if (header === "") {

      sheet.getRange("F1").setValue("Record ID");

    } else if (header !== "Record ID") {

      throw new Error("Column F is not Record ID.");
    }

    // ======================================
    // Retrieve Existing Record IDs
    // ======================================

    var lastRow = sheet.getLastRow();

    var existingIds = new Set();

    if (lastRow > 1) {

      var idValues = sheet.getRange(
        2, 6, lastRow - 1, 1
      ).getValues();

      for (var i = 0; i < idValues.length; i++) {

        if (idValues[i][0] !== "") {

          existingIds.add(
            String(idValues[i][0])
          );
        }
      }
    }

    // ======================================
    // Process Incoming Records
    // ======================================

    var newRows = [];
    var duplicateCount = 0;

    for (var i = 0; i < records.length; i++) {

      var record = records[i];

      var temperature = parseFloat(
        record.temperature
      );

      var humidity = parseFloat(
        record.humidity
      );

      // Validate sensor readings
      if (
        !isFinite(temperature) ||
        !isFinite(humidity) ||
        temperature < 0 ||
        temperature > 50 ||
        humidity < 0 ||
        humidity > 100
      ) {

        throw new Error(
          "Invalid sensor reading at record " + i
        );
      }

      // ====================================
      // Original ESP32 Timestamp
      // ====================================

      var timestamp;

      if (record.timestamp) {

        timestamp = new Date(record.timestamp);

      } else {

        timestamp = new Date();
      }

      if (isNaN(timestamp.getTime())) {

        throw new Error(
          "Invalid timestamp at record " + i
        );
      }

      // ====================================
      // Duplicate Prevention
      // ====================================

      var recordId;

      if (record.id) {

        recordId = String(record.id);

      } else {

        recordId = Utilities.getUuid();
      }

      if (existingIds.has(recordId)) {

        duplicateCount++;

        continue;
      }

      existingIds.add(recordId);

      // Prepare sensor record
      newRows.push([
        timestamp,
        temperature,
        humidity,
        recordId
      ]);
    }

    // ======================================
    // Write Data into Google Sheets
    // ======================================

    if (newRows.length > 0) {

      // Find last sensor record in column A
      var timestampValues = sheet.getRange(
        1, 1, sheet.getLastRow(), 1
      ).getValues();

      var lastSensorRow = 1;

      for (
        var i = timestampValues.length - 1;
        i >= 0;
        i--
      ) {

        if (timestampValues[i][0] !== "") {

          lastSensorRow = i + 1;

          break;
        }
      }

      var startRow = lastSensorRow + 1;

      var requiredLastRow =
        startRow + newRows.length - 1;

      // Add rows if necessary
      if (requiredLastRow > sheet.getMaxRows()) {

        sheet.insertRowsAfter(
          sheet.getMaxRows(),
          requiredLastRow - sheet.getMaxRows()
        );
      }

      // Prepare columns A, B and C
      var sensorRows = newRows.map(function(row) {

        return [
          row[0],
          row[1],
          row[2]
        ];
      });

      // Prepare column F
      var recordIds = newRows.map(function(row) {

        return [row[3]];
      });

      // Write sensor data into A:C
      sheet.getRange(
        startRow,
        1,
        sensorRows.length,
        3
      ).setValues(sensorRows);

      // Write Record ID into column F
      sheet.getRange(
        startRow,
        6,
        recordIds.length,
        1
      ).setValues(recordIds);

      // Format timestamp
      sheet.getRange(
        startRow,
        1,
        newRows.length,
        1
      ).setNumberFormat("dd/MM/yyyy HH:mm:ss");

      // Format temperature and humidity
      sheet.getRange(
        startRow,
        2,
        newRows.length,
        2
      ).setNumberFormat("0.00");
    }

    SpreadsheetApp.flush();

    // ======================================
    // Server Confirmation
    // ======================================

    return jsonResponse({

      status: "success",

      version: "3.1",

      received: records.length,

      inserted: newRows.length,

      duplicates: duplicateCount,

      timestamp: new Date().toISOString()
    });

  } catch (error) {

    return jsonResponse({

      status: "error",

      version: "3.1",

      message: error.toString()
    });

  } finally {

    if (lock.hasLock()) {

      lock.releaseLock();
    }
  }
}


// ==========================================
// JSON Response Helper
// ==========================================

function jsonResponse(data) {

  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}


// ==========================================
// Clear Historical Sensor Data
// ==========================================

function clearData() {

  var sheet = SpreadsheetApp
    .getActiveSpreadsheet()
    .getSheetByName("SensorData");

  var lastRow = sheet.getLastRow();

  var ui = SpreadsheetApp.getUi();

  var response = ui.alert(

    "Clear All Data",

    "Are you sure you want to clear all historical sensor data?",

    ui.ButtonSet.YES_NO
  );

  if (response !== ui.Button.YES) {

    return;
  }

  if (lastRow > 1) {

    // Clear sensor data only
    sheet.getRange(
      2, 1, lastRow - 1, 3
    ).clearContent();

    // Clear Record IDs
    sheet.getRange(
      2, 6, lastRow - 1, 1
    ).clearContent();
  }

  ui.alert("All sensor data has been cleared!");
}


// ==========================================
// Forecasting Configuration (V3.3)
// ==========================================

const FORECAST_HOUR_MS = 60 * 60 * 1000;
const FORECAST_HISTORY_DAYS = 7;
const FORECAST_MIN_MINUTES = 30;
const FORECAST_DEFAULT_ALPHA = 0.3;
const FORECAST_ALPHA_CANDIDATES = [
  0.1, 0.2, 0.3, 0.4, 0.5,
  0.6, 0.7, 0.8, 0.9
];

const FORECAST_ALPHA_WINDOW = 48;
const FORECAST_MIN_ALPHA_ERRORS = 12;
const FORECAST_MIN_INTERVAL_ERRORS = 20;
const FORECAST_FALLBACK_MARGIN = 0.10;


// ==========================================
// 1. Generate Adaptive EMA Forecasts
// ==========================================

function generateForecasts() {

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const sensorSheet = ss.getSheetByName("SensorData");

  if (!sensorSheet || sensorSheet.getLastRow() < 2) {

    throw new Error("No historical sensor data available.");
  }

  // Read and validate Timestamp, Temperature and Humidity
  const values = sensorSheet.getRange(
    2, 1, sensorSheet.getLastRow() - 1, 3
  ).getValues();

  const now = Date.now();

  const validData = values.filter(function(row) {

    return (
      row[0] instanceof Date &&
      !isNaN(row[0].getTime()) &&
      row[0].getTime() <= now &&

      typeof row[1] === "number" &&
      isFinite(row[1]) &&
      row[1] >= 0 &&
      row[1] <= 50 &&

      typeof row[2] === "number" &&
      isFinite(row[2]) &&
      row[2] >= 0 &&
      row[2] <= 100
    );
  });

  if (validData.length === 0) {

    throw new Error("No valid sensor readings available.");
  }

  // Sort readings so delayed batches do not affect the time order
  validData.sort(function(a, b) {

    return a[0].getTime() - b[0].getTime();
  });

  // Convert minute readings into hourly averages
  const hourly = aggregateForecastHourlyData(validData);

  const timestamps = hourly.map(function(row) {

    return row.timestamp;
  });

  const temperatures = hourly.map(function(row) {

    return row.temperature;
  });

  const humidities = hourly.map(function(row) {

    return row.humidity;
  });

  // Run separate adaptive EMA models
  const temperature = calculateForecasts(
    timestamps, temperatures, 50,
    hourly[hourly.length - 1].minutes < FORECAST_MIN_MINUTES
  );

  const humidity = calculateForecasts(
    timestamps, humidities, 100,
    hourly[hourly.length - 1].minutes < FORECAST_MIN_MINUTES
  );

  // Preserve the existing seven-column Forecasts structure
  const headers = [
    "Timestamp",
    "Temperature Forecast",
    "Temperature Upper Bound",
    "Temperature Lower Bound",
    "Humidity Forecast",
    "Humidity Upper Bound",
    "Humidity Lower Bound"
  ];

  const forecastRows = [headers];

  for (let i = 0; i < 24; i++) {

    forecastRows.push([
      temperature.rows[i].timestamp,

      temperature.rows[i].forecastValue,
      temperature.rows[i].upperBound,
      temperature.rows[i].lowerBound,

      humidity.rows[i].forecastValue,
      humidity.rows[i].upperBound,
      humidity.rows[i].lowerBound
    ]);
  }

  let forecastSheet = ss.getSheetByName("Forecasts");

  if (!forecastSheet) {

    forecastSheet = ss.insertSheet("Forecasts");
  }

  // Write only after both models have completed successfully
  const previousRows = forecastSheet.getLastRow();

  if (forecastSheet.getMaxRows() < forecastRows.length) {

    forecastSheet.insertRowsAfter(
      forecastSheet.getMaxRows(),
      forecastRows.length - forecastSheet.getMaxRows()
    );
  }

  forecastSheet.getRange(
    1, 1, forecastRows.length, 7
  ).setValues(forecastRows);

  // Identify the method in cell notes without adding columns.
  const temperatureNotes = temperature.rows.map(function(row) {

    const note = row.boundMethod +
      "; historical forecast errors: " + row.errorSamples;

    return [note, note];
  });

  const humidityNotes = humidity.rows.map(function(row) {

    const note = row.boundMethod +
      "; historical forecast errors: " + row.errorSamples;

    return [note, note];
  });

  forecastSheet.getRange(2, 3, 24, 2)
    .setNotes(temperatureNotes);

  forecastSheet.getRange(2, 6, 24, 2)
    .setNotes(humidityNotes);

  // Clear obsolete forecast rows without touching other sheets
  if (previousRows > forecastRows.length) {

    forecastSheet.getRange(
      forecastRows.length + 1, 1,
      previousRows - forecastRows.length, 7
    ).clearContent();
  }

  forecastSheet.getRange(1, 1, 1, 7)
    .setFontWeight("bold");

  forecastSheet.getRange(2, 1, 24, 1)
    .setNumberFormat("dd/MM/yyyy HH:mm:ss");

  forecastSheet.getRange(2, 2, 24, 6)
    .setNumberFormat("0.00");

  forecastSheet.autoResizeColumns(1, 7);

  Logger.log("Temperature alpha: " + temperature.alpha);
  Logger.log("Humidity alpha: " + humidity.alpha);

  Logger.log(
    "Temperature interval samples (1h, 6h, 24h): " +
    temperature.intervalCounts.join(", ")
  );

  Logger.log(
    "Humidity interval samples (1h, 6h, 24h): " +
    humidity.intervalCounts.join(", ")
  );

  if (hourly[hourly.length - 1].minutes < FORECAST_MIN_MINUTES) {

    Logger.log(
      "Latest hour has limited data. Using available average " +
      "with default alpha and fallback bounds."
    );
  }

  Logger.log(
    "Temperature bound methods (1h, 6h, 24h): " +
    [0, 5, 23].map(function(i) {

      return temperature.rows[i].boundMethod;

    }).join(", ")
  );

  Logger.log(
    "Humidity bound methods (1h, 6h, 24h): " +
    [0, 5, 23].map(function(i) {

      return humidity.rows[i].boundMethod;

    }).join(", ")
  );

  Logger.log("Adaptive EMA forecasts generated successfully.");
}


// ==========================================
// 2. Aggregate Sensor Data by Hour
// ==========================================

function aggregateForecastHourlyData(validData) {

  const latestTime =
    validData[validData.length - 1][0].getTime();

  const maxHours = FORECAST_HISTORY_DAYS * 24;

  const buckets = [];

  // Create consecutive hourly windows ending at the latest
  // valid timestamp. Empty hours remain explicit gaps.
  for (let i = 0; i < maxHours; i++) {

    buckets.push(new Map());
  }

  for (let i = 0; i < validData.length; i++) {

    const row = validData[i];

    const elapsed = latestTime - row[0].getTime();

    const age = Math.floor(
      elapsed / FORECAST_HOUR_MS
    );

    if (age < 0 || age >= maxHours) {

      continue;
    }

    // Average duplicate readings within the same minute first
    const minute = Math.floor(elapsed / 60000);

    const bucket = buckets[age];

    let entry = bucket.get(minute);

    if (!entry) {

      entry = {
        temperature: 0,
        humidity: 0,
        count: 0
      };

      bucket.set(minute, entry);
    }

    entry.temperature += row[1];
    entry.humidity += row[2];
    entry.count++;
  }

  const hourly = [];

  for (let age = maxHours - 1; age >= 0; age--) {

    const bucket = buckets[age];

    const count = bucket.size;

    let temperature = null;
    let humidity = null;

    // Only sufficiently sampled historical hours are used
    // to select alpha and calibrate prediction intervals.
    // The latest hour may use a partial average as a fallback.
    if (count >= FORECAST_MIN_MINUTES ||
        (age === 0 && count > 0)) {

      let temperatureSum = 0;
      let humiditySum = 0;

      bucket.forEach(function(entry) {

        temperatureSum += entry.temperature / entry.count;
        humiditySum += entry.humidity / entry.count;
      });

      temperature = temperatureSum / count;
      humidity = humiditySum / count;
    }

    hourly.push({
      timestamp: new Date(
        latestTime - age * FORECAST_HOUR_MS
      ),
      temperature: temperature,
      humidity: humidity,
      minutes: count
    });
  }

  return hourly;
}


// ==========================================
// 3. Adaptive EMA and Hourly Prediction
// ==========================================

function calculateForecasts(
  timestamps, values, maximum, partialLatest
) {

  const n = values.length;

  if (n === 0 || timestamps.length !== n ||
      values[n - 1] === null) {

    throw new Error("Latest hourly sensor data unavailable.");
  }

  // Limited data: retain a useful point forecast without
  // pretending to have reliable historical uncertainty.
  if (partialLatest) {

    return {
      alpha: FORECAST_DEFAULT_ALPHA,
      rows: buildHourlyForecastRows(
        timestamps[n - 1],
        values[n - 1],
        [],
        maximum
      ),
      intervalCounts: [0, 0, 0]
    };
  }

  // Each candidate maintains its own EMA and past errors.
  const candidates = FORECAST_ALPHA_CANDIDATES.map(
    function(alpha) {

      return {
        alpha: alpha,
        level: null,
        errors: []
      };
    }
  );

  const historicalForecasts = [];

  const segments = [];

  let segment = 0;

  let selectedAlpha = FORECAST_DEFAULT_ALPHA;

  for (let t = 0; t < n; t++) {

    const actual = values[t];

    // Reset EMA levels across missing hourly readings.
    if (actual === null) {

      candidates.forEach(function(model) {

        model.level = null;
      });

      segment++;

      historicalForecasts.push(null);

      segments.push(segment);

      continue;
    }

    candidates.forEach(function(model) {

      if (model.level !== null) {

        // Previous EMA predicts the current hour.
        // Calculate the error before updating with actual data.
        model.errors.push({
          index: t,
          error: Math.abs(actual - model.level)
        });
      }

      // Keep only recent one-hour forecast errors.
      model.errors = model.errors.filter(function(item) {

        return item.index > t - FORECAST_ALPHA_WINDOW;
      });

      if (model.level === null) {

        model.level = actual;

      } else {

        model.level =
          model.alpha * actual +
          (1 - model.alpha) * model.level;
      }
    });

    // Choose the alpha with the lowest recent MAE.
    const best = selectForecastAlpha(candidates);

    selectedAlpha = best.alpha;

    // This is the forecast available at time t.
    // Future observations are never used to select its alpha.
    historicalForecasts.push(best.level);

    segments.push(segment);
  }

  const pointForecast =
    historicalForecasts[n - 1];

  const errorsByHorizon = [];

  // Estimate errors separately for 1h, 2h, ... 24h.
  for (let horizon = 1; horizon <= 24; horizon++) {

    errorsByHorizon.push(
      calculateForecastErrors(
        values,
        historicalForecasts,
        segments,
        horizon
      )
    );
  }

  return {
    alpha: selectedAlpha,

    rows: buildHourlyForecastRows(
      timestamps[n - 1],
      pointForecast,
      errorsByHorizon,
      maximum
    ),

    intervalCounts: [
      errorsByHorizon[0].length,
      errorsByHorizon[5].length,
      errorsByHorizon[23].length
    ]
  };
}


// ==========================================
// 4. Select Alpha Using Mean Absolute Error
// ==========================================

function selectForecastAlpha(candidates) {

  const defaultModel = candidates.find(
    function(model) {

      return model.alpha === FORECAST_DEFAULT_ALPHA;
    }
  );

  let best = defaultModel;

  let bestMAE = Infinity;

  candidates.forEach(function(model) {

    if (model.errors.length < FORECAST_MIN_ALPHA_ERRORS) {

      return;
    }

    const sum = model.errors.reduce(
      function(total, item) {

        return total + item.error;

      }, 0
    );

    const mae = sum / model.errors.length;

    // Prefer the default or closest-to-default alpha on ties.
    if (mae < bestMAE - 1e-10 ||
        (Math.abs(mae - bestMAE) <= 1e-10 &&
         Math.abs(model.alpha - FORECAST_DEFAULT_ALPHA) <
         Math.abs(best.alpha - FORECAST_DEFAULT_ALPHA))) {

      best = model;

      bestMAE = mae;
    }
  });

  return best;
}


// ==========================================
// 5. Historical Forecast Errors by Horizon
// ==========================================

function calculateForecastErrors(
  actualValues,
  historicalForecasts,
  segments,
  horizon
) {

  const errors = [];

  for (let i = 0; i + horizon < actualValues.length; i++) {

    const target = i + horizon;

    // Do not use error pairs that cross a missing hour.
    if (historicalForecasts[i] !== null &&
        actualValues[target] !== null &&
        segments[i] === segments[target]) {

      errors.push(
        actualValues[target] - historicalForecasts[i]
      );
    }
  }

  return errors;
}


// ==========================================
// 6. Build Forecasts and Prediction Intervals
// ==========================================

function buildHourlyForecastRows(
  lastTimestamp,
  pointForecast,
  errorsByHorizon,
  maximum
) {

  const forecasts = [];

  for (let horizon = 1; horizon <= 24; horizon++) {

    const errors = errorsByHorizon[horizon - 1] || [];

    // Default to provisional +/-10% bounds when historical
    // forecast errors are insufficient. These are NOT
    // statistical 95% prediction intervals.
    let upperBound = Math.min(
      maximum, pointForecast * (1 + FORECAST_FALLBACK_MARGIN)
    );

    let lowerBound = Math.max(
      0, pointForecast * (1 - FORECAST_FALLBACK_MARGIN)
    );

    let boundMethod = "Estimated +/-10% (fallback)";

    if (errors.length >= FORECAST_MIN_INTERVAL_ERRORS) {

      const meanError = errors.reduce(
        function(sum, error) {

          return sum + error;

        }, 0
      ) / errors.length;

      const deviation = calculateForecastStandardDeviation(
        errors, meanError
      );

      // Bias-aware approximate 95% prediction interval.
      // Include the EMA point forecast within the bounds.
      const margin = Math.abs(meanError) + 1.96 * deviation;

      lowerBound = Math.max(0, pointForecast - margin);

      upperBound = Math.min(maximum, pointForecast + margin);

      boundMethod = "Approximate 95% prediction interval";
    }

    forecasts.push({

      timestamp: new Date(
        lastTimestamp.getTime() +
        horizon * FORECAST_HOUR_MS
      ),

      forecastValue: pointForecast,

      upperBound: upperBound,

      lowerBound: lowerBound,

      boundMethod: boundMethod,

      errorSamples: errors.length
    });
  }

  return forecasts;
}


// ==========================================
// 7. Sample Standard Deviation
// ==========================================

function calculateForecastStandardDeviation(values, mean) {

  const squaredErrors = values.reduce(
    function(sum, value) {

      return sum + Math.pow(value - mean, 2);

    }, 0
  );

  return Math.sqrt(
    squaredErrors / (values.length - 1)
  );
}


// ==========================================
// Exponential Moving Average (EMA)
// ==========================================

function calculateEMA(values, smoothingFactor) {

  if (values.length < 1) {

    return null;
  }

  // Validate smoothing factor
  if (

    !isFinite(smoothingFactor) ||

    smoothingFactor <= 0 ||

    smoothingFactor > 1

  ) {

    throw new Error(
      "Invalid EMA smoothing factor."
    );
  }

  var ema = values[0];

  for (var i = 1; i < values.length; i++) {

    ema = smoothingFactor * values[i]
        + (1 - smoothingFactor) * ema;
  }

  return ema;
}


// ==========================================
// Google Sheets Custom Menu
// ==========================================

function onOpen() {

  var ui = SpreadsheetApp.getUi();

  ui.createMenu("Sensor Data")

    .addItem(
      "Generate Forecasts",
      "generateForecasts"
    )

    .addItem(
      "Clear All Data",
      "clearData"
    )

    .addToUi();
}


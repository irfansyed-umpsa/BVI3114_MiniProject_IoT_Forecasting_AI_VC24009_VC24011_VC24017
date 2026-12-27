
// ==========================================
// GROQ AI ANALYSIS V2.4
// Concise Unified AI Reporting System
// ==========================================

const GROQ_MODEL = "openai/gpt-oss-120b";

const GROQ_URL =
  "https://api.groq.com/openai/v1/chat/completions";


// ==========================================
// 1. Real-time AI Analysis
// ==========================================

function generateAIAnalysis() {

  generateUnifiedAIReport("Real-time", 1);
}


// ==========================================
// 2. Daily AI Report
// ==========================================

function generateDailyReport() {

  generateUnifiedAIReport("Daily", 1);
}


// ==========================================
// 3. Weekly AI Report
// ==========================================

function generateWeeklyReport() {

  generateUnifiedAIReport("Weekly", 7);
}


// ==========================================
// 4. Main AI Report Function
// ==========================================

function generateUnifiedAIReport(reportType, days) {

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const sensorSheet = ss.getSheetByName("SensorData");

  const forecastSheet = ss.getSheetByName("Forecasts");

  // Preprocess historical sensor data
  const sensorData = preprocessSensorData(
    sensorSheet,
    days
  );

  let forecastData = null;

  // Retrieve forecasts for Real-time analysis only
  if (reportType === "Real-time") {

    forecastData = getForecastData(forecastSheet);
  }

  // Build AI prompt
  const prompt = buildAIPrompt(
    reportType,
    sensorData,
    forecastData
  );

  // Request AI analysis from Groq
  const aiResult = callGroqAPI(prompt);

  // Save report into AI_Analysis sheet
  saveUnifiedAIReport(
    ss,
    reportType,
    sensorData,
    aiResult
  );

  Logger.log(
    reportType + " AI report generated successfully."
  );
}


// ==========================================
// 5. Sensor Data Preprocessing
// ==========================================

function preprocessSensorData(sheet, days) {

  if (!sheet || sheet.getLastRow() < 2) {

    throw new Error("No sensor data available.");
  }

  // Read Timestamp, Temperature and Humidity
  const values = sheet.getRange(
    2,
    1,
    sheet.getLastRow() - 1,
    3
  ).getValues();

  // Define report period
  const endTime = Date.now();

  const startTime =
    endTime - (days * 24 * 60 * 60 * 1000);

  // Filter valid sensor readings
  const validData = values.filter(function(row) {

    return (

      row[0] instanceof Date &&
      !isNaN(row[0].getTime()) &&

      row[0].getTime() >= startTime &&
      row[0].getTime() <= endTime &&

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

  // Check available data
  if (validData.length === 0) {

    throw new Error(
      "No valid sensor readings for this period."
    );
  }

  // Sort readings by timestamp
  validData.sort(function(a, b) {

    return a[0] - b[0];
  });

  // Retrieve first and latest readings
  const first = validData[0];

  const latest = validData[validData.length - 1];

  // Separate temperature readings
  const temperatures = validData.map(function(row) {

    return row[1];
  });

  // Separate humidity readings
  const humidities = validData.map(function(row) {

    return row[2];
  });

  // Calculate available monitoring duration
  const durationHours = roundValue(

    (latest[0].getTime() -
     first[0].getTime()) / 3600000
  );

  // Return processed sensor data
  return {

    requestedDays: days,

    periodStart: new Date(startTime),

    periodEnd: new Date(endTime),

    firstReading: first[0],

    lastReading: latest[0],

    durationHours: durationHours,

    totalRecords: validData.length,

    latest: {

      timestamp: latest[0],

      temperature: latest[1],

      humidity: latest[2],

      ageMinutes: roundValue(

        (endTime - latest[0].getTime()) / 60000
      )
    },

    temperature: calculateAIStatistics(
      temperatures
    ),

    humidity: calculateAIStatistics(
      humidities
    )
  };
}


// ==========================================
// 6. Calculate Historical Statistics
// ==========================================

function calculateAIStatistics(values) {

  // Calculate total value
  const total = values.reduce(function(sum, value) {

    return sum + value;

  }, 0);

  // Calculate average
  const average = total / values.length;

  // Retrieve first and last values
  const firstValue = values[0];

  const lastValue = values[values.length - 1];

  // Return calculated statistics
  return {

    minimum: roundValue(Math.min(...values)),

    maximum: roundValue(Math.max(...values)),

    average: roundValue(average),

    firstValue: roundValue(firstValue),

    lastValue: roundValue(lastValue),

    change: roundValue(lastValue - firstValue)
  };
}


// ==========================================
// 7. Retrieve Forecast Data
// ==========================================

function getForecastData(sheet) {

  // Check forecast availability
  if (!sheet || sheet.getLastRow() < 2) {

    throw new Error(
      "Please generate forecasts first."
    );
  }

  // Read forecast data
  const values = sheet.getRange(
    2,
    1,
    sheet.getLastRow() - 1,
    7
  ).getValues();

  const referenceTime = Date.now();

  // Filter valid future forecasts
  const validForecasts = values.filter(function(row) {

    return (

      row[0] instanceof Date &&
      row[0].getTime() > referenceTime &&

      typeof row[1] === "number" &&
      isFinite(row[1]) &&

      typeof row[4] === "number" &&
      isFinite(row[4])
    );
  });

  // Check available future forecasts
  if (validForecasts.length === 0) {

    throw new Error(
      "Forecast data expired. Generate new forecasts."
    );
  }

  // Required forecast horizons
  const horizons = [1, 6, 24];

  const forecasts = {};

  // Retrieve each forecasting horizon
  horizons.forEach(function(hour) {

    const targetTime =
      referenceTime + (hour * 3600000);

    let closest = null;

    let smallestDifference = Infinity;

    // Find closest available forecast
    validForecasts.forEach(function(row) {

      const difference = Math.abs(

        row[0].getTime() - targetTime
      );

      if (difference < smallestDifference) {

        closest = row;

        smallestDifference = difference;
      }
    });

    // Maximum timestamp difference: 60 minutes
    if (!closest || smallestDifference > 3600000) {

      forecasts[hour + "h"] = null;

      return;
    }

    // Store forecast values and prediction intervals
    forecasts[hour + "h"] = {

      timestamp: closest[0],

      actualHorizonHours: roundValue(

        (closest[0].getTime() -
         referenceTime) / 3600000
      ),

      temperature: {

        forecast: closest[1],

        upperBound: validAIBound(closest[2]),

        lowerBound: validAIBound(closest[3])
      },

      humidity: {

        forecast: closest[4],

        upperBound: validAIBound(closest[5]),

        lowerBound: validAIBound(closest[6])
      }
    };
  });

  return forecasts;
}


// ==========================================
// 8. Build Unified AI Prompt
// ==========================================

function buildAIPrompt(
  reportType,
  sensorData,
  forecastData
) {

  let reportInstructions;

  // Real-time analysis instructions
  if (reportType === "Real-time") {

    reportInstructions = `
1. analysis:
   Summarize the latest temperature and humidity.

2. trend:
   Summarize the observed temperature and
   humidity changes using historical data.

3. prediction:
   Interpret the available 1-hour, 6-hour
   and 24-hour forecasts.
   Include prediction intervals when available.
   Combine identical forecast results.
   Mention actual horizons if meaningfully different.
`;

  } else {

    // Daily and Weekly report instructions
    reportInstructions = `
1. analysis:
   Summarize the average, minimum and maximum
   temperature and humidity.

2. trend:
   Summarize the observed environmental changes.

3. prediction:
   Summarize the key historical findings.
   Do not generate future predictions.
`;
  }

  // Return complete AI prompt
  return `
You are an AI assistant for an IoT temperature
and humidity monitoring system.

REPORT TYPE:
${reportType}

SENSOR DATA:
${JSON.stringify(sensorData, null, 2)}

FORECAST DATA:
${JSON.stringify(forecastData, null, 2)}

INSTRUCTIONS:
${reportInstructions}

IMPORTANT RULES:

- Use simple and concise English.
- Maximum 30 words per section.
- Use only the supplied data.
- Do not invent sensor or forecast values.
- Do not repeat the same information.
- Do not provide recommendations.
- Use available historical data even if incomplete.
- Briefly mention incomplete coverage for
  Daily and Weekly reports.
- Mention outdated readings when relevant.
- Do not assume uninterrupted monitoring.
- Do not assume a continuous trend from
  first and last readings alone.
- Humidity changes are in percentage points.
- Forecasts are estimates, not guarantees.
- Null means unavailable data.

Return ONLY a valid JSON object containing
three non-empty string fields:

{
  "analysis": "Concise environmental analysis",
  "trend": "Concise trend analysis",
  "prediction": "Concise predictive insights or key findings"
}
`;
}


// ==========================================
// 9. Groq API Communication
// ==========================================

function callGroqAPI(prompt) {

  // Retrieve API key securely
  const apiKey = PropertiesService
    .getScriptProperties()
    .getProperty("GROQ_API_KEY");

  // Check API key availability
  if (!apiKey) {

    throw new Error("GROQ_API_KEY not found.");
  }

  // Prepare API request
  const payload = {

    model: GROQ_MODEL,

    messages: [

      {
        role: "user",
        content: prompt
      }
    ],

    temperature: 0.2,

    max_completion_tokens: 2000,

    response_format: {

      type: "json_object"
    },

    stream: false
  };

  // Send request to Groq API
  const response = UrlFetchApp.fetch(GROQ_URL, {

    method: "post",

    contentType: "application/json",

    headers: {

      Authorization: "Bearer " + apiKey
    },

    payload: JSON.stringify(payload),

    muteHttpExceptions: true
  });

  // Retrieve HTTP status code
  const statusCode = response.getResponseCode();

  // Validate HTTP response
  if (statusCode !== 200) {

    throw new Error(

      "Groq API Error (" + statusCode + "): " +

      response.getContentText()
    );
  }

  // Parse API response
  const result = JSON.parse(
    response.getContentText()
  );

  // Validate response structure
  if (

    !result.choices ||
    !result.choices.length ||
    !result.choices[0].message ||
    !result.choices[0].message.content

  ) {

    throw new Error("Empty Groq AI response.");
  }

  // Extract JSON response
  const aiText = result.choices[0]
    .message.content
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");

  // Convert JSON text into JavaScript object
  const aiResult = JSON.parse(aiText);

  // Validate required AI fields
  const requiredFields = [

    aiResult.analysis,

    aiResult.trend,

    aiResult.prediction
  ];

  const validResponse = requiredFields.every(

    function(value) {

      return (

        typeof value === "string" &&
        value.trim().length > 0
      );
    }
  );

  // Reject incomplete AI response
  if (!validResponse) {

    throw new Error("Incomplete Groq AI response.");
  }

  return aiResult;
}


// ==========================================
// 10. Save Unified AI Report
// ==========================================

function saveUnifiedAIReport(
  ss,
  reportType,
  data,
  aiResult
) {

  let aiSheet = ss.getSheetByName("AI_Analysis");

  // Create sheet automatically
  if (!aiSheet) {

    aiSheet = ss.insertSheet("AI_Analysis");
  }

  // Create column headers
  if (aiSheet.getLastRow() === 0) {

    aiSheet.appendRow([

      "Timestamp",

      "Record Type",

      "Record Period",

      "AI Analysis"
    ]);

    // Format column headers
    aiSheet.getRange(1, 1, 1, 4)
      .setFontWeight("bold")
      .setBackground("#1F4E78")
      .setFontColor("#FFFFFF");

    aiSheet.setFrozenRows(1);
  }

  // Determine report period
  const recordPeriod = reportType === "Weekly"
    ? "Last 7 Days"
    : "Last 24 Hours";

  // Define report section titles
  let analysisTitle;

  let insightTitle;

  if (reportType === "Real-time") {

    analysisTitle = "REAL-TIME ANALYSIS";

    insightTitle = "PREDICTIVE INSIGHTS";

  } else if (reportType === "Daily") {

    analysisTitle = "DAILY SUMMARY";

    insightTitle = "KEY FINDINGS";

  } else {

    analysisTitle = "WEEKLY SUMMARY";

    insightTitle = "KEY FINDINGS";
  }

  // Combine all AI results into one cell
  const combinedAnalysis =

    analysisTitle + "\n" +
    aiResult.analysis + "\n\n" +

    "TREND ANALYSIS\n" +
    aiResult.trend + "\n\n" +

    insightTitle + "\n" +
    aiResult.prediction;

  // Save report into Google Sheets
  aiSheet.appendRow([

    new Date(),

    reportType,

    recordPeriod,

    safeAIText(combinedAnalysis)
  ]);

  // Retrieve latest row
  const lastRow = aiSheet.getLastRow();

  // Format timestamp
  aiSheet.getRange(lastRow, 1)
    .setNumberFormat("dd/MM/yyyy HH:mm:ss");

  // Wrap AI analysis text
  aiSheet.getRange(lastRow, 4)
    .setWrap(true);

  // Align content vertically
  aiSheet.getRange(lastRow, 1, 1, 4)
    .setVerticalAlignment("top");

  // Configure column widths
  aiSheet.setColumnWidth(1, 180);

  aiSheet.setColumnWidth(2, 120);

  aiSheet.setColumnWidth(3, 150);

  aiSheet.setColumnWidth(4, 700);

  // Automatically adjust row height
  aiSheet.autoResizeRows(lastRow, 1);
}


// ==========================================
// 11. Helper Functions
// ==========================================

// Round numerical values to two decimal places
function roundValue(value) {

  return Math.round(value * 100) / 100;
}


// Validate prediction interval values
function validAIBound(value) {

  if (

    typeof value === "number" &&
    isFinite(value)

  ) {

    return value;
  }

  return null;
}


// Prevent AI output from becoming a formula
function safeAIText(value) {

  if (/^[=+\-@]/.test(value.trim())) {

    return "'" + value;
  }

  return value;
}


// ==========================================
// 12. Compatibility with Previous Version
// ==========================================

function generateMockAIAnalysis() {

  generateAIAnalysis();
}

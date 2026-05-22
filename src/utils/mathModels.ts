/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DataPoint, CleaningConfig, ModelType, ModelMetrics, PredictionResult, CleaningReport, ScalingStrategy } from "../types";

// Helper: standard deviation
function getStandardDeviation(arr: number[], mean: number): number {
  if (arr.length <= 1) return 1;
  const variance = arr.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

/**
 * Clean and Preprocess raw dataset based on User's selected Cleaning Strategy
 */
export function cleanAndPreprocessData(
  rawData: DataPoint[],
  config: CleaningConfig
): { cleaned: DataPoint[]; report: CleaningReport; stats: { min: number; max: number; mean: number; stdDev: number } } {
  let missingValuesImputed = 0;
  let outliersRemoved = 0;

  // Step 1: Make a deep copy of raw data, preserve original Y
  let data: DataPoint[] = rawData.map((d) => ({
    ...d,
    originalY: d.y,
  }));

  // Step 2: Handle Imputation of missing values (NaN or null)
  // We first compute standard stats excluding missing values
  const getValidValues = () => data.map((d) => d.y).filter((y) => y !== null && y !== undefined && !isNaN(y));
  
  let validValues = getValidValues();
  if (validValues.length === 0) {
    // Escape hatch for blank datasets
    return {
      cleaned: rawData.map(d => ({ ...d, y: d.y || 0 })),
      report: { missingValuesImputed: 0, outliersRemoved: 0, normalization: "None" },
      stats: { min: 0, max: 0, mean: 0, stdDev: 1 }
    };
  }

  const computeMean = (vals: number[]) => vals.reduce((a, b) => a + b, 0) / vals.length;
  // Compute Median
  const computeMedian = (vals: number[]) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const meanVal = computeMean(validValues);
  const medianVal = computeMedian(validValues);

  if (config.imputation === "drop") {
    // Filter out rows directly
    data = data.filter((d) => d.y !== null && d.y !== undefined && !isNaN(d.y));
  } else {
    for (let i = 0; i < data.length; i++) {
      const y = data[i].y;
      if (y === null || y === undefined || isNaN(y)) {
        missingValuesImputed++;
        if (config.imputation === "mean") {
          data[i].y = meanVal;
        } else if (config.imputation === "median") {
          data[i].y = medianVal;
        } else if (config.imputation === "forward_fill") {
          // Find last valid value
          let fillVal = meanVal;
          for (let prev = i - 1; prev >= 0; prev--) {
            const py = data[prev].y;
            if (py !== null && py !== undefined && !isNaN(py)) {
              fillVal = py;
              break;
            }
          }
          data[i].y = fillVal;
        } else if (config.imputation === "backward_fill") {
          // Find next valid value
          let fillVal = meanVal;
          for (let next = i + 1; next < data.length; next++) {
            const ny = data[next].y;
            if (ny !== null && ny !== undefined && !isNaN(ny)) {
              fillVal = ny;
              break;
            }
          }
          data[i].y = fillVal;
        }
      }
    }
  }

  // Refresh valid values after imputation
  validValues = getValidValues();

  // Step 3: Outlier Processing using Winsorization / Clamping (to keep index integrity for time-series)
  if (config.outlierMultiplier > 0 && validValues.length > 4) {
    const sortedVals = [...validValues].sort((a, b) => a - b);
    const q1Idx = Math.floor(sortedVals.length * 0.25);
    const q3Idx = Math.floor(sortedVals.length * 0.75);
    const q1 = sortedVals[q1Idx];
    const q3 = sortedVals[q3Idx];
    const iqr = q3 - q1;
    const lowerLim = q1 - config.outlierMultiplier * iqr;
    const upperLim = q3 + config.outlierMultiplier * iqr;

    for (let i = 0; i < data.length; i++) {
      const y = data[i].y;
      if (y < lowerLim) {
        data[i].y = lowerLim;
        outliersRemoved++;
      } else if (y > upperLim) {
        data[i].y = upperLim;
        outliersRemoved++;
      }
    }
    // Recalculate valid after capping outliers
    validValues = getValidValues();
  }

  // Calculate final statistics of treated values
  const finalMin = Math.min(...validValues);
  const finalMax = Math.max(...validValues);
  const finalMean = computeMean(validValues);
  const finalStdDev = getStandardDeviation(validValues, finalMean);

  // Step 4: Scaling Configuration
  let normDesc = "None (Original Units)";
  if (config.scaling === "min_max") {
    normDesc = "Min-Max Normalized [0, 1]";
    const range = finalMax - finalMin || 1;
    data = data.map((d) => ({
      ...d,
      y: (d.y - finalMin) / range,
    }));
  } else if (config.scaling === "z_score") {
    normDesc = "Z-Score Standardized (μ=0, σ=1)";
    const std = finalStdDev || 1;
    data = data.map((d) => ({
      ...d,
      y: (d.y - finalMean) / std,
    }));
  }

  return {
    cleaned: data,
    report: {
      missingValuesImputed,
      outliersRemoved,
      normalization: normDesc,
    },
    stats: {
      min: finalMin,
      max: finalMax,
      mean: finalMean,
      stdDev: finalStdDev,
    },
  };
}

/**
 * Solve a system of linear equations using Gauss-Jordan Elimination
 * MA = B
 */
function solveGaussJordan(M: number[][], B: number[]): number[] {
  const n = B.length;
  // Create augmented matrix
  const A: number[][] = [];
  for (let i = 0; i < n; i++) {
    A.push([...M[i], B[i]]);
  }

  for (let i = 0; i < n; i++) {
    // Find pivot row
    let maxEl = Math.abs(A[i][i]);
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > maxEl) {
        maxEl = Math.abs(A[k][i]);
        maxRow = k;
      }
    }

    // Swap pivot row
    if (maxRow !== i) {
      const temp = A[i];
      A[i] = A[maxRow];
      A[maxRow] = temp;
    }

    // Ensure pivot is not zero
    if (Math.abs(A[i][i]) < 1e-12) {
      // Degenerate system or collinear features.
      // Small regularizer to stay robust
      A[i][i] = 1e-9;
    }

    // Reduce other rows
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const c = -A[k][i] / A[i][i];
      for (let j = i; j <= n; j++) {
        if (i === j) {
          A[k][j] = 0;
        } else {
          A[k][j] += c * A[i][j];
        }
      }
    }

    // Normalize pivot row
    const div = A[i][i];
    for (let j = i; j <= n; j++) {
      A[i][j] /= div;
    }
  }

  // Extract result vector
  return A.map((row) => row[n]);
}

/**
 * Evaluates prediction accuracy metrics (on test set if available, fallback to train)
 */
function computeMetrics(actuals: number[], predicted: number[], historicalAll: number[]): ModelMetrics {
  const n = actuals.length;
  if (n === 0) {
    return { r2: 0, mae: 0, rmse: 0, mape: 0, sampleSize: 0, min: 0, max: 0, mean: 0 };
  }

  let totalAbsoluteError = 0;
  let totalSquareError = 0;
  let totalPercentageError = 0;

  // Mean of actual data points
  const actualMean = actuals.reduce((a, b) => a + b, 0) / n;

  // Sum of squares total: variance from mean
  let sumOfSquaresTotal = 0;
  // Sum of squares residual: model errors
  let sumOfSquaresResidual = 0;

  for (let i = 0; i < n; i++) {
    const act = actuals[i];
    const pred = predicted[i];
    const error = act - pred;

    totalAbsoluteError += Math.abs(error);
    totalSquareError += error * error;
    
    if (act !== 0) {
      totalPercentageError += Math.abs(error / act) * 100;
    } else {
      // Graceful fallback for zero values
      totalPercentageError += Math.abs(error) * 100;
    }

    sumOfSquaresTotal += Math.pow(act - actualMean, 2);
    sumOfSquaresResidual += Math.pow(act - pred, 2);
  }

  const mae = totalAbsoluteError / n;
  const rmse = Math.sqrt(totalSquareError / n);
  const mape = totalPercentageError / n;

  // R-squared is 1 - (SS_res / SS_tot). If SS_tot is zero, say 1 if fit is perfect, else 0
  let r2 = 1;
  if (sumOfSquaresTotal > 0) {
    r2 = 1 - sumOfSquaresResidual / sumOfSquaresTotal;
  } else if (sumOfSquaresResidual > 0) {
    r2 = 0;
  }
  // Clamp boundaries of R² to realistic bounds
  r2 = Math.max(-5, Math.min(1, r2));

  const allMin = Math.min(...historicalAll);
  const allMax = Math.max(...historicalAll);
  const allMean = historicalAll.reduce((a, b) => a + b, 0) / historicalAll.length;

  return {
    r2,
    mae,
    rmse,
    mape,
    sampleSize: historicalAll.length,
    min: allMin,
    max: allMax,
    mean: allMean,
  };
}

/**
 * Master fitting routine
 * Fits the selected mathematical/time-series model on historical data.
 * Validates on test split, and forecasts future points.
 * All math functions operate on raw (and scaled) coordinates, and scale back to normal units at completion automatically!
 */
export function fitAndForecastModel(
  cleanedPoints: DataPoint[],
  modelType: ModelType,
  horizon: number,
  trainSplit: number, // split percentage (e.g., 80)
  scaling: ScalingStrategy,
  originalStats: { min: number; max: number; mean: number; stdDev: number },
  extraConfig?: {
    polyDegree?: number;
    maWindowSize?: number;
  }
): PredictionResult {
  const N = cleanedPoints.length;
  const trainCount = Math.max(3, Math.round(N * (trainSplit / 100)));

  // Splitting cleanedPoints into train and test subsets
  const trainPoints = cleanedPoints.slice(0, trainCount);
  const testPoints = cleanedPoints.slice(trainCount);

  // Extract raw model arrays
  const trainX = trainPoints.map((p) => p.x);
  const trainY = trainPoints.map((p) => p.y);
  const allX = cleanedPoints.map((p) => p.x);
  const allY = cleanedPoints.map((p) => p.y);

  // Model-specific fit storage
  let equations: string[] = [];
  let fitTestY: number[] = [];
  let fitAllY: number[] = [];
  let forecastY: number[] = [];

  // Determine future X timeline
  const lastX = allX[N - 1];
  const xDiff = N > 1 ? (allX[N - 1] - allX[0]) / (N - 1) : 1;
  const forecastX: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    forecastX.push(lastX + h * xDiff);
  }

  // Reverse scaling helper to report variables correctly in display charts/metrics
  const unscaleY = (val: number): number => {
    if (scaling === "min_max") {
      return val * (originalStats.max - originalStats.min) + originalStats.min;
    }
    if (scaling === "z_score") {
      return val * originalStats.stdDev + originalStats.mean;
    }
    return val;
  };

  if (modelType === "linear") {
    // Fit Linear Regression: Y = B0 + B1 * X
    const meanX = trainX.reduce((a, b) => a + b, 0) / trainCount;
    const meanY = trainY.reduce((a, b) => a + b, 0) / trainCount;

    let num = 0;
    let den = 0;
    for (let i = 0; i < trainCount; i++) {
      num += (trainX[i] - meanX) * (trainY[i] - meanY);
      den += Math.pow(trainX[i] - meanX, 2);
    }
    
    // Safety handle horizontal line
    const b1 = den !== 0 ? num / den : 0;
    const b0 = meanY - b1 * meanX;

    // Report equation on unscaled dimensions
    const displayB1 = b1 * (scaling === "none" ? 1 : (originalStats.max - originalStats.min));
    const displayB0 = unscaleY(b0) - (scaling !== "none" ? displayB1 * meanX : 0);

    equations.push(`y = ${displayB0.toFixed(4)} + (${displayB1.toFixed(4)} * x)`);
    equations.push(`Trend Orientation: ${displayB1 > 0 ? "Upward (+) Slope" : "Downward (-) Slope"}`);

    // Generate fits
    fitAllY = allX.map((x) => b0 + b1 * x);
    forecastY = forecastX.map((x) => b0 + b1 * x);

  } else if (modelType === "polynomial") {
    // Fits a user selected degree: defaults to degree 3
    const degree = extraConfig?.polyDegree || (trainCount > 8 ? 3 : 2);
    const mSize = degree + 1;

    // X degree combinations and sum matrices
    const M: number[][] = [];
    const B: number[] = [];

    for (let row = 0; row < mSize; row++) {
      M.push([]);
      for (let col = 0; col < mSize; col++) {
        const power = row + col;
        const sumXPower = trainX.reduce((acc, x) => acc + Math.pow(x, power), 0);
        M[row].push(sumXPower);
      }
      const sumYPower = trainX.reduce((acc, x, idx) => acc + trainY[idx] * Math.pow(x, row), 0);
      B.push(sumYPower);
    }

    const coeffs = solveGaussJordan(M, B); // [a0, a1, a2, a3...]

    // Construct pretty equation string
    const printTerms: string[] = [];
    coeffs.forEach((c, idx) => {
      // Map back to close approximation of raw units for visual understanding
      const approxC = c * (scaling === "none" ? 1 : (originalStats.max - originalStats.min));
      if (idx === 0) {
        printTerms.push(`${unscaleY(coeffs[0]).toFixed(3)}`);
      } else {
        printTerms.push(`(${approxC.toFixed(4)} * x^${idx})`);
      }
    });
    equations.push(`y = ` + printTerms.join(" + "));
    equations.push(`Fitted Model Degree: Polynomial Series (Order ${degree})`);

    // Fit polynomial helper
    const evalPoly = (val: number) => {
      return coeffs.reduce((acc, c, power) => acc + c * Math.pow(val, power), 0);
    };

    fitAllY = allX.map((x) => evalPoly(x));
    forecastY = forecastX.map((x) => evalPoly(x));

  } else if (modelType === "exponential_smoothing") {
    // Double Exponential Smoothing (Holt's Linear Trend method)
    // Good for trending, non-seasonal data series
    const alpha = 0.4;
    const beta = 0.2;

    const level: number[] = [];
    const trend: number[] = [];

    // Intialization
    level[0] = trainY[0];
    trend[0] = trainCount > 1 ? trainY[1] - trainY[0] : 0;

    for (let i = 1; i < trainCount; i++) {
      level[i] = alpha * trainY[i] + (1 - alpha) * (level[i - 1] + trend[i - 1]);
      trend[i] = beta * (level[i] - level[i - 1]) + (1 - beta) * trend[i - 1];
    }

    const lastL = level[trainCount - 1];
    const lastT = trend[trainCount - 1];

    equations.push(`Holt's Linear Trend Forecasting`);
    equations.push(`Hyperparameters: alpha (Level) = ${alpha}, beta (Trend) = ${beta}`);
    equations.push(`Estimated Level: ${unscaleY(lastL).toFixed(2)}, Projected Trend Factor: ${unscaleY(lastT).toFixed(4)} per step`);

    // Simulate fits on the whole historical set (continuing level smoothing)
    const levelFit: number[] = [...level];
    const trendFit: number[] = [...trend];
    
    fitAllY.push(trainY[0]);
    for (let i = 1; i < N; i++) {
      if (i < trainCount) {
        fitAllY.push(levelFit[i - 1] + trendFit[i - 1]);
      } else {
        // Expand the smoothing to test indices
        const nextL = alpha * allY[i] + (1 - alpha) * (levelFit[i - 1] + trendFit[i - 1]);
        const nextT = beta * (nextL - levelFit[i - 1]) + (1 - beta) * trendFit[i - 1];
        levelFit.push(nextL);
        trendFit.push(nextT);
        fitAllY.push(levelFit[i - 1] + trendFit[i - 1]);
      }
    }

    const finalL = levelFit[N - 1];
    const finalT = trendFit[N - 1];

    // Forecast out from the end of the historical series
    for (let h = 1; h <= horizon; h++) {
      forecastY.push(finalL + h * finalT);
    }

  } else if (modelType === "moving_average") {
    // Fits a rolling window moving average based on user extraConfig parameters
    const windowSize = extraConfig?.maWindowSize || Math.max(2, Math.min(5, Math.floor(trainCount / 4)));
    
    // Historical fitting sliding averages
    fitAllY = [];
    for (let i = 0; i < N; i++) {
       const windowStart = Math.max(0, i - windowSize + 1);
       const pointsInWindow = allY.slice(windowStart, i + 1);
       const avg = pointsInWindow.reduce((a, b) => a + b, 0) / pointsInWindow.length;
       fitAllY.push(avg);
    }

    equations.push(`Rolling Window Moving Average (Window size: ${windowSize} periods)`);
    equations.push(`Forecast Strategy: Autoregressive mean-reverting sliding projections.`);

    // Forecast: slide window over predicted values (will naturally flatten to mean)
    const tempHistorical = [...allY];
    for (let h = 1; h <= horizon; h++) {
      const lastIndex = tempHistorical.length;
      const windowStart = Math.max(0, lastIndex - windowSize);
      const pointsInWindow = tempHistorical.slice(windowStart);
      const avg = pointsInWindow.reduce((a, b) => a + b, 0) / pointsInWindow.length;
      forecastY.push(avg);
      tempHistorical.push(avg);
    }

  } else if (modelType === "holt_winters") {
    // Premium Classical Decomposition Forecasting (Trend + Seasonality)
    // Best-in-class for seasonal commercial data like SaaS MRR (12 step periods)
    const P = 12; // Period duration (annual monthly seasonality)

    equations.push(`Classical Decomposition Seasonal Forecasting (Additive Cycle, Period length: ${P})`);

    if (trainCount < P * 1.5) {
      // Inadequate timeline to resolve seasonality, fallback recursively to Holt Linear
      equations.push(`Warning: Insufficient historical cycles to fit seasonality. Defaulting trend model.`);
      return fitAndForecastModel(cleanedPoints, "exponential_smoothing", horizon, trainSplit, scaling, originalStats);
    }

    // 1. Estimate trend line using linear least-squares on train set
    const meanX = trainX.reduce((a, b) => a + b, 0) / trainCount;
    const meanY = trainY.reduce((a, b) => a + b, 0) / trainCount;

    let num = 0;
    let den = 0;
    for (let i = 0; i < trainCount; i++) {
      num += (trainX[i] - meanX) * (trainY[i] - meanY);
      den += Math.pow(trainX[i] - meanX, 2);
    }
    const b1 = den !== 0 ? num / den : 0;
    const b0 = meanY - b1 * meanX;

    // 2. Find residuals (deviations) and calculate average seasonal factor index for each of the P elements (month loops)
    const seasonalSums = Array(P).fill(0);
    const seasonalCounts = Array(P).fill(0);

    for (let i = 0; i < trainCount; i++) {
      const trendValue = b0 + b1 * trainX[i];
      const residual = trainY[i] - trendValue;
      const idx = i % P; // mapping to seasonality periodic index
      seasonalSums[idx] += residual;
      seasonalCounts[idx]++;
    }

    // Average values
    const rawSeasonalFactors = seasonalSums.map((sum, i) => (seasonalCounts[i] > 0 ? sum / seasonalCounts[i] : 0));
    // Center seasonal factors so they sum up to zero (additive seasonality zero sum restriction)
    const sumFactors = rawSeasonalFactors.reduce((a, b) => a + b, 0);
    const seasonalFactors = rawSeasonalFactors.map((f) => f - sumFactors / P);

    equations.push(`Calculated Seasonal Factors centered around zero sum:`);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const prints: string[] = [];
    seasonalFactors.forEach((f, idx) => {
      // Scale factor back to raw units
      const displayS = f * (scaling === "none" ? 1 : (originalStats.max - originalStats.min));
      prints.push(`${monthNames[idx]}: ${displayS > 0 ? "+" : ""}${displayS.toFixed(1)}`);
    });
    equations.push(prints.join(", "));

    // 3. Assemble history fit and prediction
    // Hit: Trend + Seasonality
    fitAllY = allX.map((x, idx) => {
      const trendVal = b0 + b1 * x;
      const sFactor = seasonalFactors[idx % P];
      return trendVal + sFactor;
    });

    // Forecast
    forecastY = forecastX.map((x, idx) => {
      const trendVal = b0 + b1 * x;
      const baseIdx = idx + N; // continue periodic indexing
      const sFactor = seasonalFactors[baseIdx % P];
      return trendVal + sFactor;
    });
  }

  // Slice test fit for metrics calculation (align back to original coordinates)
  const testActualsScaled = allY.slice(trainCount);
  const testPredictedScaled = fitAllY.slice(trainCount);

  // Convert scaled values BACK to actual physical units!
  const actualsRaw = testActualsScaled.map((v) => unscaleY(v));
  const predictedRaw = testPredictedScaled.map((v) => unscaleY(v));
  const historicalAllUnscaled = allY.map((v) => unscaleY(v));

  // Compute stats metrics on Test Partition
  const metrics = computeMetrics(actualsRaw, predictedRaw, historicalAllUnscaled);

  // Map result vectors to final DataPoint return arrays
  const finalHistorical: DataPoint[] = cleanedPoints.map((p, idx) => ({
    ...p,
    y: unscaleY(p.y),
    fittedY: unscaleY(fitAllY[idx]),
    isTraining: idx < trainCount,
  }));

  const finalForecast: DataPoint[] = forecastX.map((x, idx) => {
    // Generate date string representation for future indices
    let dateStr = `Forecast Period ${idx + 1}`;
    if (cleanedPoints[0]?.dateString) {
      const isCalendarYear = !isNaN(Number(cleanedPoints[0].dateString));
      const lastDate = cleanedPoints[N - 1].dateString!;
      
      if (isCalendarYear) {
        dateStr = (Number(lastDate) + idx + 1).toString();
      } else if (lastDate.includes(" ")) {
        // SaaS month format, e.g. "Dec 2025"
        const parts = lastDate.split(" ");
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        let mIdx = monthNames.indexOf(parts[0]);
        let yearNum = Number(parts[1]);
        if (mIdx !== -1 && !isNaN(yearNum)) {
          const totalMonths = yearNum * 12 + mIdx + idx + 1;
          const targetYear = Math.floor(totalMonths / 12);
          const targetMonth = totalMonths % 12;
          dateStr = `${monthNames[targetMonth]} ${targetYear}`;
        }
      }
    }

    return {
      x,
      y: unscaleY(forecastY[idx]),
      dateString: dateStr,
      isForecast: true,
    };
  });

  return {
    historical: finalHistorical,
    forecast: finalForecast,
    metrics,
    equations,
  };
}

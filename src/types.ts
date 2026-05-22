/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DataPoint {
  x: number; // For time-series, this is time index or timestamp; for standard regression, the independent variable
  y: number; // Dependent variable
  dateString?: string; // Optional calendar date for charts
  originalY?: number; // Keeps a copy of unmodified historical data
  [key: string]: any; // Allows custom columns
}

export type ScalingStrategy = "none" | "min_max" | "z_score";
export type ImputationStrategy = "drop" | "mean" | "median" | "forward_fill" | "backward_fill";

export interface CleaningConfig {
  imputation: ImputationStrategy;
  outlierMultiplier: number; // IQR factor, e.g. 1.5 (moderate) or 3.0 (extreme). 0 means disabled.
  scaling: ScalingStrategy;
}

export type ModelType = "linear" | "polynomial" | "exponential_smoothing" | "moving_average" | "holt_winters";

export interface ModelMetrics {
  r2: number;        // Coefficient of Determination (R²)
  mae: number;       // Mean Absolute Error
  rmse: number;      // Root Mean Squared Error
  mape: number;      // Mean Absolute Percentage Error (%)
  sampleSize: number;
  min: number;
  max: number;
  mean: number;
}

export interface PredictionResult {
  historical: DataPoint[]; // Cleaned historical data
  forecast: DataPoint[];   // Predicted future points
  metrics: ModelMetrics;   // Evaluation metrics (calculated on test split)
  equations?: string[];    // Plain-text readable representations of model coefficients
}

export interface CleaningReport {
  missingValuesImputed: number;
  outliersRemoved: number;
  normalization: string;
}

export interface DatasetPreset {
  id: string;
  name: string;
  description: string;
  xLabel: string;
  yLabel: string;
  isDateSeries: boolean;
  defaultPeriod?: string; // e.g. "Monthly", "Yearly"
  defaultHorizon: number; // e.g., 12 periods
  data: DataPoint[];
  meta: {
    domain: string;
    targetExplanation: string;
    independentExplanation: string;
  };
}

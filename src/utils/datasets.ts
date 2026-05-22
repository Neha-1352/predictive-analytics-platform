/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DatasetPreset, DataPoint } from "../types";

// Generates climate data from 1950 to 2025 (yearly temperature anomaly)
// We add some null values and an extreme outlier or two to demonstrate preprocessing
function generateClimateData(): DataPoint[] {
  const points: DataPoint[] = [];
  let baseTemp = -0.1; // Baseline anomaly in 1950

  for (let year = 1950; year <= 2025; year++) {
    // Upward trend accelerating due to climate forces, with fluctuation noise
    const progress = (year - 1950) / 75;
    const tempTrend = -0.1 + 1.25 * Math.pow(progress, 1.8); // Accelerating curve
    const cycleNoise = 0.08 * Math.sin(year * 0.5) + 0.05 * Math.random();
    let yVal = tempTrend + cycleNoise;

    // Intentionally inject missing values
    if (year === 1968 || year === 1994 || year === 2011) {
      yVal = NaN; // Missing data point
    }

    // Intentionally inject extreme outliers (e.g., sensor malfunction spikes)
    if (year === 1982) {
      yVal = 4.8; // Huge unrealistic spike
    }
    if (year === 2003) {
      yVal = -3.2; // Huge unrealistic drop
    }

    points.push({
      x: year,
      y: yVal,
      dateString: year.toString(),
    });
  }

  return points;
}

// Generates SaaS Sales Monthly Analytics data over 48 months (4 years)
// Captures general exponential business growth + strong Q4 holiday spikes (seasonality)
function generateSaaSMemberGrowth(): DataPoint[] {
  const points: DataPoint[] = [];
  const startYear = 2022;
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  for (let i = 0; i < 48; i++) {
    const year = startYear + Math.floor(i / 12);
    const monthIndex = i % 12;
    const dateStr = `${monthNames[monthIndex]} ${year}`;

    // Undergrowth trend: exponential SaaS expansion
    const trend = 15000 * Math.exp(0.02 * i);

    // Seasonality: SaaS sales decline slightly in summer (multiplier 0.85) and peak massively in November/December (multipliers 1.25, 1.4)
    let seasonalFactor = 1.0;
    if (monthIndex === 5 || monthIndex === 6) {
      // Summer lull
      seasonalFactor = 0.88;
    } else if (monthIndex === 10) {
      // Black Friday/Q4 push
      seasonalFactor = 1.2;
    } else if (monthIndex === 11) {
      // Christmas sales boost
      seasonalFactor = 1.42;
    } else if (monthIndex === 0) {
      // Post-holiday slow reload
      seasonalFactor = 0.9;
    }

    const randomNoise = 1.0 + (Math.random() * 0.1 - 0.05); // +/- 5% noise
    let yVal = trend * seasonalFactor * randomNoise;

    // Inject missing/null values
    if (i === 15 || i === 31) {
      yVal = null as any; // Represented as null
    }

    // Inject outlier (e.g., accounting system anomaly double-reporting)
    if (i === 8) {
      yVal = trend * 2.5; // Massive revenue outlier
    }

    points.push({
      x: i + 1, // Month index sequence
      y: yVal,
      dateString: dateStr,
      monthName: monthNames[monthIndex],
      rawYear: year,
    });
  }

  return points;
}

// Generates Heart Risk / Blood Pressure cohort.
// Models Age vs. Systolic Blood Pressure for 60 cohort subjects.
// Shows multivariate-like regression relationships.
function generateHeartRiskCohort(): DataPoint[] {
  const points: DataPoint[] = [];
  // Standard linear relationship: SBP approx = 1.1 * age + 80
  for (let i = 0; i < 60; i++) {
    // Generate age from 20 to 80
    const age = 20 + i;
    const expectedSbp = 1.05 * age + 82;
    // Standard human blood pressure variance noise
    const physiologicalNoise = (Math.random() * 18 - 9) + (3 * Math.sin(age * 0.2));
    let sbp = expectedSbp + physiologicalNoise;

    // Inject missing values
    if (i === 12 || i === 44) {
      sbp = NaN;
    }

    // Inject severe physiological / measuring outliers
    // (e.g., patient panic response white-coat hypertension, or loose cuff registering 0 SBP)
    if (i === 25) {
      sbp = 230; // Extreme high hypertension outlier
    }
    if (i === 50) {
      sbp = 45; // Extreme low unphysical outlier
    }

    points.push({
      x: age,
      y: sbp,
      dateString: `Age ${age}`,
    });
  }

  return points;
}

export const PRESET_DATASETS: DatasetPreset[] = [
  {
    id: "climate-anomaly",
    name: "Global Warming Temperature Anomalies",
    description: "Historical annual average global temperature anomalies (°C) relative to 1950 baseline with measurement dropouts and extreme instrument spikes.",
    xLabel: "Calendar Year",
    yLabel: "Degrees Celsius (°C)",
    isDateSeries: true,
    defaultPeriod: "Yearly",
    defaultHorizon: 15,
    data: generateClimateData(),
    meta: {
      domain: "Climate Physics",
      targetExplanation: "Global mean temperature anomalies measured against a mid-century reference average.",
      independentExplanation: "Continuous yearly timeline. Accelerating slope models atmospheric thermal trapping.",
    }
  },
  {
    id: "saas-mrr",
    name: "SaaS Enterprise Monthly MRR (Revenue)",
    description: "Monthly recurring revenue trajectory showing consistent core exponential compound growth with high seasonal fluctuations in summer and December peaks.",
    xLabel: "Timeline Month",
    yLabel: "Recurring Revenue ($ USD)",
    isDateSeries: true,
    defaultPeriod: "Monthly",
    defaultHorizon: 12,
    data: generateSaaSMemberGrowth(),
    meta: {
      domain: "Corporate SaaS Finance",
      targetExplanation: "Consolidated Monthly Recurring Revenue (MRR) representing subscriptions, renewals, and upsell expansions.",
      independentExplanation: "Monthly indices tracking the operational lifecycle. Shows annual cyclic seasonal variance.",
    }
  },
  {
    id: "bp-age",
    name: "SBP Cohort Sample (Age vs. Blood Pressure)",
    description: "Physiological sample analyzing the relationship between patient Age and Systolic Blood Pressure (SBP). Highlights standard linear trends with cuffs slippage distortions.",
    xLabel: "Patient Age",
    yLabel: "Systolic BP (mmHg)",
    isDateSeries: false,
    defaultPeriod: "Sample Unit",
    defaultHorizon: 10,
    data: generateHeartRiskCohort(),
    meta: {
      domain: "Epidemiological Biometry",
      targetExplanation: "Continuous Systolic Blood Pressure measurements in millimeters of mercury (mmHg) showing increasing arterial stiffening trends.",
      independentExplanation: "Controlled patient ages. Helps inspect classical linear correlation models rather than cyclical time series.",
    }
  }
];

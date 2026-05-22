/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from "react";
import { 
  LineChart, 
  BarChart2, 
  Settings2, 
  TrendingUp, 
  ShieldAlert, 
  Sparkles, 
  HelpCircle, 
  Database, 
  UploadCloud, 
  RefreshCw, 
  Trash2, 
  FileText,
  Bookmark,
  CheckCircle,
  AlertCircle,
  HelpCircle as HelpIcon,
  ChevronRight,
  Info
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PRESET_DATASETS } from "./utils/datasets";
import { cleanAndPreprocessData, fitAndForecastModel } from "./utils/mathModels";
import { DatasetPreset, CleaningConfig, ModelType, PredictionResult, DataPoint } from "./types";

// Premium Markdown HTML-safe parser for rendering Gemini insights
function SmartMarkdown({ text }: { text: string }) {
  if (!text) return null;
  const lines = text.split("\n");
  return (
    <div className="space-y-4 text-slate-700 text-sm leading-relaxed antialiased">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        
        // Headers level 3
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="text-base font-bold text-slate-900 mt-5 mb-2 flex items-center gap-2 border-b pb-1 border-indigo-50/50">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500"></span>
              {trimmed.slice(4)}
            </h4>
          );
        }
        // Headers level 2
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="text-lg font-bold text-slate-950 mt-6 mb-3 flex items-center gap-2 border-b pb-1.5 border-slate-200">
              <TrendingUp className="h-4 w-4 text-indigo-600" />
              {trimmed.slice(3)}
            </h3>
          );
        }
        // Headers level 1
        if (trimmed.startsWith("# ")) {
          return (
            <h2 key={idx} className="text-xl font-extrabold text-indigo-950 mt-8 mb-4 border-b pb-2 border-indigo-200/50">
              {trimmed.slice(2)}
            </h2>
          );
        }
        // General list items
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const content = trimmed.slice(2);
          return (
            <div key={idx} className="flex gap-2 pl-3 py-0.5">
              <span className="text-indigo-400 font-bold select-none">•</span>
              <span className="flex-1 text-slate-700"><FormattedText text={content} /></span>
            </div>
          );
        }
        // Numbers list items
        if (trimmed.match(/^\d+\.\s/)) {
          const match = trimmed.match(/^\d+\.\s(.*)/);
          const content = match ? match[1] : trimmed;
          const num = trimmed.match(/^(\d+)\.\s/)?.[1] || "1";
          return (
            <div key={idx} className="flex gap-2.5 pl-3 py-1">
              <span className="text-indigo-600 font-mono font-semibold select-none text-xs bg-indigo-50/80 px-1.5 rounded h-5 flex items-center">{num}</span>
              <span className="flex-1 text-slate-700"><FormattedText text={content} /></span>
            </div>
          );
        }
        // Line-breaks
        if (trimmed === "") {
          return <div key={idx} className="h-1" />;
        }
        // Standard paragraphs
        return (
          <p key={idx} className="text-slate-600 font-normal leading-relaxed text-sm">
            <FormattedText text={trimmed} />
          </p>
        );
      })}
    </div>
  );
}

// Sub-component to format **Bold Text** in line segments
function FormattedText({ text }: { text: string }) {
  const parts = text.split(/(\*\*.*?\*\*)/);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <span key={i} className="font-semibold text-slate-950 bg-indigo-50/40 px-1 py-0.5 rounded text-xs leading-none">
              {part.slice(2, -2)}
            </span>
          );
        }
        return part;
      })}
    </>
  );
}

export default function App() {
  // Preset Selection
  const [selectedPresetId, setSelectedPresetId] = useState<string>("saas-mrr");
  const [customPreset, setCustomPreset] = useState<DatasetPreset | null>(null);

  // Active dataset reference
  const activeDataset: DatasetPreset = useMemo(() => {
    if (selectedPresetId === "custom" && customPreset) {
      return customPreset;
    }
    return PRESET_DATASETS.find((d) => d.id === selectedPresetId) || PRESET_DATASETS[0];
  }, [selectedPresetId, customPreset]);

  // Local state copy for responsive, interactive point-by-point editing and simulation
  const [dataPoints, setDataPoints] = useState<DataPoint[]>([]);
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(null);

  // Synchronize state dataPoints copy on initial preset load or dataset swap
  useEffect(() => {
    if (activeDataset) {
      setDataPoints(activeDataset.data);
      setSelectedPointIndex(null);
    }
  }, [activeDataset]);

  // Simulation parameters
  const [polyDegree, setPolyDegree] = useState<number>(3);
  const [maWindowSize, setMaWindowSize] = useState<number>(5);
  const [activeShock, setActiveShock] = useState<string>("none");

  // Apply macro simulation shocks non-destructively in compute memory
  const shockedData = useMemo(() => {
    return dataPoints.map((p, idx) => {
      let shockingY = p.y;
      if (shockingY !== null && shockingY !== undefined && !isNaN(shockingY)) {
        if (activeShock === "priceshock" && activeDataset.id === "saas-mrr") {
          // SaaS Pricing Lift: boost remaining revenue by 25% from period 24 onwards
          if (p.x >= 24) shockingY = shockingY * 1.25;
        } else if (activeShock === "blackswan" && activeDataset.id === "saas-mrr") {
          // Sudden Lockdowns drop: -35% crash in Month 20, recovering 3.5% monthly
          if (p.x >= 20) {
            const indexDev = p.x - 20;
            const mult = Math.min(1.0, 0.65 + indexDev * 0.035);
            shockingY = shockingY * mult;
          }
        } else if (activeShock === "elnino" && activeDataset.id === "climate-anomaly") {
          // Accelerated solar warming scenario: +0.38 degrees after 2012
          if (p.x >= 2012) shockingY = shockingY + 0.38;
        } else if (activeShock === "volcano" && activeDataset.id === "climate-anomaly") {
          // Sulfuric aerosols cool model: drops anomaly by -0.35 degrees between 1991 and 1995
          if (p.x >= 1991 && p.x <= 1995) shockingY = shockingY - 0.35;
        } else if (activeShock === "whitecoat" && activeDataset.id === "bp-age") {
          // White-coat measurement spike: adds 22 mmHg in clinical setting for patients 45 to 65
          if (p.x >= 45 && p.x <= 65) shockingY = shockingY + 22;
        } else if (activeShock === "failureshock") {
          // Systemic failure simulation: drops every 6th period to NaN to analyze interpolative repair
          if (idx % 6 === 0) shockingY = NaN;
        }
      }
      return {
        ...p,
        y: shockingY
      };
    });
  }, [dataPoints, activeShock, activeDataset.id]);

  // Clean Config State
  const [imputation, setImputation] = useState<CleaningConfig["imputation"]>("forward_fill");
  const [outlierMultiplier, setOutlierMultiplier] = useState<number>(1.5); // IQR factor multiplier
  const [scaling, setScaling] = useState<CleaningConfig["scaling"]>("none");

  // Model Config State
  const [selectedModel, setSelectedModel] = useState<ModelType>("holt_winters");
  const [horizon, setHorizon] = useState<number>(activeDataset.defaultHorizon);
  const [trainSplit, setTrainSplit] = useState<number>(80);

  // Sync Default horizon when dataset switches
  useEffect(() => {
    setHorizon(activeDataset.defaultHorizon);
    // Auto-tweak default models to match dataset structure beautifully
    if (activeDataset.id === "saas-mrr") {
      setSelectedModel("holt_winters");
    } else if (activeDataset.id === "climate-anomaly") {
      setSelectedModel("polynomial");
    } else {
      setSelectedModel("linear");
    }
  }, [activeDataset]);

  // Combined Data Cleaning & Fitting Computations
  const analyticsResult = useMemo(() => {
    try {
      // 1. Data Cleaning
      const { cleaned, report, stats } = cleanAndPreprocessData(shockedData, {
        imputation,
        outlierMultiplier,
        scaling,
      });

      // 2. Data Forecasting
      const result = fitAndForecastModel(
        cleaned,
        selectedModel,
        horizon,
        trainSplit,
        scaling,
        stats,
        {
          polyDegree,
          maWindowSize
        }
      );

      return {
        ...result,
        cleaningReport: report,
        cleaningStats: stats,
        success: true,
        error: null,
      };
    } catch (err: any) {
      console.error("Mathematical solver error:", err);
      return {
        historical: [] as DataPoint[],
        forecast: [] as DataPoint[],
        metrics: { r2: 0, mae: 0, rmse: 0, mape: 0, sampleSize: 0, min: 0, max: 0, mean: 0 },
        equations: [] as string[],
        cleaningReport: { missingValuesImputed: 0, outliersRemoved: 0, normalization: "None" },
        cleaningStats: { min: 0, max: 0, mean: 0, stdDev: 1 },
        success: false,
        error: err?.message || "Failed to solve prediction equations.",
      };
    }
  }, [activeDataset, imputation, outlierMultiplier, scaling, selectedModel, horizon, trainSplit, shockedData, polyDegree, maWindowSize]);

  // Interaction Hover HUD inside Chart
  const [hoveredPoint, setHoveredPoint] = useState<{
    point: DataPoint;
    svgX: number;
    svgY: number;
    type: "Train" | "Test" | "Forecast";
  } | null>(null);

  // CSV Drag-and-Drop and File Uploader Ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Handle CSV file loading
  const handleCSVLoad = (csvText: string, filename: string) => {
    try {
      const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 3) throw new Error("Dataset contains insufficient data points. We need headers and at least 3 rows.");

      // Split headers
      const separator = csvText.includes(";") ? ";" : ",";
      const headers = lines[0].split(separator).map(h => h.trim().replace(/^["']|["']$/g, ""));
      const dataRows = lines.slice(1);

      const rawRows: any[] = [];
      dataRows.forEach((row, rowIdx) => {
        const cols = row.split(separator).map(c => c.trim().replace(/^["']|["']$/g, ""));
        const rowObj: any = { id: rowIdx };
        cols.forEach((val, colIdx) => {
          if (colIdx < headers.length) {
            const num = Number(val);
            rowObj[headers[colIdx]] = isNaN(num) || val === "" ? val : num;
          }
        });
        rawRows.push(rowObj);
      });

      // Search matching coordinates
      let xCol = headers[0];
      let yCol = headers[1];

      // Auto resolve date/index sequences
      for (let i = 0; i < headers.length; i++) {
        const lowerH = headers[i].toLowerCase();
        if (lowerH.includes("year") || lowerH.includes("date") || lowerH.includes("month") || lowerH.includes("time") || lowerH.includes("sequence") || lowerH.includes("idx")) {
          xCol = headers[i];
          break;
        }
      }

      // Resolve numeric target variable
      for (let i = 0; i < headers.length; i++) {
        if (headers[i] !== xCol) {
          const sample = rawRows[0]?.[headers[i]];
          if (typeof sample === "number") {
            yCol = headers[i];
            break;
          }
        }
      }

      const parsedPoints: DataPoint[] = rawRows.map((row, idx) => {
        let xVal = Number(row[xCol]);
        if (isNaN(xVal)) {
          xVal = idx + 1; // Fallback sequence index
        }
        const rawY = row[yCol];
        let yVal = Number(rawY);
        if (rawY === "" || rawY === undefined || rawY === null || isNaN(yVal)) {
          yVal = NaN; // Set as actual NaN so our Imputation pipeline handles it beautifully!
        }
        return {
          x: xVal,
          y: yVal,
          dateString: String(row[xCol]),
        };
      }).filter(d => !isNaN(d.x));

      if (parsedPoints.length < 5) {
        throw new Error("Could not parse enough numeric points. Ensure columns are numeric averages.");
      }

      setCustomPreset({
        id: "custom-upload",
        name: filename.replace(".csv", ""),
        description: `Imported coordinate maps with ${parsedPoints.length} indicators plotted on [Y: "${yCol}"] against [X: "${xCol}"].`,
        xLabel: xCol,
        yLabel: yCol,
        isDateSeries: isNaN(Number(parsedPoints[0]?.dateString)) || parsedPoints.length > 15,
        defaultHorizon: Math.max(4, Math.min(20, Math.round(parsedPoints.length * 0.2))),
        data: parsedPoints,
        meta: {
          domain: "Imported Data Analysis",
          targetExplanation: `Continuous timeline coefficients parsed from headers: "${yCol}".`,
          independentExplanation: `Timeline progression parsed from column headers: "${xCol}".`,
        }
      });

      setSelectedPresetId("custom");
    } catch (err: any) {
      alert(`CSV Parser Error: ${err?.message || "Invalid CSV format or missing columns."}`);
    }
  };

  const handleFileUploadEvent = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) handleCSVLoad(text, file.name);
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.endsWith(".csv")) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        if (text) handleCSVLoad(text, file.name);
      };
      reader.readAsText(file);
    } else {
      alert("Please upload a valid .csv file.");
    }
  };

  // Gemini AI Analysis State
  const [aiAnalysis, setAiAnalysis] = useState<string>("");
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>("");
  const [aiSteps, setAiSteps] = useState<string>("Analyzing...");

  // AI loading text simulator for dynamic visual feedback
  useEffect(() => {
    if (!aiLoading) return;
    const stages = [
      "Parsing cleaned coordinates and Winsorization flags...",
      "Evaluating out-of-sample metrics (MAPE & R² vectors)...",
      "Drafting seasonal forecasting commentary...",
      "Contacting server-side Gemini Intelligence..."
    ];
    let i = 0;
    setAiSteps(stages[0]);
    const interval = setInterval(() => {
      if (i < stages.length - 1) {
        i++;
        setAiSteps(stages[i]);
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [aiLoading]);

  // API Call to secure Gemini Analyst Endpoint
  const requestAiAnalysis = async () => {
    if (!analyticsResult.success) return;
    setAiLoading(true);
    setAiError("");
    setAiAnalysis("");

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetName: activeDataset.name,
          modelName: selectedModel === "linear" ? "Linear Regression" :
                     selectedModel === "polynomial" ? "Polynomial Regression (Curve-Fit)" :
                     selectedModel === "exponential_smoothing" ? "Holt's Linear Exponential Smoothing" :
                     selectedModel === "moving_average" ? "Autoregressive Moving Average" :
                     "Classical Seasonal Decomposition Method",
          statistics: {
            r2: analyticsResult.metrics.r2,
            mae: analyticsResult.metrics.mae,
            rmse: analyticsResult.metrics.rmse,
            mape: analyticsResult.metrics.mape,
            sampleSize: analyticsResult.metrics.sampleSize,
            min: analyticsResult.metrics.min,
            max: analyticsResult.metrics.max,
            mean: analyticsResult.metrics.mean,
          },
          predictions: analyticsResult.forecast,
          columnsSelected: `${activeDataset.yLabel} (Y) vs ${activeDataset.xLabel} (X)`,
          cleaningReport: {
            missingValuesImputed: analyticsResult.cleaningReport.missingValuesImputed,
            outliersRemoved: analyticsResult.cleaningReport.outliersRemoved,
            normalization: analyticsResult.cleaningReport.normalization,
          }
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Internal Server side analyst failure");
      }
      setAiAnalysis(data.analysis);
    } catch (err: any) {
      console.error(err);
      setAiError(err?.message || "An exception occurred connecting to your full-stack Gemini service. Check process env configurations.");
    } finally {
      setAiLoading(false);
    }
  };

  // SVG Chart rendering calculation specs
  const chartSpecs = useMemo(() => {
    const historicalObs = analyticsResult.historical || [];
    const forecastObs = analyticsResult.forecast || [];
    const combined = [...historicalObs, ...forecastObs];

    if (combined.length === 0) return { points: [], xTicks: [], yTicks: [], minX: 0, maxX: 1, minY: 0, maxY: 1, toSvgX: (x: number) => 0, toSvgY: (y: number) => 0 };

    // Find min / max bounds across X and Y
    const xValues = combined.map((p) => p.x);
    // Find min / max across clean Y, original raw Y, and model fits so fit lines are fully contained
    const yValues = combined.flatMap((p) => [
      p.y,
      p.originalY || p.y,
      p.fittedY || p.y
    ]).filter((val) => val !== null && val !== undefined && !isNaN(val));

    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    
    let minY = Math.min(...yValues);
    let maxY = Math.max(...yValues);

    // Expand Y vertical padding by 12% so elements don't touch strict bounds
    const yRange = maxY - minY || 1;
    minY = minY - yRange * 0.08;
    maxY = maxY + yRange * 0.08;

    // Canvas size
    const viewWidth = 780;
    const viewHeight = 420;
    const marginLeft = 65;
    const marginRight = 30;
    const marginTop = 35;
    const marginBottom = 50;

    // Transforms
    const toSvgX = (x: number) => {
      const denom = maxX - minX || 1;
      return marginLeft + ((x - minX) / denom) * (viewWidth - marginLeft - marginRight);
    };

    const toSvgY = (y: number) => {
      const denom = maxY - minY || 1;
      return viewHeight - marginBottom - ((y - minY) / denom) * (viewHeight - marginTop - marginBottom);
    };

    // Calculate nice scale intervals (ticks)
    const xTicks: { value: number; label: string }[] = [];
    const samplesLimit = historicalObs.length;
    
    // Choose stride for X axis labels depending on size
    const stride = Math.max(1, Math.ceil(historicalObs.length / 8));
    for (let i = 0; i < historicalObs.length; i += stride) {
      const p = historicalObs[i];
      if (p) {
        xTicks.push({ value: p.x, label: p.dateString || String(p.x) });
      }
    }
    
    // Append last element of forecast horizon
    if (forecastObs.length > 0) {
      const lastF = forecastObs[forecastObs.length - 1];
      xTicks.push({ value: lastF.x, label: lastF.dateString || "Projections" });
    }

    // Y grid Ticks
    const yTicksCount = 6;
    const yTicks: { value: number; label: string }[] = [];
    const step = yRange / (yTicksCount - 1);
    for (let i = 0; i < yTicksCount; i++) {
      const val = minY + i * step;
      // Handle magnitude sizing
      const formatted = Math.abs(val) >= 10000 
        ? `${(val / 1000).toFixed(1)}k` 
        : val.toFixed(1);
      yTicks.push({ value: val, label: formatted });
    }

    return {
      combined,
      viewWidth,
      viewHeight,
      marginLeft,
      marginRight,
      marginTop,
      marginBottom,
      toSvgX,
      toSvgY,
      xTicks,
      yTicks,
      minX,
      maxX,
      minY,
      maxY,
    };
  }, [analyticsResult]);

  // Handle interactive hover pointer coordinate matching on SVG
  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement, MouseEvent>) => {
    const svgEl = e.currentTarget;
    if (!svgEl) return;

    const rect = svgEl.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    // Convert mouseX coordinate back into the dataset coordinates
    const { marginLeft, marginRight, viewWidth, minX, maxX, toSvgX, toSvgY } = chartSpecs;
    const plotWidth = viewWidth - marginLeft - marginRight;
    
    // Solve percentage
    const ratio = (mouseX - marginLeft) / plotWidth;
    const virtualX = minX + ratio * (maxX - minX);

    // Find closest dataPoint in our combined historical list
    const combined = chartSpecs.combined;
    if (combined.length === 0) return;

    let closest = combined[0];
    let minDist = Math.abs(combined[0].x - virtualX);

    for (let i = 1; i < combined.length; i++) {
      const dist = Math.abs(combined[i].x - virtualX);
      if (dist < minDist) {
        minDist = dist;
        closest = combined[i];
      }
    }

    // Map point type
    let ptType: "Train" | "Test" | "Forecast" = "Train";
    if (closest.isForecast) {
      ptType = "Forecast";
    } else if (closest.isTraining === false) {
      ptType = "Test";
    }

    setHoveredPoint({
      point: closest,
      svgX: toSvgX(closest.x),
      svgY: toSvgY(closest.isForecast ? closest.y : closest.fittedY ?? closest.y),
      type: ptType,
    });
  };

  const handleSvgMouseLeave = () => {
    setHoveredPoint(null);
  };

  // Format R2 display colors
  const getR2BadgeStyles = (val: number) => {
    if (val >= 0.85) return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (val >= 0.6) return "bg-blue-50 text-blue-700 border-blue-200";
    if (val >= 0.3) return "bg-orange-50 text-orange-700 border-orange-200";
    return "bg-rose-50 text-rose-700 border-rose-200";
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans tracking-tight leading-normal" id="app_root_container">
      {/* Premium Header Bar */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-xs px-6 py-4" id="app_header">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-100">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">Predictive Analytics & Forecasting Hub</h1>
                <span className="text-[10px] uppercase font-semibold bg-slate-100 text-slate-500 border border-slate-200/60 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle className="h-2.5 w-2.5 text-emerald-500" /> Sandboxed Sandbox
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Fit regression profiles, parameterize Winsorized cleaners, and run client-bound validation predictions.
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3 self-end md:self-center">
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Live full-stack engine running
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6" id="app_main_workspace">
        
        {/* Error Notification banner */}
        {!analyticsResult.success && analyticsResult.error && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex gap-3 items-start animate-in fade-in" id="error_alert_banner">
            <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold tracking-tight">Mathematical Engine Convergence Deviation</h4>
              <p className="text-xs text-rose-700/90 mt-1">{analyticsResult.error}</p>
              <button 
                onClick={() => {
                  setScaling("none");
                  setSelectedModel("linear");
                  setOutlierMultiplier(0);
                  setTrainSplit(80);
                }} 
                className="mt-2 text-xs font-semibold text-rose-800 underline hover:text-rose-950 flex items-center gap-1"
              >
                Reset algorithms to baseline parameters <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          
          {/* CONTROL LAB: LEFT 5 COLUMNS */}
          <div className="lg:col-span-4 flex flex-col gap-6" id="control_tower_panel">
            
            {/* Step 1: Preset & Custom Datasets card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col gap-4 relative overflow-hidden" id="card_dataset_selector">
              <div className="absolute right-0 top-0 translate-x-3 -translate-y-3 opacity-5 select-none text-slate-400">
                <Database className="h-24 w-24" />
              </div>

              <div>
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block mb-1">Step 1 — Data Ingestion</span>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <Database className="h-4 w-4 text-indigo-500" />
                  Select Historical Datasets
                </h3>
              </div>

              {/* Presets List */}
              <div className="flex flex-col gap-2">
                {PRESET_DATASETS.map((preset) => (
                  <button
                    key={preset.id}
                    id={`preset_btn_${preset.id}`}
                    onClick={() => {
                      setSelectedPresetId(preset.id);
                    }}
                    className={`text-left p-3 rounded-xl border text-xs transition flex flex-col gap-1 items-start cursor-pointer hover:border-slate-300 ${
                      selectedPresetId === preset.id && selectedPresetId !== "custom"
                        ? "bg-slate-900 text-white border-slate-950 shadow-sm"
                        : "bg-slate-50/60 text-slate-700 border-slate-200/80 hover:bg-slate-50"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span className="font-semibold tracking-tight">{preset.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
                        selectedPresetId === preset.id && selectedPresetId !== "custom" ? "bg-slate-800 text-indigo-300" : "bg-slate-200 text-slate-600"
                      }`}>
                        {preset.meta.domain}
                      </span>
                    </div>
                    <p className={`line-clamp-2 mt-1 leading-snug ${
                      selectedPresetId === preset.id && selectedPresetId !== "custom" ? "text-slate-300" : "text-slate-500"
                    }`}>
                      {preset.description}
                    </p>
                  </button>
                ))}

                {/* Custom CSV Upload indicator */}
                {customPreset && (
                  <button
                    id="preset_btn_custom"
                    onClick={() => setSelectedPresetId("custom")}
                    className={`text-left p-3 rounded-xl border text-xs transition flex flex-col gap-1 items-start cursor-pointer hover:border-slate-300 ${
                      selectedPresetId === "custom"
                        ? "bg-slate-900 text-white border-slate-950 shadow-sm"
                        : "bg-slate-50/60 text-slate-700 border-slate-200/80 hover:bg-slate-50"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span className="font-bold tracking-tight flex items-center gap-1.5 text-indigo-400">
                        <FileText className="h-3 w-3" />
                        {customPreset.name} (Custom)
                      </span>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          setCustomPreset(null);
                          setSelectedPresetId("saas-mrr");
                        }} 
                        className="text-rose-400 hover:text-rose-300 p-0.5 rounded cursor-pointer transition"
                        title="Delete custom upload"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className={`line-clamp-2 mt-1 leading-snug text-xs ${
                      selectedPresetId === "custom" ? "text-slate-300" : "text-slate-550"
                    }`}>
                      {customPreset.description}
                    </p>
                  </button>
                )}
              </div>

              {/* Drag and Drop Box */}
              <div 
                className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                  isDragging ? "border-indigo-500 bg-indigo-50/30" : "border-slate-200 hover:border-slate-300"
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                id="csv_drop_zone"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileUploadEvent} 
                  accept=".csv" 
                  className="hidden" 
                />
                <UploadCloud className="h-6 w-6 text-indigo-500 mx-auto mb-1" />
                <span className="text-xs font-semibold text-slate-700 block">Drag & drop your CSV file here</span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Or click to select local dataset. Requires numeric timeline.</span>
              </div>
            </div>

            {/* Step 2: Data Preprocessing card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col gap-4 relative overflow-hidden" id="card_preprocessing">
              <div>
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block mb-1">Step 2 — Preprocessing</span>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-indigo-500" />
                  Pre-cleaning & Transformation
                </h3>
              </div>

              {/* Missing Values Imputation */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    Impute Missing Values (Null/NaN)
                  </label>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 rounded">
                    {analyticsResult.cleaningReport.missingValuesImputed} Filled
                  </span>
                </div>
                <select
                  value={imputation}
                  onChange={(e) => setImputation(e.target.value as any)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-medium text-slate-700 outline-hidden focus:border-indigo-500 transition"
                >
                  <option value="forward_fill">Forward Fill (Next-neighbor propagate)</option>
                  <option value="backward_fill">Backward Fill (Prev-neighbor propagate)</option>
                  <option value="mean">Replace with Variable Mean (Average)</option>
                  <option value="median">Replace with Variable Median</option>
                  <option value="drop">Drop Rows with NaN (Row Elimination)</option>
                </select>
              </div>

              {/* Outlier Cleaning Sensitivity Slider */}
              <div className="space-y-1.5 mt-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-700">
                    Squelch Outliers (Winsorize Box Limit)
                  </label>
                  <span className="text-[10px] font-mono text-indigo-600 font-bold bg-indigo-50 px-1.5 rounded">
                    {analyticsResult.cleaningReport.outliersRemoved} Clipped
                  </span>
                </div>
                <div className="flex gap-1 items-center">
                  <input
                    type="range"
                    min="0"
                    max="4.0"
                    step="0.5"
                    value={outlierMultiplier}
                    onChange={(e) => setOutlierMultiplier(parseFloat(e.target.value))}
                    className="flex-1 accent-indigo-600 h-1 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="text-[11px] font-mono w-14 text-right bg-slate-50 border px-1.5 py-0.5 rounded font-semibold text-slate-600">
                    {outlierMultiplier === 0 ? "Off" : `${outlierMultiplier} IQR`}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Clamps anomalies exceeding standard variance boundaries to preserve chronological time cycles.
                </p>
              </div>

              {/* Normalization Strategy */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-750 block">Feature Normalization / Scale</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["none", "min_max", "z_score"] as const).map((strategy) => (
                    <button
                      key={strategy}
                      id={`norm_btn_${strategy}`}
                      onClick={() => setScaling(strategy)}
                      className={`py-2 px-1 text-[10px] font-bold rounded-lg border text-center transition cursor-pointer capitalize ${
                        scaling === strategy
                          ? "bg-indigo-50 border-indigo-200 text-indigo-700 font-bold"
                          : "border-slate-200/70 text-slate-500 bg-slate-50 hover:bg-slate-100"
                      }`}
                    >
                      {strategy === "none" ? "None" : strategy === "min_max" ? "Min-Max" : "Z-Score"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 3: Predictive Modeling Settings card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col gap-4 relative overflow-hidden" id="card_modeling">
              <div>
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block mb-1">Step 3 — Predictive Model</span>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-indigo-500" />
                  Algorithm & Validation Horizon
                </h3>
              </div>

              {/* Model selection dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-705 block">Forecasting Algorithmic Profile</label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value as any)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-medium text-slate-700 outline-hidden focus:border-indigo-500 transition"
                >
                  <option value="linear">Ordinary Lease Squares (OLS) Linear Regression</option>
                  <option value="polynomial">Polynomial Regression (Quadratic / Cubic Curves)</option>
                  <option value="exponential_smoothing">Holt&apos;s Linear Trend (Double Exponential Smoothing)</option>
                  <option value="moving_average">Sliding Window Moving Average Average</option>
                  <option value="holt_winters">Classical Seasonality Decomposition (Month cyclical)</option>
                </select>
              </div>

              {/* Conditional Model Hyperparameters */}
              {selectedModel === "polynomial" && (
                <div className="space-y-1.5 mt-1 bg-indigo-50/30 p-3 rounded-xl border border-indigo-100">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-indigo-950">Polynomial Degree (Overfitting Lab)</label>
                    <span className="text-[10px] font-mono font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                      Order = {polyDegree}
                    </span>
                  </div>
                  <div className="flex gap-2 items-center">
                    <input
                      type="range"
                      min="2"
                      max="6"
                      step="1"
                      value={polyDegree}
                      onChange={(e) => setPolyDegree(Number(e.target.value))}
                      className="flex-1 accent-indigo-600 h-1 bg-slate-200 rounded-lg cursor-pointer animate-in fade-in"
                    />
                    <span className="text-[11px] font-mono font-semibold w-12 text-right text-slate-500">{polyDegree === 2 ? "Quad" : polyDegree === 3 ? "Cubic" : polyDegree === 4 ? "4th" : "Overfit!"}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 leading-tight">
                    Higher polynomial terms solve training splits perfectly but can generate erratic oscillations (overfitting) on held-back testing data.
                  </p>
                </div>
              )}

              {selectedModel === "moving_average" && (
                <div className="space-y-1.5 mt-1 bg-indigo-50/30 p-3 rounded-xl border border-indigo-100">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-indigo-950">Rolling Window Size</label>
                    <span className="text-[10px] font-mono font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                      Window = {maWindowSize} Periods
                    </span>
                  </div>
                  <div className="flex gap-2 items-center">
                    <input
                      type="range"
                      min="2"
                      max="12"
                      step="1"
                      value={maWindowSize}
                      onChange={(e) => setMaWindowSize(Number(e.target.value))}
                      className="flex-1 accent-indigo-600 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                    <span className="text-[11px] font-mono font-semibold w-12 text-right text-slate-500">{maWindowSize} steps</span>
                  </div>
                  <p className="text-[10px] text-slate-400 leading-tight">
                    Larger rolling spans cancel out extreme daily frequency noise but create severe predictive lag during sudden market turning points.
                  </p>
                </div>
              )}

              {/* Time Validation Split Percentage Slider */}
              <div className="space-y-1.5 mt-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-700">Train/Test Validation Split </label>
                  <span className="text-[10px] font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 rounded">
                    {trainSplit}% Train / {100 - trainSplit}% Validate
                  </span>
                </div>
                <div className="flex gap-2 items-center">
                  <input
                    type="range"
                    min="50"
                    max="95"
                    step="5"
                    value={trainSplit}
                    onChange={(e) => setTrainSplit(Number(e.target.value))}
                    className="flex-1 accent-indigo-600 h-1 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <span className="text-[11px] font-mono font-semibold w-12 text-right text-slate-500">{trainSplit}%</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Tuning this sets the partition of historical points fed to model fits vs points held back to evaluate prediction reliability.
                </p>
                            {/* Time Horizon Forecast Steps Slider */}
              <div className="space-y-1.5 mt-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-700">Forecast Horizon steps</label>
                  <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50 px-1.5 rounded">
                    +{horizon} cycles out
                  </span>
                </div>
                <div className="flex gap-2 items-center">
                  <input
                    type="range"
                    min="1"
                    max="36"
                    value={horizon}
                    onChange={(e) => setHorizon(Number(e.target.value))}
                    className="flex-1 accent-indigo-600 h-1 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <span className="text-[11px] font-mono font-semibold w-12 text-right text-slate-500">+{horizon}</span>
                </div>
              </div>
            </div>

            {/* Simulation Lab: Macro Shocks & Datapoints */}
            <div className="bg-slate-900 border border-slate-950 p-5 rounded-2xl relative overflow-hidden text-white shadow-lg flex flex-col gap-4" id="card_simulation_lab">
              <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 opacity-5 select-none text-slate-300 pointer-events-none">
                <Settings2 className="h-20 w-20" />
              </div>

              <div>
                <span className="text-[10px] font-bold text-indigo-400 font-mono tracking-wider block mb-1">PRO Forecasting Simulator</span>
                <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                  <Sparkles className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
                  Simulation Lab & Shocks
                </h3>
              </div>

              {/* SECTION A: Macro what-if scenarios */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase block">
                  Scenario Stress Shocks
                </label>
                
                <div className="grid grid-cols-1 gap-1.5 text-xs">
                  <button
                    onClick={() => {
                      setActiveShock("none");
                      setSelectedPointIndex(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                      activeShock === "none"
                        ? "bg-indigo-600 text-white shadow-md"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-750"
                    }`}
                  >
                    <span>Baseline (Pre-Calculated Trend)</span>
                    <span className="text-[10px] font-normal opacity-70">No Shock</span>
                  </button>

                  {/* SaaS dataset shocks */}
                  {activeDataset.id === "saas-mrr" && (
                    <>
                      <button
                        onClick={() => {
                          setActiveShock("priceshock");
                          setSelectedPointIndex(null);
                        }}
                        className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                          activeShock === "priceshock"
                            ? "bg-emerald-600 text-white shadow"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                        }`}
                        title="Boosts revenue index values after Month 24 by +25%"
                      >
                        <span>SaaS Pricing Expansion (+25%)</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono font-bold">Month 24+</span>
                      </button>

                      <button
                        onClick={() => {
                          setActiveShock("blackswan");
                          setSelectedPointIndex(null);
                        }}
                        className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                          activeShock === "blackswan"
                            ? "bg-rose-700 text-white shadow"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                        }`}
                        title="Simulates a major economic drop of -35% at month 20 with 3.5% monthly sluggish recovery"
                      >
                        <span className="flex items-center gap-1">📉 Pandemic Black Swan</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono font-bold">-35% Drop</span>
                      </button>
                    </>
                  )}

                  {/* Climate temperature anomaly shocks */}
                  {activeDataset.id === "climate-anomaly" && (
                    <>
                      <button
                        onClick={() => {
                          setActiveShock("elnino");
                          setSelectedPointIndex(null);
                        }}
                        className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                          activeShock === "elnino"
                            ? "bg-amber-600 text-white shadow"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                        }`}
                        title="Artificially shifts temperature anomaly upwards by +0.38°C after Year 2012"
                      >
                        <span>Accelerated Warming Surge</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-bold">+0.38 °C</span>
                      </button>

                      <button
                        onClick={() => {
                          setActiveShock("volcano");
                          setSelectedPointIndex(null);
                        }}
                        className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                          activeShock === "volcano"
                            ? "bg-sky-700 text-white shadow"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                        }`}
                        title="Simulates 1991 Mt. Pinatubo eruption, lowering temperature averages by -0.35°C for 4 years"
                      >
                        <span>Volcanism Cooling Phase</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono font-bold">-0.35 °C</span>
                      </button>
                    </>
                  )}

                  {/* Blood pressure age shocks */}
                  {activeDataset.id === "bp-age" && (
                    <>
                      <button
                        onClick={() => {
                          setActiveShock("whitecoat");
                          setSelectedPointIndex(null);
                        }}
                        className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                          activeShock === "whitecoat"
                            ? "bg-orange-600 text-white shadow"
                            : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                        }`}
                        title="Simulates clinical white-coat syndrome stress, elevating pressure values by +22 mmHg for patients aged 45 to 65"
                      >
                        <span>White-Coat Clinic Bias</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 font-mono font-bold">+22 mmHg</span>
                      </button>
                    </>
                  )}

                  {/* Systemic failure dropouts (applies globally) */}
                  <button
                    onClick={() => {
                      setActiveShock("failureshock");
                      setSelectedPointIndex(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-left transition font-semibold flex items-center justify-between cursor-pointer ${
                      activeShock === "failureshock"
                        ? "bg-purple-800 text-white shadow"
                        : "bg-slate-800/80 text-slate-300 hover:bg-slate-755"
                    }`}
                    title="Simulates hardware measurement packet drops (every 6th item becomes NaN) to verify imputation effectiveness"
                  >
                    <span>System Transmission Dropouts</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono font-bold">Nullify 1/6</span>
                  </button>

                </div>
              </div>

              {/* SECTION B: Point by point interactive editor */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase block">
                    Telemetry Point Editor
                  </label>
                  {selectedPointIndex !== null && (
                    <button
                      onClick={() => setSelectedPointIndex(null)}
                      className="text-[9.5px] text-indigo-300 hover:underline cursor-pointer"
                    >
                      Deselect
                    </button>
                  )}
                </div>

                {selectedPointIndex === null ? (
                  <div className="p-3 bg-slate-850 rounded-xl border border-slate-800 text-[10.5px] text-slate-400 leading-normal">
                    <span className="text-white font-semibold flex items-center gap-1 mb-1 text-xs">
                      <Info className="h-3.5 w-3.5 text-indigo-400" /> Interactive Data Studio
                    </span>
                    Click on any <span className="text-indigo-400 font-bold font-mono">scatter dot</span> directly in the coordinate chart on the right to inspect, overwrite, nullify, or artificially spike a single data value, or select an index below:
                    
                    <div className="mt-2.5">
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value !== "") {
                            setSelectedPointIndex(Number(e.target.value));
                          }
                        }}
                        className="w-full text-[11px] bg-slate-900 border border-slate-700 rounded p-1.5 text-slate-300 font-medium outline-hidden"
                      >
                        <option value="">-- Choose chronological point index --</option>
                        {dataPoints.map((p, idx) => (
                          <option key={idx} value={idx}>
                            No.{idx+1}: {p.dateString || `Index ${p.x}`} - ({p.y !== null && !isNaN(p.y) ? p.y.toFixed(1) : "NaN/Null"})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-slate-850 rounded-xl border border-indigo-900/40 text-xs space-y-3 animate-in fade-in zoom-in-95">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                      <div>
                        <span className="text-[9px] uppercase font-bold text-indigo-400 font-mono">Editing Point No.{selectedPointIndex + 1}</span>
                        <div className="font-bold text-white text-xs mt-0.5">
                          {activeDataset.xLabel}: {dataPoints[selectedPointIndex]?.dateString || dataPoints[selectedPointIndex]?.x}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-750">
                        Obs: {dataPoints[selectedPointIndex]?.y !== null && !isNaN(dataPoints[selectedPointIndex]?.y) ? dataPoints[selectedPointIndex].y.toFixed(2) : "Null"}
                      </span>
                    </div>

                    {/* Value slider manual adjust */}
                    {dataPoints[selectedPointIndex]?.y !== null && !isNaN(dataPoints[selectedPointIndex]?.y) && (
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] text-slate-400">
                          <span>Modify Clean Value</span>
                          <span className="font-mono text-blue-300 font-bold">Y = {dataPoints[selectedPointIndex].y.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={analyticsResult.cleaningStats.min * 0.4}
                          max={analyticsResult.cleaningStats.max * 1.8}
                          step={(analyticsResult.cleaningStats.max - analyticsResult.cleaningStats.min) / 40 || 1}
                          value={dataPoints[selectedPointIndex].y}
                          onChange={(e) => {
                            const updatedY = parseFloat(e.target.value);
                            const updatedPoints = [...dataPoints];
                            updatedPoints[selectedPointIndex] = {
                              ...updatedPoints[selectedPointIndex],
                              y: updatedY
                            };
                            setDataPoints(updatedPoints);
                          }}
                          className="w-full accent-indigo-400 h-1 bg-slate-700 rounded-lg cursor-pointer my-1 block"
                        />
                      </div>
                    )}

                    {/* Row quick action buttons */}
                    <div className="grid grid-cols-2 gap-1.5 px-0.5">
                      <button
                        onClick={() => {
                          const updatedPoints = [...dataPoints];
                          updatedPoints[selectedPointIndex] = {
                            ...updatedPoints[selectedPointIndex],
                            y: NaN
                          };
                          setDataPoints(updatedPoints);
                        }}
                        className="py-1 px-1.5 bg-slate-800 hover:bg-slate-750 text-slate-300 border border-slate-700/80 rounded font-semibold text-[10px] cursor-pointer"
                        title="Simulates null database cell. Watch the imputation engine patch it in real time!"
                      >
                        Set Null (NaN)
                      </button>

                      <button
                        onClick={() => {
                          const updatedPoints = [...dataPoints];
                          const baselineY = activeDataset.data[selectedPointIndex]?.y || 10;
                          updatedPoints[selectedPointIndex] = {
                            ...updatedPoints[selectedPointIndex],
                            y: baselineY * 2.3
                          };
                          setDataPoints(updatedPoints);
                        }}
                        className="py-1 px-1.5 bg-rose-950/40 hover:bg-rose-950 text-rose-300 border border-rose-900/50 rounded font-semibold text-[10px] cursor-pointer"
                        title="Artificially spikes this data point. Turn Squelch Outliers Off to visualize distortion, or slide IQR on to watch the Winsorizer clean it!"
                      >
                        Inject Outlier
                      </button>
                    </div>

                    <div className="flex gap-2 justify-between pt-1 border-t border-slate-800 text-[10px]">
                      <button
                        onClick={() => {
                          const updatedPoints = [...dataPoints];
                          updatedPoints[selectedPointIndex] = {
                            ...updatedPoints[selectedPointIndex],
                            y: activeDataset.data[selectedPointIndex].y
                          };
                          setDataPoints(updatedPoints);
                        }}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        Restore Baseline Point
                      </button>
                      
                      <button
                        onClick={() => {
                          const updatedPoints = dataPoints.filter((_, i) => i !== selectedPointIndex);
                          setDataPoints(updatedPoints);
                          setSelectedPointIndex(null);
                        }}
                        className="text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                        title="Deletes this row completely from the mathematical regression sample matrix"
                      >
                        Delete Row
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION C: Reset active dataset back to factory defaults */}
              <div className="border-t border-slate-850 pt-3 flex flex-col gap-2">
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setDataPoints(activeDataset.data);
                      setSelectedPointIndex(null);
                      setActiveShock("none");
                    }}
                    className="flex-1 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition border border-slate-750 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="h-3 w-3" /> Reset Dataset & Shocks
                  </button>

                  <button
                    onClick={() => {
                      const finalX = dataPoints.length > 0 ? dataPoints[dataPoints.length - 1].x : 0;
                      const stepDiff = dataPoints.length > 1 ? (dataPoints[dataPoints.length - 1].x - dataPoints[0].x) / (dataPoints.length - 1) : 1;
                      const nextX = finalX + stepDiff;
                      
                      let nextDate = String(nextX);
                      // Generate SaaS month representation
                      if (activeDataset.id === "saas-mrr" && dataPoints[dataPoints.length - 1]?.dateString) {
                        const lastDate = dataPoints[dataPoints.length - 1].dateString!;
                        const parts = lastDate.split(" ");
                        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                        let mIdx = monthNames.indexOf(parts[0]);
                        let yearNum = Number(parts[1]);
                        if (mIdx !== -1 && !isNaN(yearNum)) {
                          const nextM = (mIdx + 1) % 12;
                          const nextY = yearNum + Math.floor((mIdx + 1) / 12);
                          nextDate = `${monthNames[nextM]} ${nextY}`;
                        }
                      } else if (activeDataset.id === "climate-anomaly") {
                        nextDate = String(Math.round(nextX));
                      } else if (activeDataset.id === "bp-age") {
                        nextDate = `Age ${Math.round(nextX)}`;
                      }

                      // Deduce initial value
                      const lastVal = dataPoints.length > 0 ? dataPoints[dataPoints.length - 1].y : 100;
                      const nextYVal = isNaN(lastVal) ? 100 : lastVal * (1 + (Math.random() * 0.1 - 0.05)); // +/- 5% change

                      const addedPt: DataPoint = {
                        x: nextX,
                        y: nextYVal,
                        dateString: nextDate
                      };

                      setDataPoints([...dataPoints, addedPt]);
                      setSelectedPointIndex(dataPoints.length); // auto select newly appended point
                    }}
                    className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1"
                    title="Append a new physical coordinate record onto the tail end of the chronological sample matrix"
                  >
                    + Row
                  </button>
                </div>
              </div>
            </div>

          </div>   </div>

          {/* VISUAL & OUTCOMES: RIGHT 8 COLUMNS */}
          <div className="lg:col-span-8 flex flex-col gap-6" id="visuals_and_telemetry_panel">
            
            {/* Bento Ticker Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="bento_metrics_grid">
              
              {/* Metric 1: R2 SCORE */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between hover:shadow-xs transition">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Coefficient of Determination (R²)</span>
                <div className="my-2.5 flex items-baseline gap-2">
                  <span className="text-2xl font-black font-mono text-slate-800">
                    {analyticsResult.metrics.r2.toFixed(4)}
                  </span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${getR2BadgeStyles(analyticsResult.metrics.r2)}`}>
                    {analyticsResult.metrics.r2 >= 0.85 ? "Excellent" :
                     analyticsResult.metrics.r2 >= 0.6 ? "Good" :
                     analyticsResult.metrics.r2 >= 0.3 ? "Moderate" : "Poor Fit"}
                  </span>
                </div>
                <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    className={`h-full truncate transition-all duration-500 ${
                      analyticsResult.metrics.r2 >= 0.85 ? "bg-emerald-500" :
                      analyticsResult.metrics.r2 >= 0.6 ? "bg-blue-500" :
                      analyticsResult.metrics.r2 >= 0.3 ? "bg-orange-500" : "bg-rose-500"
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, analyticsResult.metrics.r2 * 100))}%` }}
                  />
                </div>
              </div>

              {/* Metric 2: MAPE */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between hover:shadow-xs transition">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Mean Percent Error (MAPE)</span>
                <div className="my-2.5 flex items-baseline gap-1">
                  <span className="text-2xl font-black font-mono text-slate-800">
                    {analyticsResult.metrics.mape.toFixed(2)}%
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Average relative percentage forecast variation on held-back testing data.
                </p>
              </div>

              {/* Metric 3: MAE */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between hover:shadow-xs transition">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Mean Absolute Error (MAE)</span>
                <div className="my-2.5">
                  <span className="text-xl font-bold font-mono text-slate-800">
                    {analyticsResult.metrics.mae >= 1000 ? analyticsResult.metrics.mae.toLocaleString(undefined, { maximumFractionDigits: 1 }) : analyticsResult.metrics.mae.toFixed(4)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Average structural deviation between actual observations and models in absolute units.
                </p>
              </div>

              {/* Metric 4: Sample size / Std Dev */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between hover:shadow-xs transition">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Historical Sample Sizing</span>
                <div className="my-2.5 flex flex-col">
                  <span className="text-xl font-bold font-mono text-slate-800">
                    N = {analyticsResult.metrics.sampleSize} pts
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono font-medium mt-0.5">
                    StdDev: {analyticsResult.cleaningStats.stdDev.toFixed(2)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-tight">
                  Treated entries spanning: min {analyticsResult.cleaningStats.min.toFixed(1)}, max {analyticsResult.cleaningStats.max.toFixed(1)}.
                </p>
              </div>

            </div>

            {/* VISUAL CHART CANVAS CANVAS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col gap-4" id="visualization_chart_panel">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5">
                    <TrendingUp className="h-4.5 w-4.5 text-indigo-500" />
                    Forecasting Horizon Profile & Mathematical Fit
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-snug">
                    {activeDataset.name} — Visualized across chronological intervals. Fits plotted on [{activeDataset.yLabel} / {activeDataset.xLabel}].
                  </p>
                </div>

                {/* Key indicators legends */}
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-500"></span> Observations
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1 w-4 bg-indigo-500 inline-block"></span> Model Train
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1 w-4 bg-amber-500 inline-block"></span> Model Validate
                  </span>
                  <span className="flex items-center gap-1.5 border-l pl-2 border-slate-250">
                    <span className="h-1 w-4 border-t-2 border-dashed border-emerald-500 inline-block"></span> Future Horizon
                  </span>
                </div>
              </div>

              {/* SVG Stage */}
              <div className="relative w-full overflow-hidden" id="svg_canvas_frame">
                <svg
                  className="w-full h-auto bg-slate-50/50 rounded-xl select-none"
                  viewBox={`0 0 ${chartSpecs.viewWidth} ${chartSpecs.viewHeight}`}
                  onMouseMove={handleSvgMouseMove}
                  onMouseLeave={handleSvgMouseLeave}
                >
                  <defs>
                    {/* Shadow filters and linear gradients */}
                    <linearGradient id="forecastGlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.12" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.00" />
                    </linearGradient>
                    <linearGradient id="trainScatterGlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.06" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.00" />
                    </linearGradient>
                  </defs>

                  {/* Zone Highlighters (Training boundary, validation boundary, projections) */}
                  {analyticsResult.historical.length > 0 && (
                    <>
                      {/* Train Zone Background */}
                      <rect
                        x={chartSpecs.toSvgX(chartSpecs.minX)}
                        y={chartSpecs.marginTop}
                        width={chartSpecs.toSvgX(analyticsResult.historical[Math.max(0, Math.round(analyticsResult.historical.length * (trainSplit / 100)) - 1)].x) - chartSpecs.toSvgX(chartSpecs.minX)}
                        height={chartSpecs.viewHeight - chartSpecs.marginBottom - chartSpecs.marginTop}
                        fill="rgba(99, 102, 241, 0.015)"
                      />
                      {/* Forecast Zone Background */}
                      <rect
                        x={chartSpecs.toSvgX(analyticsResult.historical[analyticsResult.historical.length - 1].x)}
                        y={chartSpecs.marginTop}
                        width={chartSpecs.toSvgX(chartSpecs.maxX) - chartSpecs.toSvgX(analyticsResult.historical[analyticsResult.historical.length - 1].x)}
                        height={chartSpecs.viewHeight - chartSpecs.marginBottom - chartSpecs.marginTop}
                        fill="url(#forecastGlow)"
                      />
                    </>
                  )}

                  {/* Horizontal Grid Lines */}
                  {chartSpecs.yTicks.map((tick, idx) => {
                    const y = chartSpecs.toSvgY(tick.value);
                    return (
                      <g key={`y-grid-${idx}`}>
                        <line
                          x1={chartSpecs.marginLeft}
                          y1={y}
                          x2={chartSpecs.viewWidth - chartSpecs.marginRight}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeWidth={1}
                          strokeDasharray="4 4"
                        />
                        <text
                          x={chartSpecs.marginLeft - 8}
                          y={y + 3}
                          textAnchor="end"
                          className="font-mono text-[9px] fill-slate-400 font-medium"
                        >
                          {tick.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Vertical Chronological Labels */}
                  {chartSpecs.xTicks.map((tick, idx) => {
                    const x = chartSpecs.toSvgX(tick.value);
                    return (
                      <g key={`x-grid-${idx}`}>
                        <line
                          x1={x}
                          y1={chartSpecs.marginTop}
                          x2={x}
                          y2={chartSpecs.viewHeight - chartSpecs.marginBottom}
                          stroke="#F1F5F9"
                          strokeWidth={1}
                        />
                        <text
                          x={x}
                          y={chartSpecs.viewHeight - chartSpecs.marginBottom + 16}
                          textAnchor="middle"
                          transform={`rotate(-20, ${x}, ${chartSpecs.viewHeight - chartSpecs.marginBottom + 16})`}
                          className="font-sans text-[9.5px] fill-slate-400 font-semibold"
                        >
                          {tick.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Draw fitted curves lines */}
                  {analyticsResult.historical.length > 0 && (() => {
                    const historicalPoints = analyticsResult.historical;
                    // Draw Solid Fitted Training Line
                    let trainPath = "";
                    let testPath = "";

                    historicalPoints.forEach((p, idx) => {
                      const sx = chartSpecs.toSvgX(p.x);
                      const sy = chartSpecs.toSvgY(p.fittedY ?? p.y);
                      
                      if (p.isTraining) {
                        if (trainPath === "") {
                          trainPath = `M ${sx} ${sy}`;
                        } else {
                          trainPath += ` L ${sx} ${sy}`;
                        }
                      } else {
                        // For validation (unseen points) testing
                        if (testPath === "") {
                          // Connect back to the boundary point of training for contiguous lines
                          const prevP = historicalPoints[idx - 1];
                          if (prevP) {
                            testPath = `M ${chartSpecs.toSvgX(prevP.x)} ${chartSpecs.toSvgY(prevP.fittedY ?? prevP.y)}`;
                          } else {
                            testPath = `M ${sx} ${sy}`;
                          }
                          testPath += ` L ${sx} ${sy}`;
                        } else {
                          testPath += ` L ${sx} ${sy}`;
                        }
                      }
                    });

                    // Draw Dashed Forecast Projections Line
                    let forecastPath = "";
                    const forecastPoints = analyticsResult.forecast;
                    forecastPoints.forEach((p, idx) => {
                      const sx = chartSpecs.toSvgX(p.x);
                      const sy = chartSpecs.toSvgY(p.y);
                      if (idx === 0) {
                        const lastHist = historicalPoints[historicalPoints.length - 1];
                        forecastPath = `M ${chartSpecs.toSvgX(lastHist.x)} ${chartSpecs.toSvgY(lastHist.fittedY ?? lastHist.y)} L ${sx} ${sy}`;
                      } else {
                        forecastPath += ` L ${sx} ${sy}`;
                      }
                    });

                    return (
                      <>
                        {/* Training fit vector */}
                        {trainPath && (
                          <path
                            d={trainPath}
                            fill="none"
                            stroke="#6366F1"
                            strokeWidth={2.8}
                            strokeLinecap="round"
                            className="transition-all duration-300"
                          />
                        )}

                        {/* Testing validation curve */}
                        {testPath && (
                          <path
                            d={testPath}
                            fill="none"
                            stroke="#F59E0B"
                            strokeWidth={2.8}
                            strokeLinecap="round"
                            className="transition-all duration-300"
                          />
                        )}

                        {/* Forecast Projections curve */}
                        {forecastPath && (
                          <path
                            d={forecastPath}
                            fill="none"
                            stroke="#10B981"
                            strokeWidth={3}
                            strokeLinecap="round"
                            strokeDasharray="6 4"
                            className="transition-all duration-300 animate-pulse"
                          />
                        )}
                      </>
                    );
                  })()}

                  {/* Scatter observations dots */}
                  {analyticsResult.historical.map((p, idx) => {
                    const cx = chartSpecs.toSvgX(p.x);
                    const cy = chartSpecs.toSvgY(p.y);
                    
                    // Highlight if outlier or missing value cleaned in preprocessing!
                    const wasOutlier = p.originalY !== undefined && Math.abs(p.y - p.originalY) > 0.0001;
                    const wasImputed = p.originalY === null || p.originalY === undefined || isNaN(p.originalY as number);
                    const isSelected = selectedPointIndex === idx;

                    return (
                      <g key={`data-pt-${idx}`} id={`pt_dot_${idx}`}>
                        {/* Selected point pulsing ring */}
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={9}
                            fill="none"
                            stroke="#6366F1"
                            strokeWidth={1.5}
                            className="animate-ping"
                          />
                        )}
                        {/* Outlier warning halo rings */}
                        {wasOutlier && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={7.5}
                            fill="rgba(239, 68, 68, 0.12)"
                            stroke="#EF4444"
                            strokeWidth={0.5}
                          />
                        )}
                        {/* Imputed value indicator */}
                        {wasImputed && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={8}
                            fill="rgba(168, 85, 247, 0.12)"
                            stroke="#A855F7"
                            strokeWidth={0.5}
                          />
                        )}
                        
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected ? 6 : 4.5}
                          fill={isSelected ? "#4F46E5" : wasImputed ? "#A855F7" : wasOutlier ? "#EF4444" : "#3B82F6"}
                          stroke={isSelected ? "#1E1B4B" : "#FFF"}
                          strokeWidth={isSelected ? 2 : 1.5}
                          className="hover:scale-130 cursor-pointer hover:stroke-slate-900 transition-all duration-150"
                          onClick={() => {
                            setSelectedPointIndex(idx);
                          }}
                        />
                      </g>
                    );
                  })}

                  {/* Interactive active vertical hover Line & Telemetry */}
                  {hoveredPoint && (
                    <g key="visual-tooltip-hover" id="active_hover_group">
                      <line
                        x1={hoveredPoint.svgX}
                        y1={chartSpecs.marginTop}
                        x2={hoveredPoint.svgX}
                        y2={chartSpecs.viewHeight - chartSpecs.marginBottom}
                        stroke="#94A3B8"
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={hoveredPoint.svgX}
                        cy={hoveredPoint.svgY}
                        r={8}
                        fill="none"
                        stroke={hoveredPoint.type === "Forecast" ? "#10B981" : hoveredPoint.type === "Test" ? "#F59E0B" : "#6366F1"}
                        strokeWidth={2}
                      />
                      <circle
                        cx={hoveredPoint.svgX}
                        cy={hoveredPoint.svgY}
                        r={4}
                        fill={hoveredPoint.type === "Forecast" ? "#10B981" : hoveredPoint.type === "Test" ? "#F59E0B" : "#6366F1"}
                      />
                    </g>
                  )}
                </svg>

                {/* Floating telemetry HUD for active data crosshair hover */}
                <AnimatePresence>
                  {hoveredPoint && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute top-4 right-4 bg-slate-900/95 backdrop-blur-xs text-white p-3.5 rounded-xl border border-slate-750 shadow-xl flex flex-col gap-1 w-64 text-xs font-mono"
                      id="telemetry_floating_hud"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-1.5">
                        <span className="font-bold text-slate-400 capitalize">{activeDataset.xLabel}:</span>
                        <span className="font-semibold text-indigo-300">{hoveredPoint.point.dateString || hoveredPoint.point.x}</span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-slate-400">Sample Flag:</span>
                        <span className={`font-bold px-1.5 rounded text-[10px] ${
                          hoveredPoint.type === "Forecast" ? "bg-emerald-500/20 text-emerald-400" :
                          hoveredPoint.type === "Test" ? "bg-amber-500/20 text-amber-400" : "bg-indigo-500/20 text-indigo-400"
                        }`}>
                          {hoveredPoint.type === "Forecast" ? "Projections" : hoveredPoint.type === "Test" ? "Validation Set" : "Training Set"}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-slate-400">Clean Observation:</span>
                        <span className="font-bold text-blue-400">
                          {hoveredPoint.point.isForecast ? "N/A" : hoveredPoint.point.y.toFixed(2)}
                        </span>
                      </div>

                      {!hoveredPoint.point.isForecast && hoveredPoint.point.originalY !== undefined && (
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-500">Unfiltered Source:</span>
                          <span className="text-slate-400 font-semibold">
                            {isNaN(hoveredPoint.point.originalY as number) ? "Null (NaN)" : (hoveredPoint.point.originalY as number).toFixed(2)}
                          </span>
                        </div>
                      )}

                      <div className="flex justify-between">
                        <span className="text-slate-400">Forecast Curve:</span>
                        <span className="font-bold text-emerald-400">
                          {(hoveredPoint.point.fittedY ?? hoveredPoint.point.y).toFixed(2)}
                        </span>
                      </div>

                      {!hoveredPoint.point.isForecast && (
                        <div className="flex justify-between border-t border-slate-800/80 pt-1 mt-1 text-[11px]">
                          <span className="text-slate-500">Local Residual:</span>
                          <span className={`font-semibold ${Math.abs(hoveredPoint.point.y - (hoveredPoint.point.fittedY ?? hoveredPoint.point.y)) < 0.0001 ? "text-slate-400" : "text-rose-400"}`}>
                            {(hoveredPoint.point.y - (hoveredPoint.point.fittedY ?? hoveredPoint.point.y)).toFixed(2)}
                          </span>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Formula & Equation Deck */}
              {analyticsResult.equations && analyticsResult.equations.length > 0 && (
                <div className="mt-2 bg-slate-50 rounded-xl border border-slate-200/60 p-4" id="formula_coefficients_card">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider mb-2">
                    <TrendingUp className="h-4 w-4 text-slate-500" />
                    Solved Fitting Coefficients & Mathematical Equations
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1.5 text-xs text-slate-600">
                    <div className="flex flex-col gap-1.5 bg-white p-3 rounded-lg border border-slate-200/50">
                      <span className="text-[10px] uppercase font-bold text-slate-400 font-mono tracking-wide">Dynamic Formula</span>
                      <code className="text-sm font-semibold text-indigo-700 font-mono block select-all leading-tight">
                        {analyticsResult.equations[0]}
                      </code>
                    </div>
                    <div className="flex flex-col gap-1 bg-white p-3 rounded-lg border border-slate-200/50">
                      <span className="text-[10px] uppercase font-bold text-slate-400 font-mono tracking-wide flex items-center gap-1">
                        Mathematical Context Metrics
                      </span>
                      <p className="text-[11px] font-medium text-slate-500 leading-normal">
                        {analyticsResult.equations.slice(1).join(" | ")}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* AI DATA ANALYST WITH SECURE SYSTEM GROUNDING */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs flex flex-col gap-4 relative overflow-hidden" id="gemini_analyst_section">
              <div className="absolute right-0 top-0 translate-x-5 -translate-y-5 opacity-5 select-none text-slate-400">
                <Sparkles className="h-32 w-32" />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-indigo-500" />
                    Interactive AI Data Analyst Consultations
                  </h3>
                  <p className="text-xs text-slate-500">
                    Submit mathematical model indices, preprocessing coefficients, and test statistics securely to Gemini context.
                  </p>
                </div>

                <button
                  id="query_gemini_analyst_btn"
                  onClick={requestAiAnalysis}
                  disabled={aiLoading || !analyticsResult.success}
                  className="bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer shadow-md shadow-indigo-100"
                >
                  {aiLoading ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Analyzing Telemetry...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Draft Gemini Intelligence Report
                    </>
                  )}
                </button>
              </div>

              {/* AI response window */}
              <AnimatePresence mode="wait">
                {aiLoading ? (
                  <motion.div
                    key="ai-loading-stage"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="p-8 bg-slate-50/80 rounded-2xl border border-slate-200/60 flex flex-col items-center justify-center text-center gap-3"
                    id="gemini_loader_pane"
                  >
                    <div className="relative">
                      <div className="h-10 w-10 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></div>
                      <Sparkles className="h-4 w-4 text-indigo-500 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                    </div>
                    <span className="text-xs font-bold text-slate-800 mt-2">Generating Strategic Analysis...</span>
                    <span className="text-[11px] font-mono text-slate-400 max-w-sm leading-normal">
                      {aiSteps}
                    </span>
                  </motion.div>
                ) : aiError ? (
                  <motion.div
                    key="ai-error-stage"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex gap-3 items-start"
                    id="gemini_error_pane"
                  >
                    <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold leading-tight">Consulting Server Failure</h4>
                      <p className="text-[11px] text-rose-600 font-mono mt-1 leading-normal">{aiError}</p>
                    </div>
                  </motion.div>
                ) : aiAnalysis ? (
                  <motion.div
                    key="ai-result-stage"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="p-6 bg-slate-50 rounded-2xl border border-slate-200/80"
                    id="gemini_report_pane"
                  >
                    <div className="flex items-center justify-between mb-4 border-b pb-3 border-slate-200">
                      <span className="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center gap-1.5">
                        <CheckCircle className="h-4 w-4 text-emerald-500 animate-pulse" />
                        Gemini Analyst Report Issued
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Model: gemini-3.5-flash
                      </span>
                    </div>

                    <div className="prose max-w-none text-slate-800">
                      <SmartMarkdown text={aiAnalysis} />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="ai-empty-stage"
                    className="p-6 bg-slate-50/40 rounded-2xl border border-dashed border-slate-200 text-center text-slate-400 text-xs"
                    id="gemini_empty_pane"
                  >
                    <HelpIcon className="h-8 w-8 text-slate-350 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600">No report generated in current session.</p>
                    <p className="text-slate-400 text-[11px] mt-0.5">Click the intelligence spark trigger above to generate an expert-level regression forecast summary, outlier critique, and dataset quality audit.</p>
                  </motion.div>
                )}
              </AnimatePresence>

            </div>

          </div>

        </div>

        {/* EDUCATIONAL GLOSSARY DRAWER ACCORDION */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 flex flex-col gap-4" id="app_glossary_panel">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Info className="h-4 w-4 text-indigo-500" />
              Forecasting Model & Metrics Companion Guide
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Learn predictive modeling, trend analysis, and data-driven forecasting concepts through interactive descriptions of your selected parameters.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div className="space-y-1.5">
              <span className="font-bold text-slate-800 block">Outlier Clipped Winsorization</span>
              <p className="leading-normal text-slate-500 text-[11px]">
                Dropping missing value rows is easy but catastrophic for time-series forecasting since seasonal indices map to chronological months. Our preprocessing engine uses <strong>Winsorized Clipping</strong>. It computes the <strong>Boxplot Interquartile Range (IQR)</strong> boundaries and limits extreme spikes to bounds to prevent training bias.
              </p>
            </div>
            <div className="space-y-1.5 border-l-0 md:border-l pl-0 md:pl-4 border-slate-200/60">
              <span className="font-bold text-slate-800 block">Split-Validation Modeling</span>
              <p className="leading-normal text-slate-500 text-[11px]">
                Fitting a mathematical curve to 100% of historical data can lead to <strong>Overfitting</strong> (matching random noise rather than systemic trend). To evaluate model accuracy realistically, we partition data into a <strong>Training Split</strong> (curve fitting) and <strong>Validation Test Split</strong> (unseen measurements evaluated using MAE & R²).
              </p>
            </div>
            <div className="space-y-1.5 border-l-0 md:border-l pl-0 md:pl-4 border-slate-200/60">
              <span className="font-bold text-slate-800 block">Understanding R² and MAPE</span>
              <p className="leading-normal text-slate-500 text-[11px]">
                The <strong>Coefficient of Determination (R²)</strong> spans from -∞ to 1.0. A score of 0.85 means the model predicts 85% of variance correctly. <strong>Mean Absolute Percentage Error (MAPE)</strong> measures accuracy by expressing errors as average deviation percentages (e.g., 5% average margin).
              </p>
            </div>
          </div>
        </div>

      </main>
    </div>
  );
}

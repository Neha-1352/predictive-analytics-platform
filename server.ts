import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  // Initialize Gemini client using GoogleGenAI
  let ai: GoogleGenAI | null = null;
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    } else {
      console.warn("GEMINI_API_KEY environment variable is not defined.");
    }
  } catch (err) {
    console.error("Failed to initialize Google Gen AI client:", err);
  }

  // API Endpoint for predictive analytics commentary with Gemini
  app.post("/api/gemini/analyze", async (req: express.Request, res: express.Response) => {
    try {
      if (!ai) {
        // Fallback error if API key is not present yet or initialized
        return res.status(400).json({ 
          error: "Gemini client is not initialized. Please configure your GEMINI_API_KEY in the Settings > Secrets panel." 
        });
      }

      const { datasetName, modelName, statistics, predictions, columnsSelected, cleaningReport } = req.body;

      const prompt = `
You are an expert Data Scientist and Predictive Analytics Consultant. 
Analyze the following dataset and forecasting results to provide an in-depth data intelligence report.

---
Dataset: "${datasetName}"
Selected Columns / Target: ${columnsSelected || "Target Variable"}
Preprocessing & Cleaning applied: 
- Missing values imputed: ${cleaningReport?.missingValuesImputed ?? 0}
- Outliers capped/removed: ${cleaningReport?.outliersRemoved ?? 0}
- Normalization strategy: ${cleaningReport?.normalization ?? "None"}

Model Selected: ${modelName}
Model Evaluation Metrics (calculated on historical test split):
- R² (Coefficient of Determination): ${statistics?.r2 !== undefined ? statistics.r2.toFixed(4) : "N/A"}
- MAE (Mean Absolute Error): ${statistics?.mae !== undefined ? statistics.mae.toFixed(4) : "N/A"}
- RMSE (Root Mean Squared Error): ${statistics?.rmse !== undefined ? statistics.rmse.toFixed(4) : "N/A"}
- MAPE (Mean Absolute Percentage Error): ${statistics?.mape !== undefined ? statistics.mape.toFixed(2) : "N/A"}%

Historical Data Summary:
- Sample size (N): ${statistics?.sampleSize ?? "N/A"}
- Min Value: ${statistics?.min ?? "N/A"}
- Max Value: ${statistics?.max ?? "N/A"}
- Mean Value: ${statistics?.mean !== undefined ? statistics.mean.toFixed(4) : "N/A"}

Future Predictions Generated (${predictions?.length ?? 0} periods ahead):
${JSON.stringify(predictions?.slice(0, 10), null, 2)} ${predictions?.length > 10 ? "...[remainder of horizon truncated]" : ""}
---

Please formulate a premium professional Markdown report detailing the following sections:

1. **Analytical Executive Summary**: A sharp 2-3 sentence overview of what the historical data reveals and what the future trend looks like.
2. **Dataset Quality & Preprocessing Audit**: Critique how the cleaning choices (imputation, outlier pruning, scale mapping) affected predictive performance. Specify any hidden data biases or risks in the raw dataset.
3. **Model Evaluation & Performance Critique**: Interpret the model metrics (R², MAE, RMSE, MAPE) in simple plain-English or concrete business terms. Highlight whether the model represents an exceptional fit, a mild approximation, or is suffering from lack of sufficient historical variables. Critique why ${modelName} was suited or unsuited for this specific data structure (e.g., trend curves, seasonality, random walk).
4. **Actionable Strategic Insights**: Based closely on the forecast numbers, what are 2-3 concrete, high-impact decisions that should be implemented? Ground this in the practical context of the dataset (e.g., if climate, what safety or public warnings; if SaaS sales, what staffing/budgeting adjustments; if heart risk, what care protocols).
5. **Scenario Analysis (Hypothetical What-Ifs)**: Highlight what major unseen external forces (e.g. regulatory shifts, market shocks, device malfunctions) could disrupt this forecast, and how a analyst should hedge or model those dynamic risks.

Provide a elegant, structured layout. Do not write filler words, greeting introductions, or reference internal code/directories. Begin directly with the report.
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      res.json({ analysis: response.text });
    } catch (error: any) {
      console.error("Gemini API server-side execution error:", error);
      res.status(500).json({ error: error?.message || "An error occurred during Gemini analysis" });
    }
  });

  // Serve Frontend assets using Vite middleware or Static handler
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: express.Request, res: express.Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});

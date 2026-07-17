import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

// In-memory Caching Layer for Google Sheet data (Cost & Rate Limit Optimization)
interface CacheState {
  data: any[] | null;
  lastFetched: number;
}

const cache: CacheState = {
  data: null,
  lastFetched: 0,
};

const CACHE_DURATION_MS = 120000; // 2 minutes cache
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/1Rfsv4rmmPu_rZYlgkjr85fucY2s1CUWDWudG4RPlk7U/export?format=csv&gid=0";

// Helper for parsing CSV line with support for quoted strings
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Resilient fetch with Exponential Backoff & Retry
async function fetchWithRetry(url: string, retries = 3, delay = 500): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && retries > 0) {
        console.warn(`Fetch failed with status ${res.status}. Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return fetchWithRetry(url, retries - 1, delay * 2);
      }
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    return await res.text();
  } catch (err) {
    if (retries > 0) {
      console.warn(`Fetch error: ${err instanceof Error ? err.message : err}. Retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return fetchWithRetry(url, retries - 1, delay * 2);
    }
    throw err;
  }
}

// API Route: Get and parse sheet data
app.get("/api/projects", async (req, res) => {
  const now = Date.now();
  
  // Use cached data if fresh
  if (cache.data && (now - cache.lastFetched < CACHE_DURATION_MS)) {
    return res.json({
      success: true,
      cached: true,
      lastFetched: new Date(cache.lastFetched).toISOString(),
      data: cache.data,
    });
  }

  try {
    const csvText = await fetchWithRetry(SHEET_CSV_URL);
    const lines = csvText.split(/\r?\n/).filter(line => line.trim().length > 0);
    
    if (lines.length < 2) {
      throw new Error("Empty or invalid CSV file received");
    }

    const headers = parseCSVLine(lines[0]);
    const parsedData = [];

    for (let i = 1; i < lines.length; i++) {
      const rowValues = parseCSVLine(lines[i]);
      if (rowValues.length < headers.length) continue; // Skip incomplete lines

      const rowObj: any = {};
      headers.forEach((header, index) => {
        const val = rowValues[index];
        const normalizedHeader = header.trim();
        
        // Parse numerical columns
        if (["Hours Spent", "Budget", "Actual Cost", "Progress"].includes(normalizedHeader)) {
          const parsedNum = parseFloat(val);
          rowObj[normalizedHeader] = isNaN(parsedNum) ? 0 : parsedNum;
        } else {
          rowObj[normalizedHeader] = val || "";
        }
      });
      parsedData.push(rowObj);
    }

    // Save to cache
    cache.data = parsedData;
    cache.lastFetched = now;

    res.json({
      success: true,
      cached: false,
      lastFetched: new Date(now).toISOString(),
      data: parsedData,
    });
  } catch (err: any) {
    console.error("API error fetching Google Sheet data:", err);
    
    // Fallback to stale cache if request fails
    if (cache.data) {
      return res.json({
        success: true,
        cached: true,
        fallback: true,
        error: err.message,
        lastFetched: new Date(cache.lastFetched).toISOString(),
        data: cache.data,
      });
    }

    res.status(500).json({
      success: false,
      message: "Could not retrieve Google Sheet data",
      error: err.message,
    });
  }
});

// Configure Vite or serve production build
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

setupServer().catch((err) => {
  console.error("Failed to start server:", err);
});

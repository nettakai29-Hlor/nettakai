import type { VercelRequest, VercelResponse } from "@vercel/node";

// In-memory Caching Layer for Google Sheet data (Cost & Rate Limit Optimization)
interface CacheState {
  data: any[] | null;
  lastFetched: number;
}

// Global cache object (survives across warm serverless function invocations)
const cache: CacheState = {
  data: null,
  lastFetched: 0,
};

const CACHE_DURATION_MS = 120000; // 2 minutes cache
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/1Rfsv4rmmPu_rZYlgkjr85fucY2s1CUWDWudG4RPlk7U/export?format=csv&gid=0";

// Helper for parsing CSV line with support for quoted strings
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Resilient fetch with Exponential Backoff & Retry (Rate limit optimization)
async function fetchWithRetry(url: string, retries = 3, delay = 500): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && retries > 0) {
        console.warn(`Fetch failed with status ${res.status}. Retrying in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        return fetchWithRetry(url, retries - 1, delay * 2);
      }
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    return await res.text();
  } catch (err) {
    if (retries > 0) {
      console.warn(`Fetch error: ${err instanceof Error ? err.message : err}. Retrying in ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithRetry(url, retries - 1, delay * 2);
    }
    throw err;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS Configuration
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const now = Date.now();

  // Use cached data if fresh
  if (cache.data && now - cache.lastFetched < CACHE_DURATION_MS) {
    return res.status(200).json({
      success: true,
      cached: true,
      lastFetched: new Date(cache.lastFetched).toISOString(),
      data: cache.data,
    });
  }

  try {
    const csvText = await fetchWithRetry(SHEET_CSV_URL);
    const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);

    if (lines.length < 2) {
      throw new Error("Empty or invalid CSV file received");
    }

    const headers = parseCSVLine(lines[0]);
    const parsedData: any[] = [];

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

    return res.status(200).json({
      success: true,
      cached: false,
      lastFetched: new Date(now).toISOString(),
      data: parsedData,
    });
  } catch (err: any) {
    console.error("API error fetching Google Sheet data on Vercel:", err);

    // Fallback to stale cache if request fails
    if (cache.data) {
      return res.status(200).json({
        success: true,
        cached: true,
        fallback: true,
        error: err.message,
        lastFetched: new Date(cache.lastFetched).toISOString(),
        data: cache.data,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not retrieve Google Sheet data",
      error: err.message,
    });
  }
}

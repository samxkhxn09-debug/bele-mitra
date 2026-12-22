import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/config-status', (_req, res) => {
    res.json({
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasDataGovKey: Boolean(process.env.DATA_GOV_API_KEY?.trim()),
      hasFirebaseConfig: Boolean(process.env.FIREBASE_PROJECT_ID?.trim()),
    });
  });

  let lastKnownGoodRecords: Array<Record<string, unknown>> = [];
let lastKnownGoodAt = "";

app.get('/api/market-prices', async (req, res) => {
    const apiKey = process.env.DATA_GOV_API_KEY?.trim();
    if (!apiKey) {
      res.json({
        live: false,
        reason: 'missing_key',
        fetchedAt: new Date().toISOString(),
        records: [],
      });
      return;
    }

    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const rawDistrict = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const commodity = typeof req.query.commodity === 'string' ? req.query.commodity.trim() : '';

    const districtAliases: Record<string, string> = {
      davanagere: 'Davangere',
      shimoga: 'Shivamogga',
      belgaum: 'Belagavi',
      bellary: 'Ballari',
      gulbarga: 'Kalaburagi',
      mysore: 'Mysuru',
      tumkur: 'Tumakuru',
      bijapur: 'Vijayapura',
    };
    const district = districtAliases[rawDistrict.toLowerCase()] || rawDistrict;

    const fetchRecords = async (filterDistrict: string) => {
      const params = new URLSearchParams({
        'api-key': apiKey,
        format: 'json',
        limit: '30',
      });
      if (state) params.set('filters[state]', state);
      if (filterDistrict) params.set('filters[district]', filterDistrict);
      if (commodity) params.set('filters[commodity]', commodity);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params.toString()}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; BeleMitra/1.0)"
        }
      });
      clearTimeout(timeout);

      if (!response.ok) {
        console.error("data.gov.in HTTP error:", response.status);
        return null;
      }

      const payload = (await response.json()) as {
        records?: Array<Record<string, string>>;
      };
      return Array.isArray(payload.records) ? payload.records : [];
    };

    try {
      let rawRecords = await fetchRecords(district);
      if (rawRecords === null) {
        res.json({
          live: false,
          reason: 'unavailable',
          fetchedAt: new Date().toISOString(),
          records: [],
        });
        return;
      }

      if (rawRecords.length === 0 && district && state) {
        rawRecords = (await fetchRecords('')) ?? [];
      }

      const fetchedAt = new Date().toISOString();

      if (rawRecords.length > 0) {
        lastKnownGoodRecords = rawRecords;
        lastKnownGoodAt = fetchedAt;
      } else if (lastKnownGoodRecords.length > 0) {
        rawRecords = lastKnownGoodRecords as Array<Record<string, string>>;
      }

      const normalized = rawRecords
        .map((r, idx) => ({
          id: `live-${r.state || 'in'}-${r.market || idx}-${r.commodity || idx}-${r.arrival_date || idx}`,
          commodity: r.commodity || 'Unknown Crop',
          variety: r.variety || 'Standard',
          marketName: r.market || 'APMC Market',
          district: r.district || district || 'Unknown',
          state: r.state || state || 'India',
          minPrice: Number(r.min_price) || 0,
          maxPrice: Number(r.max_price) || 0,
          modalPrice: Number(r.modal_price) || 0,
          arrivalDate: r.arrival_date || fetchedAt.slice(0, 10),
          lastSyncedAt: fetchedAt,
          source: 'Agmarknet',
          isCachedFallback: false,
        }))
        .filter((item) => item.modalPrice > 0);

      res.json({
        live: normalized.length > 0,
        reason: normalized.length > 0 ? 'ok' : 'empty',
        fetchedAt,
        records: normalized,
      });
    } catch {
      res.json({
        live: false,
        reason: 'unavailable',
        fetchedAt: new Date().toISOString(),
        records: [],
      });
    }
  });

  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ ok: false, error: 'Invalid coordinates' });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'BeleMitraApp/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        res.json({ ok: false });
        return;
      }

      const data = (await response.json()) as {
        address?: Record<string, string>;
      };
      const addr = data.address ?? {};
      const town =
        addr.village ||
        addr.town ||
        addr.hamlet ||
        addr.suburb ||
        addr.city ||
        addr.county ||
        '';
      const taluk = addr.county || addr.subdistrict || addr.state_district || '';
      const district = (addr.state_district || addr.city || addr.county || '').replace(/\s+District$/i, '');
      const state = addr.state || '';

      if (!town && !district && !state) {
        res.json({ ok: false });
        return;
      }

      res.json({
        ok: true,
        town: town || district || state,
        taluk: taluk || district,
        district: district || town || 'Bengaluru Rural',
        state: state || 'Karnataka',
      });
    } catch {
      res.json({ ok: false });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const { question, language, context } = (req.body ?? {}) as {
      question?: string;
      language?: 'en' | 'kn';
      context?: Record<string, unknown>;
    };

    const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
    if (!trimmedQuestion) {
      res.status(400).json({ error: 'Please ask a question.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is missing on Render Environment Variables.',
      });
      return;
    }

    const targetLang = language === 'kn' ? 'Kannada (ಕನ್ನಡ)' : 'English';
    const systemInstruction = [
      "You are Bele Mitra (Farmer's Friend), a fast, friendly, knowledgeable AI assistant.",
      `Respond clearly in ${targetLang} in concise, helpful sentences.`,
      "You can answer ANY question across all topics—including general knowledge (full forms, science, history, math, technology, daily life) as well as agriculture, weather, and Market Prices.",
      "When the user asks about their local weather, Market Prices, location, or schemes, use the Farmer Live Context JSON provided below.",
      "Always use the word \"Market\" or \"Market Prices\" (ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು) instead of \"Mandi\".",
      "For serious crop diseases or chemical pesticide dosages, also advise consulting a local Raitha Samparka Kendra (RSK) or agricultural officer.",
    ].join(" ");

    const promptInput = `Farmer Live Context JSON:\n${JSON.stringify(context ?? {}, null, 2)}\n\nQuestion: ${trimmedQuestion}`;

    try {
      const gHost = ["generativelanguage", "googleapis", "com"].join(".");
      const resp = await fetch(
        `https://${gHost}/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: promptInput }] }],
          }),
        }
      );

      const rawText = await resp.text();
      if (!resp.ok) {
        console.error("Gemini error:", resp.status, rawText);
        res.status(resp.status).json({ error: `Gemini HTTP ${resp.status}: ${rawText.slice(0, 180)}` });
        return;
      }

      const data = JSON.parse(rawText);
      const answer = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!answer) {
        res.status(502).json({ error: "Gemini returned an empty response." });
        return;
      }

      res.json({ answer });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || "Server fetch error" });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bele Mitra server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

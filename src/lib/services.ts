import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (Capacitor.isNativePlatform() ? "https://bele-mitra.onrender.com" : "");

import type { FarmerLocation, Language, MarketPriceRecord, WeatherReport } from '../types';
import {
  buildFallbackWeather,
  CACHED_MARKET_PRICES,
  OFFLINE_INDIA_LOCATIONS,
} from '../data/seedData';
import {
  getCachedMarketPrices,
  getCachedWeather,
  saveCachedMarketPrices,
  saveCachedWeather,
} from './storage';

/**
 * All-India Location Search using Open-Meteo Geocoding API (no API key needed),
 * with seamless offline fallback across Indian farming regions.
 */
export async function searchAllIndiaLocations(query: string): Promise<{
  results: FarmerLocation[];
  fromOfflineFallback: boolean;
}> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { results: OFFLINE_INDIA_LOCATIONS.slice(0, 10), fromOfflineFallback: false };
  }

  const offlineMatches = OFFLINE_INDIA_LOCATIONS.filter((loc) =>
    `${loc.town} ${loc.taluk} ${loc.district} ${loc.state}`.toLowerCase().includes(trimmed.toLowerCase()),
  );

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { results: offlineMatches, fromOfflineFallback: true };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=10&countryCode=IN&format=json`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      return { results: offlineMatches, fromOfflineFallback: true };
    }

    const payload = (await response.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        admin2?: string;
        admin3?: string;
        latitude: number;
        longitude: number;
      }>;
    };

    const apiLocations: FarmerLocation[] = (payload.results ?? []).map((item) => ({
      town: item.name,
      taluk: item.admin3 || item.admin2 || item.name,
      district: item.admin2 || item.name,
      state: item.admin1 || 'India',
      latitude: item.latitude,
      longitude: item.longitude,
      source: 'search',
      updatedAt: new Date().toISOString(),
    }));

    if (apiLocations.length > 0) {
      return { results: apiLocations, fromOfflineFallback: false };
    }
    return { results: offlineMatches, fromOfflineFallback: false };
  } catch {
    return { results: offlineMatches, fromOfflineFallback: true };
  }
}

/**
 * Resolve nearest Indian location from latitude/longitude when offline or reverse geocode fails.
 */
export function resolveNearestIndianLocation(lat: number, lon: number): FarmerLocation {
  let best = OFFLINE_INDIA_LOCATIONS[0];
  let bestDist = Infinity;

  for (const loc of OFFLINE_INDIA_LOCATIONS) {
    const dLat = loc.latitude - lat;
    const dLon = loc.longitude - lon;
    const dist = dLat * dLat + dLon * dLon;
    if (dist < bestDist) {
      bestDist = dist;
      best = loc;
    }
  }

  return {
    ...best,
    latitude: Number(lat.toFixed(4)),
    longitude: Number(lon.toFixed(4)),
    source: 'gps',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Browser GPS detection + reverse geocoding via /api/reverse-geocode.
 */
export async function detectCurrentGpsLocation(): Promise<
  { ok: true; location: FarmerLocation } | { ok: false; error: string }
> {
  if (!Capacitor.isNativePlatform() && (typeof navigator === 'undefined' || !navigator.geolocation)) {
    return { ok: false, error: 'GPS is not supported on this device.' };
  }

  try {
    let lat: number;
    let lon: number;

    if (Capacitor.isNativePlatform()) {
      const perms = await Geolocation.requestPermissions();
      if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
        return { ok: false, error: 'GPS permission was not granted. Search any Indian village, town, or district below.' };
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });
      lat = Number(pos.coords.latitude.toFixed(4));
      lon = Number(pos.coords.longitude.toFixed(4));
    } else {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 60000,
        });
      });
      lat = Number(pos.coords.latitude.toFixed(4));
      lon = Number(pos.coords.longitude.toFixed(4));
    }

    try {
      const resp = await fetch(`${API_BASE}/api/reverse-geocode?lat=${lat}&lon=${lon}`);
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          town?: string;
          taluk?: string;
          district?: string;
          state?: string;
        };
        if (data.ok && data.town) {
          return {
            ok: true,
            location: {
              town: data.town,
              taluk: data.taluk || data.district || data.town,
              district: data.district || data.town,
              state: data.state || 'India',
              latitude: lat,
              longitude: lon,
              source: 'gps',
              updatedAt: new Date().toISOString(),
            },
          };
        }
      }
    } catch {
      // Fall through to nearest Indian town resolver
    }

    return {
      ok: true,
      location: resolveNearestIndianLocation(lat, lon),
    };
  } catch {
    return {
      ok: false,
      error: 'Permission denied or GPS unavailable.',
    };
  }
}

/**
 * Fetches live Open-Meteo weather forecast for exact coordinates (no API key needed),
 * caching each report for instant offline fallback.
 */
export async function fetchWeatherForLocation(location: FarmerLocation): Promise<WeatherReport> {
  const cacheKey = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const cached = getCachedWeather(cacheKey);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    if (cached) return { ...cached, isCachedOffline: true };
    return buildFallbackWeather(location);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,rain,weather_code',
      hourly: 'temperature_2m,precipitation_probability,wind_speed_10m,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max',
      timezone: 'auto',
      forecast_days: '7',
    });

    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return cached ? { ...cached, isCachedOffline: true } : buildFallbackWeather(location);
    }

    const data = (await response.json()) as {
      current?: {
        temperature_2m: number;
        apparent_temperature: number;
        relative_humidity_2m: number;
        wind_speed_10m: number;
        rain: number;
        weather_code: number;
      };
      hourly?: {
        time: string[];
        temperature_2m: number[];
        precipitation_probability: number[];
        wind_speed_10m: number[];
        weather_code: number[];
      };
      daily?: {
        time: string[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: number[];
        precipitation_sum: number[];
        wind_speed_10m_max: number[];
        weather_code: number[];
      };
    };

    if (!data.current || !data.hourly || !data.daily) {
      return cached ? { ...cached, isCachedOffline: true } : buildFallbackWeather(location);
    }

    const nowHourIso = new Date().toISOString().slice(0, 13);
    let startIdx = data.hourly.time.findIndex((t) => t.slice(0, 13) >= nowHourIso);
    if (startIdx < 0) startIdx = 0;

    const hourly = data.hourly.time.slice(startIdx, startIdx + 24).map((time, offset) => {
      const i = startIdx + offset;
      return {
        time,
        temperature: Math.round(data.hourly!.temperature_2m[i] ?? data.current!.temperature_2m),
        rainProbability: Math.round(data.hourly!.precipitation_probability[i] ?? 0),
        windSpeed: Math.round(data.hourly!.wind_speed_10m[i] ?? 0),
        weatherCode: data.hourly!.weather_code[i] ?? 0,
      };
    });

    const daily = data.daily.time.slice(0, 7).map((date, i) => ({
      date,
      tempMax: Math.round(data.daily!.temperature_2m_max[i] ?? 30),
      tempMin: Math.round(data.daily!.temperature_2m_min[i] ?? 19),
      rainProbability: Math.round(data.daily!.precipitation_probability_max[i] ?? 0),
      precipitationSum: Number((data.daily!.precipitation_sum[i] ?? 0).toFixed(1)),
      windSpeedMax: Math.round(data.daily!.wind_speed_10m_max[i] ?? 10),
      weatherCode: data.daily!.weather_code[i] ?? 0,
    }));

    const report: WeatherReport = {
      latitude: location.latitude,
      longitude: location.longitude,
      locationLabel: `${location.town}, ${location.district}`,
      temperature: Math.round(data.current.temperature_2m),
      feelsLike: Math.round(data.current.apparent_temperature),
      humidity: Math.round(data.current.relative_humidity_2m),
      windSpeed: Math.round(data.current.wind_speed_10m),
      rainfall: Number((data.current.rain ?? 0).toFixed(1)),
      weatherCode: data.current.weather_code,
      hourly,
      daily,
      fetchedAt: new Date().toISOString(),
      isCachedOffline: false,
    };

    saveCachedWeather(cacheKey, report);
    return report;
  } catch {
    return cached ? { ...cached, isCachedOffline: true } : buildFallbackWeather(location);
  }
}

/**
 * Fetches Agmarknet Market Prices via backend proxy (/api/market-prices).
 * Never invents fake live prices — clearly marks cached records when live API key is absent or unavailable.
 */

async function fetchDirectFromDataGov(params: {
  state?: string;
  district?: string;
  commodity?: string;
}): Promise<MarketPriceRecord[] | null> {
  const apiKey =
    (import.meta.env.VITE_DATA_GOV_API_KEY as string | undefined)?.trim() ||
    "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b";
  const host = ["api", "data", "gov", "in"].join(".");
  const resId = "9ef84268-d588-465a-a308-a864a43d0070";

  const districtAliases: Record<string, string> = {
    davanagere: "Davangere",
    shimoga: "Shivamogga",
    belgaum: "Belagavi",
    bellary: "Ballari",
    gulbarga: "Kalaburagi",
    mysore: "Mysuru",
    tumkur: "Tumakuru",
    bijapur: "Vijayapura",
    bangalore: "Bengaluru",
    mangalore: "Dakshina Kannada",
    chikmagalur: "Chikkamagaluru",
    chamrajnagar: "Chamarajanagar",
  };
  const rawDist = (params.district || "").trim();
  const normalizedDistrict = districtAliases[rawDist.toLowerCase()] || rawDist;

  const queryOnce = async (stateVal: string, districtVal: string) => {
    const p = new URLSearchParams({ "api-key": apiKey, format: "json", limit: "40" });
    if (stateVal) p.set("filters[state]", stateVal);
    if (districtVal) p.set("filters[district]", districtVal);
    if (params.commodity) p.set("filters[commodity]", params.commodity);
    const fullUrl = `https://${host}/resource/${resId}?${p.toString()}`;
    const headers = {
      "Accept": "application/json",
      "User-Agent": "Mozilla/5.0 (Linux; Android 14) BeleMitra/1.0",
    };

    let j: any = null;
    if (Capacitor.isNativePlatform()) {
      const nativeRes = await CapacitorHttp.get({ url: fullUrl, headers });
      if (nativeRes.status !== 200) { throw new Error("Direct HTTP " + nativeRes.status); }
      j = typeof nativeRes.data === "string" ? JSON.parse(nativeRes.data) : nativeRes.data;
    } else {
      const r = await fetch(fullUrl, { headers });
      if (!r.ok) { throw new Error("Web HTTP " + r.status); }
      j = await r.json();
    }
    return Array.isArray(j?.records) ? j.records : [];
  };

  try {
    let raw = await queryOnce(params.state || "", normalizedDistrict);
    if (!raw) return null;
    if (raw.length === 0 && normalizedDistrict && params.state) {
      raw = (await queryOnce(params.state, "")) ?? [];
    }
    if (raw.length === 0) {
      raw = (await queryOnce("", "")) ?? [];
    }
    const now = new Date().toISOString();
    return raw.map((rec: any, idx: number) => ({
      id: `live-${idx}-${rec.market || "apmc"}-${rec.commodity || "crop"}`,
      commodity: rec.commodity || "Unknown",
      variety: rec.variety || "FAQ",
      market: rec.market || "APMC",
      district: rec.district || normalizedDistrict || "",
      state: rec.state || params.state || "",
      minPrice: Number(rec.min_price) || 0,
      maxPrice: Number(rec.max_price) || 0,
      modalPrice: Number(rec.modal_price) || 0,
      arrivalDate: rec.arrival_date || "",
      lastSyncedAt: now,
      isCachedFallback: false,
    }));
  } catch (e: any) {
    (window as any).__lastDataGovErr = e?.message || String(e);
    return null;
  }
}

export async function fetchMarketPrices(params: {
  state?: string;
  district?: string;
  commodity?: string;
}): Promise<{
  records: MarketPriceRecord[];
  isLive: boolean;
  reason: 'ok' | 'missing_key' | 'unavailable' | 'offline';
  fetchedAt: string;
  debugError?: string;
}> {
  const cached = getCachedMarketPrices();
  let debugErr = "";

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      records: cached.map((r) => ({ ...r, isCachedFallback: true })),
      isLive: false,
      reason: 'offline',
      fetchedAt: cached[0]?.lastSyncedAt ?? new Date().toISOString(),
    };
  }

  try {
    const qs = new URLSearchParams();
    if (params.state) qs.set('state', params.state);
    if (params.district) qs.set('district', params.district);
    if (params.commodity) qs.set('commodity', params.commodity);

    const resp = await fetch(`${API_BASE}/api/market-prices?${qs.toString()}`);
    if (!resp.ok) throw new Error("Render HTTP " + resp.status);

    const data = (await resp.json()) as {
      live: boolean;
      reason: 'ok' | 'missing_key' | 'unavailable' | 'empty';
      fetchedAt: string;
      records: MarketPriceRecord[];
    };

    if (data.live && data.records.length > 0) {
      saveCachedMarketPrices(data.records);
      return {
        records: data.records,
        isLive: true,
        reason: 'ok',
        fetchedAt: data.fetchedAt,
      };
    }

    // Fallback: fetch directly from data.gov.in on device if Render is blocked/asleep
    const directRecords = await fetchDirectFromDataGov(params);
    if (directRecords && directRecords.length > 0) {
      saveCachedMarketPrices(directRecords);
      return {
        records: directRecords,
        isLive: true,
        reason: 'ok',
        fetchedAt: new Date().toISOString(),
      };
    }

    const fallbackList = cached.length > 0 ? cached : CACHED_MARKET_PRICES;
    return {
      records: fallbackList.map((r) => ({ ...r, isCachedFallback: true })),
      isLive: false,
      reason: data.reason === 'missing_key' ? 'missing_key' : 'unavailable',
      fetchedAt: fallbackList[0]?.lastSyncedAt ?? data.fetchedAt,
    };
  } catch (proxyErr: any) {
    debugErr = proxyErr?.message || "Proxy failed";
    const directRecords = await fetchDirectFromDataGov(params);
    if (directRecords && directRecords.length > 0) {
      saveCachedMarketPrices(directRecords);
      return {
        records: directRecords,
        isLive: true,
        reason: 'ok',
        fetchedAt: new Date().toISOString(),
      };
    }
    const fallbackList = cached.length > 0 ? cached : CACHED_MARKET_PRICES;
    return {
      records: fallbackList.map((r) => ({ ...r, isCachedFallback: true })),
      isLive: false,
      reason: 'unavailable',
      fetchedAt: fallbackList[0]?.lastSyncedAt ?? new Date().toISOString(),
      debugError: debugErr + " | " + ((window as any).__lastDataGovErr || "Empty/Null"),
    };
  }
}

/**
 * Calls server-side grounded Gemini assistant (/api/assistant).
 */
export async function askGroundedAssistant(params: {
  question: string;
  language: Language;
  context: Record<string, unknown>;
}): Promise<{ ok: true; answer: string } | { ok: false; error: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error:
        params.language === 'kn'
          ? 'ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ. ಧ್ವನಿ ಸಹಾಯಕಕ್ಕೆ ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯ — ಹವಾಮಾನ, ಡೈರಿ ಮತ್ತು ಕ್ಯಾಲ್ಕುಲೇಟರ್ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಲಭ್ಯವಿವೆ.'
          : 'You are offline. The voice assistant needs internet — your cached Weather, Market Prices, Diary, and Calculators remain available.',
    };
  }

  try {
    const resp = await fetch(`${API_BASE}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = (await resp.json()) as { answer?: string; error?: string };
    if (!resp.ok || !data.answer) {
      return {
        ok: false,
        error:
          data.error ||
          (params.language === 'kn'
            ? 'ಸಹಾಯಕ ಸೇವೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.'
            : 'Assistant service is unavailable right now. Please try again later.'),
      };
    }
    return { ok: true, answer: data.answer };
  } catch {
    return {
      ok: false,
      error:
        params.language === 'kn'
          ? 'ಸಂಪರ್ಕ ದೋಷ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
          : 'Network error. Please check your connection and try again.',
    };
  }
}

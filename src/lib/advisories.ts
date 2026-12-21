import type {
  AppNotification,
  MarketPriceRecord,
  NotificationSettings,
  PriceAlertRule,
  SchemeItem,
  WeatherReport,
} from '../types';

export interface FarmAdvisory {
  id: string;
  severity: 'danger' | 'warning' | 'good';
  titleEn: string;
  titleKn: string;
  detailEn: string;
  detailKn: string;
}

/**
 * Practical, rule-based bilingual farm advisories derived from live/cached Open-Meteo metrics.
 */
export function buildWeatherAdvisories(report: WeatherReport): FarmAdvisory[] {
  const advisories: FarmAdvisory[] = [];
  const next24RainProb = Math.max(
    0,
    ...report.hourly.slice(0, 24).map((h) => h.rainProbability),
    report.daily[0]?.rainProbability ?? 0,
  );
  const next24RainSum = report.daily[0]?.precipitationSum ?? 0;

  if (report.windSpeed > 15) {
    advisories.push({
      id: 'wind-spray',
      severity: 'warning',
      titleEn: 'Avoid Pesticide & Foliar Spraying',
      titleKn: 'ಕೀಟನಾಶಕ ಸಿಂಪಡಣೆ ತಪ್ಪಿಸಿ',
      detailEn: `Wind speed is ${Math.round(report.windSpeed)} km/h (above 15 km/h). Spray drift will waste inputs and reduce coverage. Wait for calm morning hours.`,
      detailKn: `ಗಾಳಿಯ ವೇಗ ${Math.round(report.windSpeed)} ಕಿ.ಮೀ/ಗಂ ಇದೆ (15 ಕಿ.ಮೀ/ಗಂ ಗಿಂತ ಹೆಚ್ಚು). ಸಿಂಪಡಣೆ ಹಾರಿಹೋಗಿ ವ್ಯರ್ಥವಾಗುತ್ತದೆ. ಶಾಂತ ಬೆಳಗಿನ ಸಮಯದಲ್ಲಿ ಸಿಂಪಡಿಸಿ.`,
    });
  }

  if (next24RainProb >= 60 || next24RainSum >= 5 || report.rainfall >= 2) {
    advisories.push({
      id: 'rain-irrigation',
      severity: 'danger',
      titleEn: 'Hold Irrigation & Cover Harvested Produce',
      titleKn: 'ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ ಮತ್ತು ಕೊಯ್ಲು ಮಾಡಿದ ಬೆಳೆ ಮುಚ್ಚಿಡಿ',
      detailEn: `Rain probability is ${Math.round(next24RainProb)}% in the next 24 hours. Pause irrigation, clear field drainage channels, and cover drying grain or produce with tarpaulin.`,
      detailKn: `ಮುಂದಿನ 24 ಗಂಟೆಗಳಲ್ಲಿ ${Math.round(next24RainProb)}% ಮಳೆ ಸಾಧ್ಯತೆ ಇದೆ. ನೀರಾವರಿ ಮುಂದೂಡಿ, ಬಸಿಗಾಲುವೆ ಸ್ವಚ್ಛಗೊಳಿಸಿ ಮತ್ತು ಒಣಗಲು ಹಾಕಿದ ಬೆಳೆಗೆ ಟಾರ್ಪಾಲಿನ್ ಹೊದಿಸಿ.`,
    });
  }

  if (report.temperature >= 36 || (report.daily[0]?.tempMax ?? 0) >= 37) {
    advisories.push({
      id: 'heat-alert',
      severity: 'warning',
      titleEn: 'Heat Stress Warning — Irrigate Early or Evening',
      titleKn: 'ಬಿಸಿಲಿನ ಎಚ್ಚರಿಕೆ — ಬೆಳಗ್ಗೆ ಅಥವಾ ಸಂಜೆ ನೀರು ಹಾಯಿಸಿ',
      detailEn: `High heat (${Math.round(Math.max(report.temperature, report.daily[0]?.tempMax ?? 0))}°C) increases evaporation. Irrigate before 8 AM or after 5 PM and use mulch where possible.`,
      detailKn: `ಹೆಚ್ಚಿನ ಬಿಸಿಲು (${Math.round(Math.max(report.temperature, report.daily[0]?.tempMax ?? 0))}°C) ಇರುವುದರಿಂದ ಬೆಳಗ್ಗೆ 8 ಗಂಟೆಯೊಳಗೆ ಅಥವಾ ಸಂಜೆ 5ರ ನಂತರ ನೀರು ಹಾಯಿಸಿ.`,
    });
  }

  if (advisories.length === 0) {
    advisories.push({
      id: 'favorable-window',
      severity: 'good',
      titleEn: 'Favorable Field Window Today',
      titleKn: 'ಇಂದು ಕೃಷಿ ಕೆಲಸಗಳಿಗೆ ಅನುಕೂಲಕರ ಹವಾಮಾನ',
      detailEn: `Mild winds (${Math.round(report.windSpeed)} km/h) and low rain risk (${Math.round(next24RainProb)}%). Good conditions for weeding, fertilizer application, or safe spraying.`,
      detailKn: `ಸಾಧಾರಣ ಗಾಳಿ (${Math.round(report.windSpeed)} ಕಿ.ಮೀ/ಗಂ) ಮತ್ತು ಕಡಿಮೆ ಮಳೆ ಸಾಧ್ಯತೆ (${Math.round(next24RainProb)}%). ಕಳೆ ತೆಗೆಯಲು, ಗೊಬ್ಬರ ಹಾಕಲು ಮತ್ತು ಸಿಂಪಡಣೆಗೆ ಸೂಕ್ತವಾಗಿದೆ.`,
    });
  }

  return advisories;
}

export function getWeatherConditionLabel(code: number): { en: string; kn: string; kind: 'sun' | 'cloud' | 'rain' | 'storm' } {
  if (code === 0 || code === 1) return { en: 'Clear Sky', kn: 'ಶುಭ್ರ ಆಕಾಶ', kind: 'sun' };
  if (code === 2 || code === 3) return { en: 'Partly Cloudy', kn: 'ಭಾಗಶಃ ಮೋಡ', kind: 'cloud' };
  if (code === 45 || code === 48) return { en: 'Misty / Foggy', kn: 'ಮಂಜು ಕವಿದ ವಾತಾವರಣ', kind: 'cloud' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { en: 'Rain Showers', kn: 'ಮಳೆ', kind: 'rain' };
  }
  if (code >= 95) return { en: 'Thunderstorm', kn: 'ಗುಡುಗು ಸಹಿತ ಮಳೆ', kind: 'storm' };
  return { en: 'Mild Weather', kn: 'ಸಾಧಾರಣ ಹವಾಮಾನ', kind: 'cloud' };
}

export function daysUntilDate(dateStr: string, now = new Date()): number {
  const target = new Date(`${dateStr}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Evaluates Market Price target alerts, Scheme 7-day / 1-day deadlines, and Weather hazards
 * to produce owner-isolated notifications for the offline Notification Center.
 */
export function evaluateAlerts(params: {
  ownerKey: string;
  settings: NotificationSettings;
  marketPrices: MarketPriceRecord[];
  priceAlerts: PriceAlertRule[];
  schemes: SchemeItem[];
  bookmarkedSchemeIds: string[];
  weather: WeatherReport | null;
  now?: Date;
}): AppNotification[] {
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();
  const dateTag = nowIso.slice(0, 10);
  const generated: AppNotification[] = [];

  if (params.settings.marketAlerts) {
    for (const rule of params.priceAlerts) {
      const match = params.marketPrices.find(
        (m) =>
          m.commodity.toLowerCase() === rule.commodity.toLowerCase() &&
          (!rule.marketName || m.marketName.toLowerCase() === rule.marketName.toLowerCase()),
      );
      if (match && match.modalPrice >= rule.targetPrice) {
        generated.push({
          id: `notif-market-${rule.id}-${dateTag}`,
          ownerKey: params.ownerKey,
          channel: 'market_alerts',
          titleEn: `${match.commodity} hit ₹${match.modalPrice}/Quintal`,
          titleKn: `${match.commodityKn || match.commodity} ದರ ₹${match.modalPrice}/ಕ್ವಿಂಟಾಲ್ ತಲುಪಿದೆ`,
          bodyEn: `${match.marketName} (${match.district}) reached your target of ₹${rule.targetPrice}/Quintal.`,
          bodyKn: `${match.marketName} (${match.district}) ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ನಿಮ್ಮ ಗುರಿ ₹${rule.targetPrice}/ಕ್ವಿಂಟಾಲ್ ದಾಟಿದೆ.`,
          createdAt: nowIso,
          read: false,
          dedupeKey: `market:${rule.id}:${match.modalPrice}:${dateTag}`,
        });
      }
    }
  }

  if (params.settings.schemeAlerts) {
    for (const scheme of params.schemes) {
      const isBookmarked = params.bookmarkedSchemeIds.includes(scheme.id);
      const daysLeft = daysUntilDate(scheme.deadlineDate, now);
      if (isBookmarked && daysLeft >= 0 && daysLeft <= 7) {
        const urgencyEn = daysLeft <= 1 ? 'Deadline tomorrow/today' : `${daysLeft} days left`;
        const urgencyKn = daysLeft <= 1 ? 'ಕೊನೆಯ ದಿನ ಹತ್ತಿರದಲ್ಲಿದೆ' : `${daysLeft} ದಿನಗಳು ಬಾಕಿ`;
        generated.push({
          id: `notif-scheme-deadline-${scheme.id}-${daysLeft <= 1 ? '1d' : '7d'}`,
          ownerKey: params.ownerKey,
          channel: 'scheme_alerts',
          titleEn: `${scheme.titleEn} — ${urgencyEn}`,
          titleKn: `${scheme.titleKn} — ${urgencyKn}`,
          bodyEn: `Bookmarked scheme closes on ${scheme.deadlineDate}. Keep required documents ready.`,
          bodyKn: `ನೀವು ಉಳಿಸಿದ ಯೋಜನೆಯ ಕೊನೆಯ ದಿನಾಂಕ ${scheme.deadlineDate}. ಅಗತ್ಯ ದಾಖಲೆಗಳನ್ನು ಸಿದ್ಧಪಡಿಸಿ.`,
          createdAt: nowIso,
          read: false,
          dedupeKey: `scheme:${scheme.id}:${daysLeft <= 1 ? '1d' : '7d'}`,
        });
      } else if (scheme.isNew) {
        generated.push({
          id: `notif-scheme-new-${scheme.id}`,
          ownerKey: params.ownerKey,
          channel: 'scheme_alerts',
          titleEn: `New Scheme: ${scheme.titleEn}`,
          titleKn: `ಹೊಸ ಯೋಜನೆ: ${scheme.titleKn}`,
          bodyEn: `${scheme.summaryEn} Deadline: ${scheme.deadlineDate}.`,
          bodyKn: `${scheme.summaryKn} ಕೊನೆಯ ದಿನಾಂಕ: ${scheme.deadlineDate}.`,
          createdAt: nowIso,
          read: false,
          dedupeKey: `scheme-new:${scheme.id}`,
        });
      }
    }
  }

  if (params.settings.weatherAlerts && params.weather) {
    const advisories = buildWeatherAdvisories(params.weather).filter((a) => a.severity !== 'good');
    for (const adv of advisories) {
      generated.push({
        id: `notif-weather-${adv.id}-${dateTag}`,
        ownerKey: params.ownerKey,
        channel: 'weather_alerts',
        titleEn: adv.titleEn,
        titleKn: adv.titleKn,
        bodyEn: adv.detailEn,
        bodyKn: adv.detailKn,
        createdAt: nowIso,
        read: false,
        dedupeKey: `weather:${adv.id}:${dateTag}`,
      });
    }
  }

  return generated;
}

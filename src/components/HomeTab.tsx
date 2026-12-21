import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  CloudRain,
  CloudSun,
  FileLock2,
  MapPin,
  Mic,
  Sun,
  TrendingUp,
  Wind,
} from 'lucide-react';
import type {
  FarmerAccount,
  Language,
  MarketPriceRecord,
  SchemeItem,
  TabId,
  WeatherReport,
} from '../types';
import { t } from '../i18n/translations';
import { buildWeatherAdvisories, daysUntilDate, getWeatherConditionLabel } from '../lib/advisories';
import { formatINR } from '../lib/calculators';

interface HomeTabProps {
  account: FarmerAccount;
  language: Language;
  weather: WeatherReport | null;
  marketPrices: MarketPriceRecord[];
  schemes: SchemeItem[];
  onNavigateTab: (tab: TabId) => void;
  onOpenVoice: () => void;
  onOpenLocation: () => void;
  onOpenToolSub: (tool: 'schemes' | 'calculators' | 'wallet') => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  account,
  language,
  weather,
  marketPrices,
  schemes,
  onNavigateTab,
  onOpenVoice,
  onOpenLocation,
  onOpenToolSub,
}) => {
  const hour = new Date().getHours();
  const greetingKey =
    hour < 12 ? 'greetingMorning' : hour < 17 ? 'greetingAfternoon' : 'greetingEvening';
  const displayName = account.authType === 'guest' ? t(language, 'guestName') : account.name;

  // Match top tracked crop in Market Prices
  const topMarket =
    marketPrices.find((m) =>
      account.primaryCrops.some((crop) => m.commodity.toLowerCase().includes(crop.toLowerCase())),
    ) || marketPrices[0];

  // Next upcoming Government Scheme deadline
  const upcomingScheme = [...schemes].sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate))[0];
  const schemeDays = upcomingScheme ? daysUntilDate(upcomingScheme.deadlineDate) : 0;

  // Severe weather advisory banner
  const advisories = weather ? buildWeatherAdvisories(weather) : [];
  const severeAdvisory = advisories.find((a) => a.severity === 'danger' || a.severity === 'warning');
  const weatherCond = weather ? getWeatherConditionLabel(weather.weatherCode) : null;

  return (
    <div className="space-y-6">
      {/* Greeting & Prominent Ask Bele Mitra Hero Anchor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-[#1B5E20] text-white rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-sm font-medium text-white/85">
                {t(language, greetingKey)}
              </p>
              <button
                type="button"
                onClick={onOpenLocation}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[200px]">
                  {account.location.town}, {account.location.district}
                </span>
              </button>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              {displayName}
            </h1>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-xl">
              {t(language, 'askBeleMitraSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenVoice}
              className="min-h-[52px] px-5 py-3 rounded-2xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-extrabold text-base inline-flex items-center gap-2.5 shadow-sm transition-colors"
            >
              <Mic className="w-5 h-5" />
              <span>{t(language, 'askBeleMitraTitle')}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('diary')}
              className="min-h-[52px] px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t(language, 'tabDiary')}</span>
            </button>
          </div>
        </div>

        {/* Summary Card 1: Current Weather Snapshot + Severe Advisory */}
        <div className="lg:col-span-5 bg-white border border-[#DDE5DE] rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#526058]">
                {t(language, 'weatherSnapshotTitle')} · {account.location.town}
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-extrabold font-mono-nums text-[#111827]">
                  {weather ? `${weather.temperature}°C` : '--°C'}
                </span>
                <span className="text-sm font-semibold text-[#374151]">
                  {weatherCond ? (language === 'kn' ? weatherCond.kn : weatherCond.en) : ''}
                </span>
              </div>
              {weather && (
                <div className="flex items-center gap-3 text-xs text-[#4B5563] mt-1.5 font-mono-nums">
                  <span>
                    {t(language, 'humidity')}: {weather.humidity}%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" />
                    {weather.windSpeed} km/h
                  </span>
                </div>
              )}
            </div>
            <div className="w-12 h-12 rounded-2xl bg-[#F2F7F2] text-[#1B5E20] flex items-center justify-center shrink-0">
              {weatherCond?.kind === 'rain' || weatherCond?.kind === 'storm' ? (
                <CloudRain className="w-6 h-6" />
              ) : weatherCond?.kind === 'sun' ? (
                <Sun className="w-6 h-6 text-[#D97706]" />
              ) : (
                <CloudSun className="w-6 h-6" />
              )}
            </div>
          </div>

          {severeAdvisory && (
            <div className="rounded-xl bg-[#FEF3C7] border border-[#FCD34D] p-3 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#92400E]">
                  {language === 'kn' ? severeAdvisory.titleKn : severeAdvisory.titleEn}
                </div>
                <p className="text-xs text-[#78350F] mt-0.5 line-clamp-2">
                  {language === 'kn' ? severeAdvisory.detailKn : severeAdvisory.detailEn}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('weather')}
            className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-[#F8FAF8] hover:bg-[#ECFDF3] border border-[#DDE5DE] text-[#1B5E20] font-bold text-sm flex items-center justify-between transition-colors"
          >
            <span>{t(language, 'viewFullForecast')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Summary Cards 2 & 3: Top Tracked Market Price + Upcoming Government Scheme */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Top Tracked Crop Market Price */}
        <article className="bg-white border border-[#DDE5DE] rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#526058]">
                {t(language, 'topMarketTitle')}
              </span>
              <TrendingUp className="w-5 h-5 text-[#1B5E20]" />
            </div>

            {topMarket ? (
              <>
                <div className="flex items-baseline justify-between gap-3 flex-wrap">
                  <h2 className="text-xl font-extrabold text-[#111827]">
                    {language === 'kn' && topMarket.commodityKn
                      ? `${topMarket.commodityKn} (${topMarket.commodity})`
                      : topMarket.commodity}
                  </h2>
                  <div className="text-2xl font-extrabold font-mono-nums text-[#1B5E20]">
                    {formatINR(topMarket.modalPrice)}
                    <span className="text-xs font-sans font-semibold text-[#526058] ml-1">
                      {t(language, 'perQuintal')}
                    </span>
                  </div>
                </div>

                <p className="text-sm font-medium text-[#374151]">
                  {topMarket.marketName} · {topMarket.district}, {topMarket.state}
                </p>

                <div className="text-xs text-[#526058] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono-nums">
                    {t(language, 'arrivalDate')}: {topMarket.arrivalDate}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t(language, 'sourceLabel')}: {topMarket.source}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {topMarket.isCachedFallback
                      ? t(language, 'cachedRateTag')
                      : `${t(language, 'lastSynced')}: ${new Date(topMarket.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#4B5563]">{t(language, 'noMarketsEmpty')}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('market')}
            className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-[#F8FAF8] hover:bg-[#ECFDF3] border border-[#DDE5DE] text-[#1B5E20] font-bold text-sm flex items-center justify-between transition-colors"
          >
            <span>{t(language, 'viewAllMarkets')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </article>

        {/* Next Upcoming Government Scheme Deadline */}
        <article className="bg-white border border-[#DDE5DE] rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#526058]">
                {t(language, 'upcomingSchemeTitle')}
              </span>
              <CalendarClock className="w-5 h-5 text-[#D97706]" />
            </div>

            {upcomingScheme && (
              <>
                <h2 className="text-xl font-extrabold text-[#111827]">
                  {language === 'kn' ? upcomingScheme.titleKn : upcomingScheme.titleEn}
                </h2>
                <p className="text-sm text-[#374151] line-clamp-2">
                  {language === 'kn' ? upcomingScheme.summaryKn : upcomingScheme.summaryEn}
                </p>
                <div className="text-xs font-semibold text-[#92400E] flex items-center gap-2">
                  <span className="font-mono-nums">
                    {t(language, 'deadlineLabel')}: {upcomingScheme.deadlineDate}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {schemeDays <= 1
                      ? language === 'kn'
                        ? 'ಕೊನೆಯ ದಿನ ಹತ್ತಿರದಲ್ಲಿದೆ'
                        : 'Closing soon'
                      : language === 'kn'
                        ? `${schemeDays} ದಿನಗಳು ಬಾಕಿ`
                        : `${schemeDays} days left`}
                  </span>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenToolSub('schemes')}
            className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-[#F8FAF8] hover:bg-[#ECFDF3] border border-[#DDE5DE] text-[#1B5E20] font-bold text-sm flex items-center justify-between transition-colors"
          >
            <span>{t(language, 'viewSchemes')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </article>
      </section>

      {/* Quick Farm Tools Row */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#111827]">{t(language, 'quickActionsTitle')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('diary')}
            className="min-h-[76px] p-4 rounded-2xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-center gap-3.5 transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF3] text-[#1B5E20] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold text-[#111827]">
                {t(language, 'tabDiary')}
              </div>
              <div className="text-xs text-[#526058] line-clamp-2 leading-snug mt-0.5">
                {t(language, 'diarySubtitle')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenToolSub('calculators')}
            className="min-h-[76px] p-4 rounded-2xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-center gap-3.5 transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold text-[#111827]">
                {t(language, 'toolCalculators')}
              </div>
              <div className="text-xs text-[#526058] line-clamp-2 leading-snug mt-0.5">
                {t(language, 'toolCalculatorsDesc')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenToolSub('wallet')}
            className="min-h-[76px] p-4 rounded-2xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-center gap-3.5 transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] text-[#1E293B] flex items-center justify-center shrink-0">
              <FileLock2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold text-[#111827]">
                {t(language, 'toolWallet')}
              </div>
              <div className="text-xs text-[#526058] line-clamp-2 leading-snug mt-0.5">
                {t(language, 'toolWalletDesc')}
              </div>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
};

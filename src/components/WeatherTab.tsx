import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudRain,
  CloudSun,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { FarmerLocation, Language, WeatherReport } from '../types';
import { t } from '../i18n/translations';
import { buildWeatherAdvisories, getWeatherConditionLabel } from '../lib/advisories';
import { detectCurrentGpsLocation } from '../lib/services';

interface WeatherTabProps {
  language: Language;
  location: FarmerLocation;
  weather: WeatherReport | null;
  loading: boolean;
  onRefresh: () => void;
  onUpdateLocation: (loc: FarmerLocation) => void;
  onOpenLocationSearch: () => void;
}

export const WeatherTab: React.FC<WeatherTabProps> = ({
  language,
  location,
  weather,
  loading,
  onRefresh,
  onUpdateLocation,
  onOpenLocationSearch,
}) => {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');

  const handleUseCurrentGps = async () => {
    setGpsLoading(true);
    setGpsMessage('');
    const res = await detectCurrentGpsLocation();
    setGpsLoading(false);
    if (res.ok) {
      onUpdateLocation(res.location);
    } else {
      setGpsMessage(t(language, 'gpsDeniedFallback'));
    }
  };

  const renderConditionIcon = (code: number, size = 'w-6 h-6') => {
    const info = getWeatherConditionLabel(code);
    if (info.kind === 'sun') return <Sun className={`${size} text-[#D97706]`} />;
    if (info.kind === 'rain' || info.kind === 'storm') return <CloudRain className={`${size} text-[#1D4ED8]`} />;
    if (code === 2) return <CloudSun className={`${size} text-[#1B5E20]`} />;
    return <Cloud className={`${size} text-[#4B5563]`} />;
  };

  const advisories = weather ? buildWeatherAdvisories(weather) : [];
  const currentCond = weather ? getWeatherConditionLabel(weather.weatherCode) : null;

  return (
    <div className="space-y-6">
      {/* Header & Location Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827]">{t(language, 'weatherTitle')}</h1>
          <p className="text-sm font-semibold text-[#1B5E20] mt-0.5 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              {location.town}, {location.district}, {location.state}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={gpsLoading}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LocateFixed className="w-4 h-4" />
            <span>{gpsLoading ? t(language, 'gpsDetecting') : t(language, 'useCurrentLocationBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLocationSearch}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F2F7F2] text-[#111827] font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <MapPin className="w-4 h-4 text-[#1B5E20]" />
            <span>{t(language, 'changeLocationBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label={t(language, 'refreshBtn')}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F2F7F2] text-[#1B5E20] inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {gpsMessage && (
        <div className="rounded-xl bg-[#FEF3C7] border border-[#FCD34D] px-4 py-3 text-sm font-medium text-[#92400E]">
          {gpsMessage}
        </div>
      )}

      {loading && !weather ? (
        <div className="h-56 rounded-3xl bg-white border border-[#DDE5DE] animate-pulse" />
      ) : weather ? (
        <>
          {/* Current Weather Hero + Advisories Split */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Current Conditions Card */}
            <div className="lg:col-span-6 bg-white border border-[#DDE5DE] rounded-3xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#526058]">
                    {weather.isCachedOffline
                      ? t(language, 'offlineWeatherNotice')
                      : `${t(language, 'lastUpdatedLabel')}: ${new Date(weather.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                  </p>
                  <div className="flex items-baseline gap-3 mt-2">
                    <span className="text-5xl font-extrabold font-mono-nums text-[#111827]">
                      {weather.temperature}°C
                    </span>
                    <span className="text-base font-bold text-[#1B5E20]">
                      {currentCond ? (language === 'kn' ? currentCond.kn : currentCond.en) : ''}
                    </span>
                  </div>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-[#F2F7F2] flex items-center justify-center shrink-0">
                  {renderConditionIcon(weather.weatherCode, 'w-9 h-9')}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#EEF3EF]">
                <div className="bg-[#F8FAF8] rounded-xl p-3">
                  <div className="text-xs text-[#526058] flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>{t(language, 'feelsLike')}</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono-nums text-[#111827] mt-0.5">
                    {weather.feelsLike}°C
                  </div>
                </div>

                <div className="bg-[#F8FAF8] rounded-xl p-3">
                  <div className="text-xs text-[#526058] flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" />
                    <span>{t(language, 'humidity')}</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono-nums text-[#111827] mt-0.5">
                    {weather.humidity}%
                  </div>
                </div>

                <div className="bg-[#F8FAF8] rounded-xl p-3">
                  <div className="text-xs text-[#526058] flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" />
                    <span>{t(language, 'wind')}</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono-nums text-[#111827] mt-0.5">
                    {weather.windSpeed} km/h
                  </div>
                </div>

                <div className="bg-[#F8FAF8] rounded-xl p-3">
                  <div className="text-xs text-[#526058] flex items-center gap-1">
                    <CloudRain className="w-3.5 h-3.5" />
                    <span>{t(language, 'rainfall')}</span>
                  </div>
                  <div className="text-lg font-extrabold font-mono-nums text-[#111827] mt-0.5">
                    {weather.rainfall} mm
                  </div>
                </div>
              </div>
            </div>

            {/* Practical Rule-Based Farm Advisories */}
            <div className="lg:col-span-6 bg-white border border-[#DDE5DE] rounded-3xl p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#111827]">
                {t(language, 'advisoriesTitle')}
              </h2>
              <div className="space-y-3">
                {advisories.map((adv) => (
                  <div
                    key={adv.id}
                    className={`rounded-2xl border p-4 flex items-start gap-3 ${
                      adv.severity === 'danger'
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        : adv.severity === 'warning'
                          ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]'
                          : 'bg-[#ECFDF3] border-[#BBF7D0] text-[#166534]'
                    }`}
                  >
                    {adv.severity === 'good' ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-base font-bold">
                        {language === 'kn' ? adv.titleKn : adv.titleEn}
                      </h3>
                      <p className="text-sm mt-1 leading-relaxed opacity-95">
                        {language === 'kn' ? adv.detailKn : adv.detailEn}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 24-Hour Hourly Forecast (Horizontal Scroll) */}
          <section className="bg-white border border-[#DDE5DE] rounded-3xl p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#111827]">
              {t(language, 'hourlyForecastTitle')}
            </h2>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {weather.hourly.map((h) => {
                const timeLabel = new Date(h.time).toLocaleTimeString([], {
                  hour: 'numeric',
                  hour12: true,
                });
                return (
                  <div
                    key={h.time}
                    className="min-w-[84px] rounded-2xl border border-[#E5ECE6] bg-[#F8FAF8] p-3 flex flex-col items-center gap-1.5 shrink-0"
                  >
                    <span className="text-xs font-semibold text-[#526058] whitespace-nowrap">
                      {timeLabel}
                    </span>
                    {renderConditionIcon(h.weatherCode, 'w-5 h-5')}
                    <span className="text-base font-extrabold font-mono-nums text-[#111827]">
                      {h.temperature}°
                    </span>
                    <span className="text-[11px] font-mono-nums text-[#1D4ED8] font-semibold">
                      {h.rainProbability}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 7-Day Daily Forecast */}
          <section className="bg-white border border-[#DDE5DE] rounded-3xl p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#111827]">
              {t(language, 'dailyForecastTitle')}
            </h2>
            <ul className="divide-y divide-[#EEF3EF]">
              {weather.daily.map((day, idx) => {
                const dateObj = new Date(`${day.date}T00:00:00`);
                const label =
                  idx === 0
                    ? language === 'kn'
                      ? 'ಇಂದು'
                      : 'Today'
                    : dateObj.toLocaleDateString(language === 'kn' ? 'kn-IN' : 'en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      });
                const cond = getWeatherConditionLabel(day.weatherCode);
                return (
                  <li
                    key={day.date}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {renderConditionIcon(day.weatherCode, 'w-5 h-5')}
                      <div className="min-w-0">
                        <div className="font-bold text-[#111827]">{label}</div>
                        <div className="text-xs text-[#526058]">
                          {language === 'kn' ? cond.kn : cond.en}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 font-mono-nums">
                      <span className="text-xs font-semibold text-[#1D4ED8]">
                        {day.rainProbability}% {language === 'kn' ? 'ಮಳೆ' : 'rain'}
                      </span>
                      <span className="font-bold text-[#111827]">
                        {day.tempMax}°{' '}
                        <span className="font-normal text-[#6B7280]">/ {day.tempMin}°</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
};

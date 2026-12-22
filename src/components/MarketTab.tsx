import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellPlus,
  BellRing,
  CheckCircle2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FarmerAccount,
  Language,
  MarketPriceRecord,
  PriceAlertRule,
} from '../types';
import { t } from '../i18n/translations';
import { formatINR } from '../lib/calculators';

interface MarketTabProps {
  account: FarmerAccount;
  language: Language;
  records: MarketPriceRecord[];
  isLive: boolean;
  debugError?: string;
  loading: boolean;
  lastSyncedAt: string;
  priceAlerts: PriceAlertRule[];
  onRefresh: () => void;
  onSavePriceAlert: (commodity: string, marketName: string, targetPrice: number) => void;
  onRemovePriceAlert: (alertId: string) => void;
}

export const MarketTab: React.FC<MarketTabProps> = ({
  account,
  language,
  records,
  isLive,
  debugError,
  loading,
  lastSyncedAt,
  priceAlerts,
  onRefresh,
  onSavePriceAlert,
  onRemovePriceAlert,
}) => {
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'district'>('all');
  const [cropFilter, setCropFilter] = useState<string>('ALL');
  const [alertTargetRecord, setAlertTargetRecord] = useState<MarketPriceRecord | null>(null);
  const [targetPriceInput, setTargetPriceInput] = useState('');
  const [alertError, setAlertError] = useState('');

  const availableCrops = useMemo(() => {
    const seen = new Map<string, string | undefined>();
    for (const r of records) {
      if (!seen.has(r.commodity)) {
        seen.set(r.commodity, r.commodityKn);
      }
    }
    return Array.from(seen.entries()).map(([commodity, commodityKn]) => ({
      commodity,
      commodityKn,
    }));
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (
        scopeFilter === 'district' &&
        rec.district.toLowerCase() !== account.location.district.toLowerCase() &&
        rec.state.toLowerCase() !== account.location.state.toLowerCase()
      ) {
        return false;
      }
      if (cropFilter !== 'ALL' && rec.commodity !== cropFilter) {
        return false;
      }
      if (!q) return true;
      return `${rec.commodity} ${rec.commodityKn || ''} ${rec.variety} ${rec.marketName} ${rec.district} ${rec.state}`
        .toLowerCase()
        .includes(q);
    });
  }, [records, scopeFilter, cropFilter, search, account.location]);

  const openAlertDialog = (rec: MarketPriceRecord) => {
    const existing = priceAlerts.find(
      (a) => a.commodity === rec.commodity && a.marketName === rec.marketName,
    );
    setAlertTargetRecord(rec);
    setTargetPriceInput(existing ? String(existing.targetPrice) : String(rec.modalPrice));
    setAlertError('');
  };

  const handleSaveAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTargetRecord) return;
    const price = Number(targetPriceInput);
    if (!Number.isFinite(price) || price <= 0) {
      setAlertError(
        language === 'kn' ? 'ಸರಿಯಾದ ಗುರಿ ಬೆಲೆ ನಮೂದಿಸಿ.' : 'Enter a valid target price greater than ₹0.',
      );
      return;
    }
    onSavePriceAlert(alertTargetRecord.commodity, alertTargetRecord.marketName, Math.round(price));
    setAlertTargetRecord(null);
  };

  return (
    <div className="space-y-5">
      {/* Header & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827]">{t(language, 'marketTitle')}</h1>
          <p className="text-sm text-[#4B5563]">
            {t(language, 'marketSubtitle')} · {account.location.district}, {account.location.state}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t(language, 'refreshBtn')}</span>
        </button>
      </div>

      {/* Honest Live / Cached Status Notice */}
      <div
        className={`rounded-2xl border px-4 py-3 flex items-start gap-3 text-sm ${
          isLive
            ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#166534]'
            : 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]'
        }`}
      >
        {isLive ? (
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <p className="font-semibold">
            {isLive ? t(language, 'liveActiveBanner') : t(language, 'liveNoticeBanner')}
          </p>
          <p className="text-xs mt-0.5 font-mono-nums opacity-90">
            {t(language, 'lastSynced')}: {new Date(lastSyncedAt).toLocaleString()}
          </p>
          {!isLive && debugError && (
            <p className="text-[11px] mt-1 font-mono text-[#B45309] break-all">Debug: {debugError}</p>
          )}
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(language, 'marketSearchPlaceholder')}
              aria-label={t(language, 'marketSearchPlaceholder')}
              className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-[#CBD5CD] bg-white text-base text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
            />
          </div>

          <div className="inline-flex p-1 bg-[#EBF1EC] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap transition-colors ${
                scopeFilter === 'all' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
              }`}
            >
              {t(language, 'allIndiaFilter')}
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('district')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap transition-colors ${
                scopeFilter === 'district' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
              }`}
            >
              {t(language, 'myDistrictFilter')} ({account.location.state})
            </button>
          </div>
        </div>

        {/* Crop Filter Segmented Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCropFilter('ALL')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
              cropFilter === 'ALL'
                ? 'bg-[#1B5E20] border-[#1B5E20] text-white'
                : 'bg-white border-[#DDE5DE] text-[#374151] hover:bg-[#F2F7F2]'
            }`}
          >
            {t(language, 'allCropsFilter')}
          </button>
          {availableCrops.map(({ commodity, commodityKn }) => (
            <button
              key={commodity}
              type="button"
              onClick={() => setCropFilter(commodity)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                cropFilter === commodity
                  ? 'bg-[#1B5E20] border-[#1B5E20] text-white'
                  : 'bg-white border-[#DDE5DE] text-[#374151] hover:bg-[#F2F7F2]'
              }`}
            >
              {language === 'kn' && commodityKn ? commodityKn : commodity}
            </button>
          ))}
        </div>
      </div>

      {/* Market Price Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-[#DDE5DE] animate-pulse p-5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-8 text-center text-base text-[#4B5563]">
          {t(language, 'noMarketsEmpty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rec) => {
            const activeAlert = priceAlerts.find(
              (a) => a.commodity === rec.commodity && a.marketName === rec.marketName,
            );
            return (
              <article
                key={rec.id}
                className="bg-white border border-[#DDE5DE] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-extrabold text-[#111827] truncate">
                        {language === 'kn' && rec.commodityKn
                          ? `${rec.commodityKn} · ${rec.commodity}`
                          : rec.commodity}
                      </h2>
                      <p className="text-sm font-medium text-[#374151] truncate">
                        {rec.marketName} · {rec.district}, {rec.state}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-[#526058]">
                        {t(language, 'modalPrice')}
                      </div>
                      <div className="text-xl font-extrabold font-mono-nums text-[#1B5E20]">
                        {formatINR(rec.modalPrice)}
                      </div>
                      <div className="text-[11px] text-[#526058]">{t(language, 'perQuintal')}</div>
                    </div>
                  </div>

                  {/* Min / Max / Modal Row */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EEF3EF] text-sm">
                    <div>
                      <div className="text-xs text-[#526058]">{t(language, 'minPrice')}</div>
                      <div className="font-mono-nums font-bold text-[#111827]">
                        {formatINR(rec.minPrice)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#526058]">{t(language, 'maxPrice')}</div>
                      <div className="font-mono-nums font-bold text-[#111827]">
                        {formatINR(rec.maxPrice)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#526058]">
                        {language === 'kn' ? 'ತಳಿ' : 'Variety'}
                      </div>
                      <div className="font-semibold text-[#111827] truncate">{rec.variety}</div>
                    </div>
                  </div>
                </div>

                {/* Clean unboxed metadata + Price Alert button */}
                <div className="pt-3 border-t border-[#EEF3EF] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#526058] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-mono-nums">
                      {t(language, 'arrivalDate')}: {rec.arrivalDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t(language, 'sourceLabel')}: {rec.source}
                    </span>
                    {rec.isCachedFallback && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#92400E]">
                          {t(language, 'cachedRateTag')}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openAlertDialog(rec)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      activeAlert
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                        : 'bg-[#F8FAF8] border-[#CBD5CD] text-[#1B5E20] hover:bg-[#ECFDF3]'
                    }`}
                  >
                    {activeAlert ? (
                      <>
                        <BellRing className="w-3.5 h-3.5" />
                        <span className="font-mono-nums">
                          {t(language, 'alertActiveBtn')} {formatINR(activeAlert.targetPrice)}
                        </span>
                      </>
                    ) : (
                      <>
                        <BellPlus className="w-3.5 h-3.5" />
                        <span>{t(language, 'setAlertBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Target Price Alert Modal */}
      {alertTargetRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(language, 'alertDialogTitle')}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4 border border-[#DDE5DE]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#111827]">{t(language, 'alertDialogTitle')}</h3>
              <button
                type="button"
                onClick={() => setAlertTargetRecord(null)}
                aria-label="Close price alert dialog"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#374151]">
              <span className="font-bold text-[#111827]">{alertTargetRecord.commodity}</span> ·{' '}
              {alertTargetRecord.marketName}
            </p>

            {alertError && (
              <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                {alertError}
              </p>
            )}

            <form onSubmit={handleSaveAlert} noValidate className="space-y-4">
              <div>
                <label htmlFor="target-price-input" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'alertDialogPrompt')}
                </label>
                <input
                  id="target-price-input"
                  type="number"
                  min={1}
                  step="any"
                  value={targetPriceInput}
                  onChange={(e) => setTargetPriceInput(e.target.value)}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#CBD5CD] text-lg font-mono-nums font-bold focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />
              </div>

              <div className="flex gap-2">
                {priceAlerts.find(
                  (a) =>
                    a.commodity === alertTargetRecord.commodity &&
                    a.marketName === alertTargetRecord.marketName,
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      const existing = priceAlerts.find(
                        (a) =>
                          a.commodity === alertTargetRecord.commodity &&
                          a.marketName === alertTargetRecord.marketName,
                      );
                      if (existing) onRemovePriceAlert(existing.id);
                      setAlertTargetRecord(null);
                    }}
                    className="min-h-[48px] px-4 rounded-xl border border-[#FECACA] text-[#991B1B] font-semibold text-sm inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t(language, 'removeAlertBtn')}</span>
                  </button>
                )}

                <button
                  type="submit"
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
                >
                  {t(language, 'saveAlertBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

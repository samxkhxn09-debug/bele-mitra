import React, { useEffect, useState } from 'react';
import { LocateFixed, MapPin, Search, X, Loader2, AlertCircle } from 'lucide-react';
import type { FarmerLocation, Language } from '../types';
import { t } from '../i18n/translations';
import { detectCurrentGpsLocation, searchAllIndiaLocations } from '../lib/services';
import { OFFLINE_INDIA_LOCATIONS } from '../data/seedData';

interface LocationModalProps {
  isOpen: boolean;
  language: Language;
  currentLocation: FarmerLocation;
  onSelect: (location: FarmerLocation) => void;
  onClose: () => void;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  isOpen,
  language,
  currentLocation,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FarmerLocation[]>(OFFLINE_INDIA_LOCATIONS.slice(0, 10));
  const [searching, setSearching] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [offlineNote, setOfflineNote] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setGpsError('');
    setQuery('');
    setResults(OFFLINE_INDIA_LOCATIONS.slice(0, 12));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSearching(true);
    const { results: found, fromOfflineFallback } = await searchAllIndiaLocations(query);
    setResults(found);
    setOfflineNote(fromOfflineFallback);
    setSearching(false);
  };

  const handleUseGps = async () => {
    setGpsError('');
    setDetectingGps(true);
    const res = await detectCurrentGpsLocation();
    setDetectingGps(false);
    if (res.ok) {
      onSelect(res.location);
      onClose();
    } else {
      setGpsError(t(language, 'gpsDeniedFallback'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'locationModalTitle')}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#DDE5DE] max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECE6]">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="w-5 h-5 text-[#1B5E20] shrink-0" />
            <h2 className="text-lg font-bold text-[#111827] truncate">
              {t(language, 'locationModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location selector"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#374151] hover:bg-[#F1F5F1] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="bg-[#F2F7F2] border border-[#D4E4D6] rounded-xl p-4 space-y-3">
            <p className="text-sm text-[#1F2937] leading-relaxed">
              {t(language, 'locationRationale')}
            </p>
            <button
              type="button"
              onClick={handleUseGps}
              disabled={detectingGps}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-60 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors"
            >
              {detectingGps ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{t(language, 'gpsDetecting')}</span>
                </>
              ) : (
                <>
                  <LocateFixed className="w-5 h-5" />
                  <span>{t(language, 'useCurrentLocationBtn')}</span>
                </>
              )}
            </button>
            {gpsError && (
              <div className="flex items-start gap-2 text-sm text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] rounded-lg px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(language, 'searchLocationPlaceholder')}
                aria-label={t(language, 'searchLocationPlaceholder')}
                className="w-full min-h-[48px] pl-11 pr-3 py-2.5 rounded-xl border border-[#CBD5CD] bg-white text-base text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
            >
              {searching ? '...' : t(language, 'searchLocationBtn')}
            </button>
          </form>

          {offlineNote && (
            <p className="text-xs text-[#92400E]">
              {language === 'kn'
                ? 'ಆಫ್‌ಲೈನ್ ಭಾರತದ ಪ್ರದೇಶಗಳ ಪಟ್ಟಿಯಿಂದ ಹುಡುಕಲಾಗಿದೆ.'
                : 'Searching offline All-India farming locations list.'}
            </p>
          )}

          <div>
            <p className="text-xs font-semibold text-[#526058] mb-2">
              {t(language, 'popularLocationsTitle')}
            </p>
            {results.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-[#E5ECE6] bg-[#F8FAF8] text-sm text-[#4B5563]">
                {t(language, 'noLocationsFound')}
              </div>
            ) : (
              <ul className="divide-y divide-[#E5ECE6] border border-[#DDE5DE] rounded-xl overflow-hidden bg-white">
                {results.map((loc) => {
                  const isSelected =
                    loc.town === currentLocation.town && loc.district === currentLocation.district;
                  return (
                    <li key={`${loc.town}-${loc.district}-${loc.latitude}`}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({ ...loc, updatedAt: new Date().toISOString() });
                          onClose();
                        }}
                        className={`w-full min-h-[56px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-[#ECFDF3]' : 'hover:bg-[#F8FAF8]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-base font-semibold text-[#111827] truncate">
                            {loc.town}
                          </div>
                          <div className="text-sm text-[#4B5563] truncate">
                            {loc.district} · {loc.state}
                          </div>
                        </div>
                        <span className="text-xs font-mono-nums text-[#526058] shrink-0">
                          {loc.latitude.toFixed(2)}°N, {loc.longitude.toFixed(2)}°E
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

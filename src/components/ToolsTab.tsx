import React from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Calculator,
  CheckSquare,
  ExternalLink,
  FileLock2,
  Landmark,
  Mic,
} from 'lucide-react';
import type { FarmerAccount, Language, SchemeItem } from '../types';
import { t } from '../i18n/translations';
import { daysUntilDate } from '../lib/advisories';
import { CalculatorsView } from './CalculatorsView';
import { DocumentWallet } from './DocumentWallet';

export type ToolsSubView = 'hub' | 'schemes' | 'calculators' | 'wallet';

interface ToolsTabProps {
  account: FarmerAccount;
  language: Language;
  subView: ToolsSubView;
  schemes: SchemeItem[];
  bookmarkedSchemeIds: string[];
  onChangeSubView: (next: ToolsSubView) => void;
  onToggleBookmark: (schemeId: string) => void;
  onOpenVoice: () => void;
}

export const ToolsTab: React.FC<ToolsTabProps> = ({
  account,
  language,
  subView,
  schemes,
  bookmarkedSchemeIds,
  onChangeSubView,
  onToggleBookmark,
  onOpenVoice,
}) => {
  if (subView === 'hub') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827]">{t(language, 'toolsTitle')}</h1>
          <p className="text-sm text-[#4B5563] mt-0.5">{t(language, 'toolsSubtitle')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onChangeSubView('schemes')}
            className="min-h-[120px] p-5 rounded-3xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-start gap-4 transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#ECFDF3] text-[#1B5E20] flex items-center justify-center shrink-0">
              <Landmark className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#111827]">{t(language, 'toolSchemes')}</h2>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t(language, 'toolSchemesDesc')}</p>
              <p className="text-xs font-semibold text-[#1B5E20] pt-1">
                {schemes.length} {language === 'kn' ? 'ಯೋಜನೆಗಳು ಲಭ್ಯ' : 'active schemes'} ·{' '}
                {bookmarkedSchemeIds.length} {language === 'kn' ? 'ಉಳಿಸಲಾಗಿದೆ' : 'bookmarked'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenVoice}
            className="min-h-[120px] p-5 rounded-3xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-start gap-4 transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <Mic className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#111827]">{t(language, 'toolVoice')}</h2>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t(language, 'toolVoiceDesc')}</p>
              <p className="text-xs font-semibold text-[#92400E] pt-1">
                {language === 'kn' ? 'ಕನ್ನಡ · English ಧ್ವನಿ ಬೆಂಬಲ' : 'Kannada · English voice & text'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubView('calculators')}
            className="min-h-[120px] p-5 rounded-3xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-start gap-4 transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#ECFDF3] text-[#1B5E20] flex items-center justify-center shrink-0">
              <Calculator className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#111827]">{t(language, 'toolCalculators')}</h2>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t(language, 'toolCalculatorsDesc')}</p>
              <p className="text-xs font-semibold text-[#1B5E20] pt-1">
                {language === 'kn' ? '100% ಆಫ್‌ಲೈನ್ ಲೆಕ್ಕಾಚಾರ' : '100% offline deterministic math'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubView('wallet')}
            className="min-h-[120px] p-5 rounded-3xl bg-white border border-[#DDE5DE] hover:border-[#1B5E20] text-left flex items-start gap-4 transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] text-[#1E293B] flex items-center justify-center shrink-0">
              <FileLock2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#111827]">{t(language, 'toolWallet')}</h2>
              <p className="text-sm text-[#4B5563] leading-relaxed">{t(language, 'toolWalletDesc')}</p>
              <p className="text-xs font-semibold text-[#1E293B] pt-1">
                {language === 'kn' ? 'ಪ್ರತ್ಯೇಕ 4 ಅಂಕಿಯ ಪಿನ್ ರಕ್ಷಣೆ' : 'Separate 4-digit Wallet PIN lock'}
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => onChangeSubView('hub')}
        className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-[#1B5E20] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t(language, 'toolsTitle')}</span>
      </button>

      {subView === 'calculators' && <CalculatorsView language={language} />}

      {subView === 'wallet' && <DocumentWallet account={account} language={language} />}

      {subView === 'schemes' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-[#111827]">{t(language, 'schemesTitle')}</h2>
          </div>

          <div className="space-y-4">
            {schemes.map((scheme) => {
              const isBookmarked = bookmarkedSchemeIds.includes(scheme.id);
              const daysLeft = daysUntilDate(scheme.deadlineDate);
              return (
                <article
                  key={scheme.id}
                  className="bg-white border border-[#DDE5DE] rounded-3xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-lg font-extrabold text-[#111827]">
                        {language === 'kn' ? scheme.titleKn : scheme.titleEn}
                      </h3>
                      <p className="text-xs font-medium text-[#526058]">
                        {language === 'kn' ? scheme.departmentKn : scheme.departmentEn}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-nums font-bold text-[#92400E]">
                          {t(language, 'deadlineLabel')}: {scheme.deadlineDate} (
                          {daysLeft >= 0 ? `${daysLeft}d` : 'Closed'})
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(scheme.id)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap self-start transition-colors ${
                        isBookmarked
                          ? 'bg-[#1B5E20] border-[#1B5E20] text-white'
                          : 'bg-[#F8FAF8] border-[#CBD5CD] text-[#1B5E20] hover:bg-[#ECFDF3]'
                      }`}
                    >
                      {isBookmarked ? (
                        <>
                          <BookmarkCheck className="w-4 h-4" />
                          <span>{t(language, 'bookmarkedBtn')}</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="w-4 h-4" />
                          <span>{t(language, 'bookmarkBtn')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-sm text-[#1F2937] leading-relaxed">
                    {language === 'kn' ? scheme.summaryKn : scheme.summaryEn}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#EEF3EF]">
                    <div>
                      <h4 className="text-xs font-bold text-[#526058] mb-2">
                        {t(language, 'eligibilityHeading')}
                      </h4>
                      <ul className="space-y-1.5 text-sm text-[#374151] list-disc pl-5">
                        {(language === 'kn' ? scheme.eligibilityKn : scheme.eligibilityEn).map(
                          (bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ),
                        )}
                      </ul>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-[#526058] mb-2">
                        {t(language, 'documentsHeading')}
                      </h4>
                      <ul className="space-y-1.5 text-sm text-[#374151]">
                        {(language === 'kn' ? scheme.documentsKn : scheme.documentsEn).map(
                          (doc, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckSquare className="w-4 h-4 text-[#1B5E20] shrink-0 mt-0.5" />
                              <span>{doc}</span>
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2">
                    <a
                      href={scheme.officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] inline-flex items-center gap-1.5 text-sm font-bold text-[#1B5E20] hover:underline"
                    >
                      <span>{t(language, 'officialPortalBtn')}</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

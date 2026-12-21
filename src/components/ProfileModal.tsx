import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  LogOut,
  MapPin,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type {
  FarmerAccount,
  Language,
  SecurityQuestionKey,
} from '../types';
import { getSecurityQuestionText, t } from '../i18n/translations';
import { PRIMARY_CROP_OPTIONS } from '../data/seedData';
import {
  formatIndianPhoneDisplay,
  isValidFourDigitPin,
  isValidIndianPhone,
  sanitizeIndianPhone,
} from '../lib/authLogic';
import { hashPin, hashSecurityAnswer } from '../lib/crypto';
import { getAccount } from '../lib/storage';

interface ProfileModalProps {
  isOpen: boolean;
  account: FarmerAccount;
  language: Language;
  onUpdateAccount: (updated: FarmerAccount) => void;
  onUpgradeGuest: (newPhoneAccount: FarmerAccount) => void;
  onOpenLocation: () => void;
  onLogout: () => void;
  onClose: () => void;
}

const SECURITY_QUESTIONS: SecurityQuestionKey[] = ['village', 'mainCrop', 'fatherName'];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  account,
  language,
  onUpdateAccount,
  onUpgradeGuest,
  onOpenLocation,
  onLogout,
  onClose,
}) => {
  const [name, setName] = useState(account.name);
  const [prefLang, setPrefLang] = useState<Language>(account.language);
  const [crops, setCrops] = useState<string[]>(account.primaryCrops);
  const [notifSettings, setNotifSettings] = useState(account.notificationSettings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Guest upgrade fields
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upPhone, setUpPhone] = useState('');
  const [upPin, setUpPin] = useState('');
  const [upConfirmPin, setUpConfirmPin] = useState('');
  const [upSecQ, setUpSecQ] = useState<SecurityQuestionKey>('village');
  const [upSecAns, setUpSecAns] = useState('');
  const [upError, setUpError] = useState('');

  if (!isOpen) return null;

  const toggleCrop = (cropId: string) => {
    setCrops((prev) =>
      prev.includes(cropId) ? prev.filter((c) => c !== cropId) : [...prev, cropId],
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: FarmerAccount = {
      ...account,
      name: name.trim() || account.name,
      language: prefLang,
      primaryCrops: crops.length > 0 ? crops : account.primaryCrops,
      notificationSettings: notifSettings,
    };
    onUpdateAccount(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleRequestNotifPermission = async () => {
    if (typeof Notification === 'undefined') {
      setNotifSettings((prev) => ({ ...prev, permissionGranted: true }));
      return;
    }
    try {
      const result = await Notification.requestPermission();
      const granted = result === 'granted';
      const next = { ...notifSettings, permissionGranted: granted };
      setNotifSettings(next);
      onUpdateAccount({ ...account, notificationSettings: next });
    } catch {
      // ignore
    }
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpError('');
    const cleanPhone = sanitizeIndianPhone(upPhone);
    if (!isValidIndianPhone(cleanPhone)) {
      setUpError(t(language, 'phoneInvalidError'));
      return;
    }
    if (getAccount(cleanPhone)) {
      setUpError(
        language === 'kn'
          ? 'ಈ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ ಈಗಾಗಲೇ ಖಾತೆ ಇದೆ.'
          : 'An account already exists for this phone number.',
      );
      return;
    }
    if (!isValidFourDigitPin(upPin) || upPin !== upConfirmPin) {
      setUpError(t(language, 'pinMismatchError'));
      return;
    }
    if (upSecAns.trim().length < 2) {
      setUpError(t(language, 'answerRequiredError'));
      return;
    }

    const pinHashed = await hashPin(upPin);
    const ansHashed = await hashSecurityAnswer(upSecAns);
    const upgraded: FarmerAccount = {
      ...account,
      ownerKey: cleanPhone,
      authType: 'phone',
      phoneNumber: cleanPhone,
      pinHash: pinHashed.hash,
      pinSalt: pinHashed.salt,
      securityQuestionKey: upSecQ,
      securityAnswerHash: ansHashed.hash,
      securityAnswerSalt: ansHashed.salt,
      name: name.trim() === 'Guest Farmer' ? 'Farmer' : name.trim() || 'Farmer',
      language: prefLang,
      primaryCrops: crops.length > 0 ? crops : ['Paddy'],
      notificationSettings: notifSettings,
    };
    onUpgradeGuest(upgraded);
    setShowUpgrade(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'profileTitle')}
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE5DE] max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECE6]">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#1B5E20]" />
            <h2 className="text-lg font-extrabold text-[#111827]">{t(language, 'profileTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          {/* Account Identifier Banner */}
          <div className="rounded-2xl bg-[#F2F7F2] border border-[#D4E4D6] p-4 space-y-1">
            <div className="text-base font-extrabold text-[#111827]">{account.name}</div>
            <div className="text-xs font-mono-nums text-[#4B5563]">
              {account.authType === 'phone' && account.phoneNumber
                ? formatIndianPhoneDisplay(account.phoneNumber)
                : account.authType === 'gmail' && account.email
                  ? account.email
                  : 'Guest Offline Session'}
            </div>
            <p className="text-xs text-[#526058] pt-1">
              {t(language, 'firebaseFallbackBanner')}
            </p>
          </div>

          {savedNotice && (
            <div className="rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] px-4 py-2.5 text-sm font-semibold text-[#166534] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{language === 'kn' ? 'ಪ್ರೊಫೈಲ್ ಉಳಿಸಲಾಗಿದೆ.' : 'Profile saved.'}</span>
            </div>
          )}

          {/* Profile Form */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="prof-name" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {t(language, 'farmerNameLabel')}
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base"
                />
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {t(language, 'preferredLangLabel')}
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#EBF1EC] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPrefLang('kn')}
                    className={`min-h-[38px] rounded-lg text-sm font-bold ${
                      prefLang === 'kn' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    ಕನ್ನಡ
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefLang('en')}
                    className={`min-h-[38px] rounded-lg text-sm font-bold ${
                      prefLang === 'en' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#1F2937] mb-1">
                {t(language, 'farmLocationLabel')}
              </span>
              <button
                type="button"
                onClick={onOpenLocation}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] bg-[#F8FAF8] hover:bg-[#ECFDF3] flex items-center justify-between text-sm font-semibold text-[#111827]"
              >
                <span className="flex items-center gap-2 truncate">
                  <MapPin className="w-4 h-4 text-[#1B5E20] shrink-0" />
                  <span className="truncate">
                    {account.location.town}, {account.location.district} ({account.location.state})
                  </span>
                </span>
                <span className="text-xs font-bold text-[#1B5E20] shrink-0">
                  {t(language, 'changeLocationBtn')}
                </span>
              </button>
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#1F2937] mb-2">
                {t(language, 'primaryCropsLabel')}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PRIMARY_CROP_OPTIONS.map((crop) => {
                  const active = crops.includes(crop.id);
                  return (
                    <button
                      key={crop.id}
                      type="button"
                      onClick={() => toggleCrop(crop.id)}
                      className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-bold ${
                        active
                          ? 'bg-[#1B5E20] border-[#1B5E20] text-white'
                          : 'bg-white border-[#DDE5DE] text-[#1F2937]'
                      }`}
                    >
                      {language === 'kn' ? crop.kn : crop.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Notification Channel Toggles */}
            <div className="pt-3 border-t border-[#EEF3EF] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#111827] flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[#1B5E20]" />
                  <span>{t(language, 'notificationPrefsTitle')}</span>
                </h3>
                <button
                  type="button"
                  onClick={handleRequestNotifPermission}
                  className="text-xs font-bold text-[#1B5E20] hover:underline"
                >
                  {notifSettings.permissionGranted
                    ? t(language, 'notifPermGranted')
                    : t(language, 'enableNotifPermBtn')}
                </button>
              </div>

              {(
                [
                  {
                    key: 'marketAlerts' as const,
                    title: t(language, 'channelMarket'),
                    desc: t(language, 'channelMarketDesc'),
                  },
                  {
                    key: 'schemeAlerts' as const,
                    title: t(language, 'channelScheme'),
                    desc: t(language, 'channelSchemeDesc'),
                  },
                  {
                    key: 'weatherAlerts' as const,
                    title: t(language, 'channelWeather'),
                    desc: t(language, 'channelWeatherDesc'),
                  },
                ] as const
              ).map((ch) => (
                <label
                  key={ch.key}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl border border-[#E5ECE6] bg-[#F8FAF8] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#111827]">{ch.title}</div>
                    <div className="text-xs text-[#526058]">{ch.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifSettings[ch.key]}
                    onChange={(e) =>
                      setNotifSettings((prev) => ({ ...prev, [ch.key]: e.target.checked }))
                    }
                    className="w-5 h-5 mt-0.5 accent-[#1B5E20] shrink-0"
                  />
                </label>
              ))}
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
            >
              {t(language, 'editProfileBtn')}
            </button>
          </form>

          {/* Guest Upgrade to Phone + PIN Account */}
          {account.authType === 'guest' && (
            <div className="pt-4 border-t border-[#E5ECE6] space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#1B5E20] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-extrabold text-[#111827]">
                    {t(language, 'upgradeGuestTitle')}
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5">{t(language, 'upgradeGuestDesc')}</p>
                </div>
              </div>

              {!showUpgrade ? (
                <button
                  type="button"
                  onClick={() => setShowUpgrade(true)}
                  className="w-full min-h-[46px] rounded-xl border-2 border-[#1B5E20] text-[#1B5E20] font-bold text-sm hover:bg-[#ECFDF3]"
                >
                  {t(language, 'upgradeGuestBtn')}
                </button>
              ) : (
                <form onSubmit={handleUpgradeSubmit} className="space-y-3 bg-[#F8FAF8] p-4 rounded-2xl border border-[#DDE5DE]">
                  {upError && (
                    <div className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{upError}</span>
                    </div>
                  )}

                  <div className="flex items-stretch rounded-xl border border-[#CBD5CD] bg-white overflow-hidden">
                    <span className="px-3 bg-[#F2F7F2] border-r border-[#DDE5DE] flex items-center font-mono-nums font-bold text-sm text-[#1B5E20]">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={upPhone}
                      onChange={(e) => setUpPhone(sanitizeIndianPhone(e.target.value))}
                      placeholder={t(language, 'phonePlaceholder')}
                      className="flex-1 min-h-[44px] px-3 font-mono-nums text-sm focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={upPin}
                      onChange={(e) => setUpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={t(language, 'pinLabel')}
                      className="min-h-[44px] px-3 rounded-xl border border-[#CBD5CD] bg-white font-mono-nums text-sm"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={upConfirmPin}
                      onChange={(e) => setUpConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={t(language, 'confirmPinLabel')}
                      className="min-h-[44px] px-3 rounded-xl border border-[#CBD5CD] bg-white font-mono-nums text-sm"
                    />
                  </div>

                  <select
                    value={upSecQ}
                    onChange={(e) => setUpSecQ(e.target.value as SecurityQuestionKey)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5CD] bg-white text-sm"
                  >
                    {SECURITY_QUESTIONS.map((qk) => (
                      <option key={qk} value={qk}>
                        {getSecurityQuestionText(language, qk)}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={upSecAns}
                    onChange={(e) => setUpSecAns(e.target.value)}
                    placeholder={t(language, 'securityAnswerPlaceholder')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5CD] bg-white text-sm"
                  />

                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#1B5E20] text-white font-bold text-sm"
                  >
                    {t(language, 'upgradeGuestBtn')}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Logout Section */}
          <div className="pt-4 border-t border-[#E5ECE6] space-y-2">
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[48px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>{t(language, 'logoutBtn')}</span>
            </button>
            <p className="text-xs text-[#6B7280] text-center">{t(language, 'logoutNote')}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

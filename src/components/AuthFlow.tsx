import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Languages,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  UserCheck,
} from 'lucide-react';
import type { FarmerAccount, FarmerLocation, Language, SecurityQuestionKey } from '../types';
import { getSecurityQuestionText, t } from '../i18n/translations';
import {
  formatIndianPhoneDisplay,
  getRemainingLockSeconds,
  isLockedOut,
  isValidEmailAddress,
  isValidFourDigitPin,
  isValidIndianPhone,
  recordFailedAttempt,
  resetLockout,
  sanitizeIndianPhone,
} from '../lib/authLogic';
import { hashPin, hashSecurityAnswer, verifyPin, verifySecurityAnswer } from '../lib/crypto';
import {
  getAccount,
  getLockoutState,
  getOrCreateGuestAccount,
  getPendingGmailEmail,
  saveAccount,
  saveLockoutState,
  setPendingGmailEmail,
} from '../lib/storage';
import { DEFAULT_LOCATION, PRIMARY_CROP_OPTIONS } from '../data/seedData';
import { LocationModal } from './LocationModal';

type AuthView =
  | 'phone_entry'
  | 'existing_pin'
  | 'register_pin'
  | 'register_security'
  | 'register_profile'
  | 'forgot_phone'
  | 'forgot_question'
  | 'forgot_new_pin'
  | 'gmail_flow';

interface AuthFlowProps {
  language: Language;
  isOnline: boolean;
  onToggleLanguage: () => void;
  onAuthenticated: (account: FarmerAccount) => void;
}

const SECURITY_QUESTIONS: SecurityQuestionKey[] = ['village', 'mainCrop', 'fatherName'];

export const AuthFlow: React.FC<AuthFlowProps> = ({
  language,
  isOnline,
  onToggleLanguage,
  onAuthenticated,
}) => {
  const [view, setView] = useState<AuthView>('phone_entry');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [securityQuestion, setSecurityQuestion] = useState<SecurityQuestionKey>('village');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [farmerName, setFarmerName] = useState('');
  const [prefLang, setPrefLang] = useState<Language>(language);
  const [location, setLocation] = useState<FarmerLocation>(DEFAULT_LOCATION);
  const [selectedCrops, setSelectedCrops] = useState<string[]>(['Paddy', 'Ragi']);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  // Forgot PIN target
  const [forgotTarget, setForgotTarget] = useState<FarmerAccount | null>(null);

  // Gmail passwordless state
  const [gmail, setGmail] = useState(() => getPendingGmailEmail());
  const [gmailSent, setGmailSent] = useState(() => Boolean(getPendingGmailEmail()));
  const [gmailResendSec, setGmailResendSec] = useState(0);

  // Error & Lockout timer
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  const activeLockScope =
    view === 'existing_pin'
      ? `login:${phone}`
      : view === 'forgot_question' && forgotTarget
        ? `forgot:${forgotTarget.ownerKey}`
        : null;

  useEffect(() => {
    setPrefLang(language);
  }, [language]);

  useEffect(() => {
    if (!activeLockScope) {
      setLockSeconds(0);
      return;
    }
    const tick = () => {
      const state = getLockoutState(activeLockScope);
      setLockSeconds(getRemainingLockSeconds(state));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeLockScope]);

  useEffect(() => {
    if (gmailResendSec <= 0) return;
    const timer = window.setInterval(() => {
      setGmailResendSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gmailResendSec]);

  const handlePhoneContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const clean = sanitizeIndianPhone(phone);
    if (!isValidIndianPhone(clean)) {
      setError(t(language, 'phoneInvalidError'));
      return;
    }
    setPhone(clean);
    const existing = getAccount(clean);
    setPin('');
    setConfirmPin('');
    if (existing) {
      setView('existing_pin');
    } else {
      setView('register_pin');
    }
  };

  const handleExistingPinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const scope = `login:${phone}`;
    const lockState = getLockoutState(scope);
    if (isLockedOut(lockState)) {
      setLockSeconds(getRemainingLockSeconds(lockState));
      return;
    }
    if (!isValidFourDigitPin(pin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    const account = getAccount(phone);
    if (!account || !account.pinHash || !account.pinSalt) {
      setError(t(language, 'accountNotFoundError'));
      return;
    }
    const valid = await verifyPin(pin, account.pinSalt, account.pinHash);
    if (!valid) {
      const nextLock = recordFailedAttempt(lockState);
      saveLockoutState(scope, nextLock);
      const rem = getRemainingLockSeconds(nextLock);
      setLockSeconds(rem);
      setPin('');
      setError(t(language, 'wrongPinError'));
      return;
    }
    saveLockoutState(scope, resetLockout());
    onAuthenticated(account);
  };

  const handleRegisterPinNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidFourDigitPin(pin) || !isValidFourDigitPin(confirmPin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    if (pin !== confirmPin) {
      setError(t(language, 'pinMismatchError'));
      return;
    }
    setView('register_security');
  };

  const handleRegisterSecurityNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (securityAnswer.trim().length < 2) {
      setError(t(language, 'answerRequiredError'));
      return;
    }
    setView('register_profile');
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!farmerName.trim()) {
      setError(t(language, 'nameRequiredError'));
      return;
    }
    if (selectedCrops.length === 0) {
      setError(t(language, 'cropsRequiredError'));
      return;
    }

    const pinHashed = await hashPin(pin);
    const ansHashed = await hashSecurityAnswer(securityAnswer);
    const newAccount: FarmerAccount = {
      ownerKey: phone,
      authType: 'phone',
      phoneNumber: phone,
      pinHash: pinHashed.hash,
      pinSalt: pinHashed.salt,
      securityQuestionKey: securityQuestion,
      securityAnswerHash: ansHashed.hash,
      securityAnswerSalt: ansHashed.salt,
      name: farmerName.trim(),
      language: prefLang,
      location,
      primaryCrops: selectedCrops,
      notificationSettings: {
        marketAlerts: true,
        schemeAlerts: true,
        weatherAlerts: true,
        permissionGranted: false,
      },
      createdAt: new Date().toISOString(),
    };
    saveAccount(newAccount);
    onAuthenticated(newAccount);
  };

  const handleForgotFindAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = sanitizeIndianPhone(phone);
    if (!isValidIndianPhone(clean)) {
      setError(t(language, 'phoneInvalidError'));
      return;
    }
    const existing = getAccount(clean);
    if (!existing || !existing.securityQuestionKey || !existing.securityAnswerHash) {
      setError(t(language, 'accountNotFoundError'));
      return;
    }
    setPhone(clean);
    setForgotTarget(existing);
    setSecurityAnswer('');
    setView('forgot_question');
  };

  const handleForgotVerifyAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!forgotTarget || !forgotTarget.securityAnswerSalt || !forgotTarget.securityAnswerHash) return;
    const scope = `forgot:${forgotTarget.ownerKey}`;
    const lockState = getLockoutState(scope);
    if (isLockedOut(lockState)) {
      setLockSeconds(getRemainingLockSeconds(lockState));
      return;
    }
    const ok = await verifySecurityAnswer(
      securityAnswer,
      forgotTarget.securityAnswerSalt,
      forgotTarget.securityAnswerHash,
    );
    if (!ok) {
      const nextLock = recordFailedAttempt(lockState);
      saveLockoutState(scope, nextLock);
      setLockSeconds(getRemainingLockSeconds(nextLock));
      setError(t(language, 'wrongAnswerError'));
      return;
    }
    saveLockoutState(scope, resetLockout());
    setPin('');
    setConfirmPin('');
    setView('forgot_new_pin');
  };

  const handleForgotSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!forgotTarget) return;
    if (!isValidFourDigitPin(pin) || !isValidFourDigitPin(confirmPin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    if (pin !== confirmPin) {
      setError(t(language, 'pinMismatchError'));
      return;
    }
    const hashed = await hashPin(pin);
    const updated: FarmerAccount = {
      ...forgotTarget,
      pinHash: hashed.hash,
      pinSalt: hashed.salt,
    };
    saveAccount(updated);
    saveLockoutState(`login:${updated.ownerKey}`, resetLockout());
    setInfoMsg(t(language, 'pinResetSuccess'));
    onAuthenticated(updated);
  };

  const handleContinueGuest = () => {
    const guest = getOrCreateGuestAccount();
    onAuthenticated(guest);
  };

  const handleSendGmailLink = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError(t(language, 'gmailOfflineError'));
      return;
    }
    if (!isValidEmailAddress(gmail)) {
      setError(t(language, 'gmailInvalidError'));
      return;
    }
    setPendingGmailEmail(gmail.trim().toLowerCase());
    setGmailSent(true);
    setGmailResendSec(60);
  };

  const handleCompleteGmailLogin = (emailToUse: string) => {
    const cleanEmail = emailToUse.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      setError(t(language, 'gmailInvalidError'));
      return;
    }
    const ownerKey = `gmail:${cleanEmail}`;
    let existing = getAccount(ownerKey);
    if (!existing) {
      existing = {
        ownerKey,
        authType: 'gmail',
        email: cleanEmail,
        name: cleanEmail.split('@')[0].replace(/[._]/g, ' '),
        language,
        location: DEFAULT_LOCATION,
        primaryCrops: ['Paddy', 'Ragi'],
        notificationSettings: {
          marketAlerts: true,
          schemeAlerts: true,
          weatherAlerts: true,
          permissionGranted: false,
        },
        createdAt: new Date().toISOString(),
      };
      saveAccount(existing);
    }
    setPendingGmailEmail('');
    onAuthenticated(existing);
  };

  const toggleCrop = (cropId: string) => {
    setSelectedCrops((prev) =>
      prev.includes(cropId) ? prev.filter((c) => c !== cropId) : [...prev, cropId],
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAF8] flex flex-col">
      {/* Compact top bar with brand + bilingual switcher */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#1B5E20] text-white flex items-center justify-center shrink-0">
            <Sprout className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-extrabold tracking-tight text-[#111827] leading-tight">
              {t(language, 'appName')}
            </div>
            <div className="text-xs font-medium text-[#526058]">
              {t(language, 'appSubtitle')}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleLanguage}
          aria-label="Switch Language"
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F2F7F2] text-[#1B5E20] font-bold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Languages className="w-4 h-4" />
          <span>{t(language, 'toggleLangLabel')}</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pb-10 pt-2 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left editorial welcome panel on desktop */}
        <section className="lg:col-span-5 lg:pt-8 space-y-5">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] leading-[1.15] [text-wrap:balance]">
              {t(language, 'authWelcome')}
            </h1>
            <p className="text-base text-[#374151] leading-relaxed">
              {t(language, 'authSubtitle')}
            </p>
          </div>

          <div className="hidden lg:grid grid-cols-1 gap-3 pt-2">
            <div className="bg-white border border-[#DDE5DE] rounded-2xl p-4 flex items-start gap-3.5">
              <ShieldCheck className="w-5 h-5 text-[#1B5E20] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[#111827]">
                  {language === 'kn' ? 'ಪ್ರತ್ಯೇಕ ರೈತ ಖಾತೆ ಭದ್ರತೆ' : 'Per-Farmer Account Isolation'}
                </div>
                <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                  {language === 'kn'
                    ? 'ಪ್ರತಿ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ ಪ್ರತ್ಯೇಕ SHA-256 ಪಿನ್ ಮತ್ತು ಪ್ರತ್ಯೇಕ ಡೈರಿ, ವಾಲೆಟ್ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು.'
                    : 'Every phone number gets its own salted SHA-256 PIN and isolated Farm Diary, bookmarks, alerts & Encrypted Document Wallet.'}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#DDE5DE] rounded-2xl p-4 flex items-start gap-3.5">
              <MapPin className="w-5 h-5 text-[#1B5E20] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-[#111827]">
                  {language === 'kn' ? 'ಅಖಿಲ ಭಾರತ ಹವಾಮಾನ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು' : 'All-India Weather & Market Prices'}
                </div>
                <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                  {language === 'kn'
                    ? 'ನಿಮ್ಮ ಗ್ರಾಮದ GPS ಅಥವಾ ಹುಡುಕಾಟದ ಮೂಲಕ 7 ದಿನಗಳ ಹವಾಮಾನ, ಕೃಷಿ ಸಲಹೆ ಮತ್ತು APMC ದರಗಳು.'
                    : 'Village-level GPS or All-India search links local 7-day forecasts, spraying advisories, and nearby APMC Market Prices.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right authentication card */}
        <section className="lg:col-span-7 bg-white border border-[#DDE5DE] rounded-3xl p-5 sm:p-7 shadow-xs space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] px-4 py-3 text-sm font-medium text-[#166534]">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {lockSeconds > 0 && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] px-4 py-3 text-sm font-bold text-[#92400E]"
            >
              <Lock className="w-5 h-5 shrink-0" />
              <span className="tabular-nums">
                {t(language, 'lockoutErrorPrefix')} {lockSeconds}
                {t(language, 'secondsUnit')}
              </span>
            </div>
          )}

          {/* VIEW 1: PRIMARY PHONE ENTRY */}
          {view === 'phone_entry' && (
            <div className="space-y-6">
              <form onSubmit={handlePhoneContinue} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-[#111827]">
                    {t(language, 'phoneLoginHeading')}
                  </h2>
                </div>

                <div>
                  <label
                    htmlFor="login-phone-input"
                    className="block text-sm font-semibold text-[#1F2937] mb-1.5"
                  >
                    {t(language, 'phoneLabel')}
                  </label>
                  <div className="flex items-stretch rounded-xl border border-[#CBD5CD] bg-white focus-within:ring-2 focus-within:ring-[#1B5E20] overflow-hidden">
                    <span className="px-4 bg-[#F2F7F2] border-r border-[#DDE5DE] flex items-center font-mono-nums font-bold text-base text-[#1B5E20] select-none">
                      +91
                    </span>
                    <input
                      id="login-phone-input"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(sanitizeIndianPhone(e.target.value))}
                      placeholder={t(language, 'phonePlaceholder')}
                      className="flex-1 min-h-[52px] px-4 text-lg font-mono-nums font-semibold text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <Phone className="w-5 h-5" />
                  <span>{t(language, 'continueBtn')}</span>
                </button>
              </form>

              {/* Secondary Option: Continue as Guest (Offline Mode) */}
              <div className="pt-4 border-t border-[#E5ECE6] space-y-2.5">
                <button
                  type="button"
                  onClick={handleContinueGuest}
                  className="w-full min-h-[50px] px-5 py-3 rounded-xl border-2 border-[#1B5E20] bg-[#F2F7F2] hover:bg-[#E4F0E5] text-[#1B5E20] font-bold text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <UserCheck className="w-5 h-5" />
                  <span>{t(language, 'continueGuestBtn')}</span>
                </button>
                <p className="text-xs text-[#526058] text-center">
                  {t(language, 'guestHint')}
                </p>
              </div>

              {/* Tertiary Option (Bottom, smaller text): Login with Gmail */}
              <div className="pt-3 border-t border-[#F1F5F1] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('gmail_flow');
                  }}
                  className="min-h-[44px] px-3 py-2 text-sm font-medium text-[#4B5563] hover:text-[#1B5E20] underline underline-offset-4 inline-flex items-center gap-1.5"
                >
                  <Mail className="w-4 h-4" />
                  <span>{t(language, 'gmailToggleLink')}</span>
                </button>
              </div>
            </div>
          )}

          {/* VIEW 2: EXISTING ACCOUNT PIN ENTRY */}
          {view === 'existing_pin' && (
            <form onSubmit={handleExistingPinLogin} className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-[#111827]">
                    {t(language, 'enterPinTitle')}
                  </h2>
                  <p className="text-sm text-[#4B5563] mt-0.5 font-mono-nums">
                    {t(language, 'enterPinSubtitle')} {formatIndianPhoneDisplay(phone)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setPin('');
                    setView('phone_entry');
                  }}
                  className="min-h-[44px] px-3 text-sm font-semibold text-[#1B5E20] hover:underline whitespace-nowrap"
                >
                  {t(language, 'changePhoneBtn')}
                </button>
              </div>

              <div>
                <label
                  htmlFor="existing-pin-input"
                  className="block text-sm font-semibold text-[#1F2937] mb-1.5"
                >
                  {t(language, 'pinLabel')}
                </label>
                <input
                  id="existing-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  disabled={lockSeconds > 0}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-[56px] px-4 text-center tracking-[0.65em] text-2xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD] bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20] disabled:bg-[#F3F4F6]"
                />
              </div>

              {/* Forgot PIN link directly below PIN field */}
              <div className="flex justify-end -mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSecurityAnswer('');
                    const acc = getAccount(phone);
                    if (acc && acc.securityQuestionKey) {
                      setForgotTarget(acc);
                      setView('forgot_question');
                    } else {
                      setView('forgot_phone');
                    }
                  }}
                  className="min-h-[44px] px-2 text-sm font-bold text-[#1B5E20] hover:underline inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{t(language, 'forgotPinLink')}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={lockSeconds > 0}
                className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-50 text-white font-bold text-base transition-colors"
              >
                {t(language, 'loginBtn')}
              </button>
            </form>
          )}

          {/* VIEW 3A: NEW ACCOUNT STEP 1 (SET + CONFIRM 4-DIGIT PIN) */}
          {view === 'register_pin' && (
            <form onSubmit={handleRegisterPinNext} className="space-y-5">
              <div>
                <p className="text-xs font-bold text-[#1B5E20]">{t(language, 'stepPinTitle')}</p>
                <h2 className="text-xl font-bold text-[#111827] mt-1">
                  {t(language, 'createAccountTitle')}
                </h2>
                <p className="text-sm text-[#4B5563] mt-0.5">
                  {formatIndianPhoneDisplay(phone)} · {t(language, 'createAccountSubtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="new-pin" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'pinLabel')}
                  </label>
                  <input
                    id="new-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[52px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD] focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-new-pin" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'confirmPinLabel')}
                  </label>
                  <input
                    id="confirm-new-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[52px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD] focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('phone_entry');
                  }}
                  className="min-h-[50px] px-5 rounded-xl border border-[#CBD5CD] text-[#374151] font-semibold text-base"
                >
                  {t(language, 'backBtn')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base transition-colors"
                >
                  {t(language, 'nextBtn')}
                </button>
              </div>
            </form>
          )}

          {/* VIEW 3B: NEW ACCOUNT STEP 2 (SECURITY QUESTION) */}
          {view === 'register_security' && (
            <form onSubmit={handleRegisterSecurityNext} className="space-y-5">
              <div>
                <p className="text-xs font-bold text-[#1B5E20]">{t(language, 'stepSecurityTitle')}</p>
                <h2 className="text-xl font-bold text-[#111827] mt-1">
                  {t(language, 'securityQuestionLabel')}
                </h2>
                <p className="text-sm text-[#4B5563] mt-0.5">{t(language, 'securityHint')}</p>
              </div>

              <div className="space-y-2.5">
                {SECURITY_QUESTIONS.map((qKey) => (
                  <button
                    key={qKey}
                    type="button"
                    onClick={() => setSecurityQuestion(qKey)}
                    className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-base font-semibold transition-colors ${
                      securityQuestion === qKey
                        ? 'border-[#1B5E20] bg-[#ECFDF3] text-[#1B5E20]'
                        : 'border-[#DDE5DE] bg-white text-[#1F2937] hover:bg-[#F8FAF8]'
                    }`}
                  >
                    {getSecurityQuestionText(language, qKey)}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="sec-answer" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'securityAnswerLabel')}
                </label>
                <input
                  id="sec-answer"
                  type="text"
                  value={securityAnswer}
                  onChange={(e) => setSecurityAnswer(e.target.value)}
                  placeholder={t(language, 'securityAnswerPlaceholder')}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#CBD5CD] text-base focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('register_pin');
                  }}
                  className="min-h-[50px] px-5 rounded-xl border border-[#CBD5CD] text-[#374151] font-semibold text-base"
                >
                  {t(language, 'backBtn')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base transition-colors"
                >
                  {t(language, 'nextBtn')}
                </button>
              </div>
            </form>
          )}

          {/* VIEW 3C: NEW ACCOUNT STEP 3 (PROFILE, LOCATION, CROPS) */}
          {view === 'register_profile' && (
            <form onSubmit={handleCompleteRegistration} className="space-y-5">
              <div>
                <p className="text-xs font-bold text-[#1B5E20]">{t(language, 'stepProfileTitle')}</p>
                <h2 className="text-xl font-bold text-[#111827] mt-1">
                  {t(language, 'farmerNameLabel')} & {t(language, 'farmLocationLabel')}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="farmer-name" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'farmerNameLabel')}
                  </label>
                  <input
                    id="farmer-name"
                    type="text"
                    value={farmerName}
                    onChange={(e) => setFarmerName(e.target.value)}
                    placeholder={t(language, 'farmerNamePlaceholder')}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] text-base focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                  />
                </div>

                <div>
                  <span className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'preferredLangLabel')}
                  </span>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1F5F1] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPrefLang('kn')}
                      className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                        prefLang === 'kn' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
                      }`}
                    >
                      ಕನ್ನಡ
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrefLang('en')}
                      className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                        prefLang === 'en' ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'farmLocationLabel')}
                </span>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="w-full min-h-[50px] px-4 py-2.5 rounded-xl border border-[#CBD5CD] bg-[#F8FAF8] hover:bg-[#F2F7F2] flex items-center justify-between gap-2 text-left"
                >
                  <span className="flex items-center gap-2 text-base font-semibold text-[#111827] truncate">
                    <MapPin className="w-5 h-5 text-[#1B5E20] shrink-0" />
                    <span className="truncate">
                      {location.town}, {location.district} ({location.state})
                    </span>
                  </span>
                  <span className="text-xs font-bold text-[#1B5E20] whitespace-nowrap shrink-0">
                    {t(language, 'selectLocationBtn')}
                  </span>
                </button>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#1F2937] mb-2">
                  {t(language, 'primaryCropsLabel')}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PRIMARY_CROP_OPTIONS.map((crop) => {
                    const active = selectedCrops.includes(crop.id);
                    return (
                      <button
                        key={crop.id}
                        type="button"
                        onClick={() => toggleCrop(crop.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-[#1B5E20] border-[#1B5E20] text-white'
                            : 'bg-white border-[#DDE5DE] text-[#1F2937] hover:bg-[#F8FAF8]'
                        }`}
                      >
                        {language === 'kn' ? crop.kn : crop.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('register_security');
                  }}
                  className="min-h-[50px] px-5 rounded-xl border border-[#CBD5CD] text-[#374151] font-semibold text-base"
                >
                  {t(language, 'backBtn')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base transition-colors"
                >
                  {t(language, 'finishSetupBtn')}
                </button>
              </div>
            </form>
          )}

          {/* VIEW 4A: FORGOT PIN — PHONE LOOKUP */}
          {view === 'forgot_phone' && (
            <form onSubmit={handleForgotFindAccount} className="space-y-5">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setView('phone_entry');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B5E20]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t(language, 'backBtn')}</span>
              </button>

              <div>
                <h2 className="text-xl font-bold text-[#111827]">{t(language, 'forgotPinTitle')}</h2>
                <p className="text-sm text-[#4B5563] mt-1">{t(language, 'forgotPinSubtitle')}</p>
              </div>

              <div>
                <label htmlFor="forgot-phone-input" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'phoneLabel')}
                </label>
                <div className="flex items-stretch rounded-xl border border-[#CBD5CD] bg-white overflow-hidden">
                  <span className="px-4 bg-[#F2F7F2] border-r border-[#DDE5DE] flex items-center font-mono-nums font-bold text-[#1B5E20]">
                    +91
                  </span>
                  <input
                    id="forgot-phone-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(sanitizeIndianPhone(e.target.value))}
                    className="flex-1 min-h-[50px] px-4 text-lg font-mono-nums font-semibold focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
              >
                {t(language, 'verifyPhoneBtn')}
              </button>
            </form>
          )}

          {/* VIEW 4B: FORGOT PIN — VERIFY SECURITY QUESTION */}
          {view === 'forgot_question' && forgotTarget && forgotTarget.securityQuestionKey && (
            <form onSubmit={handleForgotVerifyAnswer} className="space-y-5">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setView('existing_pin');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B5E20]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t(language, 'backBtn')}</span>
              </button>

              <div>
                <h2 className="text-xl font-bold text-[#111827]">{t(language, 'forgotPinTitle')}</h2>
                <p className="text-sm text-[#4B5563] mt-1 font-mono-nums">
                  {formatIndianPhoneDisplay(forgotTarget.phoneNumber || '')}
                </p>
              </div>

              <div className="bg-[#F2F7F2] border border-[#D4E4D6] rounded-xl p-4">
                <p className="text-base font-bold text-[#111827]">
                  {getSecurityQuestionText(language, forgotTarget.securityQuestionKey)}
                </p>
              </div>

              <div>
                <label htmlFor="forgot-answer-input" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'securityAnswerLabel')}
                </label>
                <input
                  id="forgot-answer-input"
                  type="text"
                  disabled={lockSeconds > 0}
                  value={securityAnswer}
                  onChange={(e) => setSecurityAnswer(e.target.value)}
                  placeholder={t(language, 'securityAnswerPlaceholder')}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#CBD5CD] text-base focus:outline-none focus:ring-2 focus:ring-[#1B5E20] disabled:bg-[#F3F4F6]"
                />
              </div>

              <button
                type="submit"
                disabled={lockSeconds > 0}
                className="w-full min-h-[50px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-50 text-white font-bold text-base"
              >
                {t(language, 'verifyAnswerBtn')}
              </button>
            </form>
          )}

          {/* VIEW 4C: FORGOT PIN — SET NEW 4-DIGIT PIN */}
          {view === 'forgot_new_pin' && (
            <form onSubmit={handleForgotSaveNewPin} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#111827]">{t(language, 'setNewPinTitle')}</h2>
                <p className="text-sm text-[#4B5563] mt-0.5 font-mono-nums">
                  {formatIndianPhoneDisplay(phone)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reset-pin-1" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'pinLabel')}
                  </label>
                  <input
                    id="reset-pin-1"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[52px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD]"
                  />
                </div>
                <div>
                  <label htmlFor="reset-pin-2" className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                    {t(language, 'confirmPinLabel')}
                  </label>
                  <input
                    id="reset-pin-2"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[52px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[52px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
              >
                {t(language, 'saveNewPinBtn')}
              </button>
            </form>
          )}

          {/* VIEW 5: OPTIONAL GMAIL PASSWORDLESS SIGN-IN */}
          {view === 'gmail_flow' && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setView('phone_entry');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B5E20]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t(language, 'backBtn')}</span>
              </button>

              <div>
                <h2 className="text-xl font-bold text-[#111827]">{t(language, 'gmailTitle')}</h2>
                <p className="text-sm text-[#4B5563] mt-1">{t(language, 'gmailSubtitle')}</p>
              </div>

              <form onSubmit={handleSendGmailLink} className="space-y-4">
                <input
                  type="email"
                  value={gmail}
                  onChange={(e) => setGmail(e.target.value)}
                  placeholder={t(language, 'gmailPlaceholder')}
                  aria-label="Gmail address"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#CBD5CD] text-base focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />

                <button
                  type="submit"
                  disabled={gmailResendSec > 0}
                  className="w-full min-h-[50px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-50 text-white font-bold text-base"
                >
                  {gmailResendSec > 0
                    ? `${t(language, 'resendInPrefix')} ${gmailResendSec}${t(language, 'secondsUnit')}`
                    : gmailSent
                      ? t(language, 'resendLinkBtn')
                      : t(language, 'sendLinkBtn')}
                </button>
              </form>

              {gmailSent && (
                <div className="bg-[#ECFDF3] border border-[#BBF7D0] rounded-xl p-4 space-y-3">
                  <p className="text-sm font-medium text-[#166534]">
                    {t(language, 'gmailSentBanner')}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCompleteGmailLogin(gmail || getPendingGmailEmail())}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#1B5E20] text-[#1B5E20] font-bold text-sm hover:bg-[#F2F7F2]"
                  >
                    {t(language, 'gmailCompleteDemoBtn')} ({gmail || getPendingGmailEmail()})
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-[#E5ECE6]">
                <button
                  type="button"
                  onClick={() => handleCompleteGmailLogin(gmail || 'farmer.backup@gmail.com')}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F8FAF8] text-sm font-semibold text-[#1F2937]"
                >
                  {t(language, 'googleOneTapBtn')}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <LocationModal
        isOpen={locationModalOpen}
        language={language}
        currentLocation={location}
        onSelect={setLocation}
        onClose={() => setLocationModalOpen(false)}
      />
    </div>
  );
};

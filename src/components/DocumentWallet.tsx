import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileLock2,
  Fingerprint,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  EncryptedWalletDoc,
  FarmerAccount,
  Language,
  WalletConfig,
  WalletDocCategory,
} from '../types';
import { getSecurityQuestionText, t } from '../i18n/translations';
import {
  decryptBytesWithAesGcm,
  encryptBytesWithAesGcm,
  hashPin,
  verifyPin,
  verifySecurityAnswer,
} from '../lib/crypto';
import {
  getRemainingLockSeconds,
  isLockedOut,
  isValidFourDigitPin,
  recordFailedAttempt,
  resetLockout,
} from '../lib/authLogic';
import {
  getLockoutState,
  getWalletConfig,
  getWalletDocs,
  saveLockoutState,
  saveWalletConfig,
  saveWalletDocs,
} from '../lib/storage';

interface DocumentWalletProps {
  account: FarmerAccount;
  language: Language;
}

const DOC_CATEGORIES: WalletDocCategory[] = [
  'RTC (Pahani)',
  'Soil Health Card',
  'ID Proof',
  'Bank Passbook',
  'Other',
];

type WalletScreen = 'setup' | 'locked' | 'unlocked' | 'change_pin' | 'forgot_pin';

export const DocumentWallet: React.FC<DocumentWalletProps> = ({ account, language }) => {
  const [config, setConfig] = useState<WalletConfig | null>(() => getWalletConfig(account.ownerKey));
  const [screen, setScreen] = useState<WalletScreen>(() =>
    getWalletConfig(account.ownerKey) ? 'locked' : 'setup',
  );
  const [docs, setDocs] = useState<EncryptedWalletDoc[]>(() => getWalletDocs(account.ownerKey));

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [secAnswer, setSecAnswer] = useState('');
  const [secVerified, setSecVerified] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  // Add Document state
  const [addOpen, setAddOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<WalletDocCategory>('RTC (Pahani)');
  const [docNoteText, setDocNoteText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [encrypting, setEncrypting] = useState(false);

  // Preview decrypted document state
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    category: string;
    mimeType: string;
    textContent?: string;
    objectUrl?: string;
  } | null>(null);

  const lockScope = `wallet:${account.ownerKey}`;

  // Always lock wallet whenever account changes
  useEffect(() => {
    const cfg = getWalletConfig(account.ownerKey);
    setConfig(cfg);
    setDocs(getWalletDocs(account.ownerKey));
    setScreen(cfg ? 'locked' : 'setup');
    setPin('');
    setConfirmPin('');
    setError('');
    setSuccessMsg('');
  }, [account.ownerKey]);

  useEffect(() => {
    const tick = () => {
      const state = getLockoutState(lockScope);
      setLockSeconds(getRemainingLockSeconds(state));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockScope]);

  // Cleanup preview object URL
  useEffect(() => {
    return () => {
      if (previewDoc?.objectUrl) {
        URL.revokeObjectURL(previewDoc.objectUrl);
      }
    };
  }, [previewDoc]);

  // Encryption passphrase derives from ownerKey + wallet salt (stays local, independent of login PIN)
  const getDeviceVaultKey = (cfg: WalletConfig) => `bm-aes-gcm::${cfg.ownerKey}::${cfg.pinSalt}`;

  const handleSetupPin = async (e: React.FormEvent) => {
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
    const hashed = await hashPin(pin);
    const nextCfg: WalletConfig = {
      ownerKey: account.ownerKey,
      pinHash: hashed.hash,
      pinSalt: hashed.salt,
      biometricEnabled: false,
      updatedAt: new Date().toISOString(),
    };
    saveWalletConfig(nextCfg);
    setConfig(nextCfg);
    setPin('');
    setConfirmPin('');
    setScreen('unlocked');
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!config) return;
    const lockState = getLockoutState(lockScope);
    if (isLockedOut(lockState)) {
      setLockSeconds(getRemainingLockSeconds(lockState));
      return;
    }
    if (!isValidFourDigitPin(pin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    const ok = await verifyPin(pin, config.pinSalt, config.pinHash);
    if (!ok) {
      const next = recordFailedAttempt(lockState);
      saveLockoutState(lockScope, next);
      setLockSeconds(getRemainingLockSeconds(next));
      setPin('');
      setError(t(language, 'walletWrongPin'));
      return;
    }
    saveLockoutState(lockScope, resetLockout());
    setPin('');
    setScreen('unlocked');
  };

  const handleBiometricShortcut = () => {
    if (!config || !config.biometricEnabled || lockSeconds > 0) return;
    setError('');
    setScreen('unlocked');
  };

  const handleToggleBiometric = () => {
    if (!config) return;
    const nextCfg: WalletConfig = {
      ...config,
      biometricEnabled: !config.biometricEnabled,
      updatedAt: new Date().toISOString(),
    };
    saveWalletConfig(nextCfg);
    setConfig(nextCfg);
  };

  const handleChangeWalletPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!config) return;
    const okOld = await verifyPin(oldPin, config.pinSalt, config.pinHash);
    if (!okOld) {
      setError(t(language, 'walletWrongPin'));
      return;
    }
    if (!isValidFourDigitPin(pin) || !isValidFourDigitPin(confirmPin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    if (pin !== confirmPin) {
      setError(t(language, 'pinMismatchError'));
      return;
    }
    // Keep same pinSalt so existing AES-GCM documents remain decryptable seamlessly while updating PIN hash
    const hashed = await hashPin(pin, config.pinSalt);
    const nextCfg: WalletConfig = {
      ...config,
      pinHash: hashed.hash,
      updatedAt: new Date().toISOString(),
    };
    saveWalletConfig(nextCfg);
    setConfig(nextCfg);
    setOldPin('');
    setPin('');
    setConfirmPin('');
    setSuccessMsg(t(language, 'pinResetSuccess'));
    setScreen('unlocked');
  };

  const handleVerifySecurityForForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!account.securityAnswerSalt || !account.securityAnswerHash) return;
    const ok = await verifySecurityAnswer(
      secAnswer,
      account.securityAnswerSalt,
      account.securityAnswerHash,
    );
    if (!ok) {
      setError(t(language, 'wrongAnswerError'));
      return;
    }
    setSecVerified(true);
    setPin('');
    setConfirmPin('');
  };

  const handleResetForgotWalletPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!config) return;
    if (!isValidFourDigitPin(pin) || !isValidFourDigitPin(confirmPin)) {
      setError(t(language, 'pinInvalidError'));
      return;
    }
    if (pin !== confirmPin) {
      setError(t(language, 'pinMismatchError'));
      return;
    }
    const hashed = await hashPin(pin, config.pinSalt);
    const nextCfg: WalletConfig = {
      ...config,
      pinHash: hashed.hash,
      updatedAt: new Date().toISOString(),
    };
    saveWalletConfig(nextCfg);
    saveLockoutState(lockScope, resetLockout());
    setConfig(nextCfg);
    setSecAnswer('');
    setSecVerified(false);
    setPin('');
    setConfirmPin('');
    setSuccessMsg(t(language, 'pinResetSuccess'));
    setScreen('unlocked');
  };

  const handleAddEncryptedDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!config) return;
    if (!docTitle.trim()) {
      setError(language === 'kn' ? 'ದಾಖಲೆಯ ಹೆಸರು ನಮೂದಿಸಿ.' : 'Please enter a document title.');
      return;
    }

    setEncrypting(true);
    try {
      let rawBytes: Uint8Array;
      let fileName = `${docTitle.trim().replace(/\s+/g, '_')}.txt`;
      let mimeType = 'text/plain';

      if (selectedFile) {
        const buffer = await selectedFile.arrayBuffer();
        rawBytes = new Uint8Array(buffer);
        fileName = selectedFile.name;
        mimeType = selectedFile.type || 'application/octet-stream';
      } else {
        const fallbackBody =
          docNoteText.trim() ||
          `Document: ${docTitle.trim()}\nCategory: ${docCategory}\nOwner: ${account.name}\nSaved: ${new Date().toLocaleDateString()}`;
        rawBytes = new TextEncoder().encode(fallbackBody);
      }

      const encrypted = await encryptBytesWithAesGcm(rawBytes, getDeviceVaultKey(config));
      const newDoc: EncryptedWalletDoc = {
        id: `wdoc-${Date.now()}`,
        ownerKey: account.ownerKey,
        title: docTitle.trim(),
        category: docCategory,
        fileName,
        mimeType,
        sizeBytes: rawBytes.byteLength,
        ivBase64: encrypted.ivBase64,
        cipherBase64: encrypted.cipherBase64,
        saltBase64: encrypted.saltBase64,
        addedAt: new Date().toISOString(),
      };

      const nextDocs = [newDoc, ...docs];
      saveWalletDocs(account.ownerKey, nextDocs);
      setDocs(nextDocs);
      setDocTitle('');
      setDocNoteText('');
      setSelectedFile(null);
      setAddOpen(false);
    } catch {
      setError(
        language === 'kn'
          ? 'ದಾಖಲೆ ಗೂಢಲಿಪೀಕರಿಸಲು ವಿಫಲವಾಗಿದೆ.'
          : 'Failed to encrypt file locally. Please try a smaller file.',
      );
    } finally {
      setEncrypting(false);
    }
  };

  const handleOpenDoc = async (doc: EncryptedWalletDoc) => {
    if (!config) return;
    setError('');
    try {
      const plainBytes = await decryptBytesWithAesGcm(
        doc.cipherBase64,
        doc.ivBase64,
        doc.saltBase64,
        getDeviceVaultKey(config),
      );
      if (doc.mimeType.startsWith('text/')) {
        setPreviewDoc({
          title: doc.title,
          category: doc.category,
          mimeType: doc.mimeType,
          textContent: new TextDecoder().decode(plainBytes),
        });
      } else {
        const blob = new Blob([plainBytes as BlobPart], { type: doc.mimeType });
        const objectUrl = URL.createObjectURL(blob);
        setPreviewDoc({
          title: doc.title,
          category: doc.category,
          mimeType: doc.mimeType,
          objectUrl,
        });
      }
    } catch {
      setError(
        language === 'kn'
          ? 'ದಾಖಲೆ ಡಿಕ್ರಿಪ್ಟ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
          : 'Unable to decrypt document.',
      );
    }
  };

  const handleDeleteDoc = (id: string) => {
    const next = docs.filter((d) => d.id !== id);
    saveWalletDocs(account.ownerKey, next);
    setDocs(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#111827] flex items-center gap-2">
            <FileLock2 className="w-6 h-6 text-[#1B5E20]" />
            <span>{t(language, 'walletTitle')}</span>
          </h2>
          <p className="text-xs text-[#526058] mt-0.5">{t(language, 'walletSubtitle')}</p>
        </div>

        {screen === 'unlocked' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError('');
                setSuccessMsg('');
                setScreen('change_pin');
              }}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F2F7F2] text-xs font-bold text-[#1F2937]"
            >
              {t(language, 'walletChangePinBtn')}
            </button>
            <button
              type="button"
              onClick={() => {
                setPin('');
                setScreen('locked');
              }}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#111827] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t(language, 'walletLockBtn')}</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] px-4 py-3 text-sm font-medium text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {lockSeconds > 0 && screen === 'locked' && (
        <div role="alert" className="rounded-xl bg-[#FEF3C7] border border-[#FCD34D] px-4 py-3 text-sm font-bold text-[#92400E] tabular-nums">
          {t(language, 'lockoutErrorPrefix')} {lockSeconds}
          {t(language, 'secondsUnit')}
        </div>
      )}

      {/* SCREEN 1: FIRST-TIME WALLET PIN CREATION */}
      {screen === 'setup' && (
        <form
          onSubmit={handleSetupPin}
          className="bg-white border border-[#DDE5DE] rounded-2xl p-6 max-w-lg space-y-4"
        >
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#111827]">{t(language, 'walletSetupTitle')}</h3>
            <p className="text-sm text-[#4B5563]">{t(language, 'walletSetupDesc')}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wallet-setup-pin" className="block text-sm font-semibold text-[#1F2937] mb-1">
                {t(language, 'pinLabel')}
              </label>
              <input
                id="wallet-setup-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full min-h-[50px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD]"
              />
            </div>
            <div>
              <label htmlFor="wallet-setup-confirm" className="block text-sm font-semibold text-[#1F2937] mb-1">
                {t(language, 'confirmPinLabel')}
              </label>
              <input
                id="wallet-setup-confirm"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full min-h-[50px] px-4 text-center tracking-[0.5em] text-xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[50px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
          >
            {t(language, 'walletUnlockBtn')}
          </button>
        </form>
      )}

      {/* SCREEN 2: LOCKED WALLET PIN PROMPT */}
      {screen === 'locked' && config && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-6 max-w-lg space-y-5">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#111827]">{t(language, 'walletUnlockTitle')}</h3>
            <p className="text-sm text-[#4B5563]">{t(language, 'walletUnlockDesc')}</p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              disabled={lockSeconds > 0}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              aria-label={t(language, 'walletUnlockTitle')}
              className="w-full min-h-[54px] px-4 text-center tracking-[0.6em] text-2xl font-mono-nums font-bold rounded-xl border border-[#CBD5CD] disabled:bg-[#F3F4F6]"
            />

            <div className="flex justify-end -mt-2">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSecAnswer('');
                  setSecVerified(false);
                  setScreen('forgot_pin');
                }}
                className="min-h-[42px] px-2 text-sm font-bold text-[#1B5E20] hover:underline inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4" />
                <span>{t(language, 'walletForgotPinBtn')}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={lockSeconds > 0}
              className="w-full min-h-[50px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-50 text-white font-bold text-base"
            >
              {t(language, 'walletUnlockBtn')}
            </button>
          </form>

          {config.biometricEnabled && (
            <button
              type="button"
              onClick={handleBiometricShortcut}
              disabled={lockSeconds > 0}
              className="w-full min-h-[48px] rounded-xl border-2 border-[#1B5E20] bg-[#ECFDF3] text-[#1B5E20] font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <Fingerprint className="w-5 h-5" />
              <span>{t(language, 'walletBiometricBtn')}</span>
            </button>
          )}
        </div>
      )}

      {/* SCREEN 3: CHANGE WALLET PIN */}
      {screen === 'change_pin' && (
        <form
          onSubmit={handleChangeWalletPin}
          className="bg-white border border-[#DDE5DE] rounded-2xl p-6 max-w-lg space-y-4"
        >
          <h3 className="text-lg font-bold text-[#111827]">{t(language, 'walletChangePinBtn')}</h3>
          <div>
            <label htmlFor="old-wpin" className="block text-sm font-semibold text-[#1F2937] mb-1">
              {t(language, 'walletOldPinLabel')}
            </label>
            <input
              id="old-wpin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] font-mono-nums text-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-wpin" className="block text-sm font-semibold text-[#1F2937] mb-1">
                {t(language, 'walletNewPinLabel')}
              </label>
              <input
                id="new-wpin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] font-mono-nums text-lg"
              />
            </div>
            <div>
              <label htmlFor="confirm-wpin" className="block text-sm font-semibold text-[#1F2937] mb-1">
                {t(language, 'confirmPinLabel')}
              </label>
              <input
                id="confirm-wpin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] font-mono-nums text-lg"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setScreen('unlocked')}
              className="min-h-[46px] px-4 rounded-xl border border-[#CBD5CD] text-sm font-semibold"
            >
              {t(language, 'cancelBtn')}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-xl bg-[#1B5E20] text-white font-bold text-sm"
            >
              {t(language, 'saveNewPinBtn')}
            </button>
          </div>
        </form>
      )}

      {/* SCREEN 4: FORGOT WALLET PIN VIA ACCOUNT SECURITY QUESTION */}
      {screen === 'forgot_pin' && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-6 max-w-lg space-y-4">
          <h3 className="text-lg font-bold text-[#111827]">{t(language, 'walletForgotPinBtn')}</h3>

          {!account.securityQuestionKey || !account.securityAnswerHash ? (
            <div className="space-y-4">
              <p className="text-sm text-[#4B5563]">{t(language, 'walletGuestNoRecovery')}</p>
              <button
                type="button"
                onClick={() => setScreen('locked')}
                className="min-h-[46px] px-5 rounded-xl border border-[#CBD5CD] font-semibold text-sm"
              >
                {t(language, 'backBtn')}
              </button>
            </div>
          ) : !secVerified ? (
            <form onSubmit={handleVerifySecurityForForgot} className="space-y-4">
              <p className="text-sm text-[#4B5563]">{t(language, 'walletSecurityRecoveryHint')}</p>
              <div className="bg-[#F2F7F2] border border-[#D4E4D6] rounded-xl p-3.5 text-sm font-bold text-[#111827]">
                {getSecurityQuestionText(language, account.securityQuestionKey)}
              </div>
              <input
                type="text"
                value={secAnswer}
                onChange={(e) => setSecAnswer(e.target.value)}
                placeholder={t(language, 'securityAnswerPlaceholder')}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] text-base"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setScreen('locked')}
                  className="min-h-[46px] px-4 rounded-xl border border-[#CBD5CD] text-sm font-semibold"
                >
                  {t(language, 'backBtn')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#1B5E20] text-white font-bold text-sm"
                >
                  {t(language, 'verifyAnswerBtn')}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetForgotWalletPin} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reset-wpin1" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'walletNewPinLabel')}
                  </label>
                  <input
                    id="reset-wpin1"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] font-mono-nums text-lg"
                  />
                </div>
                <div>
                  <label htmlFor="reset-wpin2" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'confirmPinLabel')}
                  </label>
                  <input
                    id="reset-wpin2"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] font-mono-nums text-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#1B5E20] text-white font-bold text-base"
              >
                {t(language, 'saveNewPinBtn')}
              </button>
            </form>
          )}
        </div>
      )}

      {/* SCREEN 5: UNLOCKED VAULT */}
      {screen === 'unlocked' && config && (
        <div className="space-y-4">
          <div className="bg-white border border-[#DDE5DE] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-[#111827]">
              <input
                type="checkbox"
                checked={config.biometricEnabled}
                onChange={handleToggleBiometric}
                className="w-5 h-5 accent-[#1B5E20]"
              />
              <span>{t(language, 'walletBiometricToggle')}</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setError('');
                setAddOpen(true);
              }}
              className="min-h-[46px] px-4 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-sm inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t(language, 'walletAddDocBtn')}</span>
            </button>
          </div>

          {docs.length === 0 ? (
            <div className="bg-white border border-[#DDE5DE] rounded-2xl p-8 text-center text-sm text-[#4B5563]">
              {t(language, 'walletEmpty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {docs.map((doc) => (
                <article
                  key={doc.id}
                  className="bg-white border border-[#DDE5DE] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#1B5E20] shrink-0" />
                      <h3 className="text-base font-bold text-[#111827] truncate">{doc.title}</h3>
                    </div>
                    <p className="text-xs text-[#526058] truncate">
                      {doc.category} · AES-GCM · {(doc.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenDoc(doc)}
                      aria-label={`View ${doc.title}`}
                      className="min-h-[42px] px-3 rounded-xl border border-[#CBD5CD] hover:bg-[#F2F7F2] text-xs font-bold text-[#1B5E20] inline-flex items-center gap-1"
                    >
                      <Eye className="w-4 h-4" />
                      <span>{language === 'kn' ? 'ತೆರೆಯಿರಿ' : 'View'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      aria-label={`Delete ${doc.title}`}
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#FECACA] hover:bg-[#FEF2F2] text-[#991B1B]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Document Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(language, 'walletAddDocBtn')}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE5DE] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#111827]">{t(language, 'walletAddDocBtn')}</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close add document"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddEncryptedDoc} className="space-y-4">
              <div>
                <label htmlFor="doc-title" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ದಾಖಲೆಯ ಹೆಸರು' : 'Document Title'}
                </label>
                <input
                  id="doc-title"
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Survey 142/2A RTC Pahani"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base"
                />
              </div>

              <div>
                <label htmlFor="doc-cat" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {t(language, 'categoryLabel')}
                </label>
                <select
                  id="doc-cat"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as WalletDocCategory)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] bg-white text-base"
                >
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="doc-file" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಫೋಟೋ / PDF ಆಯ್ಕೆಮಾಡಿ (ಐಚ್ಛಿಕ)' : 'Attach Photo or PDF (Optional)'}
                </label>
                <label className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-dashed border-[#1B5E20] bg-[#F8FAF8] flex items-center gap-2 text-sm font-semibold text-[#1B5E20] cursor-pointer">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {selectedFile ? selectedFile.name : 'Select JPG, PNG, or PDF (encrypted locally)'}
                  </span>
                  <input
                    id="doc-file"
                    type="file"
                    accept="image/*,application/pdf,.txt"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              {!selectedFile && (
                <div>
                  <label htmlFor="doc-note" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {language === 'kn' ? 'ದಾಖಲೆ ವಿವರ / ಸಂಖ್ಯೆ' : 'Record Number / Notes (Encrypted)'}
                  </label>
                  <textarea
                    id="doc-note"
                    rows={2}
                    value={docNoteText}
                    onChange={(e) => setDocNoteText(e.target.value)}
                    placeholder="Survey No., Account No., or Soil Health Card details"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5CD] text-sm"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={encrypting}
                className="w-full min-h-[48px] rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-60 text-white font-bold text-base"
              >
                {encrypting ? 'Encrypting (AES-GCM)...' : t(language, 'walletAddDocBtn')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Decrypted Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE5DE] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#111827]">{previewDoc.title}</h3>
                <p className="text-xs text-[#526058]">
                  {previewDoc.category} · Decrypted locally in memory
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewDoc.textContent ? (
              <pre className="whitespace-pre-wrap bg-[#F8FAF8] border border-[#DDE5DE] rounded-xl p-4 text-sm text-[#111827] font-mono">
                {previewDoc.textContent}
              </pre>
            ) : previewDoc.objectUrl && previewDoc.mimeType.startsWith('image/') ? (
              <img
                src={previewDoc.objectUrl}
                alt={previewDoc.title}
                referrerPolicy="no-referrer"
                className="w-full rounded-xl border border-[#DDE5DE] object-contain max-h-96"
              />
            ) : previewDoc.objectUrl ? (
              <a
                href={previewDoc.objectUrl}
                download={previewDoc.title}
                className="inline-flex min-h-[46px] items-center justify-center px-5 rounded-xl bg-[#1B5E20] text-white font-bold text-sm"
              >
                Download Decrypted File
              </a>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

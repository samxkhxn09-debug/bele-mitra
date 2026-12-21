import type {
  AppNotification,
  ChatMessage,
  DiaryEntry,
  EncryptedWalletDoc,
  FarmerAccount,
  LockoutState,
  MarketPriceRecord,
  PriceAlertRule,
  WalletConfig,
  WeatherReport,
} from '../types';
import {
  buildSeedDiaryForDemo,
  CACHED_MARKET_PRICES,
  DEFAULT_LOCATION,
} from '../data/seedData';
import { hashPin, hashSecurityAnswer } from './crypto';
import { resetLockout } from './authLogic';

const KEYS = {
  accounts: 'bm_accounts_v1',
  activeOwner: 'bm_active_owner_v1',
  diary: 'bm_diary_v1',
  bookmarks: 'bm_bookmarks_v1',
  chat: 'bm_chat_v1',
  walletConfig: 'bm_wallet_config_v1',
  walletDocs: 'bm_wallet_docs_v1',
  priceAlerts: 'bm_price_alerts_v1',
  notifications: 'bm_notifications_v1',
  weatherCache: 'bm_weather_cache_v1',
  marketCache: 'bm_market_cache_v1',
  lockouts: 'bm_lockouts_v1',
  pendingGmail: 'bm_pending_gmail_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Ensures the deterministic demo farmer account (+91 9845012345, PIN 1234, Village = mandya)
 * exists on first launch so returning-user login and ?autostart=1 work reliably offline.
 */
export async function ensureSeedAccount(): Promise<FarmerAccount> {
  const accounts = getAllAccounts();
  const demoPhone = '9845012345';
  if (accounts[demoPhone]) {
    return accounts[demoPhone];
  }

  const pinHashed = await hashPin('1234');
  const ansHashed = await hashSecurityAnswer('mandya');
  const demoAccount: FarmerAccount = {
    ownerKey: demoPhone,
    authType: 'phone',
    phoneNumber: demoPhone,
    pinHash: pinHashed.hash,
    pinSalt: pinHashed.salt,
    securityQuestionKey: 'village',
    securityAnswerHash: ansHashed.hash,
    securityAnswerSalt: ansHashed.salt,
    name: 'Basavaraju K.',
    language: 'en',
    location: DEFAULT_LOCATION,
    primaryCrops: ['Paddy', 'Ragi', 'Sugarcane'],
    notificationSettings: {
      marketAlerts: true,
      schemeAlerts: true,
      weatherAlerts: true,
      permissionGranted: false,
    },
    createdAt: '2026-12-01T06:00:00.000Z',
  };

  accounts[demoPhone] = demoAccount;
  writeJson(KEYS.accounts, accounts);

  const existingDiary = getDiaryEntries(demoPhone);
  if (existingDiary.length === 0) {
    saveDiaryEntries(demoPhone, buildSeedDiaryForDemo(demoPhone));
  }

  const existingBookmarks = getBookmarks(demoPhone);
  if (existingBookmarks.length === 0) {
    saveBookmarks(demoPhone, ['pm-kisan', 'pmfby']);
  }

  return demoAccount;
}

export function getAllAccounts(): Record<string, FarmerAccount> {
  return readJson<Record<string, FarmerAccount>>(KEYS.accounts, {});
}

export function getAccount(ownerKey: string): FarmerAccount | null {
  const accounts = getAllAccounts();
  return accounts[ownerKey] ?? null;
}

export function saveAccount(account: FarmerAccount): void {
  const accounts = getAllAccounts();
  accounts[account.ownerKey] = account;
  writeJson(KEYS.accounts, accounts);
}

export function getOrCreateGuestAccount(): FarmerAccount {
  const existing = getAccount('guest');
  if (existing) return existing;
  const guest: FarmerAccount = {
    ownerKey: 'guest',
    authType: 'guest',
    name: 'Guest Farmer',
    language: 'en',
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
  saveAccount(guest);
  return guest;
}

export function getActiveOwnerKey(): string | null {
  try {
    return localStorage.getItem(KEYS.activeOwner);
  } catch {
    return null;
  }
}

export function setActiveOwnerKey(ownerKey: string | null): void {
  try {
    if (ownerKey) {
      localStorage.setItem(KEYS.activeOwner, ownerKey);
    } else {
      localStorage.removeItem(KEYS.activeOwner);
    }
  } catch {
    // ignore
  }
}

// Per-owner isolated Diary
export function getDiaryEntries(ownerKey: string): DiaryEntry[] {
  const all = readJson<DiaryEntry[]>(KEYS.diary, []);
  return all.filter((e) => e.ownerKey === ownerKey);
}

export function saveDiaryEntries(ownerKey: string, ownerEntries: DiaryEntry[]): void {
  const all = readJson<DiaryEntry[]>(KEYS.diary, []);
  const others = all.filter((e) => e.ownerKey !== ownerKey);
  writeJson(KEYS.diary, [...others, ...ownerEntries]);
}

// Per-owner isolated Bookmarks
export function getBookmarks(ownerKey: string): string[] {
  const map = readJson<Record<string, string[]>>(KEYS.bookmarks, {});
  return map[ownerKey] ?? [];
}

export function saveBookmarks(ownerKey: string, ids: string[]): void {
  const map = readJson<Record<string, string[]>>(KEYS.bookmarks, {});
  map[ownerKey] = ids;
  writeJson(KEYS.bookmarks, map);
}

// Per-owner isolated Voice Chat History
export function getChatHistory(ownerKey: string): ChatMessage[] {
  const all = readJson<ChatMessage[]>(KEYS.chat, []);
  return all.filter((m) => m.ownerKey === ownerKey);
}

export function saveChatHistory(ownerKey: string, messages: ChatMessage[]): void {
  const all = readJson<ChatMessage[]>(KEYS.chat, []);
  const others = all.filter((m) => m.ownerKey !== ownerKey);
  writeJson(KEYS.chat, [...others, ...messages]);
}

// Per-owner isolated Wallet PIN config & Encrypted Docs
export function getWalletConfig(ownerKey: string): WalletConfig | null {
  const map = readJson<Record<string, WalletConfig>>(KEYS.walletConfig, {});
  return map[ownerKey] ?? null;
}

export function saveWalletConfig(config: WalletConfig): void {
  const map = readJson<Record<string, WalletConfig>>(KEYS.walletConfig, {});
  map[config.ownerKey] = config;
  writeJson(KEYS.walletConfig, map);
}

export function getWalletDocs(ownerKey: string): EncryptedWalletDoc[] {
  const all = readJson<EncryptedWalletDoc[]>(KEYS.walletDocs, []);
  return all.filter((d) => d.ownerKey === ownerKey);
}

export function saveWalletDocs(ownerKey: string, docs: EncryptedWalletDoc[]): void {
  const all = readJson<EncryptedWalletDoc[]>(KEYS.walletDocs, []);
  const others = all.filter((d) => d.ownerKey !== ownerKey);
  writeJson(KEYS.walletDocs, [...others, ...docs]);
}

// Per-owner isolated Price Alerts
export function getPriceAlerts(ownerKey: string): PriceAlertRule[] {
  const all = readJson<PriceAlertRule[]>(KEYS.priceAlerts, []);
  return all.filter((a) => a.ownerKey === ownerKey);
}

export function savePriceAlerts(ownerKey: string, alerts: PriceAlertRule[]): void {
  const all = readJson<PriceAlertRule[]>(KEYS.priceAlerts, []);
  const others = all.filter((a) => a.ownerKey !== ownerKey);
  writeJson(KEYS.priceAlerts, [...others, ...alerts]);
}

// Per-owner isolated Notifications
export function getNotifications(ownerKey: string): AppNotification[] {
  const all = readJson<AppNotification[]>(KEYS.notifications, []);
  return all
    .filter((n) => n.ownerKey === ownerKey)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveNotifications(ownerKey: string, items: AppNotification[]): void {
  const all = readJson<AppNotification[]>(KEYS.notifications, []);
  const others = all.filter((n) => n.ownerKey !== ownerKey);
  writeJson(KEYS.notifications, [...others, ...items]);
}

export function mergeGeneratedNotifications(ownerKey: string, incoming: AppNotification[]): AppNotification[] {
  const existing = getNotifications(ownerKey);
  const existingDedupe = new Set(existing.map((n) => n.dedupeKey || n.id));
  const additions = incoming.filter((n) => !existingDedupe.has(n.dedupeKey || n.id));
  if (additions.length === 0) return existing;
  const merged = [...additions, ...existing].slice(0, 60);
  saveNotifications(ownerKey, merged);
  return merged;
}

// Cached Weather & Market Prices
export function getCachedWeather(locationKey: string): WeatherReport | null {
  const map = readJson<Record<string, WeatherReport>>(KEYS.weatherCache, {});
  return map[locationKey] ?? null;
}

export function saveCachedWeather(locationKey: string, report: WeatherReport): void {
  const map = readJson<Record<string, WeatherReport>>(KEYS.weatherCache, {});
  map[locationKey] = report;
  writeJson(KEYS.weatherCache, map);
}

export function getCachedMarketPrices(): MarketPriceRecord[] {
  const saved = readJson<MarketPriceRecord[]>(KEYS.marketCache, []);
  return saved.length > 0 ? saved : CACHED_MARKET_PRICES;
}

export function saveCachedMarketPrices(records: MarketPriceRecord[]): void {
  if (records.length > 0) {
    writeJson(KEYS.marketCache, records);
  }
}

// Lockout states per scope (e.g. "login:9845012345", "forgot:9845012345", "wallet:9845012345")
export function getLockoutState(scopeKey: string): LockoutState {
  const map = readJson<Record<string, LockoutState>>(KEYS.lockouts, {});
  return map[scopeKey] ?? resetLockout();
}

export function saveLockoutState(scopeKey: string, state: LockoutState): void {
  const map = readJson<Record<string, LockoutState>>(KEYS.lockouts, {});
  map[scopeKey] = state;
  writeJson(KEYS.lockouts, map);
}

// Pending Gmail email for passwordless link completion
export function getPendingGmailEmail(): string {
  try {
    return localStorage.getItem(KEYS.pendingGmail) || '';
  } catch {
    return '';
  }
}

export function setPendingGmailEmail(email: string): void {
  try {
    if (email) {
      localStorage.setItem(KEYS.pendingGmail, email);
    } else {
      localStorage.removeItem(KEYS.pendingGmail);
    }
  } catch {
    // ignore
  }
}

/**
 * Upgrades a Guest account to a Phone + PIN account while migrating all isolated
 * Room-equivalent local records (diary, bookmarks, chat, wallet, price alerts, notifications)
 * without losing any user data.
 */
export function migrateGuestDataToPhone(newPhoneAccount: FarmerAccount): void {
  const targetOwner = newPhoneAccount.ownerKey;
  saveAccount(newPhoneAccount);

  const guestDiary = getDiaryEntries('guest').map((d) => ({ ...d, ownerKey: targetOwner }));
  if (guestDiary.length > 0) {
    const targetDiary = getDiaryEntries(targetOwner);
    saveDiaryEntries(targetOwner, [...targetDiary, ...guestDiary]);
    saveDiaryEntries('guest', []);
  }

  const guestBookmarks = getBookmarks('guest');
  if (guestBookmarks.length > 0) {
    const merged = Array.from(new Set([...getBookmarks(targetOwner), ...guestBookmarks]));
    saveBookmarks(targetOwner, merged);
    saveBookmarks('guest', []);
  }

  const guestChat = getChatHistory('guest').map((m) => ({ ...m, ownerKey: targetOwner }));
  if (guestChat.length > 0) {
    saveChatHistory(targetOwner, [...getChatHistory(targetOwner), ...guestChat]);
    saveChatHistory('guest', []);
  }

  const guestWalletConfig = getWalletConfig('guest');
  if (guestWalletConfig && !getWalletConfig(targetOwner)) {
    saveWalletConfig({ ...guestWalletConfig, ownerKey: targetOwner });
  }

  const guestDocs = getWalletDocs('guest').map((d) => ({ ...d, ownerKey: targetOwner }));
  if (guestDocs.length > 0) {
    saveWalletDocs(targetOwner, [...getWalletDocs(targetOwner), ...guestDocs]);
    saveWalletDocs('guest', []);
  }

  const guestAlerts = getPriceAlerts('guest').map((a) => ({ ...a, ownerKey: targetOwner }));
  if (guestAlerts.length > 0) {
    savePriceAlerts(targetOwner, [...getPriceAlerts(targetOwner), ...guestAlerts]);
    savePriceAlerts('guest', []);
  }

  const guestNotifs = getNotifications('guest').map((n) => ({ ...n, ownerKey: targetOwner }));
  if (guestNotifs.length > 0) {
    saveNotifications(targetOwner, [...guestNotifs, ...getNotifications(targetOwner)]);
    saveNotifications('guest', []);
  }

  setActiveOwnerKey(targetOwner);
}

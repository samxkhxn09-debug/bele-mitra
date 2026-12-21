export type Language = 'en' | 'kn';

export type TabId = 'home' | 'market' | 'weather' | 'diary' | 'tools';

export type SecurityQuestionKey = 'village' | 'mainCrop' | 'fatherName';

export interface FarmerLocation {
  town: string;
  taluk: string;
  district: string;
  state: string;
  latitude: number;
  longitude: number;
  source: 'gps' | 'search' | 'default';
  updatedAt: string;
}

export interface NotificationSettings {
  marketAlerts: boolean;
  schemeAlerts: boolean;
  weatherAlerts: boolean;
  permissionGranted: boolean;
}

export interface FarmerAccount {
  ownerKey: string; // 10-digit phone (e.g. "9845012345"), "guest", or "gmail:user@gmail.com"
  authType: 'phone' | 'guest' | 'gmail';
  phoneNumber?: string; // 10-digit Indian number without +91
  email?: string;
  pinHash?: string;
  pinSalt?: string;
  securityQuestionKey?: SecurityQuestionKey;
  securityAnswerHash?: string;
  securityAnswerSalt?: string;
  name: string;
  language: Language;
  location: FarmerLocation;
  primaryCrops: string[];
  notificationSettings: NotificationSettings;
  createdAt: string;
}

export interface MarketPriceRecord {
  id: string;
  commodity: string;
  commodityKn?: string;
  variety: string;
  marketName: string;
  district: string;
  state: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalDate: string;
  lastSyncedAt: string;
  source: string;
  isCachedFallback: boolean;
}

export interface PriceAlertRule {
  id: string;
  ownerKey: string;
  commodity: string;
  marketName: string;
  targetPrice: number;
  createdAt: string;
  lastTriggeredAt?: string;
}

export interface HourlyForecastItem {
  time: string;
  temperature: number;
  rainProbability: number;
  windSpeed: number;
  weatherCode: number;
}

export interface DailyForecastItem {
  date: string;
  tempMax: number;
  tempMin: number;
  rainProbability: number;
  precipitationSum: number;
  windSpeedMax: number;
  weatherCode: number;
}

export interface WeatherReport {
  latitude: number;
  longitude: number;
  locationLabel: string;
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  rainfall: number;
  weatherCode: number;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  fetchedAt: string;
  isCachedOffline: boolean;
}

export type DiaryEntryType = 'Expense' | 'Income' | 'Harvest';

export type DiaryCategory =
  | 'Seeds'
  | 'Fertilizer'
  | 'Labor'
  | 'Pesticides'
  | 'Equipment'
  | 'Sale'
  | 'Other';

export interface DiaryEntry {
  id: string;
  ownerKey: string;
  type: DiaryEntryType;
  crop: string;
  category: DiaryCategory;
  amount: number;
  quantity: number;
  unit: string;
  date: string;
  notes: string;
  syncStatus: 'synced' | 'pending';
  updatedAt: string;
}

export interface SchemeItem {
  id: string;
  titleEn: string;
  titleKn: string;
  departmentEn: string;
  departmentKn: string;
  summaryEn: string;
  summaryKn: string;
  eligibilityEn: string[];
  eligibilityKn: string[];
  documentsEn: string[];
  documentsKn: string[];
  deadlineDate: string; // YYYY-MM-DD
  officialUrl: string;
  isNew?: boolean;
}

export interface ChatMessage {
  id: string;
  ownerKey: string;
  role: 'user' | 'assistant';
  text: string;
  language: Language;
  createdAt: string;
}

export interface WalletConfig {
  ownerKey: string;
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  updatedAt: string;
}

export type WalletDocCategory = 'RTC (Pahani)' | 'Soil Health Card' | 'ID Proof' | 'Bank Passbook' | 'Other';

export interface EncryptedWalletDoc {
  id: string;
  ownerKey: string;
  title: string;
  category: WalletDocCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  ivBase64: string;
  cipherBase64: string;
  saltBase64: string;
  addedAt: string;
}

export type NotificationChannel = 'market_alerts' | 'scheme_alerts' | 'weather_alerts';

export interface AppNotification {
  id: string;
  ownerKey: string;
  channel: NotificationChannel;
  titleEn: string;
  titleKn: string;
  bodyEn: string;
  bodyKn: string;
  createdAt: string;
  read: boolean;
  dedupeKey?: string;
}

export interface LockoutState {
  attempts: number;
  lockedUntil: number | null; // epoch ms
}

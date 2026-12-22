import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CloudSun,
  Home,
  Languages,
  Sprout,
  TrendingUp,
  User,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type {
  AppNotification,
  ChatMessage,
  DiaryEntry,
  FarmerAccount,
  FarmerLocation,
  Language,
  MarketPriceRecord,
  PriceAlertRule,
  TabId,
  WeatherReport,
} from './types';
import { t } from './i18n/translations';
import { buildFallbackWeather, CACHED_MARKET_PRICES, GOVERNMENT_SCHEMES } from './data/seedData';
import {
  ensureSeedAccount,
  getAccount,
  getActiveOwnerKey,
  getBookmarks,
  getCachedWeather,
  getChatHistory,
  getDiaryEntries,
  getNotifications,
  getPriceAlerts,
  mergeGeneratedNotifications,
  migrateGuestDataToPhone,
  saveAccount,
  saveBookmarks,
  saveChatHistory,
  saveDiaryEntries,
  saveNotifications,
  savePriceAlerts,
  setActiveOwnerKey,
} from './lib/storage';
import { fetchMarketPrices, fetchWeatherForLocation } from './lib/services';
import { evaluateAlerts } from './lib/advisories';
import { AuthFlow } from './components/AuthFlow';
import { HomeTab } from './components/HomeTab';
import { MarketTab } from './components/MarketTab';
import { WeatherTab } from './components/WeatherTab';
import { DiaryTab } from './components/DiaryTab';
import { ToolsTab, type ToolsSubView } from './components/ToolsTab';
import { LocationModal } from './components/LocationModal';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { ProfileModal } from './components/ProfileModal';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [account, setAccount] = useState<FarmerAccount | null>(null);
  const [language, setLanguage] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [toolsSubView, setToolsSubView] = useState<ToolsSubView>('hub');

  // Connectivity state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Domain states
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [marketPrices, setMarketPrices] = useState<MarketPriceRecord[]>(CACHED_MARKET_PRICES);
  const [marketIsLive, setMarketIsLive] = useState(false);
  const [marketDebugErr, setMarketDebugErr] = useState("");
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketLastSynced, setMarketLastSynced] = useState<string>(
    CACHED_MARKET_PRICES[0]?.lastSyncedAt ?? new Date().toISOString(),
  );

  // Per-farmer isolated records
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntry[]>([]);
  const [bookmarkedSchemes, setBookmarkedSchemes] = useState<string[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRule[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Modals
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Boot: ensure demo account exists, restore persisted session or ?autostart=1
  useEffect(() => {
    let mounted = true;
    (async () => {
      const demo = await ensureSeedAccount();
      if (!mounted) return;

      const params = new URLSearchParams(window.location.search);
      const autostart = params.get('autostart') === '1';
      const savedOwner = getActiveOwnerKey();

      if (savedOwner) {
        const restored = getAccount(savedOwner);
        if (restored) {
          setAccount(restored);
          setLanguage(restored.language);
        }
      } else if (autostart) {
        setActiveOwnerKey(demo.ownerKey);
        setAccount(demo);
        setLanguage(demo.language);
      }
      setBooting(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Online / Offline connectivity monitor
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Load owner-isolated records whenever active account changes
  useEffect(() => {
    if (!account) return;
    const owner = account.ownerKey;
    setDiaryEntries(getDiaryEntries(owner));
    setBookmarkedSchemes(getBookmarks(owner));
    setChatHistory(getChatHistory(owner));
    setPriceAlerts(getPriceAlerts(owner));
    setNotifications(getNotifications(owner));
    setLanguage(account.language);
  }, [account?.ownerKey]);

  const refreshWeather = useCallback(async (loc: FarmerLocation) => {
    setWeatherLoading(true);
    const report = await fetchWeatherForLocation(loc);
    setWeather(report);
    setWeatherLoading(false);
  }, []);

  const refreshMarket = useCallback(async (loc: FarmerLocation) => {
    setMarketLoading(true);
    const res = await fetchMarketPrices({ state: loc.state, district: loc.district });
    setMarketPrices(res.records);
    setMarketIsLive(res.isLive);
    setMarketDebugErr(res.debugError || "");
    setMarketLastSynced(res.fetchedAt);
    setMarketLoading(false);
  }, []);

  // Fetch Weather & Market Prices when account or saved location changes
  useEffect(() => {
    if (!account) return;
    const loc = account.location;
    const cacheKey = `${loc.latitude.toFixed(2)},${loc.longitude.toFixed(2)}`;
    const instantWeather = getCachedWeather(cacheKey) ?? buildFallbackWeather(loc);
    setWeather((prev) => prev ?? instantWeather);
    void refreshWeather(loc);
    void refreshMarket(loc);
  }, [
    account?.ownerKey,
    account?.location.latitude,
    account?.location.longitude,
    account?.location.district,
    refreshWeather,
    refreshMarket,
  ]);

  // Evaluate 3-channel notifications (Market targets, Scheme deadlines, Weather hazards)
  useEffect(() => {
    if (!account) return;
    const generated = evaluateAlerts({
      ownerKey: account.ownerKey,
      settings: account.notificationSettings,
      marketPrices,
      priceAlerts,
      schemes: GOVERNMENT_SCHEMES,
      bookmarkedSchemeIds: bookmarkedSchemes,
      weather,
    });
    const merged = mergeGeneratedNotifications(account.ownerKey, generated);
    setNotifications(merged);
  }, [account, marketPrices, priceAlerts, bookmarkedSchemes, weather]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleAuthenticated = (loggedIn: FarmerAccount) => {
    setActiveOwnerKey(loggedIn.ownerKey);
    setAccount(loggedIn);
    setLanguage(loggedIn.language);
    setActiveTab('home');
    setToolsSubView('hub');
  };

  const handleToggleLanguage = () => {
    const next: Language = language === 'en' ? 'kn' : 'en';
    setLanguage(next);
    if (account) {
      const updated = { ...account, language: next };
      saveAccount(updated);
      setAccount(updated);
    }
  };

  const handleUpdateLocation = (nextLoc: FarmerLocation) => {
    if (!account) return;
    const updated: FarmerAccount = { ...account, location: nextLoc };
    saveAccount(updated);
    setAccount(updated);
  };

  const handleUpdateAccount = (updated: FarmerAccount) => {
    saveAccount(updated);
    setAccount(updated);
    setLanguage(updated.language);
  };

  const handleUpgradeGuest = (newPhoneAccount: FarmerAccount) => {
    migrateGuestDataToPhone(newPhoneAccount);
    setAccount(newPhoneAccount);
    setLanguage(newPhoneAccount.language);
  };

  const handleLogout = () => {
    // Clears active session only — never deletes saved Room/local records
    setActiveOwnerKey(null);
    setProfileModalOpen(false);
    setAccount(null);
    setActiveTab('home');
    setToolsSubView('hub');
  };

  const handleSaveDiary = (next: DiaryEntry[]) => {
    if (!account) return;
    saveDiaryEntries(account.ownerKey, next);
    setDiaryEntries(next);
  };

  const handleToggleBookmark = (schemeId: string) => {
    if (!account) return;
    const next = bookmarkedSchemes.includes(schemeId)
      ? bookmarkedSchemes.filter((id) => id !== schemeId)
      : [...bookmarkedSchemes, schemeId];
    saveBookmarks(account.ownerKey, next);
    setBookmarkedSchemes(next);
  };

  const handleSaveChatHistory = (next: ChatMessage[]) => {
    if (!account) return;
    saveChatHistory(account.ownerKey, next);
    setChatHistory(next);
  };

  const handleSavePriceAlert = (commodity: string, marketName: string, targetPrice: number) => {
    if (!account) return;
    const filtered = priceAlerts.filter(
      (a) => !(a.commodity === commodity && a.marketName === marketName),
    );
    const created: PriceAlertRule = {
      id: `pa-${Date.now()}`,
      ownerKey: account.ownerKey,
      commodity,
      marketName,
      targetPrice,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...filtered];
    savePriceAlerts(account.ownerKey, next);
    setPriceAlerts(next);
  };

  const handleRemovePriceAlert = (alertId: string) => {
    if (!account) return;
    const next = priceAlerts.filter((a) => a.id !== alertId);
    savePriceAlerts(account.ownerKey, next);
    setPriceAlerts(next);
  };

  const handleMarkAllRead = () => {
    if (!account) return;
    const next = notifications.map((n) => ({ ...n, read: true }));
    saveNotifications(account.ownerKey, next);
    setNotifications(next);
  };

  const handleMarkOneRead = (id: string) => {
    if (!account) return;
    const next = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    saveNotifications(account.ownerKey, next);
    setNotifications(next);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#1B5E20] font-bold text-lg">
          <img src="/logo.png" alt="Bele Mitra" className="w-9 h-9 rounded-xl object-cover shadow-sm" />
          <span>Bele Mitra</span>
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <AuthFlow
        language={language}
        isOnline={isOnline}
        onToggleLanguage={handleToggleLanguage}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t(language, 'tabHome'), icon: <Home className="w-5 h-5" /> },
    { id: 'market', label: t(language, 'tabMarket'), icon: <TrendingUp className="w-5 h-5" /> },
    { id: 'weather', label: t(language, 'tabWeather'), icon: <CloudSun className="w-5 h-5" /> },
    { id: 'diary', label: t(language, 'tabDiary'), icon: <BookOpen className="w-5 h-5" /> },
    { id: 'tools', label: t(language, 'tabTools'), icon: <Wrench className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAF8] text-[#111827] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DDE5DE] z-30">
        <div className="px-5 py-5 border-b border-[#E5ECE6] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1B5E20] text-white flex items-center justify-center shrink-0">
            <Sprout className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold tracking-tight text-[#111827] leading-tight">
              {t(language, 'appName')}
            </div>
            <div className="text-xs font-medium text-[#526058]">{t(language, 'appSubtitle')}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1.5" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id === 'tools') setToolsSubView('hub');
                }}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-3 transition-colors ${
                  active
                    ? 'bg-[#1B5E20] text-white'
                    : 'text-[#374151] hover:bg-[#F2F7F2] hover:text-[#1B5E20]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E5ECE6]">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="w-full min-h-[52px] px-3.5 py-2 rounded-xl bg-[#F8FAF8] hover:bg-[#ECFDF3] border border-[#DDE5DE] flex items-center gap-3 text-left transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#1B5E20]/10 text-[#1B5E20] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#111827] truncate">{account.name}</div>
              <div className="text-xs text-[#526058] truncate">{account.location.town}</div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Sticky Top App Bar (56px mobile height) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#DDE5DE] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-[#1B5E20] text-white flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <span className="lg:hidden text-base font-extrabold text-[#111827] whitespace-nowrap">
              {t(language, 'appName')}
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-[#526058] truncate">
              {account.location.town}, {account.location.district}, {account.location.state}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Connectivity Indicator */}
            <span
              className={`text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 ${
                isOnline ? 'text-[#166534]' : 'text-[#92400E]'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {isOnline ? t(language, 'statusLive') : t(language, 'statusOffline')}
              </span>
            </span>

            {/* One-tap Kannada / English Toggle */}
            <button
              type="button"
              onClick={handleToggleLanguage}
              aria-label="Toggle Kannada or English language"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#F2F7F2] text-[#1B5E20] font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{t(language, 'toggleLangLabel')}</span>
            </button>

            {/* Notifications Bell with Unread Badge */}
            <button
              type="button"
              onClick={() => setNotifModalOpen(true)}
              aria-label={`${t(language, 'notificationsTitle')} (${unreadCount} unread)`}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2] text-[#111827]"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F59E0B] text-[#111827] text-[10px] font-extrabold font-mono-nums flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Mobile Profile Trigger */}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label={t(language, 'profileTitle')}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2] text-[#1B5E20]"
            >
              <User className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Active Tab Main Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
          {activeTab === 'home' && (
            <HomeTab
              account={account}
              language={language}
              weather={weather}
              marketPrices={marketPrices}
              schemes={GOVERNMENT_SCHEMES}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenVoice={() => setVoiceModalOpen(true)}
              onOpenLocation={() => setLocationModalOpen(true)}
              onOpenToolSub={(sub) => {
                setToolsSubView(sub);
                setActiveTab('tools');
              }}
            />
          )}

          {activeTab === 'market' && (
            <MarketTab
              account={account}
              language={language}
              records={marketPrices}
              isLive={marketIsLive}
            debugError={marketDebugErr}
              loading={marketLoading}
              lastSyncedAt={marketLastSynced}
              priceAlerts={priceAlerts}
              onRefresh={() => void refreshMarket(account.location)}
              onSavePriceAlert={handleSavePriceAlert}
              onRemovePriceAlert={handleRemovePriceAlert}
            />
          )}

          {activeTab === 'weather' && (
            <WeatherTab
              language={language}
              location={account.location}
              weather={weather}
              loading={weatherLoading}
              onRefresh={() => void refreshWeather(account.location)}
              onUpdateLocation={handleUpdateLocation}
              onOpenLocationSearch={() => setLocationModalOpen(true)}
            />
          )}

          {activeTab === 'diary' && (
            <DiaryTab
              ownerKey={account.ownerKey}
              language={language}
              entries={diaryEntries}
              onSaveEntries={handleSaveDiary}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsTab
              account={account}
              language={language}
              subView={toolsSubView}
              schemes={GOVERNMENT_SCHEMES}
              bookmarkedSchemeIds={bookmarkedSchemes}
              onChangeSubView={setToolsSubView}
              onToggleBookmark={handleToggleBookmark}
              onOpenVoice={() => setVoiceModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar (64px height) */}
      <nav
        aria-label="Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DDE5DE] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id === 'tools') setToolsSubView('hub');
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[#1B5E20] font-extrabold' : 'text-[#526058] font-medium'
                }`}
              >
                {item.icon}
                <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Sheets */}
      <LocationModal
        isOpen={locationModalOpen}
        language={language}
        currentLocation={account.location}
        onSelect={handleUpdateLocation}
        onClose={() => setLocationModalOpen(false)}
      />

      <VoiceAssistantModal
        isOpen={voiceModalOpen}
        account={account}
        language={language}
        weather={weather}
        marketPrices={marketPrices}
        schemes={GOVERNMENT_SCHEMES}
        history={chatHistory}
        onSaveHistory={handleSaveChatHistory}
        onClose={() => setVoiceModalOpen(false)}
      />

      <NotificationCenterModal
        isOpen={notifModalOpen}
        language={language}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
        onMarkOneRead={handleMarkOneRead}
        onClose={() => setNotifModalOpen(false)}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        account={account}
        language={language}
        onUpdateAccount={handleUpdateAccount}
        onUpgradeGuest={handleUpgradeGuest}
        onOpenLocation={() => {
          setProfileModalOpen(false);
          setLocationModalOpen(true);
        }}
        onLogout={handleLogout}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}

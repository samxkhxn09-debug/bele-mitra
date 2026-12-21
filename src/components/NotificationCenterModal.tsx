import React, { useState } from 'react';
import { Bell, CheckCheck, CloudRain, Landmark, TrendingUp, X } from 'lucide-react';
import type { AppNotification, Language, NotificationChannel } from '../types';
import { t } from '../i18n/translations';

interface NotificationCenterModalProps {
  isOpen: boolean;
  language: Language;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkOneRead: (id: string) => void;
  onClose: () => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  language,
  notifications,
  onMarkAllRead,
  onMarkOneRead,
  onClose,
}) => {
  const [channelFilter, setChannelFilter] = useState<'all' | NotificationChannel>('all');

  if (!isOpen) return null;

  const visible =
    channelFilter === 'all'
      ? notifications
      : notifications.filter((n) => n.channel === channelFilter);

  const channelIcon = (ch: NotificationChannel) => {
    if (ch === 'market_alerts') return <TrendingUp className="w-4 h-4 text-[#1B5E20]" />;
    if (ch === 'scheme_alerts') return <Landmark className="w-4 h-4 text-[#92400E]" />;
    return <CloudRain className="w-4 h-4 text-[#1D4ED8]" />;
  };

  const channelLabel = (ch: NotificationChannel) => {
    if (ch === 'market_alerts') return t(language, 'channelMarket');
    if (ch === 'scheme_alerts') return t(language, 'channelScheme');
    return t(language, 'channelWeather');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'notificationsTitle')}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE5DE] max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECE6]">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#1B5E20]" />
            <h2 className="text-lg font-extrabold text-[#111827]">
              {t(language, 'notificationsTitle')}
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#1B5E20] hover:bg-[#ECFDF3] inline-flex items-center gap-1"
              >
                <CheckCheck className="w-4 h-4" />
                <span>{t(language, 'markAllReadBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Notification Center"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Channel Filter Controls */}
        <div className="px-5 pt-3 pb-2 flex gap-1.5 overflow-x-auto border-b border-[#EEF3EF]">
          {(
            [
              { id: 'all', label: t(language, 'filterAll') },
              { id: 'market_alerts', label: t(language, 'channelMarket') },
              { id: 'scheme_alerts', label: t(language, 'channelScheme') },
              { id: 'weather_alerts', label: t(language, 'channelWeather') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                channelFilter === tab.id
                  ? 'bg-[#1B5E20] text-white'
                  : 'bg-[#F2F7F2] text-[#374151] hover:bg-[#E4F0E5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {visible.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#4B5563]">
              {t(language, 'notificationsEmpty')}
            </div>
          ) : (
            visible.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onMarkOneRead(item.id)}
                className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                  item.read
                    ? 'bg-white border-[#E5ECE6]'
                    : 'bg-[#F2F7F2] border-[#1B5E20]/35'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-[#DDE5DE] flex items-center justify-center shrink-0 mt-0.5">
                    {channelIcon(item.channel)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#526058]">
                        {channelLabel(item.channel)}
                      </span>
                      <span className="text-[11px] font-mono-nums text-[#6B7280]">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#111827]">
                      {language === 'kn' ? item.titleKn : item.titleEn}
                    </h3>
                    <p className="text-xs text-[#374151] leading-relaxed">
                      {language === 'kn' ? item.bodyKn : item.bodyEn}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

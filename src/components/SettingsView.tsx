import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Code2,
  Crown,
  Download,
  ExternalLink,
  Gift,
  Globe,
  HelpCircle,
  Mail,
  Moon,
  RotateCcw,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, type LangCode, type TranslationStrings } from '../i18n';
import type { CompressionLevel } from '../services/pdfEngine';
import { isDevSession, openExternalLink } from '../services/nativeBridge';
import type { AdMobDevConfig, AppSettings } from '../services/storage';
import { triggerLocalPushNotification, usePWAInstall } from '../hooks/usePWA';

type SettingsTab = 'general' | 'pro' | 'apps' | 'legal';

interface SettingsViewProps {
  t: TranslationStrings;
  settings: AppSettings;
  devConfig: AdMobDevConfig;
  localizedProPrice: string;
  hasAdFreeOrPro: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onBuyPro: () => void;
  onRestorePro: () => void;
  proFeedback?: string | null;
  onWatchRewarded: () => void;
  onRedeemPoints: (cost: number, durationMs: number) => void;
  onOpenPrivacy: () => void;
  onOpenGdpr: () => void;
  onOpenDevMenu: () => void;
}

const SETTINGS_TAB_KEY = 'quickpdf_pro_settings_tab_v1';

export const SettingsView: React.FC<SettingsViewProps> = ({
  t,
  settings,
  devConfig,
  localizedProPrice,
  hasAdFreeOrPro,
  onUpdateSettings,
  onResetSettings,
  onBuyPro,
  onRestorePro,
  proFeedback,
  onWatchRewarded,
  onRedeemPoints,
  onOpenPrivacy,
  onOpenGdpr,
  onOpenDevMenu,
}) => {
  const [tab, setTab] = useState<SettingsTab>(() => {
    try {
      const saved = sessionStorage.getItem(SETTINGS_TAB_KEY);
      if (saved === 'general' || saved === 'pro' || saved === 'apps' || saved === 'legal') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'general';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(SETTINGS_TAB_KEY, tab);
    } catch {
      // ignore
    }
  }, [tab]);
  const [toast, setToast] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const showDevTools = isDevSession();
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    };
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2500);
  };

  const flashNotif = (msg: string) => {
    setNotifStatus(msg);
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    notifTimerRef.current = setTimeout(() => setNotifStatus(null), 4000);
  };

  const handleEnableNotifications = async () => {
    onUpdateSettings({
      notifications: {
        ...settings.notifications,
        enabled: true,
        lastNotifiedAt: Date.now(),
      },
    });
    const res = await triggerLocalPushNotification(
      'MigoPDF',
      settings.notifications.reminderText || t.tagline
    );
    flashNotif(
      res.channel === 'inapp'
        ? `${t.notifEnabled} (${t.notifSent})`
        : t.notifEnabled
    );
  };

  const handleTestNotification = async () => {
    await triggerLocalPushNotification(
      'MigoPDF',
      settings.notifications.reminderText || t.tagline
    );
    flashNotif(t.notifSent);
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'general', label: t.tabGeneral },
    { id: 'pro', label: t.tabPro },
    { id: 'apps', label: t.tabApps },
    { id: 'legal', label: t.tabLegal },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
          {t.settingsTitle}
        </h2>
        {toast && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {toast}
          </span>
        )}
      </div>

      {/* Clean segmented tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-300/70 bg-slate-200/85 p-1 dark:border-slate-700/80 dark:bg-slate-800/80">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] rounded-xl px-2 text-xs font-semibold transition truncate ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <div className="space-y-3">
          {/* Language & Theme */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Globe className="h-4 w-4 text-red-600" />
                {t.langLabel}
              </label>
              <select
                value={settings.language}
                onChange={(e) =>
                  onUpdateSettings({ language: e.target.value as LangCode })
                }
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} ({lang.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.themeLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition ${
                    settings.theme === 'light'
                      ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  {t.themeLight}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition ${
                    settings.theme === 'dark'
                      ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  {t.themeDark}
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.defaultCompressLabel}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'soft', label: t.compressSoft },
                    { id: 'balanced', label: t.compressBalanced },
                    { id: 'max', label: t.compressMax },
                  ] as { id: CompressionLevel; label: string }[]
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => onUpdateSettings({ defaultCompression: lvl.id })}
                    className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold truncate ${
                      settings.defaultCompression === lvl.id
                        ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Saved Signatures */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.savedSignatureLabel}
                {settings.savedSignatureItems.length > 0
                  ? ` (${settings.savedSignatureItems.length})`
                  : ''}
              </span>
              {settings.savedSignatureItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      savedSignature: null,
                      savedSignatures: [],
                      savedSignatureItems: [],
                    })
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-600 dark:border-red-900/50 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.deleteSignature}
                </button>
              )}
            </div>
            {settings.savedSignatureItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {settings.savedSignatureItems.map((item) => (
                  <div
                    key={item.id}
                    className="relative flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <div className="rounded-lg bg-white p-1.5">
                      <img
                        src={item.dataUrl}
                        alt={item.name}
                        className="mx-auto h-12 object-contain"
                      />
                    </div>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextItems = settings.savedSignatureItems.map((x) =>
                          x.id === item.id ? { ...x, name: val } : x
                        );
                        onUpdateSettings({ savedSignatureItems: nextItems });
                      }}
                      placeholder={t.signNamePlaceholder}
                      className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextItems = settings.savedSignatureItems.filter(
                          (x) => x.id !== item.id
                        );
                        const urls = nextItems.map((x) => x.dataUrl);
                        onUpdateSettings({
                          savedSignatureItems: nextItems,
                          savedSignatures: urls,
                          savedSignature: urls[0] ?? null,
                        });
                      }}
                      aria-label={t.remove}
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white shadow"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.noSavedSignature}
              </p>
            )}
          </div>

          {/* Compact Push Notifications & Reminders */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-3.5 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                    settings.notifications.enabled
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-tight text-slate-900 dark:text-slate-50 truncate">
                    {t.notifTitle}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400 line-clamp-1">
                    {settings.notifications.enabled
                      ? `${
                          settings.notifications.schedule === 'daily'
                            ? t.notifDaily
                            : t.notifWeekly
                        } · ${t.notifEnabled}`
                      : t.notifDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.notifications.enabled}
                aria-label={t.notifTitle}
                onClick={() => {
                  if (settings.notifications.enabled) {
                    onUpdateSettings({
                      notifications: { ...settings.notifications, enabled: false },
                    });
                  } else {
                    handleEnableNotifications();
                  }
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/40 ${
                  settings.notifications.enabled
                    ? 'bg-emerald-600'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    settings.notifications.enabled
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {settings.notifications.enabled && (
              <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
                <input
                  type="text"
                  value={settings.notifications.reminderText}
                  aria-label={t.notifReminderText}
                  placeholder={t.notifReminderText}
                  onChange={(e) =>
                    onUpdateSettings({
                      notifications: {
                        ...settings.notifications,
                        reminderText: e.target.value,
                      },
                    })
                  }
                  className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-slate-300/80 bg-slate-100 p-0.5 dark:border-slate-600 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          notifications: {
                            ...settings.notifications,
                            schedule: 'daily',
                          },
                        })
                      }
                      className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition ${
                        settings.notifications.schedule === 'daily'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.notifDaily}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          notifications: {
                            ...settings.notifications,
                            schedule: 'weekly',
                          },
                        })
                      }
                      className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition ${
                        settings.notifications.schedule === 'weekly'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.notifWeekly}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleTestNotification}
                    className="min-h-[32px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t.notifTestBtn}
                  </button>
                </div>

                {notifStatus && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{notifStatus}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PWA Install & Reset */}
          <div className="flex flex-wrap gap-2.5">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white"
              >
                <Download className="h-4 w-4" />
                {t.installApp}
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Download className="h-4 w-4" />
                {t.installIOS}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onResetSettings();
                flash(t.resetDone);
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300/80 bg-white px-4 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200"
            >
              <RotateCcw className="h-4 w-4" />
              {t.resetSettings}
            </button>
          </div>
        </div>
      )}

      {tab === 'pro' && (
        <div className="space-y-3">
          {/* Pro Upgrade Card */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <Crown className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.proTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {t.proDesc}
                </p>
              </div>
            </div>

            {settings.isPro ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {t.proActive}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onBuyPro}
                    className="min-h-[46px] rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 active:scale-[0.98]"
                  >
                    {t.buyPro} · {localizedProPrice}
                  </button>
                  <button
                    type="button"
                    onClick={onRestorePro}
                    className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {t.restorePurchase}
                  </button>
                </div>
                {proFeedback && (
                  <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {proFeedback}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Rewarded Video Ad Points */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="h-5 w-5 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {t.rewardsTitle}
                </h3>
              </div>
              <span className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400">
                {t.rewardsPoints}: {settings.points} pts
              </span>
            </div>

            {hasAdFreeOrPro && !settings.isPro && settings.adFreeUntil > Date.now() && (
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                {t.adFreeUntil}: {new Date(settings.adFreeUntil).toLocaleString()}
              </div>
            )}

            {(() => {
              const today = new Date().toISOString().slice(0, 10);
              const usedVideosToday =
                settings.dailyVideosDate === today ? settings.dailyVideosUsed : 0;
              return (
                <>
                  <button
                    type="button"
                    onClick={onWatchRewarded}
                    disabled={usedVideosToday >= 5}
                    className="w-full min-h-[46px] rounded-xl bg-amber-600 px-4 text-sm font-bold text-white transition hover:bg-amber-700 disabled:opacity-40 active:scale-[0.98]"
                  >
                    {t.rewardsWatchAd}
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {t.rewardsDailyLimit.replace('{used}', String(usedVideosToday))}
                  </p>
                </>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={settings.points < 30}
                onClick={() => onRedeemPoints(30, 2 * 60 * 60 * 1000)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {t.rewardsRedeem2h}
              </button>
              <button
                type="button"
                disabled={settings.points < 80}
                onClick={() => onRedeemPoints(80, 24 * 60 * 60 * 1000)}
                className="min-h-[42px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {t.rewardsRedeem24h}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'apps' && (
        <div className="space-y-3">
          {/* Other Apps & Videos */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <HelpCircle className="h-4 w-4 text-red-600" />
              {t.otherAppsTitle}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.otherAppsDesc}
            </p>
            <button
              type="button"
              onClick={() => openExternalLink('https://amp77-apps.ai.studio')}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <ExternalLink className="h-4 w-4" />
              {t.otherAppsBtn}
            </button>
          </div>

          {/* Rate on Play Store */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Star className="h-4 w-4 text-amber-500" />
              {t.rateTitle}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.rateDesc}
            </p>
            <button
              type="button"
              onClick={() => openExternalLink(devConfig.playStoreUrl)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <ExternalLink className="h-4 w-4" />
              {t.rateBtn}
            </button>
          </div>

          {/* Contact & Support */}
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
              <Mail className="h-4 w-4 text-red-600" />
              {t.contactTitle}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.contactDesc} · <span className="font-mono-num">otrapagina1234@gmail.com</span>
            </p>
            <button
              type="button"
              onClick={() => {
                const verName =
                  window.AndroidBridge?.getAppVersionName?.() || devConfig.versionName;
                const verCode =
                  window.AndroidBridge?.getAppVersionCode?.() || devConfig.versionCode;
                const subject = encodeURIComponent(`[MigoPDF v${verName}] Soporte Técnico`);
                const body = encodeURIComponent(
                  `App: MigoPDF (${devConfig.packageName})\nVersión: ${verName} (${verCode})\nIdioma: ${settings.language.toUpperCase()}\n-----------------------------\nEscribe aquí tu consulta:\n`
                );
                openExternalLink(
                  `mailto:otrapagina1234@gmail.com?subject=${subject}&body=${body}`
                );
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Mail className="h-4 w-4" />
              {t.contactBtn}
            </button>
          </div>
        </div>
      )}

      {tab === 'legal' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/20 space-y-3">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-red-600" />
                {t.privacyTitle}
              </span>
              <span className="text-xs text-slate-400">/?privacy=true</span>
            </button>

            <button
              type="button"
              onClick={onOpenGdpr}
              className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <span>{t.gdprTitle}</span>
              <span className="text-xs text-slate-500">{t.gdprBtn}</span>
            </button>

            <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{t.versionLabel}</span>
              <span className="font-mono-num font-semibold">
                {window.AndroidBridge?.getAppVersionName?.() || devConfig.versionName} (
                {window.AndroidBridge?.getAppVersionCode?.() || devConfig.versionCode})
              </span>
            </div>
          </div>

          {showDevTools && (
            <button
              type="button"
              onClick={onOpenDevMenu}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <Code2 className="h-4 w-4" />
              {t.devToolsBtn}
            </button>
          )}
        </div>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.installIOS}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              1. Share (Safari) → 2. Add to Home Screen
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {t.adClose}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Crown,
  Download,
  FileDown,
  FilePlus2,
  FileSignature,
  ImagePlus,
  Images,
  Pencil,
  Scissors,
  Settings as SettingsIcon,
  Share2,
  Stamp,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { TRANSLATIONS } from './i18n';
import { formatBytes } from './services/pdfEngine';
import {
  isAndroidWebView,
  saveFileLocally,
  shareFileLocally,
} from './services/nativeBridge';
import {
  addRecentFile,
  clearRecentFiles,
  deleteRecentFile,
  getDefaultSettings,
  loadDevConfig,
  loadRecentFiles,
  loadSettings,
  renameRecentFile,
  saveDevConfig,
  saveSettings,
  type AdMobDevConfig,
  type AppSettings,
  type RecentFileEntry,
} from './services/storage';
import {
  LOCAL_NOTIF_EVENT,
  useOnlineStatus,
  useReminderScheduler,
  type LocalNotificationPayload,
} from './hooks/usePWA';
import { MergeTool } from './components/tools/MergeTool';
import { CompressTool } from './components/tools/CompressTool';
import { SignTool } from './components/tools/SignTool';
import { ImagesToPdfTool } from './components/tools/ImagesToPdfTool';
import { SplitRotateTool } from './components/tools/SplitRotateTool';
import { PdfToImagesTool } from './components/tools/PdfToImagesTool';
import { WatermarkTool } from './components/tools/WatermarkTool';
import { SettingsView } from './components/SettingsView';
import { PrivacyView } from './components/PrivacyView';
import {
  AdaptiveBanner,
  AdSimulationModal,
  GdprConsentModal,
} from './components/MonetizationUI';
import { DevStudioModal } from './components/dev/DevStudioModal';

type NavTab = 'tools' | 'recent' | 'settings';
type ActiveTool =
  | null
  | 'merge'
  | 'compress'
  | 'sign'
  | 'img2pdf'
  | 'split'
  | 'pdf2img'
  | 'watermark';

class WorkspaceErrorBoundary extends React.Component<
  { fallbackMsg: string; backLabel: string; onReset: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: {
    fallbackMsg: string;
    backLabel: string;
    onReset: () => void;
    children: React.ReactNode;
  }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200 space-y-3">
          <p className="font-semibold">{this.props.fallbackMsg}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
            className="min-h-[42px] rounded-xl bg-red-600 px-4 text-xs font-bold text-white"
          >
            {this.props.backLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const SESSION_TAB_KEY = 'quickpdf_pro_nav_tab_v1';
const SESSION_TOOL_KEY = 'quickpdf_pro_active_tool_v1';
const VALID_TOOLS: Exclude<ActiveTool, null>[] = [
  'merge',
  'compress',
  'sign',
  'img2pdf',
  'split',
  'pdf2img',
  'watermark',
];

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [devConfig, setDevConfig] = useState<AdMobDevConfig>(() => loadDevConfig());
  const [navTab, setNavTab] = useState<NavTab>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_TAB_KEY);
      if (saved === 'tools' || saved === 'recent' || saved === 'settings') return saved;
    } catch {
      // ignore
    }
    return 'tools';
  });
  const [activeTool, setActiveTool] = useState<ActiveTool>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_TOOL_KEY) as ActiveTool | null;
      if (saved && VALID_TOOLS.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return null;
  });
  const [pendingSignPdf, setPendingSignPdf] = useState<RecentFileEntry | null>(null);
  const [showPrivacy, setShowPrivacy] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('privacy') === 'true';
  });
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);
  const [localizedProPrice, setLocalizedProPrice] = useState<string>('3,99 €');
  const [adModal, setAdModal] = useState<'interstitial' | 'rewarded' | null>(null);
  const [gdprOpen, setGdprOpen] = useState<boolean>(false);
  const [devModalOpen, setDevModalOpen] = useState<boolean>(false);
  const [inAppNotif, setInAppNotif] = useState<LocalNotificationPayload | null>(null);
  const [editingRecentId, setEditingRecentId] = useState<string | null>(null);
  const [editingRecentName, setEditingRecentName] = useState<string>('');
  const [compressMaxUnlockSeq, setCompressMaxUnlockSeq] = useState<number>(0);
  const [proFeedback, setProFeedback] = useState<string | null>(null);
  const pendingMaxUnlockRef = useRef<boolean>(false);
  const restorePendingRef = useRef<boolean>(false);
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;
  const [, setNowTick] = useState<number>(() => Date.now());

  const isOnline = useOnlineStatus();
  const t = TRANSLATIONS[settings.language] || TRANSLATIONS.es;

  // Smart interstitial pacing (initial grace + 3 min cooldown)
  const openedAtRef = useRef<number>(Date.now());
  const actionsCountRef = useRef<number>(0);
  const lastInterstitialAtRef = useRef<number>(0);

  const hasAdFreeOrPro =
    settings.isPro || settings.adFreeUntil > Date.now();

  useEffect(() => {
    if (settings.isPro || settings.adFreeUntil <= Date.now()) return;
    const msLeft = settings.adFreeUntil - Date.now();
    // Cap timeout at 1 hour so long-lived tabs still wake cleanly without 32-bit timer overflow
    const timer = setTimeout(() => setNowTick(Date.now()), Math.min(msLeft + 500, 3_600_000));
    return () => clearTimeout(timer);
  }, [settings.isPro, settings.adFreeUntil]);

  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_TAB_KEY, navTab);
    } catch {
      // ignore
    }
  }, [navTab]);

  useEffect(() => {
    try {
      if (activeTool) sessionStorage.setItem(SESSION_TOOL_KEY, activeTool);
      else sessionStorage.removeItem(SESSION_TOOL_KEY);
    } catch {
      // ignore
    }
  }, [activeTool]);

  const devModalOpenRef = useRef(devModalOpen);
  devModalOpenRef.current = devModalOpen;
  const gdprOpenRef = useRef(gdprOpen);
  gdprOpenRef.current = gdprOpen;

  const openTool = useCallback((id: Exclude<ActiveTool, null>) => {
    setActiveTool(id);
    try {
      window.history.pushState({ quickpdfTool: id }, '');
    } catch {
      // ignore
    }
  }, []);

  const closeTool = useCallback(() => {
    setActiveTool(null);
    try {
      if (window.history.state?.quickpdfTool) {
        window.history.back();
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      window.AndroidBridge?.syncAdMobConfig?.(JSON.stringify(devConfig));
    } catch {
      // ignore
    }
  }, [devConfig]);

  useEffect(() => {
    const onPopState = () => {
      const isPriv =
        new URLSearchParams(window.location.search).get('privacy') === 'true';
      if (isPriv) {
        setShowPrivacy(true);
        return;
      }
      setShowPrivacy(false);
      if (devModalOpenRef.current) {
        setDevModalOpen(false);
        return;
      }
      if (gdprOpenRef.current) {
        setGdprOpen(false);
        return;
      }
      setActiveTool((prev) => (prev ? null : prev));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync theme & document language
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    root.lang = settings.language;
    root.dir = 'ltr';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'dark' ? '#0F172A' : '#DC2626'
      );
    }
    saveSettings(settings);
  }, [settings]);

  // Load recent local files from IndexedDB
  useEffect(() => {
    loadRecentFiles().then(setRecentFiles);
  }, []);

  // Native Android bridge listeners
  const grantReward = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    const cur = settingsRef.current;
    const usedToday = cur.dailyVideosDate === today ? cur.dailyVideosUsed : 0;
    const autoRedeemMax = pendingMaxUnlockRef.current;
    pendingMaxUnlockRef.current = false;

    if (usedToday >= 5) {
      if (autoRedeemMax && cur.points >= 10) {
        setSettings((prev) => ({ ...prev, points: Math.max(0, prev.points - 10) }));
        setCompressMaxUnlockSeq((s) => s + 1);
      }
      return;
    }

    setSettings((prev) => {
      const prevUsed = prev.dailyVideosDate === today ? prev.dailyVideosUsed : 0;
      return {
        ...prev,
        points: autoRedeemMax ? prev.points : prev.points + 10,
        dailyVideosDate: today,
        dailyVideosUsed: Math.min(5, prevUsed + 1),
      };
    });

    if (autoRedeemMax) {
      setCompressMaxUnlockSeq((s) => s + 1);
    }
  }, []);

  useEffect(() => {
    window.onQuickPdfRewardEarned = () => {
      grantReward();
    };
    window.onQuickPdfProUnlocked = (unlocked: boolean) => {
      const ok = Boolean(unlocked);
      setSettings((prev) => ({ ...prev, isPro: ok }));
      if (restorePendingRef.current) {
        restorePendingRef.current = false;
        setProFeedback(
          ok
            ? t.proActive
            : settingsRef.current.language === 'es'
            ? 'No se encontraron compras ni códigos promocionales activos en Google Play.'
            : 'No active Google Play purchase or promo code found for this account.'
        );
      }
    };
    window.onQuickPdfLocalizedPrice = (price: string) => {
      if (price) setLocalizedProPrice(price);
    };
    const nativePrice = window.AndroidBridge?.getLocalizedProPrice?.();
    if (nativePrice) setLocalizedProPrice(nativePrice);

    return () => {
      delete window.onQuickPdfRewardEarned;
      delete window.onQuickPdfProUnlocked;
      delete window.onQuickPdfLocalizedPrice;
    };
  }, [grantReward]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddSignature = useCallback((name: string, dataUrl: string) => {
    setSettings((prev) => {
      const id = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const filtered = prev.savedSignatureItems.filter((item) => item.dataUrl !== dataUrl);
      const nextItems = [{ id, name, dataUrl }, ...filtered].slice(0, 12);
      const urls = nextItems.map((i) => i.dataUrl);
      return {
        ...prev,
        savedSignatureItems: nextItems,
        savedSignatures: urls,
        savedSignature: urls[0] ?? null,
      };
    });
  }, []);

  const handleRenameSignature = useCallback((id: string, name: string) => {
    setSettings((prev) => ({
      ...prev,
      savedSignatureItems: prev.savedSignatureItems.map((item) =>
        item.id === id ? { ...item, name } : item
      ),
    }));
  }, []);

  const handleDeleteSignature = useCallback((id: string) => {
    setSettings((prev) => {
      const nextItems = prev.savedSignatureItems.filter((item) => item.id !== id);
      const urls = nextItems.map((i) => i.dataUrl);
      return {
        ...prev,
        savedSignatureItems: nextItems,
        savedSignatures: urls,
        savedSignature: urls[0] ?? null,
      };
    });
  }, []);

  const handleDeleteRecentFile = useCallback(async (id: string) => {
    await deleteRecentFile(id);
    setRecentFiles((prev) => prev.filter((x) => x.id !== id));
    setPendingSignPdf((prev) => (prev?.id === id ? null : prev));
    setEditingRecentId((prev) => (prev === id ? null : prev));
  }, []);

  const handleRenameRecentFile = useCallback(async (id: string, newName: string) => {
    const normalized = await renameRecentFile(id, newName);
    if (!normalized) return;
    setRecentFiles((prev) =>
      prev.map((x) => (x.id === id ? { ...x, name: normalized } : x))
    );
    setPendingSignPdf((prev) =>
      prev && prev.id === id ? { ...prev, name: normalized } : prev
    );
  }, []);

  const markReminderSent = useCallback((ts: number) => {
    setSettings((prev) => ({
      ...prev,
      notifications: { ...prev.notifications, lastNotifiedAt: ts },
    }));
  }, []);

  useReminderScheduler(settings.notifications, markReminderSent);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<LocalNotificationPayload>).detail;
      if (!detail) return;
      setInAppNotif(detail);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setInAppNotif(null), 5000);
    };
    window.addEventListener(LOCAL_NOTIF_EVENT, handler);
    return () => {
      window.removeEventListener(LOCAL_NOTIF_EVENT, handler);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const maybeShowInterstitial = useCallback(() => {
    actionsCountRef.current += 1;
    if (hasAdFreeOrPro) return;
    const now = Date.now();
    // Skip first completed action and initial 25s grace period for smooth first-use UX
    if (actionsCountRef.current <= 1 || now - openedAtRef.current < 25_000) {
      return;
    }
    // Balanced 90s cooldown between interstitials: healthy revenue without annoying users
    if (now - lastInterstitialAtRef.current < 90_000) {
      return;
    }
    lastInterstitialAtRef.current = now;
    if (isAndroidWebView() && window.AndroidBridge?.showInterstitial) {
      window.AndroidBridge.showInterstitial();
    } else {
      setAdModal('interstitial');
    }
  }, [hasAdFreeOrPro]);

  const handleToolComplete = useCallback(
    async (
      bytes: Uint8Array,
      filename: string,
      pageCount: number,
      tool: string
    ): Promise<string> => {
      const entry: RecentFileEntry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: filename,
        tool,
        size: bytes.byteLength,
        pageCount,
        createdAt: Date.now(),
        bytes,
      };
      await addRecentFile(entry);
      const list = await loadRecentFiles();
      setRecentFiles(list);
      maybeShowInterstitial();
      return entry.id;
    },
    [maybeShowInterstitial]
  );

  const handleWatchRewarded = (unlockMaxAfter = false) => {
    const today = new Date().toISOString().slice(0, 10);
    const usedToday =
      settings.dailyVideosDate === today ? settings.dailyVideosUsed : 0;
    if (usedToday >= 5) return;
    pendingMaxUnlockRef.current = unlockMaxAfter;
    if (isAndroidWebView() && window.AndroidBridge?.showRewardedAd) {
      window.AndroidBridge.showRewardedAd();
    } else {
      setAdModal('rewarded');
    }
  };

  const handleBuyPro = () => {
    setProFeedback(null);
    if (isAndroidWebView() && window.AndroidBridge?.buyRemoveAdsPro) {
      window.AndroidBridge.buyRemoveAdsPro();
    } else {
      updateSettings({ isPro: true });
    }
  };

  const handleRestorePro = () => {
    if (isAndroidWebView() && window.AndroidBridge?.restorePurchases) {
      restorePendingRef.current = true;
      setProFeedback(
        settings.language === 'es'
          ? 'Verificando compra o código promocional en Google Play...'
          : 'Checking Google Play purchase & promo codes...'
      );
      window.AndroidBridge.restorePurchases();
    } else {
      setProFeedback(
        settings.language === 'es'
          ? 'Disponible en la app de Google Play para verificar compras o códigos promocionales.'
          : 'Available in the Google Play Android build to verify purchases or promo codes.'
      );
    }
  };

  const openPrivacyPolicy = () => {
    setShowPrivacy(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('privacy', 'true');
      window.history.pushState(null, '', url.pathname + url.search);
    } catch {
      // ignore
    }
  };

  const closePrivacyPolicy = () => {
    setShowPrivacy(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('privacy');
      window.history.pushState(null, '', url.pathname + url.search);
    } catch {
      // ignore
    }
  };

  const tools = [
    {
      id: 'merge' as const,
      title: t.toolMergeTitle,
      desc: t.toolMergeDesc,
      icon: FilePlus2,
      accent: 'bg-red-600 text-white',
    },
    {
      id: 'compress' as const,
      title: t.toolCompressTitle,
      desc: t.toolCompressDesc,
      icon: FileDown,
      accent: 'bg-emerald-600 text-white',
    },
    {
      id: 'sign' as const,
      title: t.toolSignTitle,
      desc: t.toolSignDesc,
      icon: FileSignature,
      accent: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
    },
    {
      id: 'img2pdf' as const,
      title: t.toolImg2PdfTitle,
      desc: t.toolImg2PdfDesc,
      icon: ImagePlus,
      accent: 'bg-amber-600 text-white',
    },
    {
      id: 'split' as const,
      title: t.toolSplitTitle,
      desc: t.toolSplitDesc,
      icon: Scissors,
      accent: 'bg-indigo-600 text-white',
    },
    {
      id: 'pdf2img' as const,
      title: t.toolPdf2ImgTitle,
      desc: t.toolPdf2ImgDesc,
      icon: Images,
      accent: 'bg-cyan-600 text-white',
    },
    {
      id: 'watermark' as const,
      title: t.toolWatermarkTitle,
      desc: t.toolWatermarkDesc,
      icon: Stamp,
      accent: 'bg-rose-600 text-white',
    },
  ];

  const renderToolWorkspace = () => {
    switch (activeTool) {
      case 'merge':
        return (
          <MergeTool
            t={t}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      case 'compress':
        return (
          <CompressTool
            t={t}
            defaultLevel={settings.defaultCompression}
            hasAdFreeOrPro={hasAdFreeOrPro}
            points={settings.points}
            maxUnlockSeq={compressMaxUnlockSeq}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onSpendPoints={(cost) => {
              if (settings.points < cost) return false;
              updateSettings({ points: settings.points - cost });
              return true;
            }}
            onWatchRewarded={() => handleWatchRewarded(true)}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      case 'sign':
        return (
          <SignTool
            t={t}
            savedSignatureItems={settings.savedSignatureItems}
            recentFiles={recentFiles}
            initialPdf={pendingSignPdf}
            onConsumeInitialPdf={() => setPendingSignPdf(null)}
            onAddSignature={handleAddSignature}
            onRenameSignature={handleRenameSignature}
            onDeleteSignature={handleDeleteSignature}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      case 'img2pdf':
        return (
          <ImagesToPdfTool
            t={t}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      case 'split':
        return (
          <SplitRotateTool
            t={t}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      case 'pdf2img':
        return (
          <PdfToImagesTool
            t={t}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onBack={closeTool}
            onActionDone={maybeShowInterstitial}
          />
        );
      case 'watermark':
        return (
          <WatermarkTool
            t={t}
            recentFiles={recentFiles}
            onDeleteRecent={handleDeleteRecentFile}
            onRenameRecent={handleRenameRecentFile}
            onBack={closeTool}
            onComplete={handleToolComplete}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#E9EEF5] text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Fixed Top Bar + Full-Width Adaptive Banner (page scrolls underneath) */}
      <header className="sticky top-0 z-30 border-b border-slate-300/80 bg-white/95 shadow-xs backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/95 pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand icon + wordmark */}
          <button
            type="button"
            onClick={() => {
              setShowPrivacy(false);
              setActiveTool(null);
              setNavTab('tools');
            }}
            className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src="/icon.svg"
              alt=""
              className="h-7 w-7 rounded-lg shrink-0 shadow-sm"
            />
            <span>{t.appName}</span>
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => {
                setShowPrivacy(false);
                setActiveTool(null);
                setNavTab('tools');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                navTab === 'tools' && !showPrivacy
                  ? 'text-red-600 font-semibold dark:text-red-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.navTools}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPrivacy(false);
                setActiveTool(null);
                setNavTab('recent');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                navTab === 'recent' && !showPrivacy
                  ? 'text-red-600 font-semibold dark:text-red-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.navRecent}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPrivacy(false);
                setActiveTool(null);
                setNavTab('settings');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                navTab === 'settings' && !showPrivacy
                  ? 'text-red-600 font-semibold dark:text-red-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.navSettings}
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowPrivacy(false);
                setActiveTool(null);
                setNavTab('settings');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{settings.isPro ? t.tabPro : t.buyPro}</span>
            </button>
          </div>
        </div>
        <AdaptiveBanner t={t} hidden={hasAdFreeOrPro} />
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 pb-32 md:pb-12">
        {!isOnline && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            {t.offlineNotice}
          </div>
        )}

        {showPrivacy ? (
          <PrivacyView t={t} onBack={closePrivacyPolicy} />
        ) : activeTool ? (
          <WorkspaceErrorBoundary
            key={activeTool}
            fallbackMsg={t.errProcess}
            backLabel={t.back}
            onReset={() => setActiveTool(null)}
          >
            {renderToolWorkspace()}
          </WorkspaceErrorBoundary>
        ) : navTab === 'tools' ? (
          <div className="space-y-6">
            {/* Hero */}
            <section className="rounded-3xl border border-slate-300/80 bg-white p-5 sm:p-7 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-lg dark:shadow-black/25">
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {t.offlineBadge}
              </p>
              <h1 className="mt-1.5 max-w-2xl font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                {t.heroTitle}
              </h1>
              <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
                {t.heroSubtitle}
              </p>
            </section>

            {/* 7 PDF Tools Grid */}
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {t.toolsHeading}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {tools.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool.id)}
                      className="flex min-h-[84px] items-start gap-3.5 rounded-2xl border border-slate-300/80 bg-white p-4 text-left shadow-sm transition hover:border-red-400 hover:shadow-md active:scale-[0.99] dark:border-slate-700/80 dark:bg-slate-800/90 dark:shadow-black/20 dark:hover:border-red-500/70"
                    >
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tool.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {tool.title}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {tool.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : navTab === 'recent' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {t.recentHeading}
              </h2>
              {recentFiles.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearRecentFiles();
                    setRecentFiles([]);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.clearRecent}
                </button>
              )}
            </div>

            {recentFiles.length === 0 ? (
              <div className="rounded-2xl border border-slate-300/80 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-300">
                {t.recentEmpty}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 rounded-2xl border border-slate-300/80 bg-white shadow-sm dark:divide-slate-700/80 dark:border-slate-700/80 dark:bg-slate-800/90">
                {recentFiles.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 p-4"
                  >
                    <div className="min-w-0 w-full">
                      {editingRecentId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <div className="flex min-h-[40px] flex-1 items-center overflow-hidden rounded-xl border border-red-500 bg-white dark:bg-slate-800">
                            <input
                              type="text"
                              autoFocus
                              value={editingRecentName}
                              onChange={(e) => setEditingRecentName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleRenameRecentFile(item.id, editingRecentName);
                                  setEditingRecentId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingRecentId(null);
                                }
                              }}
                              placeholder={t.renamePdfLabel}
                              className="h-full w-full bg-transparent px-3 py-1.5 text-sm font-semibold text-slate-900 outline-none dark:text-white"
                            />
                            <span className="shrink-0 bg-slate-100 px-2.5 py-2 font-mono-num text-xs font-bold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                              .pdf
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              handleRenameRecentFile(item.id, editingRecentName);
                              setEditingRecentId(null);
                            }}
                            aria-label={t.renamePdfLabel}
                            className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1 text-sm font-semibold leading-snug text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">
                            {item.name}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecentId(item.id);
                              setEditingRecentName(item.name.replace(/\.pdf$/i, ''));
                            }}
                            aria-label={t.renamePdfLabel}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {item.tool} · {formatBytes(item.size)} · {item.pageCount}{' '}
                        {t.pagesCount}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingSignPdf(item);
                          setShowPrivacy(false);
                          openTool('sign');
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <FileSignature className="h-3.5 w-3.5 text-red-600" />
                        {t.signActionShort}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveFileLocally(item.bytes, item.name)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.savePdf}
                      </button>
                      <button
                        type="button"
                        onClick={() => shareFileLocally(item.bytes, item.name)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        {t.sharePdf}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRecentFile(item.id)}
                        aria-label={t.remove}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <SettingsView
            t={t}
            settings={settings}
            devConfig={devConfig}
            localizedProPrice={localizedProPrice}
            hasAdFreeOrPro={hasAdFreeOrPro}
            onUpdateSettings={updateSettings}
            onResetSettings={() => setSettings(getDefaultSettings())}
            onBuyPro={handleBuyPro}
            onRestorePro={handleRestorePro}
            proFeedback={proFeedback}
            onWatchRewarded={() => handleWatchRewarded(false)}
            onRedeemPoints={(cost, durationMs) => {
              if (settings.points < cost) return;
              const base = Math.max(Date.now(), settings.adFreeUntil);
              updateSettings({
                points: settings.points - cost,
                adFreeUntil: base + durationMs,
              });
            }}
            onOpenPrivacy={openPrivacyPolicy}
            onOpenGdpr={() => {
              if (isAndroidWebView() && window.AndroidBridge?.openGdprConsent) {
                window.AndroidBridge.openGdprConsent();
              } else {
                setGdprOpen(true);
              }
            }}
            onOpenDevMenu={() => setDevModalOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-300/80 bg-white/95 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/95 pb-safe">
        <div className="grid h-14 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => {
              setShowPrivacy(false);
              setActiveTool(null);
              setNavTab('tools');
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              navTab === 'tools' && !showPrivacy
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Wrench className="h-5 w-5" />
            <span className="mt-0.5 text-[11px] font-semibold truncate max-w-[96px]">
              {t.navTools}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPrivacy(false);
              setActiveTool(null);
              setNavTab('recent');
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              navTab === 'recent' && !showPrivacy
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Clock className="h-5 w-5" />
            <span className="mt-0.5 text-[11px] font-semibold truncate max-w-[96px]">
              {t.navRecent}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPrivacy(false);
              setActiveTool(null);
              setNavTab('settings');
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              navTab === 'settings' && !showPrivacy
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <SettingsIcon className="h-5 w-5" />
            <span className="mt-0.5 text-[11px] font-semibold truncate max-w-[96px]">
              {t.navSettings}
            </span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <GdprConsentModal
        t={t}
        open={gdprOpen}
        onSelect={(choice) => {
          updateSettings({ gdprConsent: choice });
          setGdprOpen(false);
        }}
        onClose={() => setGdprOpen(false)}
      />

      <DevStudioModal
        open={devModalOpen}
        onClose={() => setDevModalOpen(false)}
        devConfig={devConfig}
        onUpdateDevConfig={(cfg) => {
          setDevConfig(cfg);
          saveDevConfig(cfg);
          try {
            window.AndroidBridge?.syncAdMobConfig?.(JSON.stringify(cfg));
          } catch {
            // ignore
          }
        }}
        currentLang={settings.language}
        onTriggerInterstitialTest={() => {
          if (isAndroidWebView() && window.AndroidBridge?.showInterstitial) {
            window.AndroidBridge.showInterstitial();
          } else {
            setAdModal('interstitial');
          }
        }}
        onTriggerRewardedTest={() => {
          pendingMaxUnlockRef.current = false;
          if (isAndroidWebView() && window.AndroidBridge?.showRewardedAd) {
            window.AndroidBridge.showRewardedAd();
          } else {
            setAdModal('rewarded');
          }
        }}
      />

      <AdSimulationModal
        t={t}
        mode={adModal}
        onClose={() => {
          pendingMaxUnlockRef.current = false;
          setAdModal(null);
        }}
        onRewardComplete={grantReward}
      />

      {inAppNotif && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-[60] flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-2xl border border-slate-300 bg-white p-3.5 shadow-2xl shadow-slate-900/20 dark:border-slate-600 dark:bg-slate-800 dark:shadow-black/50 md:left-auto md:right-4 md:bottom-4 md:translate-x-0"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white break-words">
              {inAppNotif.title}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 break-words">
              {inAppNotif.body}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setInAppNotif(null)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label={t.adClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import { isAndroidWebView } from '../services/nativeBridge';

interface AdaptiveBannerProps {
  t: TranslationStrings;
  hidden: boolean;
}

export const AdaptiveBanner: React.FC<AdaptiveBannerProps> = ({ t, hidden }) => {
  useEffect(() => {
    window.AndroidBridge?.showBanner?.(!hidden);
  }, [hidden]);

  if (hidden) return null;

  // In Android WebView, native AdView is anchored directly below the 56px top bar;
  // reserve the exact height inside the sticky header so scrolled page content passes cleanly underneath.
  if (isAndroidWebView()) {
    return <div className="h-[52px] w-full shrink-0" aria-hidden="true" />;
  }

  return (
    <div className="w-full border-t border-slate-200/80 bg-slate-100/95 dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex h-[52px] max-w-4xl items-center justify-center px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="inline-flex max-w-full items-center justify-center gap-2 rounded-lg border border-slate-200/90 bg-white/80 px-4 py-1.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <span className="truncate font-medium">
            {t.adSimulationTitle} · Banner Adaptable Centrado
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-slate-400 shrink-0">
            AdMob
          </span>
        </div>
      </div>
    </div>
  );
};

interface AdModalProps {
  t: TranslationStrings;
  mode: 'interstitial' | 'rewarded' | null;
  onClose: () => void;
  onRewardComplete?: () => void;
}

export const AdSimulationModal: React.FC<AdModalProps> = ({
  t,
  mode,
  onClose,
  onRewardComplete,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    if (!mode) return;
    setSecondsLeft(mode === 'rewarded' ? 5 : 2);
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode]);

  if (!mode) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {t.adSimulationTitle} ({mode === 'rewarded' ? 'Bonificado' : 'Intersticial'})
          </span>
          {secondsLeft === 0 && (
            <button
              type="button"
              onClick={() => {
                if (mode === 'rewarded') onRewardComplete?.();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              aria-label={t.adClose}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center dark:border-slate-700 dark:bg-slate-950">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {t.adSimulationDesc}
          </p>
        </div>

        <button
          type="button"
          disabled={secondsLeft > 0}
          onClick={() => {
            if (mode === 'rewarded') onRewardComplete?.();
            onClose();
          }}
          className="w-full min-h-[46px] rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
        >
          {secondsLeft > 0 ? `${t.adClose} (${secondsLeft}s)` : t.adClose}
        </button>
      </div>
    </div>
  );
};

interface GdprModalProps {
  t: TranslationStrings;
  open: boolean;
  onSelect: (choice: 'all' | 'essential') => void;
  onClose: () => void;
}

export const GdprConsentModal: React.FC<GdprModalProps> = ({
  t,
  open,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="h-5 w-5 text-red-600" />
            {t.gdprTitle}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.gdprDesc}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onSelect('essential')}
            className="min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200"
          >
            {t.gdprEssential}
          </button>
          <button
            type="button"
            onClick={() => onSelect('all')}
            className="min-h-[44px] rounded-xl bg-red-600 px-3 text-xs font-bold text-white"
          >
            {t.gdprAccept}
          </button>
        </div>
      </div>
    </div>
  );
};

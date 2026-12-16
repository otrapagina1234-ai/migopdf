import React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { TranslationStrings } from '../i18n';

interface PrivacyViewProps {
  t: TranslationStrings;
  onBack: () => void;
}

export const PrivacyView: React.FC<PrivacyViewProps> = ({ t, onBack }) => {
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.back}
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-6 w-6 text-red-600 shrink-0" />
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {t.privacyTitle} — {t.appName}
          </h1>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {t.privacyBody.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>
      </div>
    </div>
  );
};

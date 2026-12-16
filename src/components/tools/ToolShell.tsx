import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import { formatBytes } from '../../services/pdfEngine';
import { normalizePdfFilename } from '../../services/storage';

interface ToolShellProps {
  title: string;
  subtitle: string;
  t: TranslationStrings;
  onBack: () => void;
  progress: number | null;
  error: string | null;
  result?: {
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    extraSummary?: string;
  } | null;
  onSaveResult?: (resolvedFilename?: string) => void;
  onShareResult?: (resolvedFilename?: string) => void;
  onRenameResult?: (newFilename: string) => void;
  onDeleteResult?: () => void;
  feedbackMsg?: string | null;
  children: React.ReactNode;
}

export const ToolShell: React.FC<ToolShellProps> = ({
  title,
  subtitle,
  t,
  onBack,
  progress,
  error,
  result,
  onSaveResult,
  onShareResult,
  onRenameResult,
  onDeleteResult,
  feedbackMsg,
  children,
}) => {
  const [nameDraft, setNameDraft] = useState('');
  const resultRef = useRef<HTMLDivElement | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!result) {
      setNameDraft('');
      return;
    }
    setNameDraft(result.filename.replace(/\.pdf$/i, ''));
    const timer = setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [result]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => clearTimeout(timer);
  }, [error]);

  const resolveCurrentFilename = (): string => {
    if (!result) return '';
    return normalizePdfFilename(nameDraft, result.filename);
  };

  const commitRename = (): string => {
    if (!result) return '';
    const nextName = resolveCurrentFilename();
    setNameDraft(nextName.replace(/\.pdf$/i, ''));
    if (onRenameResult && nextName !== result.filename) {
      onRenameResult(nextName);
    }
    return nextName;
  };

  const hasPendingRename = Boolean(
    result &&
      nameDraft.trim().length > 0 &&
      normalizePdfFilename(nameDraft, result.filename) !== result.filename
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          <span className="whitespace-nowrap">{t.back}</span>
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {subtitle}
          </p>
        </div>
      </div>

      {progress !== null && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 mb-2">
            <span>{t.processing}</span>
            <span className="font-mono-num">{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div
          ref={errorRef}
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div
          ref={resultRef}
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30 space-y-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                {t.doneTitle}
              </div>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                {formatBytes(result.bytes.byteLength)} · {result.pageCount} {t.pagesCount}
              </div>
              {result.extraSummary && (
                <div className="mt-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300 font-mono-num">
                  {result.extraSummary}
                </div>
              )}
            </div>
            {onDeleteResult && (
              <button
                type="button"
                onClick={onDeleteResult}
                aria-label={t.remove}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          {onRenameResult ? (
            <div className="space-y-1">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <Pencil className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                <span>{t.renamePdfLabel}</span>
              </label>
              <div className="flex items-center gap-1.5">
                <div className="flex min-h-[42px] flex-1 items-center overflow-hidden rounded-xl border border-emerald-300 bg-white focus-within:border-emerald-600 dark:border-emerald-800 dark:bg-slate-900">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRename();
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder={t.renamePdfLabel}
                    className="h-full w-full bg-transparent px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:text-slate-100"
                  />
                  <span className="shrink-0 bg-slate-100 px-2.5 py-2.5 font-mono-num text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    .pdf
                  </span>
                </div>
                {hasPendingRename && (
                  <button
                    type="button"
                    onClick={() => commitRename()}
                    aria-label={t.renamePdfLabel}
                    className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-700 dark:text-slate-200 font-mono-num truncate">
              {result.filename}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                const finalName = commitRename();
                onSaveResult?.(finalName);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 active:scale-[0.98]"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.savePdf}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const finalName = commitRename();
                onShareResult?.(finalName);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.sharePdf}</span>
            </button>
          </div>

          {feedbackMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {feedbackMsg}
            </p>
          )}
        </div>
      )}

      {children}
    </div>
  );
};

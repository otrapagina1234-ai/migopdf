import React, { useEffect, useState } from 'react';
import { ArrowRight, FileDown, Info, Lock, Sparkles } from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  compressPdf,
  formatBytes,
  getPdfPageCount,
  type CompressionLevel,
  type CompressResult,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
} from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

interface CompressToolProps {
  t: TranslationStrings;
  defaultLevel: CompressionLevel;
  hasAdFreeOrPro: boolean;
  points: number;
  maxUnlockSeq?: number;
  recentFiles?: RecentFileEntry[];
  onDeleteRecent?: (id: string) => void;
  onRenameRecent?: (id: string, newName: string) => void;
  onSpendPoints: (cost: number) => boolean;
  onWatchRewarded: () => void;
  onBack: () => void;
  onComplete: (
    bytes: Uint8Array,
    filename: string,
    pageCount: number,
    tool: string
  ) => Promise<string | void> | void;
}

interface LevelTheme {
  dot: string;
  unselected: string;
  selected: string;
  sizeText: string;
  summaryText: string;
  cta: string;
}

const LEVEL_THEMES: Record<CompressionLevel, LevelTheme> = {
  soft: {
    dot: 'bg-emerald-500',
    unselected:
      'border-emerald-200 bg-emerald-50/40 text-emerald-900 hover:bg-emerald-50/80 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200',
    selected:
      'border-2 border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-100',
    sizeText: 'text-emerald-700 dark:text-emerald-300 font-bold',
    summaryText: 'text-emerald-700 dark:text-emerald-400',
    cta: 'bg-emerald-600 hover:bg-emerald-700',
  },
  balanced: {
    dot: 'bg-blue-500',
    unselected:
      'border-blue-200 bg-blue-50/40 text-blue-900 hover:bg-blue-50/80 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-blue-200',
    selected:
      'border-2 border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/45 dark:text-blue-100',
    sizeText: 'text-blue-700 dark:text-blue-300 font-bold',
    summaryText: 'text-blue-700 dark:text-blue-400',
    cta: 'bg-blue-600 hover:bg-blue-700',
  },
  max: {
    dot: 'bg-red-600',
    unselected:
      'border-red-200 bg-red-50/40 text-red-900 hover:bg-red-50/80 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-200',
    selected:
      'border-2 border-red-600 bg-red-50 text-red-800 ring-2 ring-red-500/20 dark:border-red-500 dark:bg-red-950/45 dark:text-red-100',
    sizeText: 'text-red-700 dark:text-red-300 font-bold',
    summaryText: 'text-red-700 dark:text-red-400',
    cta: 'bg-red-600 hover:bg-red-700',
  },
};

export const CompressTool: React.FC<CompressToolProps> = ({
  t,
  defaultLevel,
  hasAdFreeOrPro,
  points,
  maxUnlockSeq = 0,
  recentFiles = [],
  onDeleteRecent,
  onRenameRecent,
  onSpendPoints,
  onWatchRewarded,
  onBack,
  onComplete,
}) => {
  const [file, setFile] = useState<{
    name: string;
    bytes: Uint8Array;
    pageCount: number;
    recentId?: string;
  } | null>(null);
  const [singleMaxUnlocked, setSingleMaxUnlocked] = useState(false);
  const [level, setLevel] = useState<CompressionLevel>(
    defaultLevel === 'max' && !hasAdFreeOrPro ? 'balanced' : defaultLevel
  );
  const [estimates, setEstimates] = useState<
    Partial<Record<CompressionLevel, CompressResult>>
  >({});
  const [estimatingLevel, setEstimatingLevel] =
    useState<CompressionLevel | null>(null);
  const [showMaxExplain, setShowMaxExplain] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    extraSummary: string;
    createdId?: string;
  } | null>(null);

  useEffect(() => {
    if (maxUnlockSeq <= 0) return;
    setSingleMaxUnlocked(true);
    setLevel('max');
    setShowMaxExplain(false);
  }, [maxUnlockSeq]);

  useEffect(() => {
    if (!file) {
      setEstimates({});
      setEstimatingLevel(null);
      return;
    }
    let active = true;
    setEstimates({});
    const order: CompressionLevel[] = ['soft', 'balanced', 'max'];

    (async () => {
      for (const lv of order) {
        if (!active) break;
        setEstimatingLevel(lv);
        try {
          const res = await compressPdf(file.bytes, lv);
          if (!active) break;
          setEstimates((prev) => ({ ...prev, [lv]: res }));
        } catch {
          // leave this level uncached if estimation fails
        }
      }
      if (active) setEstimatingLevel(null);
    })();

    return () => {
      active = false;
    };
  }, [file]);

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    setResult(null);
    setFeedback(null);
    setShowMaxExplain(false);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pageCount = await getPdfPageCount(bytes);
      setFile({ name: f.name, bytes, pageCount });
    } catch {
      setError(t.errLoadPdf);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectRecent = async (entry: RecentFileEntry) => {
    setError(null);
    setShowMaxExplain(false);
    try {
      const safeBytes = entry.bytes.slice();
      const pageCount = await getPdfPageCount(safeBytes);
      setResult(null);
      setFeedback(null);
      setFile({ name: entry.name, bytes: safeBytes, pageCount, recentId: entry.id });
    } catch {
      setError(t.errLoadPdf);
    }
  };

  const handleCompress = async () => {
    if (!file) return;
    setError(null);
    setFeedback(null);
    try {
      setProgress(15);
      const cached = estimates[level];
      const res =
        cached ?? (await compressPdf(file.bytes, level, (pct) => setProgress(pct)));
      setProgress(95);
      const filename = generateSequentialPdfName(
        file.name,
        'compressed',
        recentFiles.map((r) => r.name)
      );
      const summary = `${t.compressSaved}: ${formatBytes(res.originalSize)} → ${formatBytes(
        res.compressedSize
      )} · -${res.savingsPercent}%`;
      if (level === 'max' && !hasAdFreeOrPro) {
        setSingleMaxUnlocked(false);
        setLevel('balanced');
      }
      const createdId = await onComplete(
        res.bytes,
        filename,
        res.pageCount,
        t.toolCompressTitle
      );
      setResult({
        bytes: res.bytes,
        filename,
        pageCount: res.pageCount,
        extraSummary: summary,
        createdId: typeof createdId === 'string' ? createdId : undefined,
      });
    } catch {
      setError(t.errProcess);
    } finally {
      setTimeout(() => setProgress(null), 250);
    }
  };

  const maxUnlocked = hasAdFreeOrPro || singleMaxUnlocked;
  const levels: { id: CompressionLevel; label: string; locked?: boolean }[] = [
    { id: 'soft', label: t.compressSoft },
    { id: 'balanced', label: t.compressBalanced },
    { id: 'max', label: t.compressMax, locked: !maxUnlocked },
  ];
  const activeEstimate = estimates[level];
  const activeTheme = LEVEL_THEMES[level];

  return (
    <ToolShell
      title={t.toolCompressTitle}
      subtitle={t.toolCompressDesc}
      t={t}
      onBack={onBack}
      progress={progress}
      error={error}
      result={result}
      feedbackMsg={feedback}
      onSaveResult={async (resolvedFilename) => {
        if (!result) return;
        const targetName = resolvedFilename || result.filename;
        await saveFileLocally(result.bytes, targetName);
        setFeedback(t.savedSuccess);
        setFile(null);
      }}
      onShareResult={async (resolvedFilename) => {
        if (!result) return;
        const targetName = resolvedFilename || result.filename;
        const st = await shareFileLocally(result.bytes, targetName);
        if (st === 'shared') setFeedback(t.shareSuccess);
        else if (st === 'saved') setFeedback(t.savedSuccess);
      }}
      onRenameResult={(newName) => {
        setResult((prev) => (prev ? { ...prev, filename: newName } : null));
        if (result?.createdId) {
          onRenameRecent?.(result.createdId, newName);
        }
      }}
      onDeleteResult={
        result?.createdId && onDeleteRecent
          ? () => {
              onDeleteRecent(result.createdId!);
              setResult(null);
              setFeedback(null);
            }
          : undefined
      }
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
          <FileDown className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">{t.selectPdf}</span>
          <input
            type="file"
            accept="application/pdf"
            onChange={handleSelect}
            className="hidden"
          />
        </label>

        <RecentPdfPicker
          t={t}
          recentFiles={recentFiles}
          activeId={file?.recentId}
          onSelect={handleSelectRecent}
          onDelete={
            onDeleteRecent
              ? (id) => {
                  onDeleteRecent(id);
                  if (file?.recentId === id) {
                    setFile((prev) => (prev ? { ...prev, recentId: undefined } : null));
                  }
                }
              : undefined
          }
        />

        {file && (
          <>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200 font-mono-num">
              <div className="font-sans text-sm font-semibold break-words [overflow-wrap:anywhere] text-slate-900 dark:text-white">
                {file.name}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {formatBytes(file.bytes.byteLength)} · {file.pageCount} {t.pagesCount}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                {activeEstimate ? (
                  <span className={`font-bold ${activeTheme.summaryText}`}>
                    {t.compressOutputEst}: {formatBytes(activeEstimate.compressedSize)} (-
                    {activeEstimate.savingsPercent}%)
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    {t.compressCalculating}
                  </span>
                )}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t.compressLevel}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {levels.map((lv) => {
                  const est = estimates[lv.id];
                  const isSelected = level === lv.id;
                  const theme = LEVEL_THEMES[lv.id];
                  return (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => {
                        if (!lv.locked) {
                          setLevel(lv.id);
                          setShowMaxExplain(false);
                        } else if (points >= 10 && onSpendPoints(10)) {
                          setSingleMaxUnlocked(true);
                          setLevel('max');
                          setShowMaxExplain(false);
                        } else {
                          setShowMaxExplain(true);
                        }
                      }}
                      className={`min-h-[72px] rounded-xl border px-2 py-2 text-xs font-semibold transition flex flex-col items-center justify-center gap-1 ${
                        isSelected
                          ? theme.selected
                          : lv.locked
                          ? 'border-dashed border-red-300 bg-red-50/30 text-slate-600 dark:border-red-900/60 dark:bg-red-950/15 dark:text-slate-300'
                          : theme.unselected
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 max-w-full">
                        {lv.locked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-red-500 dark:text-red-400" />
                        ) : (
                          <span className={`h-2 w-2 shrink-0 rounded-full ${theme.dot}`} />
                        )}
                        <span className="truncate">{lv.label}</span>
                      </span>
                      <span
                        className={`font-mono-num text-[11px] leading-tight ${
                          est
                            ? theme.sizeText
                            : 'text-slate-400 dark:text-slate-500 font-normal'
                        }`}
                      >
                        {est
                          ? `${formatBytes(est.compressedSize)} · -${est.savingsPercent}%`
                          : estimatingLevel === lv.id || !est
                          ? t.compressCalculating
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!maxUnlocked && (
                <div
                  className={`mt-2.5 flex flex-col gap-2 rounded-xl px-3 py-2.5 text-xs transition ${
                    showMaxExplain
                      ? 'border border-amber-400 bg-amber-100/90 text-amber-950 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-100'
                      : 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-start gap-1.5 leading-snug">
                      <Info className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300 mt-0.5" />
                      <span>
                        {showMaxExplain ? t.compressMaxExplain : t.compressProHint} ·{' '}
                        <span className="font-mono-num font-bold">{points} pts</span>
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {points >= 10 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onSpendPoints(10)) {
                            setSingleMaxUnlocked(true);
                            setLevel('max');
                            setShowMaxExplain(false);
                          }
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900"
                      >
                        {t.compressUnlock10Pts}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onWatchRewarded}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {t.rewardsWatchAd}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={progress !== null}
              onClick={handleCompress}
              className={`w-full min-h-[48px] rounded-xl px-5 py-3 text-sm font-bold text-white transition disabled:opacity-40 active:scale-[0.98] ${activeTheme.cta}`}
            >
              {t.compressAction}
            </button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

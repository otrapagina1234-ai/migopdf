import React, { useState } from 'react';
import {
  Check,
  RotateCw,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  getPdfPageCount,
  renderPdfThumbnails,
  splitAndRotatePdf,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
} from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

interface PageState {
  pageIndex: number;
  thumbUrl: string;
  selected: boolean;
  rotationOffset: number;
}

interface SplitRotateToolProps {
  t: TranslationStrings;
  recentFiles?: RecentFileEntry[];
  onDeleteRecent?: (id: string) => void;
  onRenameRecent?: (id: string, newName: string) => void;
  onBack: () => void;
  onComplete: (
    bytes: Uint8Array,
    filename: string,
    pageCount: number,
    tool: string
  ) => Promise<string | void> | void;
}

export const SplitRotateTool: React.FC<SplitRotateToolProps> = ({
  t,
  recentFiles = [],
  onDeleteRecent,
  onRenameRecent,
  onBack,
  onComplete,
}) => {
  const [pdfData, setPdfData] = useState<{
    name: string;
    bytes: Uint8Array;
    recentId?: string;
  } | null>(null);
  const [pages, setPages] = useState<PageState[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    createdId?: string;
  } | null>(null);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    try {
      setProgress(10);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pageCount = await getPdfPageCount(bytes);
      let thumbs: { pageIndex: number; dataUrl: string }[] = [];
      try {
        thumbs = await renderPdfThumbnails(bytes, 190, (p) => setProgress(p));
      } catch {
        thumbs = Array.from({ length: pageCount }, (_, idx) => ({
          pageIndex: idx,
          dataUrl: '',
        }));
      }
      setResult(null);
      setFeedback(null);
      setPdfData({ name: f.name, bytes });
      setPages(
        thumbs.map((th) => ({
          pageIndex: th.pageIndex,
          thumbUrl: th.dataUrl,
          selected: false,
          rotationOffset: 0,
        }))
      );
    } catch {
      setError(t.errLoadPdf);
    } finally {
      setProgress(null);
      e.target.value = '';
    }
  };

  const handleSelectRecent = async (entry: RecentFileEntry) => {
    setError(null);
    try {
      setProgress(10);
      const safeBytes = entry.bytes.slice();
      const pageCount = await getPdfPageCount(safeBytes);
      let thumbs: { pageIndex: number; dataUrl: string }[] = [];
      try {
        thumbs = await renderPdfThumbnails(safeBytes, 190, (p) => setProgress(p));
      } catch {
        thumbs = Array.from({ length: pageCount }, (_, idx) => ({
          pageIndex: idx,
          dataUrl: '',
        }));
      }
      setResult(null);
      setFeedback(null);
      setPdfData({ name: entry.name, bytes: safeBytes, recentId: entry.id });
      setPages(
        thumbs.map((th) => ({
          pageIndex: th.pageIndex,
          thumbUrl: th.dataUrl,
          selected: false,
          rotationOffset: 0,
        }))
      );
    } catch {
      setError(t.errLoadPdf);
    } finally {
      setProgress(null);
    }
  };

  const exportPages = async (
    targetPages: PageState[],
    suffix: string
  ): Promise<boolean> => {
    if (!pdfData) return false;
    if (targetPages.length === 0) {
      setError(t.errNoPages);
      return false;
    }
    setError(null);
    setFeedback(null);
    try {
      setProgress(10);
      const out = await splitAndRotatePdf(
        pdfData.bytes,
        targetPages.map((p) => ({
          pageIndex: p.pageIndex,
          rotationOffset: p.rotationOffset,
        })),
        (pct) => setProgress(pct)
      );
      const filename = generateSequentialPdfName(
        pdfData.name,
        suffix,
        recentFiles.map((r) => r.name)
      );
      const createdId = await onComplete(out.bytes, filename, out.pageCount, t.toolSplitTitle);
      setResult({
        bytes: out.bytes,
        filename,
        pageCount: out.pageCount,
        createdId: typeof createdId === 'string' ? createdId : undefined,
      });
      return true;
    } catch {
      setError(t.errProcess);
      return false;
    } finally {
      setTimeout(() => setProgress(null), 250);
    }
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  const handleDeleteSelected = async () => {
    if (selectedCount === 0) {
      setError(t.errNoPages);
      return;
    }
    const remaining = pages.filter((p) => !p.selected);
    if (remaining.length === 0) {
      setError(t.errNoPages);
      return;
    }
    const ok = await exportPages(remaining, 'trimmed');
    if (ok) {
      setPages(remaining);
    }
  };

  return (
    <ToolShell
      title={t.toolSplitTitle}
      subtitle={t.toolSplitDesc}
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
        setPdfData(null);
        setPages([]);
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
            <Scissors className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{t.selectPdf}</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={handleSelectPdf}
              className="hidden"
            />
          </label>

          {pages.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: true })))
                }
                className="min-h-[38px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {t.splitSelectAll}
              </button>
              <button
                type="button"
                onClick={() =>
                  setPages((prev) => prev.map((p) => ({ ...p, selected: false })))
                }
                className="min-h-[38px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {t.splitClearSelection}
              </button>
            </div>
          )}
        </div>

        <RecentPdfPicker
          t={t}
          recentFiles={recentFiles}
          activeId={pdfData?.recentId}
          onSelect={handleSelectRecent}
          onDelete={
            onDeleteRecent
              ? (id) => {
                  onDeleteRecent(id);
                  if (pdfData?.recentId === id) {
                    setPdfData((prev) => (prev ? { ...prev, recentId: undefined } : null));
                  }
                }
              : undefined
          }
        />

        {pages.length > 0 && (
          <>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.splitHint} · <span className="font-mono-num">{selectedCount}/{pages.length}</span> {t.selectedCount}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {pages.map((p) => (
                <div
                  key={p.pageIndex}
                  className={`rounded-xl border p-2 transition ${
                    p.selected
                      ? 'border-2 border-red-600 ring-2 ring-red-500/25 bg-red-50 shadow-sm dark:border-red-500 dark:bg-red-950/35'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setPages((prev) =>
                        prev.map((x) =>
                          x.pageIndex === p.pageIndex
                            ? { ...x, selected: !x.selected }
                            : x
                        )
                      )
                    }
                    className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-white flex items-center justify-center"
                  >
                    {p.thumbUrl ? (
                      <img
                        src={p.thumbUrl}
                        alt={`${t.pageLabel} ${p.pageIndex + 1}`}
                        style={{ transform: `rotate(${p.rotationOffset}deg)` }}
                        className="max-h-full max-w-full object-contain transition-transform"
                      />
                    ) : (
                      <span
                        style={{ transform: `rotate(${p.rotationOffset}deg)` }}
                        className="font-mono-num text-sm font-bold text-slate-500 transition-transform"
                      >
                        {t.pageLabel} {p.pageIndex + 1}
                      </span>
                    )}
                    {p.selected && (
                      <span className="pointer-events-none absolute inset-0 rounded-lg border-2 border-red-600/80 bg-red-600/10" />
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/85 px-2 py-0.5 text-[11px] font-bold text-white font-mono-num">
                      {p.pageIndex + 1}
                    </span>
                    <span
                      className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg shadow transition ${
                        p.selected
                          ? 'bg-red-600 text-white'
                          : 'border-2 border-slate-400 bg-white/95 text-transparent dark:border-slate-500 dark:bg-slate-900/90'
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[3]" />
                    </span>
                  </button>

                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((x) =>
                            x.pageIndex === p.pageIndex
                              ? { ...x, rotationOffset: (x.rotationOffset + 90) % 360 }
                              : x
                          )
                        )
                      }
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCw className="h-3 w-3" />
                      {p.rotationOffset > 0 ? `${p.rotationOffset}°` : '90°'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.filter((x) => x.pageIndex !== p.pageIndex)
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                      aria-label={t.remove}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={progress !== null}
                onClick={() =>
                  exportPages(
                    pages.filter((p) => p.selected),
                    'extracted'
                  )
                }
                className="min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 active:scale-[0.98]"
              >
                {t.splitExtract} ({selectedCount})
              </button>
              <button
                type="button"
                disabled={progress !== null}
                onClick={handleDeleteSelected}
                className="min-h-[48px] rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-40 active:scale-[0.98] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
              >
                {t.splitDeleteSelected} ({selectedCount})
              </button>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

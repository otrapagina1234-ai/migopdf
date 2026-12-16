import React, { useState } from 'react';
import { Download, Eraser, Images, Share2 } from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import { getPdfPageCount, pdfToImages } from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import type { RecentFileEntry } from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

interface ExportedImage {
  pageNumber: number;
  dataUrl: string;
  blob: Blob;
  filename: string;
}

interface PdfToImagesToolProps {
  t: TranslationStrings;
  recentFiles?: RecentFileEntry[];
  onDeleteRecent?: (id: string) => void;
  onBack: () => void;
  onActionDone: () => void;
}

export const PdfToImagesTool: React.FC<PdfToImagesToolProps> = ({
  t,
  recentFiles = [],
  onDeleteRecent,
  onBack,
  onActionDone,
}) => {
  const [pdfData, setPdfData] = useState<{
    name: string;
    bytes: Uint8Array;
    pageCount: number;
    recentId?: string;
  } | null>(null);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [images, setImages] = useState<ExportedImage[]>([]);
  const [downloadedPages, setDownloadedPages] = useState<number[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    setImages([]);
    setDownloadedPages([]);
    setFeedback(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pageCount = await getPdfPageCount(bytes);
      setPdfData({ name: f.name, bytes, pageCount });
    } catch {
      setError(t.errLoadPdf);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectRecent = async (entry: RecentFileEntry) => {
    setError(null);
    setImages([]);
    setDownloadedPages([]);
    setFeedback(null);
    try {
      const safeBytes = entry.bytes.slice();
      const pageCount = await getPdfPageCount(safeBytes);
      setPdfData({ name: entry.name, bytes: safeBytes, pageCount, recentId: entry.id });
    } catch {
      setError(t.errLoadPdf);
    }
  };

  const handleConvert = async () => {
    if (!pdfData) return;
    setError(null);
    setFeedback(null);
    try {
      setProgress(5);
      const res = await pdfToImages(pdfData.bytes, format, (p) => setProgress(p));
      const base = pdfData.name.replace(/\.pdf$/i, '').trim() || 'MigoPDF';
      setDownloadedPages([]);
      setImages(
        res.map((img) => ({
          ...img,
          filename: `${base}_pag_${String(img.pageNumber).padStart(2, '0')}.${
            format === 'png' ? 'png' : 'jpg'
          }`,
        }))
      );
      onActionDone();
    } catch {
      setError(t.errProcess);
    } finally {
      setTimeout(() => setProgress(null), 250);
    }
  };

  return (
    <ToolShell
      title={t.toolPdf2ImgTitle}
      subtitle={t.toolPdf2ImgDesc}
      t={t}
      onBack={onBack}
      progress={progress}
      error={error}
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
            <Images className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{t.selectPdf}</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={handleSelectPdf}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setFormat('png')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                format === 'png'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              PNG
            </button>
            <button
              type="button"
              onClick={() => setFormat('jpeg')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                format === 'jpeg'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              JPG
            </button>
          </div>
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

        {pdfData && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                {pdfData.name} · {pdfData.pageCount} {t.pagesCount}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPdfData(null);
                  setImages([]);
                  setDownloadedPages([]);
                  setFeedback(null);
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Eraser className="h-3.5 w-3.5" />
                {t.clearRecent}
              </button>
            </div>
            <button
              type="button"
              disabled={progress !== null}
              onClick={handleConvert}
              className="w-full min-h-[48px] rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 active:scale-[0.98]"
            >
              {t.pdf2ImgConvert} ({format.toUpperCase()})
            </button>
          </div>
        )}

        {feedback && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {feedback}
          </p>
        )}

        {images.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {images.map((img) => (
                <div
                  key={img.pageNumber}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-white">
                    <img
                      src={img.dataUrl}
                      alt={img.filename}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t.pageLabel} {img.pageNumber}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveFileLocally(
                            img.blob,
                            img.filename,
                            img.blob.type
                          );
                          setFeedback(t.savedSuccess);
                          const next = downloadedPages.includes(img.pageNumber)
                            ? downloadedPages
                            : [...downloadedPages, img.pageNumber];
                          setDownloadedPages(next);
                          if (next.length >= images.length) {
                            setPdfData(null);
                            setImages([]);
                            setDownloadedPages([]);
                          }
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t.download}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const st = await shareFileLocally(
                            img.blob,
                            img.filename,
                            img.blob.type
                          );
                          if (st === 'shared') setFeedback(t.shareSuccess);
                          else if (st === 'saved') setFeedback(t.savedSuccess);
                        }}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        aria-label={t.sharePdf}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  imagesToPdf,
  type ImageItemInput,
  type MarginPreset,
  type PageFormatPreset,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
} from '../../services/storage';
import { ToolShell } from './ToolShell';

interface ImagesToPdfToolProps {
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

export const ImagesToPdfTool: React.FC<ImagesToPdfToolProps> = ({
  t,
  recentFiles = [],
  onDeleteRecent,
  onRenameRecent,
  onBack,
  onComplete,
}) => {
  const [images, setImages] = useState<ImageItemInput[]>([]);
  const [margin, setMargin] = useState<MarginPreset>('normal');
  const [format, setFormat] = useState<PageFormatPreset>('a4');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    createdId?: string;
  } | null>(null);

  const normalizeInputImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const rawUrl = reader.result as string;
        const img = new Image();
        img.onerror = () => resolve(rawUrl);
        img.onload = () => {
          const maxDim = 2000;
          if (img.width <= maxDim && img.height <= maxDim) {
            resolve(rawUrl);
            return;
          }
          const scale = maxDim / Math.max(img.width, img.height);
          const cw = Math.max(1, Math.round(img.width * scale));
          const ch = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          const outUrl = canvas.toDataURL('image/jpeg', 0.9);
          canvas.width = 0;
          canvas.height = 0;
          resolve(outUrl);
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setResult(null);

    try {
      const added: ImageItemInput[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const dataUrl = await normalizeInputImage(f);
        added.push({
          id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          name: f.name,
          dataUrl,
          rotation: 0,
        });
      }
      setImages((prev) => [...prev, ...added]);
    } catch {
      setError(t.errProcess);
    } finally {
      e.target.value = '';
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleConvert = async () => {
    if (images.length === 0) return;
    setError(null);
    setFeedback(null);
    try {
      setProgress(10);
      const out = await imagesToPdf(images, margin, format, (p) => setProgress(p));
      const filename = generateSequentialPdfName(
        'MigoPDF',
        'Scan',
        recentFiles.map((r) => r.name)
      );
      const createdId = await onComplete(out.bytes, filename, out.pageCount, t.toolImg2PdfTitle);
      setResult({
        bytes: out.bytes,
        filename,
        pageCount: out.pageCount,
        createdId: typeof createdId === 'string' ? createdId : undefined,
      });
    } catch {
      setError(t.errProcess);
    } finally {
      setTimeout(() => setProgress(null), 250);
    }
  };

  return (
    <ToolShell
      title={t.toolImg2PdfTitle}
      subtitle={t.toolImg2PdfDesc}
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
        setImages([]);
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
          <ImagePlus className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">{t.selectImages}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleSelectImages}
            className="hidden"
          />
        </label>

        {images.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t.imgMargin}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['none', 'normal', 'wide'] as MarginPreset[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMargin(m)}
                      className={`min-h-[38px] rounded-lg border px-2 text-xs font-semibold ${
                        margin === m
                          ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {m === 'none'
                        ? t.imgMarginNone
                        : m === 'normal'
                        ? t.imgMarginNormal
                        : t.imgMarginWide}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t.imgFormat}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['a4', 'fit'] as PageFormatPreset[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`min-h-[38px] rounded-lg border px-2 text-xs font-semibold ${
                        format === fmt
                          ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {fmt === 'a4' ? t.imgFormatA4 : t.imgFormatFit}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {images.map((img, idx) => (
                <div
                  key={img.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-white flex items-center justify-center">
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      style={{ transform: `rotate(${img.rotation}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform"
                    />
                  </div>
                  <div className="mt-1.5 truncate text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {idx + 1}. {img.name}
                  </div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0}
                      className="flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(idx, 1)}
                      disabled={idx === images.length - 1}
                      className="flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setImages((prev) =>
                          prev.map((x) =>
                            x.id === img.id
                              ? { ...x, rotation: (x.rotation + 90) % 360 }
                              : x
                          )
                        )
                      }
                      className="flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
                      aria-label={t.rotate}
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setImages((prev) => prev.filter((x) => x.id !== img.id))
                      }
                      className="flex h-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                      aria-label={t.remove}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={progress !== null}
              onClick={handleConvert}
              className="w-full min-h-[48px] rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 active:scale-[0.98]"
            >
              {t.imgConvertAction} ({images.length})
            </button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

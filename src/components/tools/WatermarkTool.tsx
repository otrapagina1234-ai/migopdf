import React, { useEffect, useState } from 'react';
import { Stamp } from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  getPdfPageCount,
  renderSinglePdfPage,
  watermarkPdf,
  type RenderedPagePreview,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
} from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

interface WatermarkToolProps {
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

const COLORS = [
  { hex: '#DC2626', label: 'Red' },
  { hex: '#0F172A', label: 'Slate' },
  { hex: '#2563EB', label: 'Blue' },
  { hex: '#059669', label: 'Emerald' },
];

export const WatermarkTool: React.FC<WatermarkToolProps> = ({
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
    pageCount: number;
    recentId?: string;
  } | null>(null);
  const [preview, setPreview] = useState<RenderedPagePreview | null>(null);
  const [text, setText] = useState(t.wmDefaultText);
  const [opacity, setOpacity] = useState(0.25);
  const [angle, setAngle] = useState(-35);
  const [fontSize, setFontSize] = useState(48);
  const [colorHex, setColorHex] = useState('#DC2626');

  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    createdId?: string;
  } | null>(null);

  useEffect(() => {
    if (!pdfData) return;
    let active = true;
    setPreview(null);
    renderSinglePdfPage(pdfData.bytes, 0, 520)
      .then((pv) => {
        if (active) setPreview(pv);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [pdfData]);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pageCount = await getPdfPageCount(bytes);
      setResult(null);
      setFeedback(null);
      setPdfData({ name: f.name, bytes, pageCount });
    } catch {
      setError(t.errLoadPdf);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectRecent = async (entry: RecentFileEntry) => {
    setError(null);
    try {
      const safeBytes = entry.bytes.slice();
      const pageCount = await getPdfPageCount(safeBytes);
      setResult(null);
      setFeedback(null);
      setPdfData({ name: entry.name, bytes: safeBytes, pageCount, recentId: entry.id });
    } catch {
      setError(t.errLoadPdf);
    }
  };

  const handleApply = async () => {
    if (!pdfData || !text.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      setProgress(10);
      const out = await watermarkPdf(
        pdfData.bytes,
        { text: text.trim(), opacity, angle, fontSize, colorHex },
        (p) => setProgress(p)
      );
      const filename = generateSequentialPdfName(
        pdfData.name,
        'watermark',
        recentFiles.map((r) => r.name)
      );
      const createdId = await onComplete(
        out.bytes,
        filename,
        out.pageCount,
        t.toolWatermarkTitle
      );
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
      title={t.toolWatermarkTitle}
      subtitle={t.toolWatermarkDesc}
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
        setPreview(null);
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
          <Stamp className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">{t.selectPdf}</span>
          <input
            type="file"
            accept="application/pdf"
            onChange={handleSelectPdf}
            className="hidden"
          />
        </label>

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

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.wmText}
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                <span>{t.wmOpacity}</span>
                <span className="font-mono-num">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={80}
                value={Math.round(opacity * 100)}
                onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                className="w-full accent-red-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                <span>{t.wmAngle}</span>
                <span className="font-mono-num">{angle}°</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 mb-1">
                <span>{t.wmSize}</span>
                <span className="font-mono-num">{fontSize}pt</span>
              </div>
              <input
                type="range"
                min={20}
                max={90}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-red-600"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.wmColor}
            </span>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-label={c.label}
                  onClick={() => setColorHex(c.hex)}
                  style={{ backgroundColor: c.hex }}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    colorHex === c.hex
                      ? 'border-slate-900 scale-110 dark:border-white'
                      : 'border-transparent'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {pdfData && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white">
              {preview ? (
                <img
                  src={preview.dataUrl}
                  alt="Preview"
                  className="block w-full h-auto"
                />
              ) : (
                <div className="flex aspect-[210/297] w-full flex-col items-center justify-center bg-slate-50 p-6 text-center text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{pdfData.name}</span>
                  <span className="mt-1 font-mono-num">
                    {pdfData.pageCount} {t.pagesCount}
                  </span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                <span
                  style={{
                    color: colorHex,
                    opacity,
                    transform: `rotate(${angle}deg)`,
                    fontSize: `${Math.max(14, fontSize * 0.45)}px`,
                  }}
                  className="font-display font-extrabold tracking-wider whitespace-nowrap"
                >
                  {text}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={!text.trim() || progress !== null}
              onClick={handleApply}
              className="w-full min-h-[48px] rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 active:scale-[0.98]"
            >
              {progress !== null ? `${t.processing} ${progress}%` : t.wmApply}
            </button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FilePlus2,
  Files,
  Layers,
  Trash2,
} from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  formatBytes,
  getPdfPageCount,
  mergePdfSpecs,
  renderPdfThumbnails,
  type MergePageSpec,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
} from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

interface LoadedFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

interface PageEntry {
  uid: string;
  fileId: string;
  fileName: string;
  bytes: Uint8Array;
  pageIndex: number;
  thumbUrl: string;
}

interface MergeToolProps {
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

export const MergeTool: React.FC<MergeToolProps> = ({
  t,
  recentFiles = [],
  onDeleteRecent,
  onRenameRecent,
  onBack,
  onComplete,
}) => {
  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [mode, setMode] = useState<'files' | 'pages'>('files');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    createdId?: string;
  } | null>(null);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setError(null);
    setResult(null);

    try {
      setProgress(5);
      const newFiles: LoadedFile[] = [];
      const newPages: PageEntry[] = [];
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        const buf = new Uint8Array(await file.arrayBuffer());
        const pageCount = await getPdfPageCount(buf);
        const fileId = `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        newFiles.push({ id: fileId, name: file.name, bytes: buf, pageCount });
        const basePct = Math.round((i / list.length) * 100);
        const spanPct = 100 / list.length;
        let thumbs: { pageIndex: number; dataUrl: string }[] = [];
        try {
          thumbs = await renderPdfThumbnails(buf, 160, (p) =>
            setProgress(Math.min(99, Math.round(basePct + (p / 100) * spanPct)))
          );
        } catch {
          thumbs = Array.from({ length: pageCount }, (_, idx) => ({
            pageIndex: idx,
            dataUrl: '',
          }));
        }
        for (const th of thumbs) {
          newPages.push({
            uid: `${fileId}_p${th.pageIndex}`,
            fileId,
            fileName: file.name,
            bytes: buf,
            pageIndex: th.pageIndex,
            thumbUrl: th.dataUrl,
          });
        }
      }
      setFiles((prev) => [...prev, ...newFiles]);
      setPages((prev) => [...prev, ...newPages]);
    } catch {
      setError(t.errLoadPdf);
    } finally {
      setProgress(null);
      e.target.value = '';
    }
  };

  const addPdfBytes = async (name: string, buf: Uint8Array) => {
    const pageCount = await getPdfPageCount(buf);
    const fileId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let thumbs: { pageIndex: number; dataUrl: string }[] = [];
    try {
      thumbs = await renderPdfThumbnails(buf, 160, (p) => setProgress(p));
    } catch {
      thumbs = Array.from({ length: pageCount }, (_, idx) => ({
        pageIndex: idx,
        dataUrl: '',
      }));
    }
    const newPages: PageEntry[] = thumbs.map((th) => ({
      uid: `${fileId}_p${th.pageIndex}`,
      fileId,
      fileName: name,
      bytes: buf,
      pageIndex: th.pageIndex,
      thumbUrl: th.dataUrl,
    }));
    setFiles((prev) => [...prev, { id: fileId, name, bytes: buf, pageCount }]);
    setPages((prev) => [...prev, ...newPages]);
  };

  const handleSelectRecent = async (entry: RecentFileEntry) => {
    setError(null);
    setResult(null);
    try {
      setProgress(10);
      await addPdfBytes(entry.name, entry.bytes.slice());
    } catch {
      setError(t.errLoadPdf);
    } finally {
      setProgress(null);
    }
  };

  const moveItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const copy = [...arr];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    return copy;
  };

  const handleMerge = async () => {
    setError(null);
    setFeedback(null);
    let specs: MergePageSpec[] = [];

    if (mode === 'files') {
      for (const f of files) {
        for (let p = 0; p < f.pageCount; p++) {
          specs.push({ fileId: f.id, bytes: f.bytes, pageIndex: p });
        }
      }
    } else {
      specs = pages.map((p) => ({
        fileId: p.fileId,
        bytes: p.bytes,
        pageIndex: p.pageIndex,
      }));
    }

    if (specs.length === 0) {
      setError(t.mergeMinFiles);
      return;
    }

    try {
      setProgress(5);
      const out = await mergePdfSpecs(specs, (pct) => setProgress(pct));
      const filename = generateSequentialPdfName(
        'MigoPDF',
        'Merged',
        recentFiles.map((r) => r.name)
      );
      const createdId = await onComplete(out.bytes, filename, out.pageCount, t.toolMergeTitle);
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
      title={t.toolMergeTitle}
      subtitle={t.toolMergeDesc}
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
        setFiles([]);
        setPages([]);
      }}
      onShareResult={async (resolvedFilename) => {
        if (!result) return;
        const targetName = resolvedFilename || result.filename;
        const status = await shareFileLocally(result.bytes, targetName);
        if (status === 'shared') setFeedback(t.shareSuccess);
        else if (status === 'saved') setFeedback(t.savedSuccess);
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
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white">
            <FilePlus2 className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{t.selectPdfs}</span>
            <input
              type="file"
              accept="application/pdf"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('files')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                mode === 'files'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Files className="h-3.5 w-3.5" />
              {t.mergeFileMode}
            </button>
            <button
              type="button"
              onClick={() => setMode('pages')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                mode === 'pages'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {t.mergePageMode}
            </button>
          </div>
        </div>

        <RecentPdfPicker
          t={t}
          recentFiles={recentFiles}
          onSelect={handleSelectRecent}
          onDelete={onDeleteRecent}
        />

        {files.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.dropHint}
          </p>
        ) : mode === 'files' ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {files.map((f, idx) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {idx + 1}. {f.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {f.pageCount} {t.pagesCount} · {formatBytes(f.bytes.byteLength)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={t.moveUp}
                    onClick={() => setFiles((prev) => moveItem(prev, idx, -1))}
                    disabled={idx === 0}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t.moveDown}
                    onClick={() => setFiles((prev) => moveItem(prev, idx, 1))}
                    disabled={idx === files.length - 1}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t.remove}
                    onClick={() => {
                      setFiles((prev) => prev.filter((x) => x.id !== f.id));
                      setPages((prev) => prev.filter((p) => p.fileId !== f.id));
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600 dark:border-red-900/50 dark:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {pages.map((p, idx) => (
              <div
                key={p.uid}
                className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-white flex items-center justify-center">
                  {p.thumbUrl ? (
                    <img
                      src={p.thumbUrl}
                      alt={`${p.fileName} ${p.pageIndex + 1}`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="font-mono-num text-xs font-bold text-slate-500">
                      {t.pageLabel} {p.pageIndex + 1}
                    </span>
                  )}
                </div>
                <div className="mt-2 truncate text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {idx + 1}. {p.fileName} ({t.pageLabel} {p.pageIndex + 1})
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setPages((prev) => moveItem(prev, idx, -1))}
                    disabled={idx === 0}
                    className="flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPages((prev) => moveItem(prev, idx, 1))}
                    disabled={idx === pages.length - 1}
                    className="flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPages((prev) => prev.filter((x) => x.uid !== p.uid))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {(files.length > 0 || pages.length > 0) && (
          <button
            type="button"
            disabled={progress !== null}
            onClick={handleMerge}
            className="w-full min-h-[48px] rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 active:scale-[0.98]"
          >
            {t.mergeAction}
          </button>
        )}
      </div>
    </ToolShell>
  );
};

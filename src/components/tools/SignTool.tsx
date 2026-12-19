import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FileSignature,
  FileText,
  Maximize2,
  Minus,
  Plus,
  Save,
  Trash2,
  Type,
} from 'lucide-react';
import type { TranslationStrings } from '../../i18n';
import {
  getPdfPageCount,
  renderSinglePdfPage,
  signAndAnnotatePdf,
  type RenderedPagePreview,
  type SignAnnotation,
} from '../../services/pdfEngine';
import { saveFileLocally, shareFileLocally } from '../../services/nativeBridge';
import {
  generateSequentialPdfName,
  type RecentFileEntry,
  type SavedSignatureItem,
} from '../../services/storage';
import { RecentPdfPicker } from './RecentPdfPicker';
import { ToolShell } from './ToolShell';

const DRAFT_SIG_KEY = 'quickpdf_pro_draft_signature_v1';

interface SignToolProps {
  t: TranslationStrings;
  savedSignatureItems: SavedSignatureItem[];
  recentFiles?: RecentFileEntry[];
  initialPdf?: RecentFileEntry | null;
  onConsumeInitialPdf?: () => void;
  onAddSignature: (name: string, dataUrl: string) => void;
  onRenameSignature: (id: string, name: string) => void;
  onDeleteSignature: (id: string) => void;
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

export const SignTool: React.FC<SignToolProps> = ({
  t,
  savedSignatureItems,
  recentFiles = [],
  initialPdf = null,
  onConsumeInitialPdf,
  onAddSignature,
  onRenameSignature,
  onDeleteSignature,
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
  const [currentPage, setCurrentPage] = useState(0);
  const [pagePreview, setPagePreview] = useState<RenderedPagePreview | null>(null);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [annotations, setAnnotations] = useState<SignAnnotation[]>([]);
  const [confirmedIds, setConfirmedIds] = useState<string[]>([]);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [activeStamp, setActiveStamp] = useState<{
    type: 'signature' | 'text' | 'date';
    dataUrl?: string;
    text?: string;
  } | null>(null);
  const [sigName, setSigName] = useState('');
  const [customText, setCustomText] = useState('');
  const [stampScale, setStampScale] = useState(0.28);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [padNotice, setPadNotice] = useState<string | null>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    createdId?: string;
  } | null>(null);

  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const resizingRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    xRatio: number;
    yRatio: number;
  } | null>(null);
  const didDragRef = useRef(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const renderSeqRef = useRef(0);

  const showPadNotice = (msg: string) => {
    setPadNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setPadNotice(null), 4000);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Restore draft signature from sessionStorage so user never loses an in-progress signature
  useEffect(() => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    try {
      const draft = sessionStorage.getItem(DRAFT_SIG_KEY);
      if (!draft) return;
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHasDrawn(true);
        setActiveStamp((prev) => prev ?? { type: 'signature', dataUrl: draft });
      };
      img.src = draft;
    } catch {
      // ignore sessionStorage errors
    }
  }, []);

  const loadRecentEntry = useCallback(
    async (entry: RecentFileEntry) => {
      setError(null);
      try {
        const safeBytes = entry.bytes.slice();
        const pageCount = await getPdfPageCount(safeBytes);
        setResult(null);
        setFeedback(null);
        setAnnotations([]);
        setConfirmedIds([]);
        setSelectedAnnId(null);
        setPagePreview(null);
        setCurrentPage(0);
        setPdfData({
          name: entry.name,
          bytes: safeBytes,
          pageCount,
          recentId: entry.id,
        });
        setTimeout(() => {
          pageContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 80);
      } catch {
        setError(t.errLoadPdf);
      }
    },
    [t.errLoadPdf]
  );

  useEffect(() => {
    if (!initialPdf) return;
    loadRecentEntry(initialPdf);
    onConsumeInitialPdf?.();
  }, [initialPdf, loadRecentEntry, onConsumeInitialPdf]);

  useEffect(() => {
    if (!pdfData) return;
    let active = true;
    const seq = ++renderSeqRef.current;
    setIsRenderingPage(true);
    renderSinglePdfPage(pdfData.bytes, currentPage, 820)
      .then((pv) => {
        if (active && seq === renderSeqRef.current) {
          setPagePreview(pv);
          setIsRenderingPage(false);
        }
      })
      .catch(() => {
        if (active && seq === renderSeqRef.current) {
          setPagePreview(null);
          setIsRenderingPage(false);
        }
      });
    return () => {
      active = false;
    };
  }, [pdfData, currentPage]);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(null);
    try {
      setProgress(15);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pageCount = await getPdfPageCount(bytes);
      setResult(null);
      setFeedback(null);
      setAnnotations([]);
      setConfirmedIds([]);
      setSelectedAnnId(null);
      setPagePreview(null);
      setCurrentPage(0);
      setPdfData({ name: f.name, bytes, pageCount });
    } catch {
      setError(t.errLoadPdf);
    } finally {
      setProgress(null);
      e.target.value = '';
    }
  };

  const drawImageToPad = (dataUrl: string) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      setHasDrawn(true);
    };
    img.src = dataUrl;
  };

  // Signature Canvas Drawing
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const finalizeStroke = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    const canvas = sigCanvasRef.current;
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      try {
        sessionStorage.setItem(DRAFT_SIG_KEY, dataUrl);
      } catch {
        // ignore
      }
      setActiveStamp({ type: 'signature', dataUrl });
    }
  }, []);

  const endInteractions = useCallback(() => {
    finalizeStroke();
    if (draggingIdRef.current || resizingRef.current) {
      draggingIdRef.current = null;
      dragOriginRef.current = null;
      resizingRef.current = null;
      setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  }, [finalizeStroke]);

  useEffect(() => {
    window.addEventListener('pointerup', endInteractions);
    window.addEventListener('pointercancel', endInteractions);
    return () => {
      window.removeEventListener('pointerup', endInteractions);
      window.removeEventListener('pointercancel', endInteractions);
    };
  }, [endInteractions]);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    activePointerIdRef.current = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.01, pt.y + 0.01);
    ctx.stroke();
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    e.preventDefault();
    const canvas = sigCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (e && canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    finalizeStroke();
  };

  const clearCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setPadNotice(null);
    try {
      sessionStorage.removeItem(DRAFT_SIG_KEY);
    } catch {
      // ignore
    }
    if (activeStamp?.type === 'signature') setActiveStamp(null);
  };

  const placeStamp = (
    stamp: { type: 'signature' | 'text' | 'date'; dataUrl?: string; text?: string },
    xCenter: number,
    yCenter: number
  ) => {
    const wRatio = stamp.type === 'signature' ? stampScale : stampScale * 0.9;
    const hRatio = stamp.type === 'signature' ? stampScale * 0.42 : 0.055;
    const xRatio = Math.max(0, Math.min(1 - wRatio, xCenter - wRatio / 2));
    const yRatio = Math.max(0, Math.min(1 - hRatio, yCenter - hRatio / 2));
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    setAnnotations((prev) => [
      ...prev,
      {
        id,
        pageIndex: currentPage,
        type: stamp.type,
        xRatio,
        yRatio,
        widthRatio: wRatio,
        heightRatio: hRatio,
        dataUrl: stamp.dataUrl,
        text: stamp.text,
        color: '#0F172A',
      },
    ]);
    setSelectedAnnId(id);
  };

  const placeStampAutoOnOpenPdf = (stamp: {
    type: 'signature' | 'text' | 'date';
    dataUrl?: string;
    text?: string;
  }): boolean => {
    if (!pdfData) return false;
    const existingOnPage = annotations.filter((a) => a.pageIndex === currentPage).length;
    const offset = (existingOnPage % 4) * 0.06;
    const xCenter = 0.5;
    const yCenter = Math.min(0.84, 0.58 + offset);
    placeStamp(stamp, xCenter, yCenter);
    setTimeout(() => {
      pageContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return true;
  };

  const handleSaveSignatureLocally = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    if (!hasDrawn) {
      showPadNotice(t.signDrawTitle);
      return;
    }
    const url = canvas.toDataURL('image/png');
    const resolvedName =
      sigName.trim() || `${t.signDefaultPrefix} ${savedSignatureItems.length + 1}`;
    onAddSignature(resolvedName, url);
    setSigName('');
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    try {
      sessionStorage.removeItem(DRAFT_SIG_KEY);
    } catch {
      // ignore
    }
    setActiveStamp({ type: 'signature', dataUrl: url });
    showPadNotice(`${t.signSavedBadge} · ${resolvedName}`);
  };

  const handleSelectSavedSignature = (item: SavedSignatureItem) => {
    const stamp = { type: 'signature' as const, dataUrl: item.dataUrl };
    setActiveStamp(stamp);
    drawImageToPad(item.dataUrl);
    if (placeStampAutoOnOpenPdf(stamp)) {
      showPadNotice(`${item.name} · ${t.signTapHint}`);
    } else {
      showPadNotice(`${item.name} · ${t.selectPdf}`);
    }
  };

  const handleAddDate = () => {
    const dateStr = new Date().toLocaleDateString();
    const stamp = { type: 'date' as const, text: dateStr };
    setActiveStamp(stamp);
    if (placeStampAutoOnOpenPdf(stamp)) {
      showPadNotice(`${dateStr} · ${t.signTapHint}`);
    } else {
      showPadNotice(`${dateStr} · ${t.selectPdf}`);
    }
  };

  const handleAddCustomText = () => {
    const trimmed = customText.trim();
    if (!trimmed) {
      showPadNotice(t.signAddText);
      return;
    }
    const stamp = { type: 'text' as const, text: trimmed };
    setActiveStamp(stamp);
    if (placeStampAutoOnOpenPdf(stamp)) {
      showPadNotice(`${trimmed} · ${t.signTapHint}`);
    } else {
      showPadNotice(`${trimmed} · ${t.selectPdf}`);
    }
  };

  const resizeAnnotationByFactor = (id: string, factor: number) => {
    setAnnotations((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const aspect = a.heightRatio / Math.max(0.01, a.widthRatio);
        const nextW = Math.max(0.08, Math.min(0.88, a.widthRatio * factor));
        const nextH = Math.max(0.03, Math.min(0.7, nextW * aspect));
        const maxX = Math.max(0, 1 - nextW);
        const maxY = Math.max(0, 1 - nextH);
        return {
          ...a,
          widthRatio: nextW,
          heightRatio: nextH,
          xRatio: Math.min(a.xRatio, maxX),
          yRatio: Math.min(a.yRatio, maxY),
        };
      })
    );
  };

  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (draggingIdRef.current || resizingRef.current) return;
    if (!pageContainerRef.current) return;

    let stampToUse = activeStamp;
    if (!stampToUse) {
      if (hasDrawn && sigCanvasRef.current) {
        stampToUse = {
          type: 'signature',
          dataUrl: sigCanvasRef.current.toDataURL('image/png'),
        };
        setActiveStamp(stampToUse);
      } else if (savedSignatureItems.length > 0) {
        stampToUse = { type: 'signature', dataUrl: savedSignatureItems[0].dataUrl };
        setActiveStamp(stampToUse);
      }
    }
    if (!stampToUse) return;

    const rect = pageContainerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    placeStamp(stampToUse, x, y);
  };

  const handlePagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pageContainerRef.current) return;
    const rect = pageContainerRef.current.getBoundingClientRect();

    // 1. Corner resize handle active
    const r = resizingRef.current;
    if (r) {
      e.preventDefault();
      didDragRef.current = true;
      const dxRatio = (e.clientX - r.startX) / Math.max(1, rect.width);
      const dyRatio = (e.clientY - r.startY) / Math.max(1, rect.height);
      const delta = Math.abs(dxRatio) >= Math.abs(dyRatio) ? dxRatio : dyRatio * 1.4;
      const aspect = r.startH / Math.max(0.01, r.startW);
      const maxWByBounds = Math.max(0.1, 1 - r.xRatio);
      const nextW = Math.max(0.08, Math.min(Math.min(0.88, maxWByBounds), r.startW + delta));
      const maxHByBounds = Math.max(0.035, 1 - r.yRatio);
      const nextH = Math.max(0.03, Math.min(maxHByBounds, nextW * aspect));
      const clampedW = aspect > 0 ? Math.min(nextW, nextH / aspect) : nextW;

      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === r.id
            ? {
                ...a,
                widthRatio: Math.max(0.08, clampedW),
                heightRatio: Math.max(0.03, clampedW * aspect),
              }
            : a
        )
      );
      return;
    }

    // 2. Drag move active
    const id = draggingIdRef.current;
    if (!id) return;
    if (dragOriginRef.current) {
      const dist = Math.hypot(
        e.clientX - dragOriginRef.current.x,
        e.clientY - dragOriginRef.current.y
      );
      if (dist > 3) didDragRef.current = true;
    }
    const cx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const cy = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setAnnotations((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              xRatio: Math.max(0, Math.min(1 - a.widthRatio, cx - a.widthRatio / 2)),
              yRatio: Math.max(0, Math.min(1 - a.heightRatio, cy - a.heightRatio / 2)),
            }
          : a
      )
    );
  };

  const endDragOrResize = () => {
    draggingIdRef.current = null;
    dragOriginRef.current = null;
    resizingRef.current = null;
    setTimeout(() => {
      didDragRef.current = false;
    }, 60);
  };

  const handleApply = async () => {
    if (!pdfData) return;
    setError(null);
    setFeedback(null);
    try {
      setProgress(10);
      const out = await signAndAnnotatePdf(pdfData.bytes, annotations, (p) =>
        setProgress(p)
      );
      const filename = generateSequentialPdfName(
        pdfData.name,
        'signed',
        recentFiles.map((r) => r.name)
      );
      const createdId = await onComplete(out.bytes, filename, out.pageCount, t.toolSignTitle);
      setResult({
        bytes: out.bytes,
        filename,
        pageCount: out.pageCount,
        createdId: typeof createdId === 'string' ? createdId : undefined,
      });
      setAnnotations([]);
      setConfirmedIds([]);
      setSelectedAnnId(null);
      setActiveStamp(null);
      showPadNotice(t.signStampLocked);
    } catch {
      setError(t.errProcess);
    } finally {
      setTimeout(() => setProgress(null), 250);
    }
  };

  const pageAnnotations = annotations.filter((a) => a.pageIndex === currentPage);

  return (
    <ToolShell
      title={t.toolSignTitle}
      subtitle={t.toolSignDesc}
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
        setPagePreview(null);
        setAnnotations([]);
        setConfirmedIds([]);
        setSelectedAnnId(null);
        setCurrentPage(0);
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
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900">
              <FileSignature className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">{t.selectPdf}</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={handleSelectPdf}
                className="hidden"
              />
            </label>

            {pdfData && (
              <span className="inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                <FileText className="h-3.5 w-3.5 shrink-0 text-red-600" />
                <span className="truncate max-w-[200px] sm:max-w-xs">{pdfData.name}</span>
                <span className="font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                  ({pdfData.pageCount} {t.pagesCount})
                </span>
              </span>
            )}
          </div>

          <RecentPdfPicker
            t={t}
            recentFiles={recentFiles}
            activeId={pdfData?.recentId}
            onSelect={loadRecentEntry}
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
        </div>

        {/* Touch signature pad */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {t.signDrawTitle}
            </span>
          </div>

          <div className="mx-1 overflow-hidden rounded-xl border border-slate-300 bg-white p-1 dark:border-slate-700">
            <canvas
              ref={sigCanvasRef}
              width={600}
              height={200}
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerCancel={endDraw}
              className="h-32 w-full touch-none select-none cursor-crosshair overscroll-contain"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={sigName}
              onChange={(e) => setSigName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hasDrawn) {
                  e.preventDefault();
                  handleSaveSignatureLocally();
                }
              }}
              placeholder={t.signNamePlaceholder}
              className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Eraser className="h-3.5 w-3.5" />
                {t.signClear}
              </button>
              <button
                type="button"
                onClick={handleSaveSignatureLocally}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-[0.98] ${
                  hasDrawn
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <Save className="h-3.5 w-3.5" />
                {t.signSaveLocal}
              </button>
              <button
                type="button"
                onClick={handleAddDate}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition active:scale-[0.98] ${
                  activeStamp?.type === 'date'
                    ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                {t.signAddDate}
              </button>
            </div>
          </div>

          {/* Multiple named saved signatures gallery */}
          {savedSignatureItems.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>
                  {t.savedSignatureLabel} ({savedSignatureItems.length})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {savedSignatureItems.map((item) => {
                  const isActiveSig =
                    activeStamp?.type === 'signature' && activeStamp.dataUrl === item.dataUrl;
                  return (
                    <div
                      key={item.id}
                      className={`relative flex flex-col gap-1.5 rounded-xl border bg-white p-1.5 transition dark:bg-slate-900 ${
                        isActiveSig
                          ? 'border-red-600 ring-1 ring-red-500/40'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSavedSignature(item)}
                        className="flex h-14 w-full items-center justify-center rounded-lg bg-white hover:bg-slate-50"
                        aria-label={`${t.signUseSaved}: ${item.name}`}
                      >
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          className="max-h-full max-w-full object-contain pointer-events-none"
                        />
                      </button>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => onRenameSignature(item.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder={t.signNamePlaceholder}
                        className="min-h-[30px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-center text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteSignature(item.id)}
                        aria-label={t.remove}
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-white shadow hover:bg-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customText.trim()) {
                  e.preventDefault();
                  handleAddCustomText();
                }
              }}
              placeholder={t.signAddText}
              className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleAddCustomText}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition active:scale-[0.98] ${
                activeStamp?.type === 'text'
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              {t.signAddText}
            </button>
          </div>

          {padNotice && (
            <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{padNotice}</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {t.signSize}
            </span>
            <input
              type="range"
              min={15}
              max={55}
              value={Math.round(stampScale * 100)}
              onChange={(e) => setStampScale(Number(e.target.value) / 100)}
              className="flex-1 accent-red-600"
            />
            <span className="font-mono-num text-xs text-slate-500">
              {Math.round(stampScale * 100)}%
            </span>
          </div>
        </div>

        {/* Interactive PDF page placement & inline-resize canvas */}
        {pdfData && (
          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t.signTapHint}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-30 dark:border-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {currentPage + 1}/{pdfData.pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pdfData.pageCount - 1}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(pdfData.pageCount - 1, p + 1))
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-30 dark:border-slate-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={pageContainerRef}
              onClick={handlePageClick}
              onPointerMove={handlePagePointerMove}
              onPointerUp={endDragOrResize}
              onPointerCancel={endDragOrResize}
              className="relative mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm select-none dark:border-slate-700"
            >
              {pagePreview ? (
                <img
                  src={pagePreview.dataUrl}
                  alt={`Page ${currentPage + 1}`}
                  className="block w-full h-auto pointer-events-none"
                />
              ) : (
                <div className="flex aspect-[210/297] w-full flex-col items-center justify-center bg-slate-50 p-6 text-center text-xs text-slate-500 pointer-events-none">
                  <FileText className="mb-2 h-8 w-8 text-slate-400" />
                  <span className="font-semibold text-slate-700">{pdfData.name}</span>
                  <span className="mt-1 font-mono-num">
                    {t.pageLabel} {currentPage + 1}/{pdfData.pageCount}
                    {isRenderingPage ? ` · ${t.processing}` : ''}
                  </span>
                </div>
              )}

              {pageAnnotations.map((ann) => {
                const isSelected = selectedAnnId === ann.id;
                const isConfirmed = confirmedIds.includes(ann.id);
                return (
                  <div
                    key={ann.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isConfirmed) {
                        setConfirmedIds((prev) => prev.filter((x) => x !== ann.id));
                      }
                      setSelectedAnnId(ann.id);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (isConfirmed) {
                        setConfirmedIds((prev) => prev.filter((x) => x !== ann.id));
                      }
                      setSelectedAnnId(ann.id);
                      draggingIdRef.current = ann.id;
                      dragOriginRef.current = { x: e.clientX, y: e.clientY };
                      didDragRef.current = false;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                    style={{
                      left: `${ann.xRatio * 100}%`,
                      top: `${ann.yRatio * 100}%`,
                      width: `${ann.widthRatio * 100}%`,
                      height: `${ann.heightRatio * 100}%`,
                    }}
                    className={`absolute touch-none cursor-move flex items-center justify-center transition ${
                      isConfirmed
                        ? 'border border-emerald-500/40 bg-emerald-500/5 z-10'
                        : isSelected
                        ? 'border-2 border-red-600 bg-red-500/10 shadow-sm z-20'
                        : 'border border-dashed border-red-500 bg-red-500/5 z-10'
                    }`}
                  >
                    {ann.type === 'signature' && ann.dataUrl ? (
                      <img
                        src={ann.dataUrl}
                        alt="Signature"
                        className="h-full w-full object-contain pointer-events-none"
                      />
                    ) : (
                      <span
                        style={{
                          fontSize: `${Math.max(10, Math.round(ann.heightRatio * 340))}px`,
                        }}
                        className="w-full text-center font-bold text-slate-900 leading-none truncate pointer-events-none px-1"
                      >
                        {ann.text}
                      </span>
                    )}

                    {/* Quick inline - / + resize controls right on the annotation box */}
                    {isSelected && !isConfirmed && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -left-1 -top-8 flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5 shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => resizeAnnotationByFactor(ann.id, 0.85)}
                          className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 text-white hover:bg-slate-700"
                          aria-label={`${t.signSize} -`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-1 font-mono-num text-[10px] font-bold text-white">
                          {Math.round(ann.widthRatio * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => resizeAnnotationByFactor(ann.id, 1.18)}
                          className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 text-white hover:bg-slate-700"
                          aria-label={`${t.signSize} +`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {!isConfirmed ? (
                      <>
                        {/* Green check confirm button */}
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmedIds((prev) =>
                              prev.includes(ann.id) ? prev : [...prev, ann.id]
                            );
                            if (selectedAnnId === ann.id) setSelectedAnnId(null);
                            setActiveStamp(null);
                            showPadNotice(t.signConfirmCheck);
                          }}
                          className="absolute -top-2.5 right-6 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow hover:bg-emerald-700"
                          aria-label={t.signConfirmCheck}
                          title={t.signConfirmCheck}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </button>

                        {/* Delete button */}
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAnnotations((prev) => prev.filter((x) => x.id !== ann.id));
                            setConfirmedIds((prev) => prev.filter((x) => x !== ann.id));
                            if (selectedAnnId === ann.id) setSelectedAnnId(null);
                          }}
                          className="absolute -right-2.5 -top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white shadow"
                          aria-label={t.remove}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Corner drag-to-resize handle directly on the stamp */}
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            setSelectedAnnId(ann.id);
                            resizingRef.current = {
                              id: ann.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              startW: ann.widthRatio,
                              startH: ann.heightRatio,
                              xRatio: ann.xRatio,
                              yRatio: ann.yRatio,
                            };
                            didDragRef.current = true;
                            try {
                              e.currentTarget.setPointerCapture(e.pointerId);
                            } catch {
                              // ignore
                            }
                          }}
                          aria-label={t.signSize}
                          className="absolute -bottom-2.5 -right-2.5 flex h-7 w-7 touch-none cursor-nwse-resize items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow"
                        >
                          <Maximize2 className="h-3.5 w-3.5 rotate-90" />
                        </button>
                      </>
                    ) : (
                      <span className="pointer-events-none absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleApply}
              disabled={annotations.length === 0 || progress !== null}
              className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-40 active:scale-[0.98]"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                {t.signApply} ({annotations.length})
              </span>
            </button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

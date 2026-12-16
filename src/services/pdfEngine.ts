import { PDFDocument, type PDFImage, type PDFPage, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface RenderedPagePreview {
  pageIndex: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface MergePageSpec {
  fileId: string;
  bytes: Uint8Array;
  pageIndex: number;
  rotation?: number;
}

export type CompressionLevel = 'soft' | 'balanced' | 'max';

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
  pageCount: number;
}

export interface SignAnnotation {
  id: string;
  pageIndex: number;
  type: 'signature' | 'text' | 'date';
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  widthRatio: number; // 0..1 of page width
  heightRatio: number; // 0..1 of page height
  dataUrl?: string;
  text?: string;
  color?: string;
}

export interface ImageItemInput {
  id: string;
  name: string;
  dataUrl: string;
  rotation: number;
}

export type MarginPreset = 'none' | 'normal' | 'wide';
export type PageFormatPreset = 'a4' | 'fit';

export interface WatermarkOptions {
  text: string;
  opacity: number;
  angle: number;
  fontSize: number;
  colorHex: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  return doc.getPageCount();
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  targetWidth = 220,
  onProgress?: (pct: number) => void
): Promise<RenderedPagePreview[]> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loadingTask.promise;
    const total = pdf.numPages;
    const previews: RenderedPagePreview[] = [];

    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      const viewport0 = page.getViewport({ scale: 1 });
      const scale = targetWidth / Math.max(1, viewport0.width);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      }

      previews.push({
        pageIndex: i - 1,
        dataUrl: canvas.toDataURL('image/jpeg', 0.8),
        width: viewport0.width,
        height: viewport0.height,
      });
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.(Math.round((i / total) * 100));
    }

    return previews;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderSinglePdfPage(
  bytes: Uint8Array,
  pageIndex: number,
  targetWidth = 900
): Promise<RenderedPagePreview> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loadingTask.promise;
    const safeIdx = Math.max(0, Math.min(pdf.numPages - 1, pageIndex));
    const page = await pdf.getPage(safeIdx + 1);
    const viewport0 = page.getViewport({ scale: 1 });
    const scale = targetWidth / Math.max(1, viewport0.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    }

    const dataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;

    return {
      pageIndex: safeIdx,
      dataUrl,
      width: viewport0.width,
      height: viewport0.height,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function mergePdfSpecs(
  specs: MergePageSpec[],
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const outDoc = await PDFDocument.create();
  const cache = new Map<string, PDFDocument>();
  const total = specs.length;

  for (let i = 0; i < total; i++) {
    const item = specs[i];
    let srcDoc = cache.get(item.fileId);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(item.bytes);
      cache.set(item.fileId, srcDoc);
    }
    const [copiedPage] = await outDoc.copyPages(srcDoc, [item.pageIndex]);
    if (item.rotation) {
      const currentRot = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((currentRot + item.rotation) % 360));
    }
    outDoc.addPage(copiedPage);
    onProgress?.(Math.round(((i + 1) / total) * 95));
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  onProgress?.(100);
  return { bytes: new Uint8Array(outBytes), pageCount: outDoc.getPageCount() };
}

export async function compressPdf(
  bytes: Uint8Array,
  level: CompressionLevel,
  onProgress?: (pct: number) => void
): Promise<CompressResult> {
  const originalSize = bytes.byteLength;
  onProgress?.(10);

  // Soft compression: strip metadata and repack object streams cleanly
  const srcDoc = await PDFDocument.load(bytes);
  const pageCount = srcDoc.getPageCount();
  srcDoc.setTitle('');
  srcDoc.setAuthor('');
  srcDoc.setSubject('');
  srcDoc.setKeywords([]);
  srcDoc.setProducer('MigoPDF');
  srcDoc.setCreator('MigoPDF');
  const softBytes = new Uint8Array(await srcDoc.save({ useObjectStreams: true }));

  if (level === 'soft') {
    onProgress?.(100);
    const best = softBytes.byteLength < originalSize ? softBytes : bytes;
    const pct = Math.max(0, Math.round(((originalSize - best.byteLength) / originalSize) * 100));
    return {
      bytes: best,
      originalSize,
      compressedSize: best.byteLength,
      savingsPercent: pct,
      pageCount,
    };
  }

  // Balanced or Max: rasterize pages with calibrated DPI & JPEG quality
  const dpiScale = level === 'balanced' ? 1.3 : 0.95;
  const jpegQuality = level === 'balanced' ? 0.65 : 0.42;

  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  let rasterBytes: Uint8Array;
  try {
    const pdf = await loadingTask.promise;
    const outDoc = await PDFDocument.create();

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const effectiveScale = Math.min(
        dpiScale,
        2000 / Math.max(1, baseVp.width, baseVp.height)
      );
      const renderVp = page.getViewport({ scale: effectiveScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise;
      }

      const jpgUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      canvas.width = 0;
      canvas.height = 0;
      const jpgBytes = dataUrlToUint8Array(jpgUrl);
      const embedded = await outDoc.embedJpg(jpgBytes);
      const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
      onProgress?.(15 + Math.round((i / pdf.numPages) * 80));
    }

    rasterBytes = new Uint8Array(await outDoc.save({ useObjectStreams: true }));
  } finally {
    await loadingTask.destroy();
  }
  onProgress?.(100);

  // Choose smaller between rasterized and soft-compressed so we never bloat tiny vector files
  const bestBytes =
    rasterBytes.byteLength < softBytes.byteLength ? rasterBytes : softBytes;
  const finalBytes = bestBytes.byteLength < originalSize ? bestBytes : bytes;
  const savingsPercent = Math.max(
    0,
    Math.round(((originalSize - finalBytes.byteLength) / originalSize) * 100)
  );

  return {
    bytes: finalBytes,
    originalSize,
    compressedSize: finalBytes.byteLength,
    savingsPercent,
    pageCount,
  };
}

export async function signAndAnnotatePdf(
  bytes: Uint8Array,
  annotations: SignAnnotation[],
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  onProgress?.(15);
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();

  for (let i = 0; i < annotations.length; i++) {
    const ann = annotations[i];
    const page = pages[ann.pageIndex];
    if (!page) continue;

    const { width: visW, height: visH } = getVisualPageSize(page);
    const boxW = ann.widthRatio * visW;
    const boxH = ann.heightRatio * visH;
    const vx = ann.xRatio * visW;
    const vyFromBottom = visH - ann.yRatio * visH - boxH;

    if (ann.type === 'signature' && ann.dataUrl) {
      const imgBytes = dataUrlToUint8Array(ann.dataUrl);
      const pngImage = await doc.embedPng(imgBytes);
      // Preserve signature aspect ratio inside placement box (matches CSS object-contain)
      const scale = Math.min(boxW / Math.max(1, pngImage.width), boxH / Math.max(1, pngImage.height));
      const drawW = pngImage.width * scale;
      const drawH = pngImage.height * scale;
      const dx = vx + (boxW - drawW) / 2;
      const dy = vyFromBottom + (boxH - drawH) / 2;
      drawImageInVisualCoords(page, pngImage, dx, dy, drawW, drawH);
    } else if ((ann.type === 'text' || ann.type === 'date') && ann.text) {
      // Rasterize Unicode text cleanly at 3x resolution so all 16 scripts + emojis render identically
      const textPng = renderTextStampToPng(
        ann.text,
        boxW,
        boxH,
        ann.color || '#0F172A'
      );
      const pngImage = await doc.embedPng(textPng);
      drawImageInVisualCoords(page, pngImage, vx, vyFromBottom, boxW, boxH);
    }
    onProgress?.(20 + Math.round(((i + 1) / Math.max(1, annotations.length)) * 70));
  }

  const outBytes = new Uint8Array(await doc.save({ useObjectStreams: true }));
  onProgress?.(100);
  return { bytes: outBytes, pageCount: doc.getPageCount() };
}

export async function imagesToPdf(
  images: ImageItemInput[],
  margin: MarginPreset,
  format: PageFormatPreset,
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.create();
  const marginPt = margin === 'none' ? 0 : margin === 'normal' ? 28 : 56;
  const A4_W = 595.28;
  const A4_H = 841.89;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const normalizedJpg = await rasterizeImageWithRotation(img.dataUrl, img.rotation);
    const jpgBytes = dataUrlToUint8Array(normalizedJpg.dataUrl);
    const embedded = await doc.embedJpg(jpgBytes);

    let pageW = A4_W;
    let pageH = A4_H;

    if (format === 'fit') {
      pageW = normalizedJpg.width + marginPt * 2;
      pageH = normalizedJpg.height + marginPt * 2;
    } else if (normalizedJpg.width > normalizedJpg.height) {
      // Landscape A4 when photo is wide
      pageW = A4_H;
      pageH = A4_W;
    }

    const availW = Math.max(10, pageW - marginPt * 2);
    const availH = Math.max(10, pageH - marginPt * 2);
    const scale = Math.min(availW / normalizedJpg.width, availH / normalizedJpg.height);
    const drawW = normalizedJpg.width * scale;
    const drawH = normalizedJpg.height * scale;

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
    onProgress?.(Math.round(((i + 1) / images.length) * 95));
  }

  const outBytes = new Uint8Array(await doc.save({ useObjectStreams: true }));
  onProgress?.(100);
  return { bytes: outBytes, pageCount: doc.getPageCount() };
}

export async function splitAndRotatePdf(
  bytes: Uint8Array,
  selectedPages: { pageIndex: number; rotationOffset: number }[],
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  onProgress?.(15);
  const srcDoc = await PDFDocument.load(bytes);
  const outDoc = await PDFDocument.create();

  for (let i = 0; i < selectedPages.length; i++) {
    const spec = selectedPages[i];
    const [copied] = await outDoc.copyPages(srcDoc, [spec.pageIndex]);
    if (spec.rotationOffset !== 0) {
      const current = copied.getRotation().angle;
      copied.setRotation(degrees((current + spec.rotationOffset) % 360));
    }
    outDoc.addPage(copied);
    onProgress?.(20 + Math.round(((i + 1) / selectedPages.length) * 75));
  }

  const outBytes = new Uint8Array(await outDoc.save({ useObjectStreams: true }));
  onProgress?.(100);
  return { bytes: outBytes, pageCount: outDoc.getPageCount() };
}

export async function pdfToImages(
  bytes: Uint8Array,
  format: 'png' | 'jpeg',
  onProgress?: (pct: number) => void
): Promise<{ pageNumber: number; dataUrl: string; blob: Blob; filename: string }[]> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loadingTask.promise;
    const total = pdf.numPages;
    const results: { pageNumber: number; dataUrl: string; blob: Blob; filename: string }[] = [];
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = format === 'png' ? 'png' : 'jpg';

    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const safeScale = Math.min(
        2.0,
        2200 / Math.max(1, baseVp.width, baseVp.height)
      );
      const viewport = page.getViewport({ scale: safeScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (format === 'jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      }
      const dataUrl = canvas.toDataURL(mime, 0.92);
      canvas.width = 0;
      canvas.height = 0;
      const blob = await (await fetch(dataUrl)).blob();
      results.push({
        pageNumber: i,
        dataUrl,
        blob,
        filename: `page_${i}.${ext}`,
      });
      onProgress?.(Math.round((i / total) * 100));
    }

    return results;
  } finally {
    await loadingTask.destroy();
  }
}

export async function watermarkPdf(
  bytes: Uint8Array,
  options: WatermarkOptions,
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  onProgress?.(15);
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const stampCache = new Map<string, PDFImage>();

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const { width: visW, height: visH } = getVisualPageSize(page);
    const key = `${Math.round(visW)}x${Math.round(visH)}`;
    let overlayImg = stampCache.get(key);
    if (!overlayImg) {
      const pngBytes = renderWatermarkOverlayToPng(visW, visH, options);
      overlayImg = await doc.embedPng(pngBytes);
      stampCache.set(key, overlayImg);
    }

    drawImageInVisualCoords(page, overlayImg, 0, 0, visW, visH);
    onProgress?.(20 + Math.round(((i + 1) / Math.max(1, pages.length)) * 75));
  }

  const outBytes = new Uint8Array(await doc.save({ useObjectStreams: true }));
  onProgress?.(100);
  return { bytes: outBytes, pageCount: doc.getPageCount() };
}

function getVisualPageSize(page: PDFPage): { width: number; height: number; rot: number } {
  const { width, height } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  if (rot === 90 || rot === 270) {
    return { width: height, height: width, rot };
  }
  return { width, height, rot };
}

function drawImageInVisualCoords(
  page: PDFPage,
  image: PDFImage,
  vx: number,
  vyFromBottom: number,
  vw: number,
  vh: number
) {
  const { width: rawW, height: rawH } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;

  if (rot === 90) {
    page.drawImage(image, {
      x: rawW - vyFromBottom,
      y: vx,
      width: vw,
      height: vh,
      rotate: degrees(90),
    });
  } else if (rot === 180) {
    page.drawImage(image, {
      x: rawW - vx,
      y: rawH - vyFromBottom,
      width: vw,
      height: vh,
      rotate: degrees(180),
    });
  } else if (rot === 270) {
    page.drawImage(image, {
      x: vyFromBottom,
      y: rawH - vx,
      width: vw,
      height: vh,
      rotate: degrees(270),
    });
  } else {
    page.drawImage(image, {
      x: vx,
      y: vyFromBottom,
      width: vw,
      height: vh,
    });
  }
}

function renderTextStampToPng(
  text: string,
  boxW: number,
  boxH: number,
  colorHex: string
): Uint8Array {
  const scale = 3;
  const cw = Math.max(24, Math.round(boxW * scale));
  const ch = Math.max(16, Math.round(boxH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, cw, ch);
    let fontPx = Math.max(16, Math.round(ch * 0.56));
    ctx.font = `700 ${fontPx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const measured = ctx.measureText(text).width;
    const maxW = cw * 0.94;
    if (measured > maxW && measured > 0) {
      fontPx = Math.max(12, Math.floor(fontPx * (maxW / measured)));
      ctx.font = `700 ${fontPx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    }
    ctx.fillStyle = colorHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2);
  }
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return dataUrlToUint8Array(url);
}

function renderWatermarkOverlayToPng(
  pageW: number,
  pageH: number,
  options: WatermarkOptions
): Uint8Array {
  const safeW = Math.max(100, pageW);
  const safeH = Math.max(100, pageH);
  const scale = Math.min(2, 1400 / Math.max(safeW, safeH));
  const cw = Math.max(100, Math.round(safeW * scale));
  const ch = Math.max(100, Math.round(safeH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, cw, ch);
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((options.angle * Math.PI) / 180);
    ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));
    ctx.fillStyle = options.colorHex;
    const proportionalScale = Math.min(safeW, safeH) / 595;
    const px = Math.max(16, Math.round(options.fontSize * proportionalScale * scale));
    ctx.font = `800 ${px}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.text, 0, 0);
    ctx.restore();
  }
  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  const bytes = dataUrlToUint8Array(url);
  if (bytes.length === 0) {
    throw new Error('Watermark render failed');
  }
  return bytes;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function rasterizeImageWithRotation(
  dataUrl: string,
  rotation: number
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const rot = ((rotation % 360) + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const w = swap ? img.height : img.width;
      const h = swap ? img.width : img.height;

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', 0.92),
        width: w,
        height: h,
      });
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

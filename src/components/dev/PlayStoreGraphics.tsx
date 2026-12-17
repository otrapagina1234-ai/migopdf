import React, { useEffect, useRef, useState } from 'react';
import { Download, Film, Image as ImageIcon } from 'lucide-react';

type GraphicPreset =
  | 'icon_512'
  | 'banner_1024'
  | 'tv_1280'
  | 'phone_1080'
  | 'tablet7_1200'
  | 'tablet10_2560'
  | 'pc_1920';

type ScreenshotScene = 'tools' | 'compress' | 'sign' | 'split_watermark';

const PRESET_DIMS: Record<GraphicPreset, [number, number]> = {
  icon_512: [512, 512],
  banner_1024: [1024, 500],
  tv_1280: [1280, 720],
  phone_1080: [1080, 1920],
  tablet7_1200: [1200, 1920],
  tablet10_2560: [2560, 1600],
  pc_1920: [1920, 1080],
};

const SCENE_OPTIONS: { id: ScreenshotScene; label: string }[] = [
  { id: 'tools', label: 'Captura 1: 7 Herramientas' },
  { id: 'compress', label: 'Captura 2: Compresión -82%' },
  { id: 'sign', label: 'Captura 3: Firma y Escáner' },
  { id: 'split_watermark', label: 'Captura 4: Dividir y Marca de agua' },
];

export const PlayStoreGraphics: React.FC = () => {
  const [preset, setPreset] = useState<GraphicPreset>('icon_512');
  const [scene, setScene] = useState<ScreenshotScene>('tools');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [withMusic, setWithMusic] = useState(true);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
      }
    };
  }, []);

  const renderGraphicDataUrl = (
    target: GraphicPreset,
    targetScene: ScreenshotScene
  ): string => {
    const canvas = document.createElement('canvas');
    const [w, h] = PRESET_DIMS[target];
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    if (target === 'icon_512') {
      drawAppIcon(ctx, w, h);
    } else if (target === 'banner_1024') {
      drawFeatureGraphic(ctx, w, h);
    } else if (target === 'tv_1280') {
      drawTvBanner(ctx, w, h);
    } else if (target === 'phone_1080' || target === 'tablet7_1200') {
      drawPortraitScreenshot(ctx, w, h, targetScene, target === 'tablet7_1200');
    } else if (target === 'pc_1920') {
      drawDesktop1080Screenshot(ctx, w, h, targetScene);
    } else {
      drawTablet10LandscapeScreenshot(ctx, w, h, targetScene);
    }

    const url =
      target === 'tv_1280'
        ? canvas.toDataURL('image/jpeg', 0.96)
        : canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    return url;
  };

  const renderGraphic = (target: GraphicPreset, targetScene: ScreenshotScene = scene) => {
    setPreset(target);
    setScene(targetScene);
    const url = renderGraphicDataUrl(target, targetScene);
    if (url) setPreviewUrl(url);
  };

  const downloadGraphic = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    const ext = preset === 'tv_1280' ? 'jpg' : 'png';
    const suffix =
      preset === 'icon_512' || preset === 'banner_1024' || preset === 'tv_1280'
        ? preset
        : `${preset}_${scene}`;
    a.download = `migopdf_${suffix}.${ext}`;
    a.click();
  };

  const downloadAllFourForPreset = async () => {
    for (let i = 0; i < SCENE_OPTIONS.length; i++) {
      const sc = SCENE_OPTIONS[i];
      const url = renderGraphicDataUrl(preset, sc.id);
      if (!url) continue;
      const a = document.createElement('a');
      a.href = url;
      a.download = `migopdf_${preset}_${i + 1}_${sc.id}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      await new Promise((r) => setTimeout(r, 180));
    }
  };

  const generatePromoVideo = async () => {
    setVideoError(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideoUrl(null);

    if (typeof MediaRecorder === 'undefined') {
      setVideoError('MediaRecorder no disponible en este navegador.');
      return;
    }

    const canvas = previewCanvasRef.current || document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    if (typeof canvas.captureStream !== 'function') {
      setVideoError('captureStream no disponible en este navegador.');
      return;
    }

    setVideoProgress(1);
    const ctx = canvas.getContext('2d')!;
    const stream = canvas.captureStream(30);
    let audioCtx: AudioContext | null = null;

    if (withMusic && typeof AudioContext !== 'undefined') {
      try {
        audioCtx = new AudioContext();
        const dest = audioCtx.createMediaStreamDestination();
        const master = audioCtx.createGain();
        master.gain.value = 0.05;
        master.connect(dest);

        // Gentle 30s ambient progression across 6 phrases
        const melody = [261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 349.23, 329.63];
        for (let step = 0; step < 30; step++) {
          const osc = audioCtx.createOscillator();
          const noteGain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.value = melody[step % melody.length];
          const t0 = audioCtx.currentTime + step * 1.0;
          noteGain.gain.setValueAtTime(0.001, t0);
          noteGain.gain.exponentialRampToValueAtTime(0.6, t0 + 0.12);
          noteGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.95);
          osc.connect(noteGain);
          noteGain.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.98);
        }
        dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      } catch {
        // Fallback silent video if audio capture blocked
      }
    }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<void>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const nextUrl = URL.createObjectURL(blob);
        videoUrlRef.current = nextUrl;
        setVideoUrl(nextUrl);
        setVideoProgress(null);
        audioCtx?.close();
        resolve();
      };
    });

    recorder.start();

    const durationMs = 30000;
    const start = performance.now();

    const scenes = [
      {
        badge: '01 · 100% OFFLINE PDF STUDIO',
        title: 'MigoPDF',
        sub: 'Edit, Merge, Compress & Sign PDFs on Your Device',
        detail: 'Zero server uploads · Zero accounts · Total privacy',
        bg: '#0F172A',
        accent: '#DC2626',
      },
      {
        badge: '02 · MERGE & REORDER PAGES',
        title: 'Merge PDFs Visually',
        sub: 'Combine multiple documents or reorder single pages',
        detail: 'Move pages up/down, delete extras & export in seconds',
        bg: '#1E293B',
        accent: '#F87171',
      },
      {
        badge: '03 · REAL SIZE SAVINGS',
        title: 'Compress PDFs up to -82%',
        sub: '6.4 MB → 1.1 MB · See exact savings before saving',
        detail: 'Choose Soft, Balanced or Maximum compression',
        bg: '#064E3B',
        accent: '#34D399',
      },
      {
        badge: '04 · SIGN & PHOTO SCANNER',
        title: 'Touch Sign & Images to PDF',
        sub: 'Draw your signature, save locally & scan JPG/PNG/WebP',
        detail: 'Add dates, custom text & fit to A4 cleanly',
        bg: '#0F172A',
        accent: '#F59E0B',
      },
      {
        badge: '05 · SPLIT, ROTATE & WATERMARK',
        title: 'Full Page Control',
        sub: 'Extract pages, rotate 90°/180° & export PNG/JPG',
        detail: 'Add custom watermarks with opacity, color & angle',
        bg: '#1E1B4B',
        accent: '#818CF8',
      },
      {
        badge: '06 · GLOBAL & READY',
        title: '16 Languages · Mobile & Tablet',
        sub: 'Download MigoPDF on Google Play Today',
        detail: 'Light & Dark mode · Works anywhere without internet',
        bg: '#991B1B',
        accent: '#FFFFFF',
      },
    ];

    const drawFrame = () => {
      const elapsed = performance.now() - start;
      const pct = Math.min(1, elapsed / durationMs);
      setVideoProgress(Math.round(pct * 100));

      const totalScenes = scenes.length;
      const sceneIdx = Math.min(totalScenes - 1, Math.floor(pct * totalScenes));
      const scenePct = (pct * totalScenes) % 1;
      const sc = scenes[sceneIdx];

      ctx.fillStyle = sc.bg;
      ctx.fillRect(0, 0, 1280, 720);

      // Subtle decorative glow
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.arc(1060, 180 + Math.sin(pct * Math.PI * 4) * 30, 240, 0, Math.PI * 2);
      ctx.fill();

      // Animated accent bar
      ctx.fillStyle = sc.accent;
      ctx.fillRect(100, 185, 110 + scenePct * 220, 8);

      const alpha = Math.min(1, scenePct * 4);
      ctx.globalAlpha = alpha;

      ctx.fillStyle = sc.accent;
      ctx.font = '700 22px sans-serif';
      ctx.fillText(sc.badge, 100, 236);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 62px sans-serif';
      ctx.fillText(sc.title, 100, 322);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '500 32px sans-serif';
      ctx.fillText(sc.sub, 100, 390);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 25px sans-serif';
      ctx.fillText(sc.detail, 100, 444);

      ctx.globalAlpha = 1;

      // Elapsed time + progress bar
      const secNow = Math.min(30, Math.floor(elapsed / 1000));
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 20px monospace';
      ctx.fillText(`00:${String(secNow).padStart(2, '0')} / 00:30`, 100, 600);

      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(100, 620, 1080, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(100, 620, 1080 * pct, 8);

      if (elapsed < durationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
    await donePromise;
  };

  const isScreenshotPreset =
    preset === 'phone_1080' ||
    preset === 'tablet7_1200' ||
    preset === 'tablet10_2560' ||
    preset === 'pc_1920';

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
          <ImageIcon className="h-4 w-4 text-red-600" />
          Generador PNG Google Play (Mínimo 4 capturas por dispositivo)
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['icon_512', 'Icono 512×512'],
              ['banner_1024', 'Banner 1024×500'],
              ['tv_1280', 'Banner TV 1280×720'],
              ['phone_1080', 'Móvil 1080×1920'],
              ['tablet7_1200', 'Tablet 7" 1200×1920'],
              ['tablet10_2560', 'Tablet 10" 2560×1600'],
              ['pc_1920', 'PC / Chromebook 1920×1080'],
            ] as [GraphicPreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => renderGraphic(id, scene)}
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                preset === id && previewUrl
                  ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                  : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {isScreenshotPreset && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SCENE_OPTIONS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => renderGraphic(preset, sc.id)}
                className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium ${
                  scene === sc.id
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}

        {previewUrl && (
          <div className="space-y-2 pt-1">
            <img
              src={previewUrl}
              alt={preset}
              className="max-h-72 rounded-xl border border-slate-200 object-contain dark:border-slate-700"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadGraphic}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white"
              >
                <Download className="h-4 w-4" />
                Descargar {preset === 'tv_1280' ? 'JPG' : 'PNG'} ({PRESET_DIMS[preset][0]}×{PRESET_DIMS[preset][1]})
              </button>
              {isScreenshotPreset && (
                <button
                  type="button"
                  onClick={downloadAllFourForPreset}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900"
                >
                  <Download className="h-4 w-4" />
                  Descargar las 4 capturas ({preset})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 30s HD YouTube Promo Video Generator */}
      <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
            <Film className="h-4 w-4 text-red-600" />
            Vídeo YouTube HD 1280×720 (30s)
          </div>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={withMusic}
              onChange={(e) => setWithMusic(e.target.checked)}
              className="accent-red-600"
            />
            Música suave
          </label>
        </div>

        <canvas ref={previewCanvasRef} className="hidden" />

        <button
          type="button"
          disabled={videoProgress !== null}
          onClick={generatePromoVideo}
          className="min-h-[42px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
        >
          {videoProgress !== null
            ? `Renderizando vídeo YouTube 30s... ${videoProgress}%`
            : 'Generar Vídeo YouTube HD 1280×720 (30s)'}
        </button>

        {videoError && <p className="text-xs font-semibold text-red-600">{videoError}</p>}

        {videoUrl && (
          <div className="space-y-2">
            <video src={videoUrl} controls className="w-full max-w-md rounded-xl" />
            <a
              href={videoUrl}
              download="migopdf_youtube_30s_720p.webm"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white"
            >
              <Download className="h-4 w-4" />
              Descargar Vídeo YouTube (30s)
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

function drawMigoPdfEmblem(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  size: number,
  radiusRatio = 116 / 512
) {
  const s = size / 512;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  const bgGrad = ctx.createLinearGradient(24, 16, 488, 496);
  bgGrad.addColorStop(0, '#0F172A');
  bgGrad.addColorStop(0.55, '#1E1B4B');
  bgGrad.addColorStop(1, '#3B0D26');
  ctx.fillStyle = bgGrad;
  roundRect(ctx, 0, 0, 512, 512, 512 * radiusRatio);
  ctx.fill();

  const radGrad = ctx.createRadialGradient(384, 128, 10, 384, 128, 340);
  radGrad.addColorStop(0, 'rgba(244, 63, 94, 0.38)');
  radGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = radGrad;
  roundRect(ctx, 0, 0, 512, 512, 512 * radiusRatio);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 4;
  roundRect(ctx, 24, 24, 464, 464, 96);
  ctx.stroke();

  // Left White Sheet Pillar
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, 112, 132, 84, 232, 26);
  ctx.fill();

  // Right Coral-Ruby Sheet Pillar
  ctx.fillStyle = '#E11D48';
  roundRect(ctx, 316, 132, 84, 232, 26);
  ctx.fill();

  // Document Lines on Left Wing
  ctx.fillStyle = '#CBD5E1';
  roundRect(ctx, 131, 216, 48, 11, 5.5);
  ctx.fill();
  roundRect(ctx, 131, 241, 33, 11, 5.5);
  ctx.fill();

  // Center Folded-Ribbon 'M' Notch
  ctx.fillStyle = '#F43F5E';
  ctx.beginPath();
  ctx.moveTo(168, 132);
  ctx.lineTo(213, 132);
  ctx.lineTo(256, 260);
  ctx.lineTo(242, 289);
  ctx.lineTo(196, 255);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9F1239';
  ctx.beginPath();
  ctx.moveTo(344, 132);
  ctx.lineTo(299, 132);
  ctx.lineTo(256, 260);
  ctx.lineTo(270, 289);
  ctx.lineTo(316, 255);
  ctx.closePath();
  ctx.fill();

  // Central Join Pivot Ring
  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.arc(256, 271, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(256, 271, 12, 0, Math.PI * 2);
  ctx.fill();

  // Golden Signature Pen Arc
  const goldGrad = ctx.createLinearGradient(138, 394, 350, 378);
  goldGrad.addColorStop(0, '#F59E0B');
  goldGrad.addColorStop(0.6, '#FBBF24');
  goldGrad.addColorStop(1, '#FDE68A');
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(138, 394);
  ctx.bezierCurveTo(199, 419, 279, 411, 350, 378);
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(368, 370, 10, 0, Math.PI * 2);
  ctx.fill();

  // Crisp Coral 'PDF' Corner Badge
  ctx.fillStyle = '#E11D48';
  roundRect(ctx, 95, 95, 104, 47, 14);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 25px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PDF', 147, 127);
  ctx.textAlign = 'left';

  ctx.restore();
}

function drawAppIcon(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawMigoPdfEmblem(ctx, 0, 0, Math.min(w, h));
}

function drawFeatureGraphic(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
  ctx.beginPath();
  ctx.arc(860, 250, 260, 0, Math.PI * 2);
  ctx.fill();

  drawMigoPdfEmblem(ctx, 64, 80, 112);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 60px sans-serif';
  ctx.fillText('MigoPDF', 196, 152);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 28px sans-serif';
  ctx.fillText('Merge · Compress · Sign · Scan · Split', 64, 248);
  ctx.fillStyle = '#FDA4AF';
  ctx.font = '700 26px sans-serif';
  ctx.fillText('100% Offline & Private · Zero Server Uploads', 64, 304);

  const tags = ['Merge PDF', 'Compress -82%', 'Touch Sign', '16 Languages'];
  tags.forEach((tg, i) => {
    const x = 64 + i * 224;
    ctx.fillStyle = '#1E293B';
    roundRect(ctx, x, 366, 204, 56, 14);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 21px sans-serif';
    ctx.fillText(tg, x + 22, 402);
  });
}

function drawTvBanner(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.55, '#1E1B4B');
  grad.addColorStop(1, '#3B0D26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(1040, 200, 20, 1040, 200, 420);
  glow.addColorStop(0, 'rgba(225, 29, 72, 0.34)');
  glow.addColorStop(1, 'rgba(225, 29, 72, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawMigoPdfEmblem(ctx, 112, 190, 340);

  ctx.fillStyle = '#FDA4AF';
  ctx.font = '700 26px sans-serif';
  ctx.fillText('ANDROID TV · 100% OFFLINE PDF STUDIO', 504, 240);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 96px sans-serif';
  ctx.fillText('MigoPDF', 500, 346);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 32px sans-serif';
  ctx.fillText('Merge · Compress · Sign · Scan · Split', 504, 418);

  const tags = ['100% Private', 'Touch Sign', 'Compress -82%', '16 Languages'];
  tags.forEach((tg, i) => {
    const x = 504 + i * 172;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRect(ctx, x, 468, 160, 52, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tg, x + 80, 501);
  });
  ctx.textAlign = 'left';
}

function drawPortraitScreenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: ScreenshotScene,
  isTablet7: boolean
) {
  const s = w / 1080;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#E11D48';
  ctx.fillRect(0, 0, w, 440 * s);

  const headerTitle =
    scene === 'tools'
      ? 'MigoPDF'
      : scene === 'compress'
      ? 'Compress PDF -82%'
      : scene === 'sign'
      ? 'Touch Sign & Scan'
      : 'Split, Rotate & Watermark';
  const headerSub =
    scene === 'tools'
      ? isTablet7
        ? '7" Tablet & Mobile · 100% Offline PDF Studio'
        : '100% Offline PDF Studio · Zero Uploads'
      : scene === 'compress'
      ? '6.4 MB → 1.1 MB · Real savings before saving'
      : scene === 'sign'
      ? 'Draw signature, add date & scan photos to PDF'
      : 'Extract pages, rotate 90°/180° & export PNG/JPG';

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(62 * s)}px sans-serif`;
  ctx.fillText(headerTitle, 80 * s, 175 * s);
  ctx.font = `500 ${Math.round(33 * s)}px sans-serif`;
  ctx.fillStyle = '#FEE2E2';
  ctx.fillText(headerSub, 80 * s, 245 * s);
  ctx.fillText('16 Languages · Private on-device processing', 80 * s, 300 * s);

  const cardX = 76 * s;
  const cardY = 365 * s;
  const cardW = w - 152 * s;
  const cardH = h - 450 * s;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, cardX, cardY, cardW, cardH, 44 * s);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 4 * s;
  ctx.stroke();

  if (scene === 'tools') {
    const cards = [
      ['Merge PDFs', 'Combine files or pages'],
      ['Compress PDF', '6.4 MB → 1.1 MB (-82%)'],
      ['Sign & Annotate', 'Touch signature & date'],
      ['Images to PDF', 'Fast JPG/PNG scanner'],
      ['Split & Rotate', 'Extract or rotate 90°'],
      ['PDF to Images', 'Export PNG or JPG'],
    ];
    const pad = 48 * s;
    const gap = 32 * s;
    const boxW = (cardW - pad * 2 - gap) / 2;
    const boxH = 330 * s;
    cards.forEach(([title, sub], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = cardX + pad + col * (boxW + gap);
      const cy = cardY + 60 * s + row * (boxH + 34 * s);
      ctx.fillStyle = '#F1F5F9';
      roundRect(ctx, cx, cy, boxW, boxH, 26 * s);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      roundRect(ctx, cx + 30 * s, cy + 30 * s, 68 * s, 68 * s, 16 * s);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.round(32 * s)}px sans-serif`;
      ctx.fillText(title, cx + 30 * s, cy + 164 * s);
      ctx.fillStyle = '#475569';
      ctx.font = `400 ${Math.round(23 * s)}px sans-serif`;
      ctx.fillText(sub, cx + 30 * s, cy + 216 * s);
    });
  } else if (scene === 'compress') {
    drawCompressShowcase(ctx, cardX + 52 * s, cardY + 70 * s, cardW - 104 * s, s);
  } else if (scene === 'sign') {
    drawSignShowcase(ctx, cardX + 52 * s, cardY + 70 * s, cardW - 104 * s, s);
  } else {
    drawSplitWatermarkShowcase(ctx, cardX + 52 * s, cardY + 70 * s, cardW - 104 * s, s);
  }
}

function drawTablet10LandscapeScreenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: ScreenshotScene
) {
  const s = w / 2560;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawMigoPdfEmblem(ctx, 110 * s, 96 * s, 96 * s);

  const heading =
    scene === 'tools'
      ? 'MigoPDF — Tablet 10" Studio'
      : scene === 'compress'
      ? 'Compress PDFs Offline · Up to -82%'
      : scene === 'sign'
      ? 'Sign, Annotate & Scan to PDF Offline'
      : 'Split, Rotate 90° & Watermark PDFs';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(70 * s)}px sans-serif`;
  ctx.fillText(heading, 230 * s, 152 * s);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${Math.round(34 * s)}px sans-serif`;
  ctx.fillText(
    '100% On-Device Processing · 16 Languages · Zero Server Uploads',
    230 * s,
    208 * s
  );

  if (scene === 'tools') {
    const tools = [
      ['Merge PDFs', 'Combine multiple PDFs & reorder pages'],
      ['Compress PDF', '6.4 MB → 1.1 MB · Real savings preview'],
      ['Touch Signature', 'Draw signature, add dates & text'],
      ['Images to PDF', 'Fast JPG, PNG & WebP photo scanner'],
      ['Split & Rotate', 'Extract pages or rotate 90°/180°'],
      ['Watermark & PNG', 'Custom watermarks & image export'],
    ];
    tools.forEach(([title, sub], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = (110 + col * 795) * s;
      const cy = (300 + row * 560) * s;
      ctx.fillStyle = '#1E293B';
      roundRect(ctx, cx, cy, 745 * s, 500 * s, 36 * s);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3 * s;
      ctx.stroke();

      ctx.fillStyle = '#DC2626';
      roundRect(ctx, cx + 48 * s, cy + 48 * s, 96 * s, 96 * s, 24 * s);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${Math.round(46 * s)}px sans-serif`;
      ctx.fillText(title, cx + 48 * s, cy + 250 * s);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `400 ${Math.round(30 * s)}px sans-serif`;
      ctx.fillText(sub, cx + 48 * s, cy + 320 * s);
    });
  } else {
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 110 * s, 290 * s, 2340 * s, 1190 * s, 44 * s);
    ctx.fill();
    if (scene === 'compress') {
      drawCompressShowcase(ctx, 210 * s, 370 * s, 2140 * s, 1.8 * s);
    } else if (scene === 'sign') {
      drawSignShowcase(ctx, 210 * s, 370 * s, 2140 * s, 1.8 * s);
    } else {
      drawSplitWatermarkShowcase(ctx, 210 * s, 370 * s, 2140 * s, 1.8 * s);
    }
  }
}

function drawDesktop1080Screenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: ScreenshotScene
) {
  const s = w / 1920;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(1, '#1E293B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient red/indigo glow for desktop window depth
  ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
  ctx.beginPath();
  ctx.arc(1660 * s, 220 * s, 380 * s, 0, Math.PI * 2);
  ctx.fill();

  // Desktop App Frame
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, 84 * s, 64 * s, w - 168 * s, h - 128 * s, 28 * s);
  ctx.fill();

  // Desktop Window Header Bar
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 84 * s, 64 * s, w - 168 * s, 96 * s, 28 * s);
  ctx.fill();
  ctx.fillRect(84 * s, 128 * s, w - 168 * s, 32 * s);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(84 * s, 158 * s, w - 168 * s, 2 * s);

  drawMigoPdfEmblem(ctx, 122 * s, 86 * s, 52 * s);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 ${Math.round(30 * s)}px sans-serif`;
  ctx.fillText('MigoPDF · Desktop & Chromebook Studio', 192 * s, 122 * s);

  ctx.fillStyle = '#E11D48';
  roundRect(ctx, w - 340 * s, 88 * s, 210 * s, 46 * s, 12 * s);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(20 * s)}px sans-serif`;
  ctx.fillText('100% Offline Ready', w - 318 * s, 118 * s);

  // Hero Headline inside Desktop Window
  const heading =
    scene === 'tools'
      ? '7 Private PDF Tools for PC, Chromebook & Android'
      : scene === 'compress'
      ? 'Compress PDFs Locally — Preview Exact Savings Before Saving'
      : scene === 'sign'
      ? 'Draw Signatures, Add Dates & Scan Photos Offline'
      : 'Split Pages, Rotate 90° & Apply Custom Watermarks';

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 ${Math.round(42 * s)}px sans-serif`;
  ctx.fillText(heading, 132 * s, 232 * s);
  ctx.fillStyle = '#475569';
  ctx.font = `500 ${Math.round(23 * s)}px sans-serif`;
  ctx.fillText(
    'Zero server uploads · Works offline without internet · 16 Languages',
    132 * s,
    274 * s
  );

  if (scene === 'tools') {
    const tools = [
      ['Merge PDFs', 'Combine files or reorder pages'],
      ['Compress PDF', '6.4 MB → 1.1 MB (-82%)'],
      ['Sign & Annotate', 'Touch or mouse signature'],
      ['Images to PDF', 'Fast JPG/PNG/WebP scanner'],
      ['Split & Rotate', 'Extract or rotate pages 90°'],
      ['Watermark & Export', 'Diagonal text & PNG/JPG'],
    ];
    tools.forEach(([title, sub], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = (132 + col * 564) * s;
      const cy = (324 + row * 316) * s;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, cx, cy, 532 * s, 276 * s, 24 * s);
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 3 * s;
      ctx.stroke();

      ctx.fillStyle = '#E11D48';
      roundRect(ctx, cx + 32 * s, cy + 32 * s, 68 * s, 68 * s, 18 * s);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.round(30 * s)}px sans-serif`;
      ctx.fillText(title, cx + 32 * s, cy + 162 * s);
      ctx.fillStyle = '#475569';
      ctx.font = `400 ${Math.round(21 * s)}px sans-serif`;
      ctx.fillText(sub, cx + 32 * s, cy + 206 * s);
    });
  } else {
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 132 * s, 316 * s, w - 264 * s, 650 * s, 28 * s);
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    if (scene === 'compress') {
      drawCompressShowcase(ctx, 210 * s, 360 * s, w - 420 * s, 0.72 * s);
    } else if (scene === 'sign') {
      drawSignShowcase(ctx, 210 * s, 360 * s, w - 420 * s, 0.72 * s);
    } else {
      drawSplitWatermarkShowcase(ctx, 210 * s, 360 * s, w - 420 * s, 0.72 * s);
    }
  }
}

function drawCompressShowcase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  s: number
) {
  ctx.fillStyle = '#ECFDF5';
  roundRect(ctx, x, y, w, 250 * s, 28 * s);
  ctx.fill();
  ctx.fillStyle = '#047857';
  ctx.font = `800 ${Math.round(46 * s)}px sans-serif`;
  ctx.fillText('6.4 MB → 1.1 MB · -82%', x + 44 * s, y + 110 * s);
  ctx.fillStyle = '#065F46';
  ctx.font = `500 ${Math.round(28 * s)}px sans-serif`;
  ctx.fillText('Real compressed size preview before saving', x + 44 * s, y + 178 * s);

  const tiers = [
    ['Soft', 'Lossless metadata & object streams'],
    ['Balanced', 'Optimal sharpness & weight reduction'],
    ['Maximum Compression', 'Smallest file ready for email & chat'],
  ];
  tiers.forEach(([title, sub], idx) => {
    const ty = y + (310 + idx * 195) * s;
    ctx.fillStyle = idx === 2 ? '#FEF2F2' : '#F8FAFC';
    roundRect(ctx, x, ty, w, 165 * s, 24 * s);
    ctx.fill();
    ctx.strokeStyle = idx === 2 ? '#DC2626' : '#CBD5E1';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(34 * s)}px sans-serif`;
    ctx.fillText(title, x + 36 * s, ty + 68 * s);
    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.round(24 * s)}px sans-serif`;
    ctx.fillText(sub, x + 36 * s, ty + 118 * s);
  });
}

function drawSignShowcase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  s: number
) {
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, x, y, w, 360 * s, 28 * s);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3 * s;
  ctx.stroke();

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 8 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 90 * s, y + 230 * s);
  ctx.bezierCurveTo(x + 190 * s, y + 90 * s, x + 280 * s, y + 290 * s, x + 420 * s, y + 150 * s);
  ctx.bezierCurveTo(x + 480 * s, y + 100 * s, x + 530 * s, y + 230 * s, x + 650 * s, y + 185 * s);
  ctx.stroke();

  ctx.fillStyle = '#DC2626';
  ctx.font = `700 ${Math.round(28 * s)}px sans-serif`;
  ctx.fillText('Saved locally · Touch Draw + Date + Text', x + 40 * s, y + 320 * s);

  const feats = [
    ['Place Anywhere', 'Tap or drag signature & date on any page'],
    ['Save & Share', 'Android Share sheet + Local Downloads'],
  ];
  feats.forEach(([title, sub], idx) => {
    const fy = y + (415 + idx * 195) * s;
    ctx.fillStyle = '#F1F5F9';
    roundRect(ctx, x, fy, w, 165 * s, 24 * s);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(34 * s)}px sans-serif`;
    ctx.fillText(title, x + 36 * s, fy + 68 * s);
    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.round(24 * s)}px sans-serif`;
    ctx.fillText(sub, x + 36 * s, fy + 118 * s);
  });
}

function drawSplitWatermarkShowcase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  s: number
) {
  ctx.fillStyle = '#FEF2F2';
  roundRect(ctx, x, y, w, 250 * s, 28 * s);
  ctx.fill();
  ctx.fillStyle = '#DC2626';
  ctx.font = `800 ${Math.round(44 * s)}px sans-serif`;
  ctx.fillText('CONFIDENTIAL · COPY', x + 44 * s, y + 110 * s);
  ctx.fillStyle = '#7F1D1D';
  ctx.font = `500 ${Math.round(27 * s)}px sans-serif`;
  ctx.fillText('Custom angle, opacity, color & 16 languages', x + 44 * s, y + 178 * s);

  const items = [
    ['Split & Extract', 'Pick exact pages or delete unwanted pages'],
    ['Rotate 90° / 180°', 'Fix upside-down or sideways scans instantly'],
    ['PDF to PNG / JPG', 'Export crisp pages ready to share anywhere'],
  ];
  items.forEach(([title, sub], idx) => {
    const iy = y + (310 + idx * 195) * s;
    ctx.fillStyle = '#F8FAFC';
    roundRect(ctx, x, iy, w, 165 * s, 24 * s);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(34 * s)}px sans-serif`;
    ctx.fillText(title, x + 36 * s, iy + 68 * s);
    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.round(24 * s)}px sans-serif`;
    ctx.fillText(sub, x + 36 * s, iy + 118 * s);
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

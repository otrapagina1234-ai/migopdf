import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Gift,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { saveFileLocally } from '../../services/nativeBridge';
import {
  clearRecentFiles,
  getDefaultDevConfig,
  type AdMobDevConfig,
} from '../../services/storage';
import { ASO_TEXTS } from './androidTemplates';
import { PlayStoreGraphics } from './PlayStoreGraphics';

type DevTab = 'admob' | 'aso' | 'graphics' | 'diag';

interface DevStudioModalProps {
  open: boolean;
  onClose: () => void;
  devConfig: AdMobDevConfig;
  onUpdateDevConfig: (cfg: AdMobDevConfig) => void;
  currentLang: string;
  onTriggerInterstitialTest: () => void;
  onTriggerRewardedTest: () => void;
}

export const DevStudioModal: React.FC<DevStudioModalProps> = ({
  open,
  onClose,
  devConfig,
  onUpdateDevConfig,
  currentLang,
  onTriggerInterstitialTest,
  onTriggerRewardedTest,
}) => {
  const [tab, setTab] = useState<DevTab>(() => {
    try {
      const saved = sessionStorage.getItem('quickpdf_pro_dev_tab_v1');
      if (saved === 'admob' || saved === 'aso' || saved === 'graphics' || saved === 'diag') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'admob';
  });
  const [draft, setDraft] = useState<AdMobDevConfig>(devConfig);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [diagMsg, setDiagMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(devConfig);
      setSyncNotice(null);
    }
  }, [open, devConfig]);

  if (!open) return null;

  const selectTab = (next: DevTab) => {
    setTab(next);
    try {
      sessionStorage.setItem('quickpdf_pro_dev_tab_v1', next);
    } catch {
      // ignore
    }
  };

  const normalizedDraft: AdMobDevConfig = {
    appId: draft.appId.trim(),
    publisherId: draft.publisherId.trim(),
    bannerId: draft.bannerId.trim(),
    interstitialId: draft.interstitialId.trim(),
    rewardedId: draft.rewardedId.trim(),
    packageName: draft.packageName.trim() || 'com.amp77.migopdf',
    playStoreUrl:
      draft.playStoreUrl.trim() ||
      `https://play.google.com/store/apps/details?id=${draft.packageName.trim() || 'com.amp77.migopdf'}`,
    versionName: draft.versionName.trim() || '1.0.0',
    versionCode: Math.max(1, Number(draft.versionCode) || 100),
    proSkuId: draft.proSkuId.trim() || 'remove_ads_pro',
  };

  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(devConfig);

  const usesTestAdMobIds =
    normalizedDraft.appId.includes('3940256099942544') ||
    normalizedDraft.bannerId.includes('3940256099942544') ||
    normalizedDraft.interstitialId.includes('3940256099942544') ||
    normalizedDraft.rewardedId.includes('3940256099942544') ||
    normalizedDraft.publisherId === 'pub-0000000000000000';

  const handleSaveAndSync = () => {
    setDraft(normalizedDraft);
    onUpdateDevConfig(normalizedDraft);
    setSyncNotice(
      window.AndroidBridge?.syncAdMobConfig
        ? 'IDs guardados y sincronizados con AndroidBridge y almacenamiento local.'
        : 'IDs guardados y sincronizados en la app. Listo para exportar a Android.'
    );
  };

  const appAdsTxt = `# app-ads.txt for ${normalizedDraft.packageName}\ngoogle.com, ${normalizedDraft.publisherId}, DIRECT, f08c47fec0942fa0`;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0 pr-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
              Herramientas Play Store & AdMob
            </h2>
            <p className="text-xs text-slate-500 truncate">
              ASO · Políticas · Gráficos Móvil/Tablet/PC · Diagnóstico
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-2 sm:grid-cols-4 gap-1.5 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
          {(
            [
              ['admob', 'AdMob & app-ads.txt'],
              ['aso', 'ASO & Políticas'],
              ['graphics', 'Gráficos PNG & Vídeo'],
              ['diag', 'Diagnóstico'],
            ] as [DevTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              className={`min-h-[38px] rounded-lg px-2.5 text-xs font-semibold text-center truncate ${
                tab === id
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'admob' && (
            <div className="space-y-4">
              {usesTestAdMobIds && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    Aún hay IDs de prueba de Google o el Publisher ID por defecto. Sustitúyelos por tus IDs reales de AdMob antes de compilar el AAB final de Play Store.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['packageName', 'Package Name (applicationId)'],
                    ['playStoreUrl', 'URL Play Store'],
                    ['appId', 'AdMob App ID (ca-app-pub-...~...)'],
                    ['publisherId', 'Publisher ID (pub-...)'],
                    ['bannerId', 'Banner Ad Unit ID (ca-app-pub-.../...)'],
                    ['interstitialId', 'Interstitial Ad Unit ID'],
                    ['rewardedId', 'Rewarded Ad Unit ID'],
                    ['proSkuId', 'Google Play Quitar Anuncios SKU ID'],
                    ['versionName', 'versionName (ej. 1.0.0)'],
                  ] as [keyof AdMobDevConfig, string][]
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {label}
                    </label>
                    <input
                      type="text"
                      value={String(draft[key])}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSyncNotice(null);
                        setDraft((prev) => {
                          const next = { ...prev, [key]: val };
                          if (
                            key === 'packageName' &&
                            prev.playStoreUrl.startsWith(
                              'https://play.google.com/store/apps/details?id='
                            )
                          ) {
                            next.playStoreUrl = `https://play.google.com/store/apps/details?id=${val.trim()}`;
                          }
                          return next;
                        });
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                ))}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    versionCode (entero Play Console)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.versionCode}
                    onChange={(e) => {
                      setSyncNotice(null);
                      setDraft((prev) => ({
                        ...prev,
                        versionCode: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
                      }));
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveAndSync}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {hasUnsavedChanges
                      ? 'Guardar y sincronizar *'
                      : 'Guardar y sincronizar'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const def = getDefaultDevConfig();
                    setDraft(def);
                    setSyncNotice(null);
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  IDs de prueba
                </button>
              </div>

              {syncNotice && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{syncNotice}</span>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    public/app-ads.txt (sincronizado)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        saveFileLocally(
                          new Blob([appAdsTxt], { type: 'text/plain;charset=utf-8' }),
                          'app-ads.txt',
                          'text/plain'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <Download className="h-3 w-3" />
                      Descargar
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('appads', appAdsTxt)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                    >
                      {copiedId === 'appads' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedId === 'appads' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-emerald-300 font-mono">
                  {appAdsTxt}
                </pre>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  <Gift className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Acceso gratis para amigos (Google Play Billing)
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-xs text-indigo-900/90 dark:text-indigo-200/90">
                  <li>
                    En Google Play Console, crea el producto integrado con ID{' '}
                    <span className="font-mono font-bold">{normalizedDraft.proSkuId}</span>.
                  </li>
                  <li>
                    Para regalarlo gratis a tus amigos sin subir actualizaciones: ve a{' '}
                    <strong>Monetización → Códigos promocionales</strong>, genera códigos únicos de{' '}
                    <span className="font-mono font-semibold">{normalizedDraft.proSkuId}</span>, o añade su Gmail en{' '}
                    <strong>Configuración → Pruebas de licencia</strong>.
                  </li>
                  <li>
                    Tu amigo canjea el código en Google Play Store y en la app pulsa{' '}
                    <strong>Ajustes → Sin Anuncios → Restaurar compra</strong>.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === 'aso' && (
            <div className="space-y-4">
              {(['es', 'en'] as const).map((lang) => {
                const item = ASO_TEXTS[lang];
                return (
                  <div
                    key={lang}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-700 space-y-2"
                  >
                    <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Ficha Play Store ({lang.toUpperCase()})
                    </div>
                    <div className="text-xs">
                      <span className="font-semibold">Título ({item.title.length}/30):</span>{' '}
                      {item.title}
                    </div>
                    <div className="text-xs">
                      <span className="font-semibold">
                        Corta ({item.shortDesc.length}/80):
                      </span>{' '}
                      {item.shortDesc}
                    </div>
                    <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                      {item.fullDesc}
                    </pre>
                  </div>
                );
              })}

              <div className="space-y-2">
                {ASO_TEXTS.policies.map((pol) => (
                  <div
                    key={pol.label}
                    className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"
                  >
                    <div className="font-bold text-slate-900 dark:text-white">
                      {pol.label}
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {pol.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={tab === 'graphics' ? '' : 'hidden'}>
            <PlayStoreGraphics />
          </div>

          {tab === 'diag' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 p-3 text-xs font-mono space-y-1 dark:bg-slate-950">
                <div>Idioma activo: {currentLang} (dir: ltr)</div>
                <div>Online: {String(navigator.onLine)}</div>
                <div>AndroidBridge: {window.AndroidBridge ? 'Conectado' : 'Modo Web'}</div>
                <div>Package: {normalizedDraft.packageName}</div>
                <div>
                  Versión: {normalizedDraft.versionName} ({normalizedDraft.versionCode})
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onTriggerInterstitialTest}
                  className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                >
                  Probar Intersticial
                </button>
                <button
                  type="button"
                  onClick={onTriggerRewardedTest}
                  className="min-h-[40px] rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white"
                >
                  Probar Anuncio Bonificado
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await clearRecentFiles();
                    localStorage.clear();
                    setDiagMsg('Caché local e IndexedDB limpiados.');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-300 px-3.5 text-xs font-semibold text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpiar caché y datos
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reiniciar app
                </button>
              </div>
              {diagMsg && (
                <p className="text-xs font-semibold text-emerald-600">{diagMsg}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

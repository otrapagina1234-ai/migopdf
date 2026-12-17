import { detectBrowserLanguage, type LangCode } from '../i18n';
import type { CompressionLevel } from './pdfEngine';

export interface RecentFileEntry {
  id: string;
  name: string;
  tool: string;
  size: number;
  pageCount: number;
  createdAt: number;
  bytes: Uint8Array;
}

export interface NotificationSettings {
  enabled: boolean;
  reminderText: string;
  schedule: 'daily' | 'weekly';
  lastNotifiedAt: number;
}

export interface AdMobDevConfig {
  appId: string;
  publisherId: string;
  bannerId: string;
  interstitialId: string;
  rewardedId: string;
  packageName: string;
  playStoreUrl: string;
  versionName: string;
  versionCode: number;
  proSkuId: string;
}

export interface SavedSignatureItem {
  id: string;
  name: string;
  dataUrl: string;
}

export interface AppSettings {
  language: LangCode;
  theme: 'light' | 'dark';
  defaultCompression: CompressionLevel;
  savedSignature: string | null;
  savedSignatures: string[];
  savedSignatureItems: SavedSignatureItem[];
  isPro: boolean;
  points: number;
  dailyVideosUsed: number;
  dailyVideosDate: string;
  adFreeUntil: number;
  gdprConsent: 'unset' | 'all' | 'essential';
  notifications: NotificationSettings;
}

const SETTINGS_KEY = 'quickpdf_pro_settings_v1';
const DEV_CONFIG_KEY = 'quickpdf_pro_dev_config_v1';
const EXPORT_SEQ_KEY = 'quickpdf_pro_export_seq_v1';
const DB_NAME = 'quickpdf_local_db';
const STORE_NAME = 'recent_files';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDefaultSettings(): AppSettings {
  return {
    language: detectBrowserLanguage(),
    theme:
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light',
    defaultCompression: 'balanced',
    savedSignature: null,
    savedSignatures: [],
    savedSignatureItems: [],
    isPro: false,
    points: 0,
    dailyVideosUsed: 0,
    dailyVideosDate: todayKey(),
    adFreeUntil: 0,
    gdprConsent: 'unset',
    notifications: {
      enabled: false,
      reminderText: 'MigoPDF: organiza y firma tus documentos offline.',
      schedule: 'weekly',
      lastNotifiedAt: 0,
    },
  };
}

export function loadSettings(): AppSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const legacyUrls = Array.isArray(parsed.savedSignatures)
      ? parsed.savedSignatures.filter((s): s is string => typeof s === 'string' && s.length > 0)
      : parsed.savedSignature
      ? [parsed.savedSignature]
      : [];
    const savedSignatureItems: SavedSignatureItem[] = Array.isArray(parsed.savedSignatureItems)
      ? parsed.savedSignatureItems.filter(
          (item): item is SavedSignatureItem =>
            Boolean(item && typeof item.dataUrl === 'string' && item.dataUrl.length > 0)
        )
      : legacyUrls.map((url, idx) => ({
          id: `sig_${idx}_${url.slice(-8)}`,
          name: `#${idx + 1}`,
          dataUrl: url,
        }));
    const syncedUrls = savedSignatureItems.map((i) => i.dataUrl);
    const merged: AppSettings = {
      ...defaults,
      ...parsed,
      savedSignatureItems,
      savedSignatures: syncedUrls,
      savedSignature: syncedUrls[0] ?? null,
      notifications: {
        ...defaults.notifications,
        ...(parsed.notifications || {}),
      },
    };
    if (merged.dailyVideosDate !== todayKey()) {
      merged.dailyVideosDate = todayKey();
      merged.dailyVideosUsed = 0;
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function generateSequentialPdfName(
  sourceNameOrPrefix: string,
  tag: string,
  existingNames: string[] = []
): string {
  const cleanBase = sourceNameOrPrefix
    .replace(/\.pdf$/i, '')
    .replace(new RegExp(`_${tag}(_\\d+)?$`, 'i'), '')
    .trim() || 'MigoPDF';

  let seq = 1;
  try {
    const raw = localStorage.getItem(EXPORT_SEQ_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    seq = Number.isFinite(parsed) && parsed > 0 ? parsed + 1 : 1;
  } catch {
    seq = 1;
  }

  const usedSet = new Set(existingNames.map((n) => n.toLowerCase()));
  let candidate = `${cleanBase}_${tag}_${String(seq).padStart(2, '0')}.pdf`;
  while (usedSet.has(candidate.toLowerCase())) {
    seq += 1;
    candidate = `${cleanBase}_${tag}_${String(seq).padStart(2, '0')}.pdf`;
  }

  try {
    localStorage.setItem(EXPORT_SEQ_KEY, String(seq));
  } catch {
    // ignore
  }
  return candidate;
}

export function normalizePdfFilename(raw: string, fallback = 'MigoPDF.pdf'): string {
  const cleaned = raw
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.pdf$/i, '')
    .trim();
  if (!cleaned) return fallback;
  return `${cleaned}.pdf`;
}

export function getDefaultDevConfig(): AdMobDevConfig {
  return {
    appId: 'ca-app-pub-6171440628520121~6817899526',
    publisherId: 'pub-6171440628520121',
    bannerId: 'ca-app-pub-6171440628520121/7924620143',
    interstitialId: 'ca-app-pub-6171440628520121/3285848626',
    rewardedId: 'ca-app-pub-6171440628520121/2097578394',
    packageName: 'com.amp77.migopdf',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.amp77.migopdf',
    versionName: '1.0.0',
    versionCode: 100,
    proSkuId: 'remove_ads_pro',
  };
}

export function loadDevConfig(): AdMobDevConfig {
  const def = getDefaultDevConfig();
  try {
    const raw = localStorage.getItem(DEV_CONFIG_KEY);
    if (!raw) return def;
    const parsed = { ...def, ...JSON.parse(raw) } as AdMobDevConfig;
    if (parsed.packageName === 'com.amp77.quickpdfpro') {
      parsed.packageName = def.packageName;
    }
    if (parsed.playStoreUrl === 'https://play.google.com/store/apps/details?id=com.amp77.quickpdfpro') {
      parsed.playStoreUrl = def.playStoreUrl;
    }
    if (!parsed.appId || parsed.appId.includes('3940256099942544')) {
      parsed.appId = def.appId;
    }
    if (!parsed.publisherId || parsed.publisherId === 'pub-0000000000000000') {
      parsed.publisherId = def.publisherId;
    }
    if (!parsed.bannerId || parsed.bannerId.includes('3940256099942544')) {
      parsed.bannerId = def.bannerId;
    }
    if (!parsed.interstitialId || parsed.interstitialId.includes('3940256099942544')) {
      parsed.interstitialId = def.interstitialId;
    }
    if (!parsed.rewardedId || parsed.rewardedId.includes('3940256099942544')) {
      parsed.rewardedId = def.rewardedId;
    }
    return parsed;
  } catch {
    return def;
  }
}

export function saveDevConfig(cfg: AdMobDevConfig): void {
  try {
    localStorage.setItem(DEV_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

// IndexedDB for local recent processed PDFs (zero server upload)
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function addRecentFile(entry: RecentFileEntry): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      ...entry,
      bytes: entry.bytes.slice(),
    });
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    // Keep max 10 entries
    const all = await loadRecentFiles();
    if (all.length > 10) {
      const delTx = db.transaction(STORE_NAME, 'readwrite');
      const delStore = delTx.objectStore(STORE_NAME);
      for (const old of all.slice(10)) {
        delStore.delete(old.id);
      }
    }
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }
}

export async function loadRecentFiles(): Promise<RecentFileEntry[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const items = await new Promise<RecentFileEntry[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as RecentFileEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteRecentFile(id: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function renameRecentFile(
  id: string,
  newName: string
): Promise<string | null> {
  const normalized = normalizePdfFilename(newName);
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const existing = await new Promise<RecentFileEntry | undefined>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as RecentFileEntry | undefined);
      req.onerror = () => reject(req.error);
    });
    if (existing) {
      store.put({ ...existing, name: normalized });
    }
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    return normalized;
  } catch {
    return normalized;
  }
}

export async function clearRecentFiles(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise<void>((res) => {
      tx.oncomplete = () => res();
    });
    db.close();
  } catch {
    // ignore
  }
}

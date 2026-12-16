export interface AndroidBridgeInterface {
  saveBase64File?: (base64: string, filename: string, mimeType: string) => void;
  shareBase64File?: (base64: string, filename: string, mimeType: string) => void;
  showBanner?: (visible: boolean) => void;
  showInterstitial?: () => void;
  showRewardedAd?: () => void;
  buyRemoveAdsPro?: () => void;
  restorePurchases?: () => void;
  getLocalizedProPrice?: () => string;
  openExternalUrl?: (url: string) => void;
  openGdprConsent?: () => void;
  showLocalNotification?: (title: string, body: string) => void;
  getAppVersionName?: () => string;
  getAppVersionCode?: () => number;
  syncAdMobConfig?: (configJson: string) => void;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidBridgeInterface;
    onQuickPdfRewardEarned?: () => void;
    onQuickPdfProUnlocked?: (unlocked: boolean) => void;
    onQuickPdfLocalizedPrice?: (price: string) => void;
  }
}

export function isAndroidWebView(): boolean {
  return typeof window !== 'undefined' && Boolean(window.AndroidBridge);
}

export function isDevSession(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  // Visible ONLY in AI Studio development preview or localhost, never on ais-pre- or production Play Store
  if (host.includes('ais-pre-')) return false;
  return (
    host.includes('ais-dev-') ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    params.get('devmode') === '1'
  );
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buf));
}

export async function saveFileLocally(
  bytesOrBlob: Uint8Array | Blob,
  filename: string,
  mimeType = 'application/pdf'
): Promise<void> {
  const blob =
    bytesOrBlob instanceof Blob
      ? bytesOrBlob
      : new Blob([bytesOrBlob.slice().buffer], { type: mimeType });

  if (window.AndroidBridge?.saveBase64File) {
    const b64 = await blobToBase64(blob);
    window.AndroidBridge.saveBase64File(b64, filename, mimeType);
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

export async function shareFileLocally(
  bytesOrBlob: Uint8Array | Blob,
  filename: string,
  mimeType = 'application/pdf',
  title = 'MigoPDF'
): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob =
    bytesOrBlob instanceof Blob
      ? bytesOrBlob
      : new Blob([bytesOrBlob.slice().buffer], { type: mimeType });

  if (window.AndroidBridge?.shareBase64File) {
    const b64 = await blobToBase64(blob);
    window.AndroidBridge.shareBase64File(b64, filename, mimeType);
    return 'shared';
  }

  const file = new File([blob], filename, { type: mimeType });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  await saveFileLocally(blob, filename, mimeType);
  return 'saved';
}

export function openExternalLink(url: string): void {
  if (window.AndroidBridge?.openExternalUrl) {
    window.AndroidBridge.openExternalUrl(url);
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  if (!url.startsWith('mailto:')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

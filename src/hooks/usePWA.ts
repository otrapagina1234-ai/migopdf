import { useEffect, useState } from 'react';
import type { NotificationSettings } from '../services/storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const up = () => setIsOnline(true);
    const down = () => setIsOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  return isOnline;
}

export const LOCAL_NOTIF_EVENT = 'quickpdf-local-notification';

export interface LocalNotificationPayload {
  title: string;
  body: string;
  channel: 'native' | 'browser' | 'inapp';
}

export async function triggerLocalPushNotification(
  title: string,
  body: string
): Promise<LocalNotificationPayload> {
  if (typeof window === 'undefined') {
    return { title, body, channel: 'inapp' };
  }

  // 1. Native Android WebView Notification
  if (window.AndroidBridge?.showLocalNotification) {
    try {
      window.AndroidBridge.showLocalNotification(title, body);
      window.dispatchEvent(
        new CustomEvent<LocalNotificationPayload>(LOCAL_NOTIF_EVENT, {
          detail: { title, body, channel: 'native' },
        })
      );
      return { title, body, channel: 'native' };
    } catch {
      // fall through
    }
  }

  // 2. Web Notifications API / Service Worker Notification
  let browserDelivered = false;
  if ('Notification' in window) {
    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        if ('serviceWorker' in navigator) {
          try {
            const reg = await Promise.race([
              navigator.serviceWorker.getRegistration(),
              new Promise<undefined>((res) => setTimeout(() => res(undefined), 500)),
            ]);
            if (reg && 'showNotification' in reg) {
              await reg.showNotification(title, {
                body,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                tag: 'quickpdf-reminder',
              });
              browserDelivered = true;
            }
          } catch {
            // fallback to window Notification
          }
        }
        if (!browserDelivered) {
          new Notification(title, {
            body,
            icon: '/pwa-192x192.png',
          });
          browserDelivered = true;
        }
      }
    } catch {
      browserDelivered = false;
    }
  }

  const payload: LocalNotificationPayload = {
    title,
    body,
    channel: browserDelivered ? 'browser' : 'inapp',
  };

  // Always dispatch in-app notification banner event so user sees immediate feedback even in iframes
  window.dispatchEvent(
    new CustomEvent<LocalNotificationPayload>(LOCAL_NOTIF_EVENT, { detail: payload })
  );
  return payload;
}

export function useReminderScheduler(
  notif: NotificationSettings,
  onMarkSent: (ts: number) => void
) {
  useEffect(() => {
    if (!notif.enabled) return;
    if (typeof window === 'undefined') return;

    const intervalMs =
      notif.schedule === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    if (now - notif.lastNotifiedAt >= intervalMs) {
      triggerLocalPushNotification('MigoPDF', notif.reminderText).then(() => {
        onMarkSent(Date.now());
      });
    }
  }, [notif.enabled, notif.schedule, notif.reminderText, notif.lastNotifiedAt, onMarkSent]);
}

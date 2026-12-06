import { Capacitor } from '@capacitor/core';
import type { AppDataDump } from '../../types/domain';
import type { PlatformBridge } from './bridge';
import { tauriPlatformBridge } from './tauriSqlite';
import { capacitorPlatformBridge } from './capacitorMobile';

const DATA_STORAGE_KEY = 'opencal_app_data_v1';
const VAULT_PREFIX = 'opencal_secret::';

/**
 * Web LocalStorage adapter. Stores secrets under separate keys so they are
 * excluded from exported app data dumps.
 */
export const webPlatformBridge: PlatformBridge = {
  runtime: 'web',
  storage: {
    async loadAll(): Promise<AppDataDump | null> {
      try {
        const raw = window.localStorage.getItem(DATA_STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as AppDataDump;
      } catch {
        return null;
      }
    },

    async saveAll(data: AppDataDump): Promise<void> {
      try {
        window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
      } catch (err) {
        // On LocalStorage ~5MB quota errors, keep thumbnails and drop older full-res images
        const trimmed: AppDataDump = {
          ...data,
          meals: data.meals.map((m, idx) =>
            idx > 8 ? { ...m, imageDataUrl: undefined } : m,
          ),
        };
        try {
          window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(trimmed));
        } catch {
          // Last resort: drop full-res images, keep all thumbnails & nutrition data
          const minimal: AppDataDump = {
            ...data,
            meals: data.meals.map((m) => ({ ...m, imageDataUrl: undefined })),
          };
          window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(minimal));
        }
        console.warn('LocalStorage near quota limit; older full-res images dropped in favor of thumbnails.', err);
      }
    },

    async clearAll(): Promise<void> {
      window.localStorage.removeItem(DATA_STORAGE_KEY);
    },
  },

  vault: {
    async getSecret(keyRef: string): Promise<string> {
      return window.localStorage.getItem(`${VAULT_PREFIX}${keyRef}`) ?? '';
    },
    async setSecret(keyRef: string, value: string): Promise<void> {
      if (!value.trim()) {
        window.localStorage.removeItem(`${VAULT_PREFIX}${keyRef}`);
      } else {
        window.localStorage.setItem(`${VAULT_PREFIX}${keyRef}`, value.trim());
      }
    },
    async deleteSecret(keyRef: string): Promise<void> {
      window.localStorage.removeItem(`${VAULT_PREFIX}${keyRef}`);
    },
  },

  httpFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    return window.fetch(input, init);
  },

  async openExternalUrl(url: string): Promise<void> {
    window.open(url, '_blank', 'noopener,noreferrer');
  },
};

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function isCapacitorRuntime(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export const platformBridge: PlatformBridge = isTauriRuntime()
  ? tauriPlatformBridge
  : isCapacitorRuntime()
    ? capacitorPlatformBridge
    : webPlatformBridge;

import type { AppDataDump } from '../../types/domain';

export interface DailyReminderConfig {
  id: number; // Unique integer ID required by LocalNotifications
  key?: 'lunch' | 'dinner' | 'streak' | 'custom';
  isCustomized?: boolean;
  title: string;
  body: string;
  enabled: boolean;
  hour: number; // 0-23
  minute: number; // 0-59
}

export interface PlatformNotifications {
  syncDailyReminders(reminders: DailyReminderConfig[]): Promise<{
    granted: boolean;
    scheduledCount: number;
    message?: string;
  }>;
}

export interface PlatformVault {
  getSecret(keyRef: string): Promise<string>;
  setSecret(keyRef: string, value: string): Promise<void>;
  deleteSecret(keyRef: string): Promise<void>;
}

export interface PlatformStorage {
  loadAll(): Promise<AppDataDump | null>;
  saveAll(data: AppDataDump): Promise<void>;
  clearAll(): Promise<void>;
}

export interface PlatformBridge {
  readonly runtime: 'web' | 'tauri' | 'capacitor';
  readonly storage: PlatformStorage;
  readonly vault: PlatformVault;
  readonly httpFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  /** Native file picker / photo gallery; undefined on web (falls back to <input type="file">). */
  readonly pickImageFile?: () => Promise<File | null>;
  /** Native rear camera (Android/iOS). */
  readonly capturePhoto?: () => Promise<File | null>;
  /** Native ML Kit barcode scanner (Android/iOS). */
  readonly scanBarcodeNative?: () => Promise<string | null>;
  /** Exports a JSON backup via the native OS share sheet (Android/iOS). */
  readonly shareJsonFile?: (filename: string, jsonContent: string) => Promise<void>;
  readonly openExternalUrl: (url: string) => Promise<void>;
  /** Offline daily reminder scheduler (Android/iOS). */
  readonly notifications?: PlatformNotifications;
}

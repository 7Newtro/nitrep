/**
 * Persistensi pengaturan pengguna (per browser) untuk preferensi tampilan
 * dan pengaturan yang dibuat di aplikasi.
 *
 * Penyimpanan dilakukan di localStorage. Jika localStorage tidak tersedia,
 * fungsi-fungsi ini menjadi no-op agar aplikasi tetap berjalan.
 */

import type {
  DashboardTheme,
  DashboardBackground,
  DashboardFont,
  DashboardFontSizeConfig,
  CustomBackground,
  CanonicalReportState
} from '../schema/types';

export interface UserPreferences {
  theme?: DashboardTheme;
  background?: DashboardBackground;
  fontFamily?: DashboardFont;
  fontScale?: number;
  fontSizes?: DashboardFontSizeConfig;
  customBackground?: CustomBackground | null;
  zoomLevel?: number;
  printMode?: 'A4' | 'LONG';
  manualEdits?: Record<string, unknown>;
  editedPaths?: Record<string, boolean>;
  hasManualEdits?: boolean;
  // Persistensi laporan terakhir agar dashboard & raw input tetap utuh saat
  // pengguna masuk kembali (kecuali state Clear).
  rawInputText?: string;
  reportState?: CanonicalReportState;
}

const STORAGE_KEY = 'rival.userPreferences.v1';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadUserPreferences(): UserPreferences {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as UserPreferences;
  } catch {
    return {};
  }
}

export function saveUserPreferences(prefs: UserPreferences): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Abaikan kegagalan penyimpanan (mis. kuota penuh).
  }
}

export function clearUserPreferences(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // no-op
  }
}
/**
 * NITREP — Unified Operational Status Standard (Objective 2)
 *
 * Satu sumber kebenaran untuk status multi-dimensi. Setiap objek operasional
 * boleh memiliki beberapa dimensi status sekaligus:
 *   A. Operational Condition  (Normal/Warning/Critical)
 *   B. Data Quality            (Valid/No Data/Stale/Invalid/Unknown)
 *   C. Alarm State             (Active/Acknowledged/Cleared/Resolved)
 *   D. Workflow State          (Planned/Pending/Ongoing/Blocked/Awaiting Verification/Completed/Verified/Closed/Maintenance)
 *
 * Jangan menyatukan kategori yang memiliki makna berbeda.
 * Jangan mengubah status alarm menjadi normal hanya karena alarm di-acknowledge.
 * Jangan mengubah kondisi perangkat menjadi normal hanya karena maintenance dibuat.
 */

export type OperationalCondition = 'NORMAL' | 'WARNING' | 'CRITICAL';

export type DataQualityStatusStd = 'VALID' | 'NO_DATA' | 'STALE' | 'INVALID' | 'UNKNOWN';

export type AlarmStateStd = 'ACTIVE' | 'ACKNOWLEDGED' | 'CLEARED' | 'RESOLVED';

export type WorkflowStateStd =
  | 'PLANNED'
  | 'PENDING'
  | 'ONGOING'
  | 'BLOCKED'
  | 'AWAITING_VERIFICATION'
  | 'COMPLETED'
  | 'VERIFIED'
  | 'CLOSED'
  | 'MAINTENANCE';

/**
 * Standar status global (legacy single-label) — 13 nilai.
 * Dimensi (StatusDimensions) adalah sumber kebenaran; label global hanyalah
 * proyeksi untuk UI lama. Jangan gunakan label global sebagai satu-satunya
 * sumber kebenaran.
 */
export type GlobalStatus =
  | 'NORMAL'
  | 'WARNING'
  | 'CRITICAL'
  | 'ALARM'
  | 'NO_DATA'
  | 'STALE_DATA'
  | 'INVALID_DATA'
  | 'UNKNOWN'
  | 'DISABLED'
  | 'MAINTENANCE'
  | 'ACKNOWLEDGED'
  | 'RESOLVED'
  | 'CLOSED';

export const GLOBAL_STATUS_LIST: readonly GlobalStatus[] = [
  'NORMAL', 'WARNING', 'CRITICAL', 'ALARM', 'NO_DATA', 'STALE_DATA',
  'INVALID_DATA', 'UNKNOWN', 'DISABLED', 'MAINTENANCE', 'ACKNOWLEDGED',
  'RESOLVED', 'CLOSED'
] as const;

export interface StatusDimensions {
  operational: OperationalCondition | null;
  dataQuality: DataQualityStatusStd;
  alarm: AlarmStateStd | null;
  workflow: WorkflowStateStd | null;
}

/**
 * Proyeksi dimensi -> label global. Dimensi tetap otoritatif.
 * Urutan prioritas: data quality -> disabled/maintenance -> alarm -> operational.
 */
export function globalStatusFromDimensions(d: StatusDimensions, opts?: { disabled?: boolean }): GlobalStatus {
  if (opts?.disabled) return 'DISABLED';
  switch (d.dataQuality) {
    case 'NO_DATA': return 'NO_DATA';
    case 'STALE': return 'STALE_DATA';
    case 'INVALID': return 'INVALID_DATA';
    case 'UNKNOWN': return 'UNKNOWN';
    default: break;
  }
  if (d.workflow === 'MAINTENANCE') return 'MAINTENANCE';
  if (d.alarm === 'ACKNOWLEDGED') return 'ACKNOWLEDGED';
  if (d.alarm === 'RESOLVED' || d.alarm === 'CLEARED') return 'RESOLVED';
  if (d.alarm === 'ACTIVE') return 'ALARM';
  if (d.workflow === 'CLOSED') return 'CLOSED';
  switch (d.operational) {
    case 'CRITICAL': return 'CRITICAL';
    case 'WARNING': return 'WARNING';
    case 'NORMAL': return 'NORMAL';
    default: return 'UNKNOWN';
  }
}

// ---- Helpers ----

export function isNoData(q: DataQualityStatusStd): boolean { return q === 'NO_DATA'; }
export function isStale(q: DataQualityStatusStd): boolean { return q === 'STALE'; }
export function isInvalid(q: DataQualityStatusStd): boolean { return q === 'INVALID'; }
export function isUnknown(q: DataQualityStatusStd): boolean { return q === 'UNKNOWN'; }
export function isValid(q: DataQualityStatusStd): boolean { return q === 'VALID'; }

/** Null/undefined/empty bukan zero. Zero hanya valid jika parameter mengizinkannya. */
export function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string' && v.trim() === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

export function isNumericValue(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

// Mapping dari status lama (MeasurementStatus) ke dimensi operasional (best-effort).
export function legacyMeasurementToOperational(s: string): OperationalCondition | null {
  const u = String(s || '').toUpperCase();
  if (u === 'ALERT' || u === 'ABNORMAL' || u === 'FAULT' || u === 'INCIDENT') return 'CRITICAL';
  if (u === 'WATCH' || u === 'MONITORING') return 'WARNING';
  if (u === 'NORMAL' || u === 'OK') return 'NORMAL';
  return null;
}

/**
 * NITREP — Central Alarm Evaluation Engine (Objective 4)
 *
 * Satu mesin evaluasi alarm di backend/shared. Seluruh dashboard, widget,
 * laporan, dan AI Analysis WAJIB menggunakan hasil evaluasi yang sama.
 *
 * Implementasi: threshold evaluation, data freshness, data validation,
 * alarm lifecycle, severity classification, hysteresis, debounce, recovery,
 * duplicate suppression (via reuse of same evaluation), alarm history input.
 *
 * Fungsi murni (pure) agar mudah diuji.
 */

import {
  OperationalCondition,
  DataQualityStatusStd,
  AlarmStateStd,
  WorkflowStateStd,
  GlobalStatus,
  StatusDimensions,
  globalStatusFromDimensions
} from '../status/statusStandard';

export interface ThresholdSpec {
  /** Apakah threshold terkonfigurasi & terverifikasi. Default true. */
  configured?: boolean;
  warningMin?: number | null;
  warningMax?: number | null;
  criticalMin?: number | null;
  criticalMax?: number | null;
  /** Recovery band (hysteresis). Jika tidak ada, pakai warning band. */
  recoveryMin?: number | null;
  recoveryMax?: number | null;
  direction?: 'HIGHER_IS_WORSE' | 'LOWER_IS_WORSE' | 'BAND';
}

export interface DataQualityMeta {
  value: unknown;
  lastUpdated?: string | number | null;
  now?: number;
  expectedIntervalMs?: number;
  maxAgeMs?: number;
  source?: string;
  unit?: string;
  expectedUnit?: string;
  valueTypeOk?: boolean;
}

export function evaluateDataQuality(meta: DataQualityMeta): DataQualityStatusStd {
  const v = meta.value;
  if (v === null || v === undefined) return 'NO_DATA';
  if (typeof v === 'string' && v.trim() === '') return 'NO_DATA';
  if (typeof v === 'number' && !Number.isFinite(v)) return 'INVALID';
  if (meta.valueTypeOk === false) return 'INVALID';
  if (meta.unit && meta.expectedUnit && meta.unit !== meta.expectedUnit) return 'INVALID';

  const now = meta.now ?? Date.now();
  const ts = meta.lastUpdated;
  let lastMs: number | null = null;
  if (ts !== null && ts !== undefined) {
    lastMs = typeof ts === 'number' ? ts : Date.parse(String(ts));
    if (Number.isNaN(lastMs)) return 'INVALID';
  } else {
    // tanpa timestamp -> tidak diketahui freshness-nya
    return 'UNKNOWN';
  }
  const age = now - lastMs;
  if (age < 0) return 'INVALID'; // future timestamp
  const maxAge = meta.maxAgeMs ?? (meta.expectedIntervalMs ? meta.expectedIntervalMs * 3 : undefined);
  if (maxAge !== undefined && age > maxAge) return 'STALE';
  return 'VALID';
}

function inBand(v: number, min: number | null | undefined, max: number | null | undefined): boolean {
  if (min !== null && min !== undefined && v < min) return false;
  if (max !== null && max !== undefined && v > max) return false;
  return true;
}

export type OperationalResult =
  | OperationalCondition
  | 'THRESHOLD_NOT_CONFIGURED'
  | 'UNKNOWN';

export function evaluateOperationalCondition(
  value: number,
  t?: ThresholdSpec
): OperationalResult {
  if (!t || t.configured === false) return 'THRESHOLD_NOT_CONFIGURED';
  const hasCritical = t.criticalMin != null || t.criticalMax != null;
  const hasWarning = t.warningMin != null || t.warningMax != null;
  if (!hasCritical && !hasWarning) return 'THRESHOLD_NOT_CONFIGURED';

  // Critical band
  const critOk = inBand(value, t.criticalMin ?? null, t.criticalMax ?? null);
  if (!critOk) return 'CRITICAL';
  // Warning band
  const warnOk = inBand(value, t.warningMin ?? null, t.warningMax ?? null);
  if (!warnOk) return 'WARNING';
  return 'NORMAL';
}

export interface AlarmEvaluationInput {
  value: unknown;
  dataQualityMeta?: Partial<DataQualityMeta>;
  threshold?: ThresholdSpec;
  now?: number;
  previous?: {
    operational?: OperationalResult | null;
    alarmState?: AlarmStateStd | null;
    conditionSince?: number;
  };
  debounceMs?: number;
  acknowledged?: boolean;
  maintenance?: boolean;
  disabled?: boolean;
  closed?: boolean;
  resolved?: boolean;
  hysteresis?: boolean;
}

export interface AlarmEvaluationResult {
  dataQuality: DataQualityStatusStd;
  operational: OperationalResult | null;
  alarmState: AlarmStateStd | null;
  workflow: WorkflowStateStd | null;
  globalStatus: GlobalStatus;
  dimensions: StatusDimensions;
  reasons: string[];
  triggered: boolean;
  recoveryMet: boolean;
  conditionSince: number;
}

export function evaluateAlarm(input: AlarmEvaluationInput): AlarmEvaluationResult {
  const now = input.now ?? Date.now();
  const reasons: string[] = [];
  const dq = evaluateDataQuality({
    value: input.value,
    ...(input.dataQualityMeta || {}),
    now
  });

  // disabled
  if (input.disabled) {
    const dims: StatusDimensions = { operational: null, dataQuality: dq, alarm: null, workflow: null };
    return {
      dataQuality: dq, operational: null, alarmState: null, workflow: null,
      globalStatus: 'DISABLED', dimensions: dims, reasons: ['disabled'], triggered: false,
      recoveryMet: false, conditionSince: now
    };
  }

  // maintenance
  const isMaintenance = !!input.maintenance;

  let operational: OperationalResult | null = null;
  if (dq === 'VALID' && typeof input.value === 'number' && Number.isFinite(input.value)) {
    operational = evaluateOperationalCondition(input.value as number, input.threshold);
    if (operational === 'THRESHOLD_NOT_CONFIGURED') {
      reasons.push('threshold not configured');
    }
  } else if (dq !== 'VALID') {
    reasons.push(`data quality: ${dq}`);
  }

  const debounceMs = input.debounceMs ?? 0;
  let alarmState: AlarmStateStd | null = input.previous?.alarmState ?? null;
  let triggered = false;
  let recoveryMet = false;
  let conditionSince = input.previous?.conditionSince ?? now;

  if (isMaintenance) {
    // maintenance tidak mengubah kondisi menjadi normal; alarm tetap
  } else if (dq !== 'VALID') {
    // data tidak valid: jangan buat alarm baru dari nilai; pertahankan alarm aktif jika ada
    if (alarmState === 'ACTIVE' || alarmState === 'ACKNOWLEDGED') {
      reasons.push('alarm retained due to invalid/stale data');
    }
  } else if (operational === 'CRITICAL' || operational === 'WARNING') {
    const sameCondition = input.previous?.operational === operational;
    if (!sameCondition) {
      conditionSince = now;
    }
    const persisted = (now - conditionSince) >= debounceMs;
    if (persisted) {
      triggered = true;
      if (input.acknowledged) {
        alarmState = 'ACKNOWLEDGED';
      } else if (alarmState !== 'ACKNOWLEDGED') {
        alarmState = 'ACTIVE';
      }
      reasons.push(`alarm triggered (${operational})`);
    } else {
      reasons.push('debounce pending');
    }
  } else if (operational === 'NORMAL') {
    // recovery
    if (alarmState === 'ACTIVE' || alarmState === 'ACKNOWLEDGED') {
      // hysteresis: periksa recovery band
      let recOk = true;
      if (input.hysteresis && input.threshold) {
        const t = input.threshold;
        const rMin = t.recoveryMin ?? t.warningMin ?? null;
        const rMax = t.recoveryMax ?? t.warningMax ?? null;
        recOk = inBand(input.value as number, rMin, rMax);
      }
      recoveryMet = recOk;
      if (recOk) {
        alarmState = input.resolved ? 'RESOLVED' : 'CLEARED';
        reasons.push('recovery met -> cleared');
      } else {
        reasons.push('hysteresis: recovery not met');
      }
    }
  }

  // closed
  let workflow: WorkflowStateStd | null = null;
  if (input.closed) workflow = 'CLOSED';
  else if (input.resolved && alarmState === 'RESOLVED') workflow = 'VERIFIED';
  else if (isMaintenance) workflow = 'MAINTENANCE';
  else if (alarmState === 'ACTIVE' || alarmState === 'ACKNOWLEDGED') workflow = 'ONGOING';

  // override alarm state acknowledged if explicitly acknowledged & active
  if (input.acknowledged && (alarmState === 'ACTIVE' || alarmState === 'ACKNOWLEDGED')) {
    alarmState = 'ACKNOWLEDGED';
  }

  const dims: StatusDimensions = {
    operational: (operational === 'NORMAL' || operational === 'WARNING' || operational === 'CRITICAL') ? operational : null,
    dataQuality: dq,
    alarm: alarmState,
    workflow
  };

  let globalStatus: GlobalStatus;
  if (input.disabled) globalStatus = 'DISABLED';
  else if (dq === 'NO_DATA') globalStatus = 'NO_DATA';
  else if (dq === 'STALE') globalStatus = 'STALE_DATA';
  else if (dq === 'INVALID') globalStatus = 'INVALID_DATA';
  else if (dq === 'UNKNOWN') globalStatus = 'UNKNOWN';
  else if (isMaintenance) globalStatus = 'MAINTENANCE';
  else if (alarmState === 'ACKNOWLEDGED') globalStatus = 'ACKNOWLEDGED';
  else if (alarmState === 'RESOLVED' || alarmState === 'CLEARED') globalStatus = 'RESOLVED';
  else if (alarmState === 'ACTIVE') globalStatus = 'ALARM';
  else if (operational === 'THRESHOLD_NOT_CONFIGURED') globalStatus = 'UNKNOWN';
  else if (operational === 'CRITICAL') globalStatus = 'CRITICAL';
  else if (operational === 'WARNING') globalStatus = 'WARNING';
  else globalStatus = 'NORMAL';

  // if closed override
  if (input.closed) globalStatus = 'CLOSED';

  return {
    dataQuality: dq,
    operational,
    alarmState,
    workflow,
    globalStatus,
    dimensions: dims,
    reasons,
    triggered,
    recoveryMet,
    conditionSince
  };
}

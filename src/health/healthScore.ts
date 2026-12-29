/**
 * NITREP — Health Score Methodology (Objective 6)
 *
 * Jangan menghitung NO_DATA sebagai NORMAL.
 * Jangan menghitung UNKNOWN sebagai NORMAL.
 * Jangan memberikan 100% hanya karena tidak ditemukan alarm jika data
 * monitoring tidak lengkap.
 *
 * Health score dihitung HANYA atas parameter dengan data quality VALID.
 * Coverage dilaporkan terpisah. Jika coverage tidak memadai, status
 * INSUFFICIENT_DATA / PARTIAL_COVERAGE, bukan skor menyesatkan.
 */

import { DataQualityStatusStd, OperationalCondition } from '../status/statusStandard';

export interface HealthParameter {
  id?: string;
  dataQuality: DataQualityStatusStd;
  operational: OperationalCondition | null;
  alarmState?: string | null;
}

export interface HealthScoreInput {
  parameters: HealthParameter[];
  coverageThreshold?: number; // default 0.8
}

export interface HealthCounts {
  total: number;
  valid: number;
  normal: number;
  warning: number;
  critical: number;
  alarm: number;
  noData: number;
  stale: number;
  invalid: number;
  unknown: number;
}

export interface HealthScoreResult {
  status: 'OK' | 'INSUFFICIENT_DATA' | 'PARTIAL_COVERAGE';
  overall: number | null; // 0..100, null jika tidak cukup data
  coverage: number; // 0..1
  counts: HealthCounts;
  methodology: string;
}

const METHODOLOGY =
  'Health score = rata-rata kontribusi parameter VALID (NORMAL=100, WARNING=60, CRITICAL/ALARM=0, kondisi valid tak diketahui=50). ' +
  'Alarm ACTIVE/ALARM selalu 0 berapa pun kondisi operasionalnya. ' +
  'Parameter NO_DATA/STALE/INVALID/UNKNOWN tidak dihitung sebagai NORMAL dan tidak masuk numerator, ' +
  'tetapi menurunkan coverage. Coverage = valid/total. ' +
  'Coverage < 0.5 -> INSUFFICIENT_DATA (overall null). ' +
  'Coverage < threshold (default 0.8) -> PARTIAL_COVERAGE.';

export function computeHealthScore(input: HealthScoreInput): HealthScoreResult {
  const threshold = input.coverageThreshold ?? 0.8;
  const params = input.parameters || [];
  const counts: HealthCounts = {
    total: params.length, valid: 0, normal: 0, warning: 0, critical: 0,
    alarm: 0, noData: 0, stale: 0, invalid: 0, unknown: 0
  };
  for (const p of params) {
    switch (p.dataQuality) {
      case 'VALID': counts.valid++; break;
      case 'NO_DATA': counts.noData++; break;
      case 'STALE': counts.stale++; break;
      case 'INVALID': counts.invalid++; break;
      case 'UNKNOWN': counts.unknown++; break;
    }
    if (p.alarmState === 'ACTIVE' || p.alarmState === 'ALARM') counts.alarm++;
    if (p.operational === 'NORMAL') counts.normal++;
    else if (p.operational === 'WARNING') counts.warning++;
    else if (p.operational === 'CRITICAL') counts.critical++;
  }

  const total = counts.total;
  const coverage = total === 0 ? 0 : counts.valid / total;

  if (total === 0) {
    return { status: 'INSUFFICIENT_DATA', overall: null, coverage: 0, counts, methodology: METHODOLOGY };
  }

  if (coverage < 0.5) {
    return { status: 'INSUFFICIENT_DATA', overall: null, coverage, counts, methodology: METHODOLOGY };
  }

  // overall atas parameter VALID saja
  let sum = 0;
  let n = 0;
  for (const p of params) {
    if (p.dataQuality !== 'VALID') continue;
    n++;
    const alarmOn = p.alarmState === 'ACTIVE' || p.alarmState === 'ALARM';
    if (alarmOn || p.operational === 'CRITICAL') sum += 0;
    else if (p.operational === 'NORMAL') sum += 100;
    else if (p.operational === 'WARNING') sum += 60;
    else sum += 50; // valid tapi kondisi tidak diketahui -> netral
  }
  const overall = n === 0 ? null : Math.round(sum / n);

  const status = coverage < threshold ? 'PARTIAL_COVERAGE' : 'OK';
  return { status, overall, coverage, counts, methodology: METHODOLOGY };
}

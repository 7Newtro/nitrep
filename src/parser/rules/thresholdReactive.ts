/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Threshold Reactive Engine (IMPROVEMENT 2 — Req #9)
 *
 * Saat nilai diubah (edit manual/threshold override), status turunannya
 * DIHITUNG ULANG otomatis:
 *   22 -> 30  =>  status, icon, warna, gauge/bar ikut berubah.
 *
 * Konsep AUTO / CUSTOM / RESET TO AUTO:
 * - AUTO      : status selalu dievaluasi dari nilai + threshold aktif.
 * - CUSTOM    : user sudah mengubah status manual (presentation override) —
 *               recompute TIDAK menimpanya tanpa alasan.
 * - RESET     : hapus override manual -> status kembali mengikuti AUTO.
 */

import { CanonicalReportState, MeasurementStatus, OpticalChannelItem, DwdmChannelItem, PfeConverterItem } from '../../schema/types';
import { evaluateThresholdValue } from './thresholdEngine';

const worst = (a: MeasurementStatus, b: MeasurementStatus): MeasurementStatus => {
  const rank: Record<string, number> = { ALERT: 4, ABNORMAL: 4, WATCH: 3, MONITORING: 3, NORMAL: 2, OK: 2, NO_DATA: 1, NOT_REPORTED: 0 };
  return (rank[a] ?? 0) >= (rank[b] ?? 0) ? a : b;
};

const evalStatus = (value: number | null | undefined, parameter: string, site?: string, room?: string): MeasurementStatus | null => {
  const res = evaluateThresholdValue(value, { parameter, site, room });
  return res ? res.status : null;
};

export interface RecomputeResult {
  next: CanonicalReportState;
  /** Path status yang nilainya berubah (untuk notifikasi/debugger). */
  changedPaths: string[];
}

/**
 * Hitung ulang SEMUA status berbasis threshold pada state.
 * Path status yang di-override manual (manualStatusPaths) dilewati (CUSTOM).
 * Fungsi ini MURNI (tidak memutasi input) dan aman dipanggil setelah
 * setiap perubahan nilai/threshold.
 */
export function recomputeThresholdStatuses(
  state: CanonicalReportState,
  manualStatusPaths: Set<string> = new Set()
): RecomputeResult {
  const next: CanonicalReportState = JSON.parse(JSON.stringify(state));
  const changedPaths: string[] = [];
  const isManual = (p: string) => manualStatusPaths.has(p);

  const setStatus = (path: string, target: { status: MeasurementStatus }, status: MeasurementStatus | null) => {
    if (status === null) return;
    if (isManual(path)) return; // CUSTOM — jangan ditimpa semantic recalculation
    if (target.status !== status) {
      target.status = status;
      changedPaths.push(path);
    }
  };

  // SITE CONDITION — temperature only (humidity bukan penentu status SITE CONDITION)
  next.siteCondition.forEach((row, i) => {
    if (row.temperatureC !== null) {
      setStatus(`siteCondition.${i}.status`, row, evalStatus(row.temperatureC, 'TEMPERATURE', row.locationGroup, row.roomName));
    }
  });

  // OPTICAL — status kanal = worst(RX, TX)
  const opticalStatus = (ch: { txPower: number | null; rxPower: number | null }): MeasurementStatus => {
    if (ch.txPower === null && ch.rxPower === null) return 'NO_DATA';
    let s: MeasurementStatus = 'NORMAL';
    const rx = evalStatus(ch.rxPower, 'RX_POWER');
    const tx = evalStatus(ch.txPower, 'TX_POWER');
    if (rx) s = worst(s, rx);
    if (tx) s = worst(s, tx);
    return s;
  };
  (next.optical.seaUsChannels as OpticalChannelItem[]).forEach((ch, i) => {
    setStatus(`optical.seaUsChannels.${i}.status`, ch, opticalStatus(ch));
  });
  (next.optical.iggChannels as OpticalChannelItem[]).forEach((ch, i) => {
    setStatus(`optical.iggChannels.${i}.status`, ch, opticalStatus(ch));
  });
  (next.optical.dwdmChannels as DwdmChannelItem[]).forEach((ch, i) => {
    // DWDM status: merah bila RX/TX melewati threshold; kuning bila HANYA
    // Span Loss yang melewati threshold; hijau bila semua dalam batas.
    if (ch.txPower === null || ch.rxPower === null) {
      setStatus(`optical.dwdmChannels.${i}.status`, ch, 'NO_DATA');
      return;
    }
    const rxRes = evaluateThresholdValue(ch.rxPower, { parameter: 'RX_POWER' });
    const txRes = evaluateThresholdValue(ch.txPower, { parameter: 'TX_POWER' });
    const loss = Math.round((ch.txPower - ch.rxPower) * 100) / 100;
    const spanRes = evaluateThresholdValue(loss, { parameter: 'SPAN_LOSS' });
    const rxExceed = !!rxRes && rxRes.status !== 'NORMAL';
    const txExceed = !!txRes && txRes.status !== 'NORMAL';
    const spanExceed = !!spanRes && spanRes.status !== 'NORMAL';
    const status: MeasurementStatus = (rxExceed || txExceed) ? 'ALERT' : (spanExceed ? 'WATCH' : 'NORMAL');
    setStatus(`optical.dwdmChannels.${i}.status`, ch, status);
  });

  (next.optical.nokiaChannels as DwdmChannelItem[] | undefined)?.forEach((ch, i) => {
    if (ch.txPower === null || ch.rxPower === null) {
      setStatus(`optical.nokiaChannels.${i}.status`, ch, 'NO_DATA');
      return;
    }
    const rxRes = evaluateThresholdValue(ch.rxPower, { parameter: 'RX_POWER' });
    const txRes = evaluateThresholdValue(ch.txPower, { parameter: 'TX_POWER' });
    const loss = Math.round((ch.txPower - ch.rxPower) * 100) / 100;
    const spanRes = evaluateThresholdValue(loss, { parameter: 'SPAN_LOSS' });
    const rxExceed = !!rxRes && rxRes.status !== 'NORMAL';
    const txExceed = !!txRes && txRes.status !== 'NORMAL';
    const spanExceed = !!spanRes && spanRes.status !== 'NORMAL';
    const status: MeasurementStatus = (rxExceed || txExceed) ? 'ALERT' : (spanExceed ? 'WATCH' : 'NORMAL');
    setStatus(`optical.nokiaChannels.${i}.status`, ch, status);
  });

  // PFE SEA-US — total & converter
  // PFE adalah constant-current; konvensi tanda arus berbeda antar perangkat
  // (total ditulis -1198.7, converter ditulis +1200). Threshold PFE_CURRENT
  // didefinisikan pada arus negatif, jadi evaluasi memakai MAGNITUDO seperti
  // parser — bukan tanda mentah (root cause: edit manual -> semua converter merah).
  const pfeCurrent = (v: number): number => -Math.abs(v);
  if (next.pfe.seaUsTotal.currentMa !== null) {
    setStatus('pfe.seaUsTotal.status', next.pfe.seaUsTotal, evalStatus(pfeCurrent(next.pfe.seaUsTotal.currentMa), 'PFE_CURRENT'));
  }
  (next.pfe.seaUsConverters as PfeConverterItem[]).forEach((c, i) => {
    if (c.currentMa !== null) {
      setStatus(`pfe.seaUsConverters.${i}.status`, c, evalStatus(pfeCurrent(c.currentMa), 'PFE_CURRENT'));
    }
  });

  // PFE BIFROST — voltage & current (band default netral -> NORMAL).
  // PU1 dan PU2 sama-sama dievaluasi lalu diambil yang terburuk: mengubah
  // salah satu PU harus bisa mengubah status, bukan hanya PU1.
  const bf = next.pfe.bifrost;
  const bfStatus = (pu1: number | null, pu2: number | null, param: string): MeasurementStatus | null => {
    const a = evalStatus(pu1, param);
    const b = evalStatus(pu2, param);
    if (!a && !b) return null;
    return worst(a ?? 'NORMAL', b ?? 'NORMAL');
  };
  setStatus('pfe.bifrost.outputVoltage.status', bf.outputVoltage, bfStatus(bf.outputVoltage.pu1, bf.outputVoltage.pu2, 'PFE_VOLTAGE'));
  setStatus('pfe.bifrost.outputCurrent.status', bf.outputCurrent, bfStatus(bf.outputCurrent.pu1, bf.outputCurrent.pu2, 'BIFROST_CURRENT'));
  setStatus('pfe.bifrost.puCurrent.status', bf.puCurrent, bfStatus(bf.puCurrent.pu1, bf.puCurrent.pu2, 'BIFROST_CURRENT'));
  setStatus('pfe.bifrost.batteryVoltage.status', bf.batteryVoltage, bfStatus(bf.batteryVoltage.pu1, bf.batteryVoltage.pu2, 'PFE_VOLTAGE'));

  return { next, changedPaths };
}

/**
 * Kumpulan path status yang di-override manual (CUSTOM) dari editedPaths.
 * Path status adalah key editedPaths yang berakhiran ".status".
 */
export function collectManualStatusPaths(editedPaths: Record<string, boolean>): Set<string> {
  return new Set(Object.keys(editedPaths).filter(k => k.endsWith('.status')));
}

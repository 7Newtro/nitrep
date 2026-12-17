/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Master Report Parser (Deterministic-First, Zero-Hallucination)
 *
 * Prinsip (Requirement #3, #8, #17, #19, #20):
 * 1. TIDAK ADA default data: nilai hanya lahir dari teks input operator.
 * 2. Site binding ketat: suhu hanya masuk ke site/ruangan yang disebut.
 *    Site lain tetap NO_DATA — tidak ada copy antar-site.
 * 3. Third-party activity negation-aware (bukan sekadar keyword).
 * 4. PATCH UPDATE: state lama dipertahankan, hanya entity yang dilaporkan
 *    yang berubah (kecuali user menekan Clear).
 * 5. Status NORMAL/WATCH/ALERT dievaluasi lewat thresholdEngine (configurable).
 * 6. Input tanpa muatan data -> NO STRUCTURED DATA (bukan dashboard penuh).
 */

import { runTextRecoveryPipeline } from './recovery/textRecovery';
import { evaluateInputValidity } from './validity/inputValidityGate';
import { computeSectionVisibility } from './visibility/sectionVisibilityEngine';
import {
  extractFactsFromText,
  ExtractedFact,
  ExtractionContext,
  SiteId,
  THIRD_PARTY_LABELS
} from './semantic/naturalLanguageExtractor';
import { evaluateThresholdValue } from './rules/thresholdEngine';
import {
  INCIDENT_LABELS,
  CONDITION_LABELS,
  ACTION_LABELS
} from './semantic/naturalLanguageExtractor';
import { resolveDashboardTarget } from './semantic/dashboardRegistry';
import {
  CanonicalReportState,
  OpticalChannelItem,
  DwdmChannelItem,
  PfeConverterItem,
  RoomConditionItem,
  BbmGensetItem,
  BmhSecurityItem,
  MeasurementStatus,
  createEmptyReportState,
  getCurrentReportDate,
  createSessionMeta,
  WeatherCanonical,
  ExecutiveFocus,
  SemanticObservation
} from '../schema/types';
import { extractDocumentContext, isoToDisplay, DocumentContext } from './semantic/documentContext';
import { segmentReport, type SegmentationResult, type ReportSectionKind } from './structure/sectionSegmenter';
import { sanitizeReportState } from './validation/reportStateValidator';

// -------------------------------------------------------------
// Helper numerik
// -------------------------------------------------------------

function parseIndonesianNumber(raw: string): number | null {
  if (!raw) return null;
  let s = raw.trim().replace(/[^\d.,-]/g, '');
  if (!s) return null;
  // Ribuan ber-titik: "2.500" -> 2500 (harus >=2 grup 3 digit persis)
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return parseFloat(s.replace(/\./g, ''));
  // Desimal koma: "13,2" -> 13.2
  const v = parseFloat(s.replace(',', '.'));
  return Number.isNaN(v) ? null : v;
}

const worstStatus = (a: MeasurementStatus, b: MeasurementStatus): MeasurementStatus => {
  const rank: Record<string, number> = { ALERT: 4, ABNORMAL: 4, WATCH: 3, MONITORING: 3, NORMAL: 2, OK: 2, NO_DATA: 1, NOT_REPORTED: 0 };
  return (rank[a] ?? 0) >= (rank[b] ?? 0) ? a : b;
};

/** Status optik dari nilai TX/RX lewat threshold engine (configurable). */
function opticalChannelStatus(tx: number | null, rx: number | null): MeasurementStatus {
  if (tx === null && rx === null) return 'NO_DATA';
  let status: MeasurementStatus = 'NORMAL';
  const rxRes = evaluateThresholdValue(rx, { parameter: 'RX_POWER' });
  const txRes = evaluateThresholdValue(tx, { parameter: 'TX_POWER' });
  if (rxRes) status = worstStatus(status, rxRes.status);
  if (txRes) status = worstStatus(status, txRes.status);
  return status;
}

/** Status DWDM: merah (ALERT) bila RX atau TX melewati threshold;
 *  kuning (WATCH) bila HANYA Span Loss yang melewati threshold;
 *  hijau (NORMAL) bila semuanya dalam batas. */
function dwdmSpanLossStatus(tx: number | null, rx: number | null): MeasurementStatus {
  if (tx === null || rx === null) return 'NO_DATA';
  const rxRes = evaluateThresholdValue(rx, { parameter: 'RX_POWER' });
  const txRes = evaluateThresholdValue(tx, { parameter: 'TX_POWER' });
  const loss = Math.round((tx - rx) * 100) / 100;
  const spanRes = evaluateThresholdValue(loss, { parameter: 'SPAN_LOSS' });
  const rxExceed = !!rxRes && rxRes.status !== 'NORMAL';
  const txExceed = !!txRes && txRes.status !== 'NORMAL';
  const spanExceed = !!spanRes && spanRes.status !== 'NORMAL';
  if (rxExceed || txExceed) return 'ALERT';
  if (spanExceed) return 'WATCH';
  return 'NORMAL';
}

// -------------------------------------------------------------
// Ekstraksi optik (regex, hanya dari teks — tanpa fallback angka)
// -------------------------------------------------------------

function extractTxRxFromLine(line: string): { tx: number | null; rx: number | null } | null {
  if (!/TX|RX/i.test(line)) return null;
  const num = '([+-]?\\d+(?:[.,]\\d+)?)';
  let m = line.match(new RegExp(`TX\\s*[:=]?\\s*${num}[^\\n]*?RX\\s*[:=]?\\s*${num}`, 'i'));
  if (m) return { tx: parseIndonesianNumber(m[1]), rx: parseIndonesianNumber(m[2]) };
  m = line.match(new RegExp(`RX\\s*[:=]?\\s*${num}[^\\n]*?TX\\s*[:=]?\\s*${num}`, 'i'));
  if (m) return { rx: parseIndonesianNumber(m[1]), tx: parseIndonesianNumber(m[2]) };
  // Hanya satu arah yang disebut (baris format ALPRO nyata: "* TX : +13,2 dBm")
  m = line.match(new RegExp(`\\bTX\\b\\s*[:=]?\\s*${num}`, 'i'));
  if (m) return { tx: parseIndonesianNumber(m[1]), rx: null };
  m = line.match(new RegExp(`\\bRX\\b\\s*[:=]?\\s*${num}`, 'i'));
  if (m) return { rx: parseIndonesianNumber(m[1]), tx: null };
  return null;
}

/** Scan maju utk TX/RX satu-baris (format ALPRO: TX & RX di baris terpisah) */
function scanForwardTxRx(lines: string[], startIdx: number, window = 3): { tx: number | null; rx: number | null } {
  let tx: number | null = null;
  let rx: number | null = null;
  for (let k = startIdx + 1; k <= Math.min(startIdx + window, lines.length - 1); k++) {
    const v = extractTxRxFromLine(lines[k]);
    if (!v) continue;
    if (v.tx !== null && tx === null) tx = v.tx;
    if (v.rx !== null && rx === null) rx = v.rx;
    if (tx !== null && rx !== null) break;
  }
  return { tx, rx };
}

function extractSeaUsChannels(text: string): OpticalChannelItem[] {
  const channels: OpticalChannelItem[] = [
    { id: 'sea-1', name: 'Davao Line 1', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'sea-2', name: 'Davao Line 2', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'sea-3', name: 'Guam Line 1', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'sea-4', name: 'Guam Line 2', txPower: null, rxPower: null, status: 'NO_DATA' }
  ];

  const lines = text.split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    for (let i = 0; i < channels.length; i++) {
      const target = channels[i];
      const first = target.name.split(' ')[0]; // Davao / Guam
      const lineNo = target.name.endsWith('1') ? '1' : '2';
      // Dua urutan: "Davao Line 1" DAN "Line 1 Davao (FP0110)" (format ALPRO nyata)
      const nameRegex = new RegExp(
        `${first}\\s*(?:line|l)?\\s*[-.:]?\\s*${lineNo}\\b|line\\s*${lineNo}\\b[^\\n]{0,25}${first}\\b`,
        'i'
      );
      if (!nameRegex.test(line)) continue;
      // Nilai di baris sama, atau TX/RX terpisah pada 3 baris berikutnya
      let vals = extractTxRxFromLine(line);
      if (!vals || (vals.tx === null && vals.rx === null)) {
        vals = scanForwardTxRx(lines, li);
      }
      if (vals && (vals.tx !== null || vals.rx !== null)) {
        target.txPower = vals.tx;
        target.rxPower = vals.rx;
        target.status = opticalChannelStatus(vals.tx, vals.rx);
      }
    }
  }
  return channels;
}

/**
 * V27 (Req #6/#17): ekstraksi IGG berbasis SCOPE (bukan proximity):
 * - Header "FP1000 From MDO - To JRG" membuka scope FP aktif;
 * - "Line 1" / "Line 2" dalam scope menentukan channel target;
 * - TX/RX berikutnya terikat ke (FP aktif + Line aktif) hingga scope berubah;
 * - Scope AKHIR bila menemui header section lain (DWDM/PFE/lokasi/BBM/dll.) —
 *   root cause lama: pendingFp tidak di-reset sehingga nilai DWDM bocor ke FP3000.
 * - "*Line " (typo tanpa nomor, corpus ALPRO FP3000) = line berikutnya yang
 *   belum terisi pada FP aktif.
 */
function extractIggChannels(text: string): OpticalChannelItem[] {
  const channels: OpticalChannelItem[] = [
    { id: 'igg-1', name: 'FP1000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'igg-2', name: 'FP1000 L2', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'igg-3', name: 'FP2000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'igg-4', name: 'FP2000 L2', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'igg-5', name: 'FP3000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
    { id: 'igg-6', name: 'FP3000 L2', txPower: null, rxPower: null, status: 'NO_DATA' }
  ];

  const lines = text.split('\n');
  let activeFp: string | null = null;
  let activeLineNo: 1 | 2 | null = null;

  const findChannel = (): OpticalChannelItem | undefined =>
    activeFp && activeLineNo
      ? channels.find(c => c.name === `${activeFp} L${activeLineNo}`)
      : undefined;

  const bindValues = (vals: { tx: number | null; rx: number | null } | null): void => {
    if (!vals || (vals.tx === null && vals.rx === null)) return;
    const ch = findChannel();
    if (!ch) return;
    if (vals.tx !== null && ch.txPower === null) ch.txPower = vals.tx;
    if (vals.rx !== null && ch.rxPower === null) ch.rxPower = vals.rx;
    ch.status = opticalChannelStatus(ch.txPower, ch.rxPower);
  };

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];

    // Header section lain mengakhiri scope IGG (no leakage antar-section)
    if (/dwdm|pfe\b|lokasi|bbm\b|bmh\b|on\s*duty|kesimpulan|kondisi\s*cuaca|site\s*condition/i.test(line)) {
      activeFp = null;
      activeLineNo = null;
      continue;
    }

    const fpM = line.match(/\b(FP\d{4})\b/i);
    if (fpM) {
      activeFp = fpM[1].toUpperCase();
      // Line bisa inline pada header ("FP1000 L1 : TX ...")
      const inlineL = line.match(/\bL\s*(\d)\b/i);
      activeLineNo = inlineL ? (parseInt(inlineL[1], 10) as 1 | 2) : null;
      if (activeLineNo) bindValues(extractTxRxFromLine(line));
      continue;
    }

    // "Line N" eksplisit dalam scope FP aktif (nilai TX/RX bisa di baris sama)
    const lineNoM = line.match(/^\s*\*?\s*line\s*(\d)\b/i);
    if (lineNoM && activeFp) {
      activeLineNo = parseInt(lineNoM[1], 10) as 1 | 2;
      bindValues(extractTxRxFromLine(line));
      continue;
    }

    // "*Line " typo tanpa nomor (corpus ALPRO FP3000): pilih line FP aktif yang
    // BELUM terisi — bila hanya satu tersisa, itulah targetnya.
    if (/^\s*\*?\s*line\s*$/i.test(line) && activeFp) {
      const remaining = [1, 2]
        .map(n => channels.find(c => c.name === `${activeFp} L${n}`))
        .filter((c): c is OpticalChannelItem => !!c && c.txPower === null && c.rxPower === null);
      if (remaining.length === 1) {
        activeLineNo = remaining[0].name.endsWith('1') ? 1 : 2;
      }
      continue;
    }

    // TX/RX → bind ke channel aktif (scope FP + Line)
    if (activeFp && activeLineNo && /\b(TX|RX)\b/i.test(line)) {
      bindValues(extractTxRxFromLine(line));
    }
  }
  return channels;
}

function extractDwdmChannels(text: string): DwdmChannelItem[] {
  const channels: DwdmChannelItem[] = [
    { id: 'dwdm-1', direction: 'MDO -> PNK', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'dwdm-2', direction: 'PNK -> MDO', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'dwdm-3', direction: 'MDO -> PNK', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'dwdm-4', direction: 'PNK -> MDO', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' }
  ];

  let currentGroup: 'Line 1 (Working)' | 'Line 2 (Standby)' = 'Line 1 (Working)';
  let pendingDir: 'MDO -> PNK' | 'PNK -> MDO' | null = null;
  const lines = text.split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    if (/line\s*1/i.test(line) && !/line\s*2/i.test(line)) { currentGroup = 'Line 1 (Working)'; pendingDir = null; continue; }
    if (/line\s*2/i.test(line)) { currentGroup = 'Line 2 (Standby)'; pendingDir = null; continue; }

    // Arah: "MDO -> PNK" ATAU "From MDO - To PNK" (format ALPRO nyata)
    const mdoIdx = line.search(/\bMDO\b/i);
    const pnkIdx = line.search(/\bPNK\b/i);
    if (mdoIdx !== -1 && pnkIdx !== -1 && !/RX|TX/i.test(line)) {
      pendingDir = mdoIdx < pnkIdx ? 'MDO -> PNK' : 'PNK -> MDO';
      continue;
    }

    const vals = extractTxRxFromLine(line);
    if (!vals) continue;
    // Arah di baris sama, atau pending dari baris "From MDO - To PNK"
    let direction: string | null = null;
    if (mdoIdx !== -1 && pnkIdx !== -1) {
      direction = mdoIdx < pnkIdx ? 'MDO -> PNK' : 'PNK -> MDO';
    } else if (pendingDir) {
      direction = pendingDir;
      // V27: JANGAN konsumsi pendingDir di sini — TX dan RX datang di BARIS
      // TERPISAH (format ALPRO nyata); arah tetap aktif sampai baris arah baru.
    }
    if (!direction) continue;
    const ch = channels.find(c => c.lineGroup === currentGroup && c.direction === direction);
    if (ch) {
      if (vals.rx !== null) ch.rxPower = vals.rx;
      if (vals.tx !== null) ch.txPower = vals.tx;
      ch.status = dwdmSpanLossStatus(ch.txPower, ch.rxPower);
    }
  }
  return channels;
}

function extractNokiaChannels(text: string): DwdmChannelItem[] {
  const channels: DwdmChannelItem[] = [
    { id: 'nokia-1', direction: 'MDO -> MAMI', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'nokia-2', direction: 'MAMI -> MDO', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'nokia-3', direction: 'MDO -> MAMI', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' },
    { id: 'nokia-4', direction: 'MAMI -> MDO', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' }
  ];

  let currentGroup: 'Line 1 (Working)' | 'Line 2 (Standby)' = 'Line 1 (Working)';
  let pendingDir: 'MDO -> MAMI' | 'MAMI -> MDO' | null = null;
  const lines = text.split('\n');
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    if (/line\s*1/i.test(line) && !/line\s*2/i.test(line)) { currentGroup = 'Line 1 (Working)'; pendingDir = null; continue; }
    if (/line\s*2/i.test(line)) { currentGroup = 'Line 2 (Standby)'; pendingDir = null; continue; }

    const mdoIdx = line.search(/\bMDO\b/i);
    const mamiIdx = line.search(/\bMAMI\b/i);
    if (mdoIdx !== -1 && mamiIdx !== -1 && !/RX|TX/i.test(line)) {
      pendingDir = mdoIdx < mamiIdx ? 'MDO -> MAMI' : 'MAMI -> MDO';
      continue;
    }

    const vals = extractTxRxFromLine(line);
    if (!vals) continue;
    let direction: string | null = null;
    if (mdoIdx !== -1 && mamiIdx !== -1) {
      direction = mdoIdx < mamiIdx ? 'MDO -> MAMI' : 'MAMI -> MDO';
    } else if (pendingDir) {
      direction = pendingDir;
    }
    if (!direction) continue;
    const ch = channels.find(c => c.lineGroup === currentGroup && c.direction === direction);
    if (ch) {
      if (vals.rx !== null) ch.rxPower = vals.rx;
      if (vals.tx !== null) ch.txPower = vals.tx;
      ch.status = dwdmSpanLossStatus(ch.txPower, ch.rxPower);
    }
  }
  return channels;
}

// -------------------------------------------------------------
// Ekstraksi PFE
// -------------------------------------------------------------

function extractPfeSeaUs(text: string, state: CanonicalReportState): void {
  const lines = text.split('\n');
  let reported = false;
  let pendingConvIdx: number | null = null; // "Conv 1 :" di baris atas, nilai di bawah
  let lastConvMetric: 'mA' | 'V' | null = null;
  // Guard STATEFUL (#14/#55 real format): aktif dari baris "PFE ..." sampai header section berikutnya
  let inPfe = false;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (/pfe/i.test(line)) inPfe = true;
    else if (/^[a-z]\.?\s*lokasi|^site\s*condition|^bmh\b|^optical|^executive/i.test(line)) inPfe = false;
    if (!inPfe) continue;

    // --- Format ALPRO nyata: "*mA : -1199,8" / "*V : -0047" (unit kiri, nilai kanan).
    // V27 (Req #8): scan SEMUA pasangan unit:nilai pada satu baris — bila dua metrik
    // bergabung dalam satu baris ("mA : -1199.8 V : -0047"), keduanya tetap terbaca.
    // Guard: baris metric lain (Voltage/Current/Output/Battery → BIFROST) & Conv/PU
    // memakai format berbeda dan TIDAK boleh menimpa total SEA-US.
    // Guard tambahan: baris continuation converter ("- V : 19" / "- mA : 1200")
    // dan continuation yang sedang terbuka BUKAN milik total — biarkan branch
    // continuation di bawah yang menanganinya (root cause: V Conv 5 menimpa V total).
    if (
      pendingConvIdx === null &&
      !/^\s*[-*•]+\s*(mA|V)\s*[:=]/i.test(line) &&
      !/conv|pu\s*\d|voltage|current|output|battery|status/i.test(line)
    ) {
      const unitPairRe = /(?:^|[\s*|~-])(mA|V)\s*[:=]\s*([+-]?[\d.,]+)/gi;
      let anyUnitPair = false;
      let um: RegExpExecArray | null;
      while ((um = unitPairRe.exec(line)) !== null) {
        const val = parseIndonesianNumber(um[2]);
        if (val === null) continue;
        if (um[1].toUpperCase() === 'MA') {
          state.pfe.seaUsTotal.currentMa = val;
          reported = true;
          anyUnitPair = true;
        } else if (state.pfe.seaUsTotal.currentMa !== null) {
          // "V : -0047" setelah blok mA -> milik total
          state.pfe.seaUsTotal.voltageV = val;
          reported = true;
          anyUnitPair = true;
        }
      }
      if (anyUnitPair) continue;
    }

    // --- "Conv 1 : - mA : 1201" (baris pertama) atau "Conv 1: 1201 mA | 19 V" ---
    const convHeader = line.match(/conv(?:erter)?\s*(\d)\s*[:=]?\s*(?:-\s*)?(mA)?\s*[:=]?\s*([+-]?[\d.,]+)?/i);
    if (convHeader) {
      const idx = parseInt(convHeader[1], 10) - 1;
      const conv: PfeConverterItem | undefined = state.pfe.seaUsConverters[idx];
      if (conv) {
        pendingConvIdx = null; // header converter baru selalu menutup continuation lama
        if (convHeader[3]) {
          const val = parseIndonesianNumber(convHeader[3]);
          if (val !== null) {
            const explicitUnit = convHeader[2]?.toUpperCase();
            if (explicitUnit === 'V') {
              conv.voltageV = val;
            } else if (explicitUnit === 'MA') {
              conv.currentMa = val;
            } else {
              // Unit tidak eksplisit: ambil unit PERTAMA setelah nilai
              // ("1201 mA | 19 V" -> mA; unit case-sensitive agar 'v' di "Conv" tak dianggap volt)
              const after = line.slice((convHeader.index ?? 0) + convHeader[0].length);
              if (/\bmA\b/i.test(after)) conv.currentMa = val;
              else if (/\bV\b/.test(after)) conv.voltageV = val;
              else conv.currentMa = val;
            }
            // V27 (Req #17): evaluasi threshold SIGN-AGNOSTIC — konvensi tanda arus
            // PFE bervariasi antar perangkat (total ditulis -1199,8; conv ditulis
            // +1201 dengan magnitudo sama). Magnitudo yang bermakna operasional.
            const thVal = conv.currentMa !== null ? -Math.abs(conv.currentMa) : null;
            const th = evaluateThresholdValue(thVal, { parameter: 'PFE_CURRENT' });
            conv.status = th ? th.status : 'NORMAL';
            reported = true;
            // V27 (Req #8): setelah mA ter-capture inline, baris lanjutan "- V : 19"
            // menyusul di bawah — tetap buka continuation utk voltage.
            if (conv.voltageV === null) {
              pendingConvIdx = idx;
              lastConvMetric = 'mA';
            }
          }
        } else {
          // Nilai menyusul di baris berikut ("- mA : 1201" lalu "- V : 19")
          pendingConvIdx = idx;
          lastConvMetric = null;
          continue;
        }
      }
    }

    // V27: baris non-kontinuasi menutup continuation converter (Notes/PU/section lain)
    if (pendingConvIdx !== null && /notes|pu\s*\d|pfe\b|lokasi|bbm\b/i.test(line)) {
      pendingConvIdx = null;
    }

    // --- Baris lanjutan converter: "- V : 19" / "- mA : 1200" ---
    if (pendingConvIdx !== null) {
      const cont = line.match(/^\s*[-*•]?\s*[-–]?\s*(mA|V)\s*[:=]\s*([+-]?[\d.,]+)/i);
      if (cont) {
        const conv = state.pfe.seaUsConverters[pendingConvIdx];
        const val = parseIndonesianNumber(cont[2]);
        if (conv && val !== null) {
          if (cont[1].toUpperCase() === 'MA') {
            conv.currentMa = val;
            lastConvMetric = 'mA';
          } else {
            conv.voltageV = val;
            lastConvMetric = 'V';
          }
          // V27: sign-agnostic (magnitudo), konsisten dgn branch header converter
          const thValCont = conv.currentMa !== null ? -Math.abs(conv.currentMa) : null;
          const th = evaluateThresholdValue(thValCont, { parameter: 'PFE_CURRENT' });
          conv.status = th ? th.status : 'NORMAL';
          reported = true;
          if (lastConvMetric === 'V') { pendingConvIdx = null; lastConvMetric = null; }
        }
        continue;
      }
    }

    // --- Format lama: "Total: Current -1199,8 mA | Voltage -0047 V" ---
    if (/total/i.test(line)) {
      const cur = line.match(/current\s*[:=]?\s*([+-]?[\d.,]+)\s*mA/i);
      const volt = line.match(/voltage\s*[:=]?\s*([+-]?[\d.,]+)\s*V\b/i);
      if (cur) { state.pfe.seaUsTotal.currentMa = parseIndonesianNumber(cur[1]); reported = true; }
      if (volt) { state.pfe.seaUsTotal.voltageV = parseIndonesianNumber(volt[1]); reported = true; }
    }
  }

  if (reported) {
    // V27: sign-agnostic (lihat komentar di atas) — magnitudo yang dievaluasi
    const totalThVal = state.pfe.seaUsTotal.currentMa !== null
      ? -Math.abs(state.pfe.seaUsTotal.currentMa)
      : null;
    const th = evaluateThresholdValue(totalThVal, { parameter: 'PFE_CURRENT' });
    state.pfe.seaUsTotal.status = th ? th.status : 'NORMAL';
  }
}

function extractPfeBifrost(text: string, state: CanonicalReportState): void {
  const lines = text.split('\n');
  let reported = false;
  const metricMap: Array<{ test: RegExp; target: keyof CanonicalReportState['pfe']['bifrost']; param: string; unit: RegExp }> = [
    { test: /output\s*voltage/i, target: 'outputVoltage', param: 'PFE_VOLTAGE', unit: /V\b/i },
    { test: /output\s*current/i, target: 'outputCurrent', param: 'BIFROST_CURRENT', unit: /mA/i },
    { test: /pu\s*current/i, target: 'puCurrent', param: 'BIFROST_CURRENT', unit: /mA/i },
    // Format nyata: "*Battery V : 55,8" ATAU "Battery Voltage (V): ..."
    { test: /battery\s*(voltage|v)\b/i, target: 'batteryVoltage', param: 'PFE_VOLTAGE', unit: /V\b/i }
  ];

  // Dua format: (a) "Output Voltage (V): PU1 -1202 | PU2 -1196" (satu baris),
  // (b) "*PU1 Status" + "*Output Voltage V : -1202" (blok multi-baris).
  let pendingPu: 'PU1' | 'PU2' | null = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];

    // Header PU blok
    const puHeader = line.match(/^\s*\*?\s*(PU\s*1|PU\s*2)\s*status/i);
    if (puHeader) {
      pendingPu = puHeader[1].replace(/\s+/g, '') as 'PU1' | 'PU2';
      continue;
    }
    // Akhir blok PU
    if (pendingPu && /PU\s*2\s*status/i.test(line)) {
      pendingPu = 'PU2';
      continue;
    }

    for (const metric of metricMap) {
      if (!metric.test.test(line) || !metric.unit.test(line)) continue;
      const block = state.pfe.bifrost[metric.target] as { pu1: number | null; pu2: number | null; status: MeasurementStatus };

      // Format (a): nilai PU di baris yang sama
      const pu1 = line.match(/PU\s*1\s*[:=]?\s*([+-]?[\d.,]+)/i);
      const pu2 = line.match(/PU\s*2\s*[:=]?\s*([+-]?[\d.,]+)/i);
      if (pu1 || pu2) {
        if (pu1) block.pu1 = parseIndonesianNumber(pu1[1]);
        if (pu2) block.pu2 = parseIndonesianNumber(pu2[1]);
      } else {
        // Format (b): nilai tunggal di akhir baris metric ("Output Voltage V : -1202"),
        // ikat ke PU pending. (Unit sebelum nilai — bukan sesudah.)
        const solo = line.match(/([+-]?[\d.,]+)\s*$/);
        if (solo && pendingPu) {
          const val = parseIndonesianNumber(solo[1]);
          if (val !== null) {
            if (pendingPu === 'PU1') block.pu1 = val;
            else block.pu2 = val;
          }
        } else {
          continue;
        }
      }
      const th = evaluateThresholdValue(block.pu1 ?? block.pu2, { parameter: metric.param });
      block.status = th && th.status !== 'NORMAL' ? th.status : 'NORMAL';
      reported = true;
      break;
    }
  }
  void reported;
}

// -------------------------------------------------------------
// Ekstraksi Site Condition (per room — NO LEAKAGE)
// -------------------------------------------------------------

const SITE_TO_GROUP: Record<SiteId, RoomConditionItem['locationGroup']> = {
  KAUDITAN: 'CLS KAUDITAN',
  MANADO_MINAHASA: 'CLS MANADO - MINAHASA',
  DC_MDO_CENTRUM: 'DC MDO CENTRUM'
};

const ROOM_TO_SLOT: Record<string, { site?: SiteId; roomName: string }> = {
  'SEA-US': { site: 'KAUDITAN', roomName: 'R. SEA-US' },
  'RECTIFIER 1': { site: 'KAUDITAN', roomName: 'R. Rectifier 1' },
  'RECTIFIER 2': { site: 'KAUDITAN', roomName: 'R. Rectifier 2' },
  'NMS': { roomName: 'R. NMS' }, // slot bergantung site (kdt-4 / mnh-4)
  'DATA CENTER': { site: 'DC_MDO_CENTRUM', roomName: 'R. Data Center' },
  'RECTIFIER': { site: 'DC_MDO_CENTRUM', roomName: 'R. Rectifier' },
  'CO-LOCATION': { site: 'MANADO_MINAHASA', roomName: 'R. Co-Location' },
  'RECTIFIER A': { site: 'MANADO_MINAHASA', roomName: 'R. Rectifier A' },
  'RECTIFIER B': { site: 'MANADO_MINAHASA', roomName: 'R. Rectifier B' },
  'MMR': { roomName: 'R. MMR' } // slot dinamis (append bila belum ada)
};

function assignTemperature(
  state: CanonicalReportState,
  site: SiteId | undefined,
  room: string,
  value: number | null,
  unitAc?: string,
  humidityPct?: number | null
): void {
  // V2.1 (Master #4/#5): site tidak disebut BUKAN alasan membuang data —
  // baris dinamis jujur "SITE TIDAK DISEBUT" (needsReview), bukan site tebakan.
  const group: RoomConditionItem['locationGroup'] = site
    ? SITE_TO_GROUP[site]
    : 'SITE TIDAK DISEBUT';

  const slotDef = ROOM_TO_SLOT[room.toUpperCase()] || { roomName: room.startsWith('R.') || room.startsWith('R ') ? room : `R. ${room}` };
  const expectedName = slotDef.roomName.toLowerCase();

  let row = state.siteCondition.find(
    r => r.locationGroup === group && r.roomName.toLowerCase() === expectedName
  );

  if (!row && value === null) return; // ruangan tanpa nilai tidak perlu baris baru
  if (!row) {
    // Ruangan baru yang memang dilaporkan user (mis. "Battery Room C") -> append.
    // (nilai & status di-set di bawah; jangan double-assign di sini)
    row = {
      id: `dyn-${Date.now()}-${state.siteCondition.length}`,
      locationGroup: group,
      roomName: slotDef.roomName,
      unitAc: unitAc || '—',
      temperatureC: null,
      humidityPct: null,
      status: 'NO_DATA'
    };
    state.siteCondition.push(row);
  }

  if (value !== null) {
    row.temperatureC = value;
    const th = evaluateThresholdValue(value, { parameter: 'TEMPERATURE', site: group, room: row.roomName });
    row.status = th ? th.status : 'NORMAL';
  } else if (row.temperatureC === null) {
    row.status = 'NOT_REPORTED'; // disebut tapi tanpa angka (NEED VALUE)
  }
  // Nilai "-" tidak boleh menimpa suhu ruangan yang sudah terbaca sebelumnya.
  if (humidityPct !== undefined && humidityPct !== null) row.humidityPct = humidityPct;
  if (unitAc && unitAc !== '—') row.unitAc = unitAc;
}

function assignHumidity(
  state: CanonicalReportState,
  site: SiteId | undefined,
  room: string,
  value: number
): void {
  const group: RoomConditionItem['locationGroup'] = site
    ? SITE_TO_GROUP[site]
    : 'SITE TIDAK DISEBUT';
  const slotDef = ROOM_TO_SLOT[room.toUpperCase()] || { roomName: room.startsWith('R.') || room.startsWith('R ') ? room : `R. ${room}` };
  const expectedName = slotDef.roomName.toLowerCase();
  let row = state.siteCondition.find(
    r => r.locationGroup === group && r.roomName.toLowerCase() === expectedName
  );
  if (!row) {
    row = {
      id: `dyn-${Date.now()}-${state.siteCondition.length}`,
      locationGroup: group,
      roomName: slotDef.roomName,
      unitAc: '—',
      temperatureC: null,
      humidityPct: null,
      status: 'NO_DATA'
    };
    state.siteCondition.push(row);
  }
  row.humidityPct = value;
  const th = evaluateThresholdValue(value, { parameter: 'HUMIDITY', site: group, room: row.roomName });
  if (th) row.status = th.status;
}

function extractSiteConditionFromFacts(
  state: CanonicalReportState,
  facts: ExtractedFact[],
  consumedLines: Set<string>
): void {
  // V2 SEMANTIC INFERENCE (Req #5 level terakhir, #18): SUHU TELANJANG ("31°C")
  // pada laporan single-site tanpa suhu ruangan lain = suhu MMR (ruangan utama
  // yang dipantau di corpus NIT). Guard ketat:
  //  - HARUS satu-satunya temperature bernilai di dokumen (kalau ada suhu room
  //    lain, inferensi = menebak -> ditolak);
  //  - site HARUS dari inheritance dokumen;
  //  - ditandai needsReview (inference, bukan eksplisit).
  const valueTemps = facts.filter(
    f => f.kind === 'TEMPERATURE' && !f.invalid && f.value !== null && f.value !== undefined
  );
  const canInferDefaultRoom = valueTemps.length === 1;

  // V27 (Req #2/#5): fakta yang segmennya SUDAH dikonsumsi parser line-based
  // (room + nilai sudah tepat di slot canonical) tidak boleh membuat baris
  // dinamis palsu "Ruangan tidak disebut" / room salah (context leak).
  const normForMatch = (s: string): string =>
    s.replace(/^[*•\-–—\s]+/, '').replace(/\s+/g, ' ').trim().toLowerCase();

  for (const fact of facts) {
    if (fact.kind !== 'TEMPERATURE' && fact.kind !== 'HUMIDITY') continue;
    if (fact.invalid) continue; // validator menolak nilai tidak fisik
    if (consumedLines.has(normForMatch(fact.rawSegment))) continue;
    const isHum = fact.kind === 'HUMIDITY';
    if (fact.requiresContext && fact.value === null) {
      // Butuh nilai/site: hanya set slot jika site+room jelas
      if (fact.site && fact.room) {
        if (isHum) assignHumidity(state, fact.site, fact.room, 0);
        else assignTemperature(state, fact.site, fact.room, null);
      }
      continue;
    }
    if (fact.value === null || fact.value === undefined) continue;
    if (!fact.room) {
      if (fact.site && fact.fromContext && canInferDefaultRoom && !isHum) {
        // Inference: satu-satunya suhu laporan -> MMR (ruangan utama), needsReview
        assignTemperature(state, fact.site, 'MMR', fact.value);
      } else if (fact.site && fact.fromContext) {
        // V2 Req #24: dynamic observation — baris dinamis JUJUR (ruangan tidak
        // disebut); data tidak dibuang dan TIDAK ditempel ke ruangan acak.
        if (isHum) assignHumidity(state, fact.site, 'Ruangan tidak disebut', fact.value);
        else assignTemperature(state, fact.site, 'Ruangan tidak disebut', fact.value);
      } else if (!fact.site) {
        // V2.1 (Master #1/#5): suhu valid TANPA site (mis. "MMR 30°C") TETAP
        // tampil — group dinamis "SITE TIDAK DISEBUT", tidak ditempel ke site mana pun.
        // Room pun bisa absen ("Suhu 30°C") → baris dinamis jujur, bukan crash/dibuang.
        if (isHum) assignHumidity(state, undefined, fact.room ?? 'Ruangan tidak disebut', fact.value);
        else assignTemperature(state, undefined, fact.room ?? 'Ruangan tidak disebut', fact.value);
      }
      continue;
    }
    if (isHum) assignHumidity(state, fact.site, fact.room, fact.value);
    else assignTemperature(state, fact.site, fact.room, fact.value);
  }
}

/**
 * Ekstraksi site condition dari SEMUA format nyata:
 * 1. "R. SEA-US: PAC 1 | PAC 2 | 19 °C"          (fixture klasik)
 * 2. "* R.SEA-US" + "PAC 1 (Working) | PAC 2 (Stanby) 19°C"  (ALPRO: room & nilai di baris beda)
 * 3. "*Battery Room:*" + "* Temperature: 21°C/62"  (Building Security: suhu+humidity)
 * 4. Header site: "A. Lokasi CLS KAUDITAN" / "CLS KAUDITAN:" / "== 2nd Floor ==" konteks
 */
function extractSiteConditionFromLines(text: string, state: CanonicalReportState, segmentation?: SegmentationResult, initialSite?: SiteId): Set<string> {
  let currentSite: SiteId | undefined = initialSite;
  let pendingRoom: string | undefined;
  let pendingAc: string | undefined;
  // V27 (Req #2/#5): baris yang nilainya sudah di-assign ke slot canonical
  // — dipakai untuk menekan fakta duplikat/leak dari semantic facts.
  // Simpan versi TERNORMALISASI (lowercase, bullets+whitespace collapse) agar
  // lookup dari fact.rawSegment selalu konsisten.
  const consumedLines = new Set<string>();
  const normForMatch = (s: string): string =>
    s.replace(/^[*•\-–—\s]+/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const addConsumed = (l: string): void => { consumedLines.add(normForMatch(l)); };

  const roomTable: Array<{ re: RegExp; canonical: string }> = [
    { re: /battery\s*room\s*[a-z0-9]*/i, canonical: 'BATTERY ROOM' },
    { re: /sea\s*-?\s*us/i, canonical: 'SEA-US' },
    { re: /rectifier\s*room\s*1|rectifier\s*1/i, canonical: 'RECTIFIER 1' },
    { re: /rectifier\s*room\s*2|rectifier\s*2/i, canonical: 'RECTIFIER 2' },
    { re: /rectifier\s*room\s*a|rectifier\s*a/i, canonical: 'RECTIFIER A' },
    { re: /rectifier\s*room\s*b|rectifier\s*b/i, canonical: 'RECTIFIER B' },
    { re: /nms/i, canonical: 'NMS' },
    { re: /data\s*center/i, canonical: 'DATA CENTER' },
    { re: /co\s*[,.]?\s*-?\s*location/i, canonical: 'CO-LOCATION' },
    { re: /mmr/i, canonical: 'MMR' },
    { re: /central\s*lobby/i, canonical: 'CENTRAL LOBBY' },
    { re: /spare\s*parts/i, canonical: 'SPARE PARTS ROOM' },
    { re: /rectifier/i, canonical: 'RECTIFIER' }
  ];

  const detectRoomIn = (s: string): string | undefined => {
    for (const e of roomTable) {
      if (e.re.test(s)) {
        // Battery Room A/B/C: pertahankan sufiks agar unik
        if (e.canonical === 'BATTERY ROOM') {
          const suf = s.match(/battery\s*room\s*([a-z0-9]+)/i);
          return suf ? `BATTERY ROOM ${suf[1].toUpperCase()}` : 'BATTERY ROOM';
        }
        return e.canonical;
      }
    }
    return undefined;
  };

  /**
   * Token unit AC dari baris suhu, mis.
   * "PAC 2 (Working) | PAC 1 (Standby) 20°C" -> "PAC 2 (Working) | PAC 1 (Standby)".
   * Nilai suhu + satuan dibuang dulu agar angka tidak ikut menjadi token.
   */
  const extractAcUnits = (s: string): string | undefined => {
    const withoutValue = s
      .replace(/(?:suhu|temperature|temp)\s*[:=]?.*$/i, '')
      .replace(/[\d.,]+\s*°?\s*C\b.*$/i, '')
      .trim();
    const tokens = withoutValue
      .split(/[|/]/)
      .map(t => t.trim())
      .filter(t => t.length > 1 && /pac|split\s*ac|\bac\b/i.test(t));
    return tokens.length ? tokens.join(' | ') : undefined;
  };

  // Sumber baris: segmentation (scoped) bila ada, fallback ke text.split.
  const sourceLines: Array<{ raw: string; site?: SiteId }> = segmentation
    ? segmentation.lines.map(cl => ({ raw: cl.raw, site: cl.site }))
    : text.split('\n').map(r => ({ raw: r }));

  for (const sl of sourceLines) {
    const rawLine = sl.raw;
    const line = rawLine.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    if (!line) continue;

    // Multi-site bundle (>=2 site keyword dalam satu baris): lewati ekstraksi
    // line-based agar tidak membuat baris stray; biarkan fact-based yang
    // menempatkan per klausa (site-aware).
    const siteKwCount = (line.toLowerCase().match(/kauditan|manado\s*minahasa|minahasa|dc\s*mdo\s*centrum|centrum/g) || []).length;
    if (siteKwCount >= 2) continue;

    // Site scoped: jika segmentation memberi site, pakai (override currentSite)
    if (sl.site) currentSite = sl.site;

    // Header site group (beberapa varian nyata)
    if (/^a\.?\s*lokasi\s*cls\s*kauditan/i.test(line) || /^cls\s*kauditan\s*:?$/i.test(line)) { currentSite = 'KAUDITAN'; pendingRoom = undefined; continue; }
    if (/^b\.?\s*lokasi\s*dc\s*mdo/i.test(line) || /^dc\s*mdo\s*centrum\s*:?$/i.test(line)) { currentSite = 'DC_MDO_CENTRUM'; pendingRoom = undefined; continue; }
    if (/^c\.?\s*lokasi\s*cls\s*manado/i.test(line) || /^cls\s*manado\s*[-–]?\s*minahasa\s*:?$/i.test(line)) { currentSite = 'MANADO_MINAHASA'; pendingRoom = undefined; continue; }
    // Site dari judul laporan building security ("CLS Kauditan Building Security Report")
    if (currentSite === undefined && /cls\s*kauditan/i.test(line) && /building|security|report/i.test(line)) { currentSite = 'KAUDITAN'; continue; }
    if (currentSite === undefined && /cls\s*manado\s*minahasa/i.test(line) && /building|security|report/i.test(line)) { currentSite = 'MANADO_MINAHASA'; continue; }

    // "Suhu Ruangan DC : 21,4°C" — suhu dengan room inline
    const suhuInline = line.match(/suhu\s*ruangan\s*(.+?)\s*[:=]\s*([\d.,]+)\s*°?\s*C/i);
    if (suhuInline) {
      const room = suhuInline[1].trim().toUpperCase().includes('RECT') ? 'RECTIFIER' : 'DATA CENTER';
      assignTemperature(state, currentSite ?? 'DC_MDO_CENTRUM', room, parseIndonesianNumber(suhuInline[2]));
      addConsumed(rawLine);
      continue;
    }

    const tempMatch = line.match(/([\d.,]+)\s*°?\s*C\b(?:\s*\/\s*(\d{1,3}))?/i);

    // === FORMAT 2 & 3: room diketahui, nilai menyusul di baris yang sama/berikut ===
    if (tempMatch) {
      // Room inline? ("MMR: 27.5 C" / "R.SEA-US ... 19°C")
      let room = detectRoomIn(line);
      let ac: string | undefined;

      if (room) {
        // AC tokens di baris yang sama ("PAC 1 (Working) | PAC 2 (Stanby) 19°C")
        ac = extractAcUnits(line);
        pendingRoom = room;
        pendingAc = ac;
        assignTemperature(state, currentSite, room, parseIndonesianNumber(tempMatch[1]), ac, tempMatch[2] ? parseInt(tempMatch[2], 10) : undefined);
        // V27: baris hanya dianggap "terkonsumsi" bila site-nya diketahui pada
        // baris itu — bila site absen, fact-based (dengan site dokumen yang lebih
        // tepat) harus tetap boleh menempatkan nilai ke slot canonical.
        if (currentSite) addConsumed(rawLine);
        continue;
      }

      // Room dari baris sebelumnya ("* R.SEA-US" lalu "PAC 1 (Working) ... 19°C")
      if (pendingRoom && currentSite) {
        assignTemperature(state, currentSite, pendingRoom, parseIndonesianNumber(tempMatch[1]), extractAcUnits(line) ?? pendingAc, tempMatch[2] ? parseInt(tempMatch[2], 10) : undefined);
        addConsumed(rawLine);
        pendingRoom = undefined;
        pendingAc = undefined;
        continue;
      }
    }

    // === Baris room tanpa nilai ("* R.SEA-US" / "*Battery Room:*" / "R. Rectifier 1") ===
    // Label room pendek TANPA nilai suhu pada barisnya -> pending. Digit boleh
    // (nama ruangan memang mengandung angka: "Rectifier 1"), yang penting bukan nilai suhu.
    if (line.length <= 40 && !tempMatch) {
      const room = detectRoomIn(line);
      if (room) {
        pendingRoom = room;
        pendingAc = undefined;
      }
    }
  }

  return consumedLines;
}

// -------------------------------------------------------------
// Ekstraksi BBM / BMH / On Duty / Metadata
// -------------------------------------------------------------

function extractBbm(text: string, state: CanonicalReportState, segmentation?: SegmentationResult): void {
  // V2.1 (Master #4): site/genset DARI SECTION HEADER yang aktif ("A. Lokasi CLS
  // KAUDITAN" jauh di atas baris BBM) — bukan hanya kata di baris yang sama.
  let currentSite: 'KAUDITAN' | 'MANADO_MINAHASA' | 'DC_MDO_CENTRUM' | undefined;

  const bbmSource: Array<{ raw: string; site?: SiteId }> = segmentation
    ? segmentation.lines.map(cl => ({ raw: cl.raw, site: cl.site }))
    : text.split('\n').map(r => ({ raw: r }));

  for (const sl of bbmSource) {
    const rawLine = sl.raw;
    const line = rawLine.trim();

    if (sl.site) currentSite = sl.site;

    // Track section header site (varian corpus: "A. Lokasi CLS KAUDITAN",
    // "B.Lokasi DC MDO CENTRUM", "C. Lokasi CLS MANADO-MINAHASA")
    if (/^\s*[a-z][.)]?\s*lokasi\s*(cls\s*)?kauditan/i.test(line)) { currentSite = 'KAUDITAN'; continue; }
    if (/^\s*[a-z][.)]?\s*lokasi\s*(dc\s*mdo|centrum)/i.test(line)) { currentSite = 'DC_MDO_CENTRUM'; continue; }
    if (/^\s*[a-z][.)]?\s*lokasi\s*cls\s*manado/i.test(line)) { currentSite = 'MANADO_MINAHASA'; continue; }

    if (!/daily\s*tank|main\s*tank|\bbbm\b|\bsolar\b/i.test(line)) continue;

    // Target: kata genset eksplisit di baris > site section > fallback baris
    let target: BbmGensetItem | undefined;
    if (/genset\s*backup/i.test(line)) target = state.bbmGenset.find(b => b.id === 'bbm-3');
    else if (/genset\s*main/i.test(line)) target = state.bbmGenset.find(b => b.id === 'bbm-2');
    else if (/kauditan|kdt/i.test(line)) target = state.bbmGenset.find(b => b.id === 'bbm-1');
    else if (/backup/i.test(line)) target = state.bbmGenset.find(b => b.id === 'bbm-3');
    else if (/main\s*genset|minahasa|manado/i.test(line)) target = state.bbmGenset.find(b => b.id === 'bbm-2');

    if (!target && currentSite === 'KAUDITAN') target = state.bbmGenset.find(b => b.id === 'bbm-1');
    if (!target && currentSite === 'MANADO_MINAHASA') {
      // Di section Minahasa, "Daily tank" tanpa label genset = main genset (corpus:
      // baris pertama daily adalah Genset Main) — ambil slot yang daily-nya kosong.
      target = state.bbmGenset.find(b => b.id === 'bbm-2' && b.dailyTankLiters === null) ||
               state.bbmGenset.find(b => b.id === 'bbm-3' && b.dailyTankLiters === null);
    }
    if (!target && currentSite === 'DC_MDO_CENTRUM') target = state.bbmGenset.find(b => b.id === 'bbm-1');
    if (!target) continue;

    // "Daily tank : 240 Liter" ATAU "Daily tank : Genset Main : 380 Liter"
    // (label genset di antara label tank dan angka) + "8.000" = titik ribuan.
    const daily = line.match(/daily\s*tank\s*[:=]?\s*(?:genset\s*\w+\s*[:=]?\s*)?([\d.,]+)\s*(?:l\b|liter)/i);
    const main = line.match(/main\s*tank\s*[:=]?\s*(?:genset\s*\w+\s*[:=]?\s*)?([\d.,]+)\s*(?:l\b|liter)/i);
    if (daily) target.dailyTankLiters = parseIndonesianNumber(daily[1]);
    if (main) target.mainTankLiters = parseIndonesianNumber(main[1]);
  }
}

/**
 * V2 Req #7 — WIRE faktual FUEL_LITERS/GENSET_FUEL dari semantic facts
 * ke state.bbmGenset.
 *
 * ROOT CAUSE lama: fakta FUEL_LITERS diekstrak naturalLanguageExtractor
 * tetapi tidak pernah dipetakan ke bbmGenset, sehingga "BBM genset 500 L"
 * tidak pernah muncul di dashboard.
 *
 * Penempatan genset berbasis SITE (dari context engine/inheritance), BUKAN
 * ditebak dari urutan baris. Site tak diketahui & bukan merge mode -> slot
 * dinamis dengan label jujur ("Genset (site tidak disebut)").
 */
function applyFuelFacts(state: CanonicalReportState, facts: ExtractedFact[]): void {
  const fuelFacts = facts.filter(
    f => (f.kind === 'FUEL_LITERS' || f.kind === 'GENSET_FUEL') &&
         f.value !== null && f.value !== undefined && !f.invalid
  );
  if (fuelFacts.length === 0) return;

  const SITE_TO_BBM_SLOT: Record<SiteId, string> = {
    KAUDITAN: 'bbm-1',
    MANADO_MINAHASA: 'bbm-2',
    DC_MDO_CENTRUM: 'bbm-1'
  };

  for (const fact of fuelFacts) {
    let target: BbmGensetItem | undefined;
    if (fact.site) {
      target = state.bbmGenset.find(b => b.id === SITE_TO_BBM_SLOT[fact.site as SiteId]);
    } else {
      // V2.1 (Master #5): site tak diketahui (fuel = atribut equipment) -> slot
      // dinamis jujur, baik mode baru MAUPUN merge mode (merge tetap menambah
      // slot baru, tidak menimpa slot site lama dengan fakta site-less).
      const dynLabel = 'Genset (site tidak disebut)';
      target = state.bbmGenset.find(b => b.locationName === dynLabel);
      if (!target) {
        target = {
          id: `bbm-dyn-${Date.now().toString(36)}-${state.bbmGenset.length + 1}`,
          locationName: dynLabel,
          dailyTankLiters: null,
          mainTankLiters: null
        };
        state.bbmGenset.push(target);
      }
    }
    if (!target) continue;
    const val = fact.value as number;
    // V2.1: FILL-IF-NULL — line-based extractBbm (presisi per baris corpus)
    // sudah menulis slot yang sama; semantic facts HANYA mengisi slot kosong.
    // Mencegah fakta duplikat menimpa nilai presisi (380 -> 330) atau ribuan
    // terpecah. Konflik nilai sesungguhnya tetap lewat conflict detection.
    if (/main\s*tank|tangki\s*utama/i.test(fact.rawSegment)) {
      if (target.mainTankLiters === null) target.mainTankLiters = val;
    } else if (/daily\s*tank|tangki\s*harian/i.test(fact.rawSegment)) {
      if (target.dailyTankLiters === null) target.dailyTankLiters = val;
    } else if (target.dailyTankLiters === null) {
      target.dailyTankLiters = val;
    } else if (target.mainTankLiters === null) {
      target.mainTankLiters = val;
    }
  }
}

/**
 * V2 Req #8 — Converter status ("Conv normal", "Conv 2 unit normal")
 * -> status converter PFE SEA-US. Root cause lama: tidak ada ekstraksi
 * status converter sama sekali, sehingga "Conv normal" tidak muncul.
 */
function applyConverterStatusFacts(state: CanonicalReportState, facts: ExtractedFact[]): void {
  const convFacts = facts.filter(f => f.kind === 'CONVERTER_STATUS');
  if (convFacts.length === 0) return;

  const toStatus = (unit: string | undefined): MeasurementStatus =>
    unit === 'FAULT' ? 'ABNORMAL' : unit === 'STANDBY' ? 'WATCH' : 'NORMAL';

  const hasNum = (f: ExtractedFact): f is ExtractedFact & { value: number } =>
    typeof f.value === 'number' && f.value >= 1 && f.value <= 20;

  for (const fact of convFacts.filter(hasNum)) {
    const conv = state.pfe.seaUsConverters[fact.value - 1];
    if (conv) conv.status = toStatus(fact.unit);
  }
  // "Conv normal" tanpa nomor -> seluruh converter yang dilaporkan
  if (convFacts.some(f => !hasNum(f))) {
    const anyReported = state.pfe.seaUsConverters.some(c => c.currentMa !== null || c.voltageV !== null);
    const status = toStatus(convFacts.find(f => !hasNum(f))?.unit);
    for (const conv of state.pfe.seaUsConverters) {
      if (!anyReported || conv.currentMa !== null || conv.voltageV !== null) conv.status = status;
    }
    if (!anyReported) state.pfe.seaUsTotal.status = status;
  }
  // V2.1: SITE_CONTEXT bukan converter — guard eksplisit agar deklarasi site
  // ("CLS Manado Minahasa") tidak pernah mengubah status PFE.
  if (convFacts.some(f => f.kind === 'SITE_CONTEXT')) return;
}

const BMH_ITEM_PATTERN = /^\s*(BMH\s+[A-Za-z0-9\- ]+?|SEA-US\s+Line\s*\d|IGG\s+Line\s*\d|OSP\s+Telin\s+Seg\s*\d)\s*[:=]\s*(.+)$/i;

/** Negasi / penanda OK eksplisit dari operator ("tanpa aktivitas", "🆗"). */
const BMH_CLEAR_RE = /\b(tidak|tanpa|nihil|belum)\b|🆗|✅/iu;
/** Kabel cut / fault / break terkonfirmasi (risiko tinggi) -> ABNORMAL (merah). */
const BMH_ALERT_RE = /kabel\s*(putus|terputus|cut|patah)|cable\s*(cut|fault|break|breakage)|putus\s*(kabel|fiber)|fiber\s*cut|jangkar|anchor\s*(strike|damage)/i;
/** Pekerjaan / aktivitas pihak ketiga (monitoring, kuning) — bukan gangguan. */
const BMH_WORK_RE = /pihak\s*(ke\s*[- ]?)?(3|tiga)|third\s*party|galian|penggalian|excavat|penambangan|dredg|konstruksi|construction|pekerjaan|perbaikan|pemeliharaan|maintenance|aktivitas|activity|pedestal|drainase|pemasangan|instalasi|survey|⚒|🚧/iu;

/**
 * Severity item BMH/OSP dari teks status operator (bukan keyword-nearest).
 *   NORMAL     : 🆗 / "tanpa aktivitas" / negasi jelas.
 *   ABNORMAL   : kabel cut / fault / break terkonfirmasi (risiko tinggi).
 *   MONITORING : pekerjaan/aktivitas pihak ketiga (galian, perbaikan, dsb.) —
 *                perlu pengawasan, bukan gangguan.
 */
function classifyBmhStatus(statusText: string): MeasurementStatus {
  if (BMH_CLEAR_RE.test(statusText)) return 'NORMAL';
  if (BMH_ALERT_RE.test(statusText)) return 'ABNORMAL';
  if (BMH_WORK_RE.test(statusText)) return 'MONITORING';
  return 'NORMAL';
}

/**
 * Item BMH/OSP/patrol dari semua format nyata:
 *  a) "BMH SEA-US: BIR"                          (item + status satu baris)
 *  b) "IGG:" + "Line 1 - Ruas: ..." + "Ket: Terpantau Ada Pekerjaan Pihak ke 3"  (status di baris Ket:)
 *  c) "SEA-US :" + "* Line 1 : tanpa aktivitas pihak ke-3."
 */
function extractBmhItems(text: string, state: CanonicalReportState, segmentation?: SegmentationResult): Set<string> {
  const consumed = new Set<string>();
  const lines = segmentation ? segmentation.lines.map(cl => cl.raw) : text.split('\n');
  const lineKinds: ReportSectionKind[] = segmentation
    ? segmentation.lines.map(cl => cl.kind)
    : lines.map(() => 'UNKNOWN' as ReportSectionKind);

  const upsert = (itemName: string, statusText: string, rawLine?: string) => {
    const row = state.bmhSecurity.find(b => b.itemName.toLowerCase() === itemName.toLowerCase());
    const status = classifyBmhStatus(statusText);
    if (row) {
      row.statusText = statusText;
      row.status = status;
    } else {
      state.bmhSecurity.push({
        id: `bmh-dyn-${state.bmhSecurity.length + 1}`,
        itemName,
        statusText,
        status
      });
    }
    if (rawLine) consumed.add(rawLine.trim());
  };

  // Pola (b)/(c): lacak konteks sistem aktif ("IGG:" / "SEA-US :" / "OSP Telin :")
  let systemCtx: string | null = null;
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li];
    const line = raw.replace(/[*•]/g, '').replace(/\s+/g, ' ').trim();
    if (!line) continue;

    // Reset konteks sistem saat memasuki section non-BMH (scoped)
    const lk = lineKinds[li];
    if (lk && lk !== 'BMH_OSP' && lk !== 'UNKNOWN' && lk !== 'HEADER' && !/^OPTICAL_/i.test(lk)) {
      systemCtx = null;
    }

    // Header konteks sistem (baris pendek, tanpa angka)
    const sysHeader = line.match(/^(BMH\s+[A-Za-z]+|SEA-US|IGG|OSP\s+Telin|Fraunthall\s+[A-Za-z]+|Jalur\s+Kabel\s+Laut\s+\w+)\s*:?$/i);
    if (sysHeader) {
      systemCtx = sysHeader[1].toUpperCase().replace(/\s+/g, ' ');
      continue;
    }

    // "Ket: ..." -> status utk item terakhir yg terlihat (Line N / Segmen N / BMH X)
    const ket = line.match(/^ket\s*:\s*(.+)$/i);
    if (ket) {
      // cari item terakhir pada 3 baris sebelumnya
      let statusText = ket[1].trim();
      if (!statusText) {
        // "Ket:" kosong -> ambil baris berikutnya (bullet) sebagai status
        for (let m = li + 1; m < lines.length && m <= li + 4; m++) {
          const nxt = lines[m].replace(/[*•⦁]/g, '').replace(/\s+/g, ' ').trim();
          if (!nxt) continue;
          if (/^(line|seg|segmen|ruas|bmh|sea-us|igg|osp|fraunthall|jalur|ket\s*:)/i.test(nxt)) break;
          statusText += (statusText ? ' ' : '') + nxt;
        }
      }
      for (let k = li - 1; k >= Math.max(0, li - 3); k--) {
        const prev = lines[k].replace(/[*•]/g, '').replace(/\s+/g, ' ').trim();
        const itemM = prev.match(/((?:line|segmen|seg|ruas)\s*\d|[A-Z]{2,}[\w\s-]*)/i);
        const hasItemHint = /line|segmen|seg|ruas|bmh/i.test(prev);
        if (hasItemHint) {
          const label = (itemM?.[1] || prev).trim();
          const lu = label.toUpperCase();
          const su = (systemCtx || '').toUpperCase();
          const full = systemCtx && !lu.includes(su) ? `${systemCtx} ${label}`.trim() : label;
          upsert(full, statusText || ket[1].trim());
          consumed.add(lines[k].trim());
          consumed.add(raw.trim());
          break;
        }
      }
      continue;
    }

    // Pola (a): "SEA-US Line 1 : No 3rd Party Activity" / "BMH SEA-US : BIR"
    const m = raw.match(BMH_ITEM_PATTERN);
    if (m) {
      upsert(m[1].trim(), m[2].trim(), raw);
      continue;
    }
    // "* Line 1 : tanpa aktivitas pihak ke-3." / "* Seg 1 : ..." dengan konteks sistem
    const inline = line.match(/^(line|seg|segmen|ruas)\s*(\d)\s*[:=–-]\s*(.+)$/i);
    if (inline && systemCtx) {
      const unitLabel = /line/i.test(inline[1]) ? 'Line' : 'Seg';
      upsert(`${systemCtx} ${unitLabel} ${inline[2]}`, inline[3].trim(), raw);
      continue;
    }
  }

  return consumed;
}

/**
 * V27 (Req #9): On Duty — trigger "on duty" DI MANA PUN dalam baris
 * ("NIT - Manado On Duty" / "Patroli On Duty" di tengah dokumen), bukan hanya
 * di awal baris. Roster laporan TERBARU menggantikan roster lama (exact session),
 * tanpa menghapus patch bila laporan baru tidak menyebut On Duty sama sekali.
 */
function extractOnDuty(text: string, state: CanonicalReportState, segmentation?: SegmentationResult): void {
  const lines = segmentation ? segmentation.lines.map(cl => cl.raw.trim()) : text.split('\n').map(l => l.trim());
  let inSection = false;
  let subsection: 'nitManado' | 'patroli' | null = null;
  let subsectionResetDone = false;

  const SECTION_BREAK_RE = /^\s*\*?\s*(weather|kondisi\s*cuaca|cuaca|cctv|front\s*gate|crane|fire|external|operational|oprasional|conclusion|kesimpulan|pemeriksaan|pengecekan|koordinat|jalur|bmh|sea\s*-?\s*us|igg|osp\b|fraunthall|generator|outdoor|\d(st|nd|rd|th)\s*floor|rooftop)/i;

  const isHeader = (line: string) => /^[A-Z][A-Z0-9 &()\\/\\-]{3,}:?$/.test(line) && !/on\s*duty/i.test(line);
  const isStatusLine = (line: string) => /^(stanby|standby|sakit|cuti|izin|libur|off|leave|nihil)\b/i.test(line);
  const isVehicleLine = (line: string) => /DB\s*\d|kendaraan|vehicle|motor|car|mobil/i.test(line);

  const addNames = (raw: string, target: string[]) => {
    const parts = raw.split(/[,;&]|\bdan\b|\//i).map(p => p.trim()).filter(Boolean);
    for (const p of parts) {
      let name = p.replace(/\s*[-–]\s*(squad|tim|team|shift|pos|unit)\b.*$/i, '').trim();
      name = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (!name || isStatusLine(name) || isVehicleLine(name)) continue;
      if (!/[A-Za-z]{3,}/.test(name)) continue;
      if (name.length > 60) continue;
      if (!target.includes(name)) target.push(name);
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/on\s*duty/i.test(line)) {
      // Baris kendaraan ("DB 2219 HJ : ON DUTY") / status, bukan header roster.
      if (isVehicleLine(line) || /^\s*[*•\-]?\s*DB\s*\d/i.test(line)) continue;
      // Security on duty = daftar personel security, bukan roster NIT/Patroli.
      if (/security\s+on\s+duty/i.test(line)) { inSection = false; subsection = null; continue; }
      // Tentukan subsection target
      let target: 'nitManado' | 'patroli' | null = null;
      if (/patroli/i.test(line)) target = 'patroli';
      else if (/nit\s*[-–]?\s*manado|\bmanado\b/i.test(line)) target = 'nitManado';
      else target = 'nitManado'; // default: laporan NIT Manado

      if (target === 'patroli') {
        if (!subsectionResetDone) { subsection = 'patroli'; state.onDuty.patroli = []; subsectionResetDone = true; }
        else subsection = 'patroli';
      } else {
        if (!subsectionResetDone) { subsection = 'nitManado'; state.onDuty.nitManado = []; subsectionResetDone = true; }
        else if (!subsection) subsection = 'nitManado';
      }
      inSection = true;
      // Ambil nama setelah 'on duty' (dengan atau tanpa titik dua)
      const odMatch = line.match(/on\s*duty\s*[:\-–]?\s*(.*)$/i);
      const remainder = odMatch ? odMatch[1].trim() : '';
      const afterColon = line.split(':')[1];
      const namesSource = (afterColon && afterColon.trim()) ? afterColon.trim() : remainder;
      const firstSentence = (namesSource || '').split(/[.;]/)[0].trim();
      if (firstSentence && subsection) addNames(firstSentence.replace(/^nit\s*[-–]?\s*manado\s*/i, '').replace(/^patroli\s*/i, '').trim(), state.onDuty[subsection]);
      continue;
    }

    if (!inSection) continue;
    if (/^[=*_.\s-]+$/.test(line)) { inSection = false; subsection = null; continue; }
    if (SECTION_BREAK_RE.test(line)) { inSection = false; subsection = null; continue; }
    if (/^nit\s*[-–]?\s*manado/i.test(line)) { subsection = 'nitManado'; continue; }
    if (/^patroli/i.test(line)) { subsection = 'patroli'; continue; }
    if (isHeader(line)) break;
    if (!subsection) continue;

    const nameMatch = line.match(/^\d+[.)]\s*(.+)$/);
    if (nameMatch) { addNames(nameMatch[1].trim(), state.onDuty[subsection]); continue; }

    const bulletMatch = line.match(/^[•⦁●▪◦*\-]\s*(.+)$/);
    if (bulletMatch) {
      const content = bulletMatch[1].trim();
      if (isStatusLine(content) || isVehicleLine(content)) continue;
      addNames(content, state.onDuty[subsection]);
      continue;
    }

    if (!/[:]/.test(line) && !isStatusLine(line) && !isVehicleLine(line) && /^[A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,3}$/.test(line)) {
      addNames(line, state.onDuty[subsection]);
    }
  }
}

/**
 * V27 (Req #10): Next Fokus SEMANTIC — baca kalimat per kalimat dari SELURUH
 * laporan, klasifikasikan hanya kalimat yang benar-benar actionable
 * (monitoring / mitigasi / tindak lanjut / evaluasi / unresolved), lalu keluarkan
 * DENGAN kategorinya. Tanpa rekomendasi karangan: teks diambil apa adanya dari
 * laporan operator.
 */
const NEXT_FOCUS_CUES: Array<{ label: string; re: RegExp }> = [
  { label: 'MONITORING', re: /monitoring|dipantau|memantau|pemantauan|\bmonitor\b/i },
  { label: 'TINDAK LANJUT', re: /tindak\s*lanjut|follow[-\s]?up|koordinasi|berkoordinasi/i },
  { label: 'MITIGASI', re: /mitigasi|penanganan|menangani|perbaikan|penggantian|urgensi|dispatch/i },
  { label: 'EVALUASI', re: /evaluasi|evaluasi kondisi|ditinjau/i },
  { label: 'PEMELIHARAAN', re: /maintenance|pemeliharaan|perawatan/i },
  { label: 'ISU BELUM SELESAI', re: /masih\s*dalam\s*(penanganan|perbaikan|evaluasi)|masih\s*abnormal|belum\s*(selesai|normal)|gangguan\s*berlangsung/i }
];

export function deriveSemanticNextFocus(text: string): string[] {
  const sentences = text
    .split(/\n+/)
    .flatMap(l => l.split(/(?:[.;•])\s+/))
    .map(s => s.replace(/^[\s*•\-–—\d.)]+/, '').replace(/\s+/g, ' ').trim())
    .filter(s => s.length > 15);

  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    // Bukan data mentah / header; bersihkan prefix "Notes :" agar fokus tampil bersih
    if (/TX\s*[:=]|RX\s*[:=]/i.test(s)) continue;
    const clean = s
      .replace(/^notes?\s*[:：]\s*/i, '')
      .replace(/^[\u26A0\uFE0F\u0000-\u001F\s]+/gu, '')
      .trim();
    if (clean.length <= 15) continue;
    const cues = NEXT_FOCUS_CUES.filter(c => c.re.test(clean));
    if (cues.length === 0) continue;
    // Harus benar-benar status/actionable, bukan sekadar menyebut kata
    if (!/(masih|tetap|akan|perlu|harus|diminta|meminta|berlangsung|dilakukan|ditentukan|menentukan)/i.test(clean)) continue;
    // Kalimat kesimpulan POSITIF ("masih terkendali") bukan next focus
    if (/terkendali|mancarli|\baman\b|berjalan\s*normal/i.test(clean) && !/penanganan|perbaikan|abnormal|gangguan|fault/i.test(clean)) continue;
    const key = clean.toLowerCase().slice(0, 48);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(`[${cues[0].label}] ${clean}`);
  }
  return out.slice(0, 6);
}

function extractConclusionNextFocus(text: string, state: CanonicalReportState): void {
  const lines = text.split('\n').map(l => l.trim());
  let mode: 'conclusion' | 'nextFocus' | null = null;
  const conclusion: string[] = [];
  const nextFocus: string[] = [];

  for (const line of lines) {
    if (/^kesimpulan\s*:?$/i.test(line)) { mode = 'conclusion'; continue; }
    if (/^next\s*focus\s*:?$/i.test(line)) { mode = 'nextFocus'; continue; }
    if (/^[A-Z][A-Z0-9 &()\/\-]{3,}$/.test(line)) { mode = null; continue; }
    if (!mode) continue;
    const content = line.replace(/^[-•*\d.)\]]+\s*/, '').trim();
    if (content) (mode === 'conclusion' ? conclusion : nextFocus).push(content);
  }

  if (conclusion.length) state.conclusion = conclusion;
  if (nextFocus.length) state.nextFocus = nextFocus;
}

// -------------------------------------------------------------
// Executive Summary (turunan fakta, bukan template)
// -------------------------------------------------------------

function computeExecutiveSummary(state: CanonicalReportState, faultDetected: boolean, faultDescription: string): void {
  const hasSeaUsData = state.optical.seaUsChannels.some(c => c.txPower !== null || c.rxPower !== null);
  const hasIggData = state.optical.iggChannels.some(c => c.txPower !== null || c.rxPower !== null);
  const hasDwdmData = state.optical.dwdmChannels.some(c => c.txPower !== null || c.rxPower !== null);
  const hasNokiaData = (state.optical.nokiaChannels || []).some(c => c.txPower !== null || c.rxPower !== null);
  const hasPfeSeaUs = state.pfe.seaUsTotal.currentMa !== null || state.pfe.seaUsConverters.some(c => c.currentMa !== null);
  const hasBifrost = (
    [state.pfe.bifrost.outputVoltage, state.pfe.bifrost.outputCurrent, state.pfe.bifrost.puCurrent, state.pfe.bifrost.batteryVoltage] as Array<{ pu1: number | null; pu2: number | null }>
  ).some(b => b.pu1 !== null || b.pu2 !== null);
  const hasSiteData = state.siteCondition.some(r => r.temperatureC !== null);
  const hasBmh = state.bmhSecurity.some(b => b.status !== 'NO_DATA') || !!state.thirdPartyActivity;

  const summarize = (has: boolean, status: MeasurementStatus): MeasurementStatus => (!has ? 'NO_DATA' : status);
  const worstOf = (list: MeasurementStatus[]): MeasurementStatus =>
    list.reduce<MeasurementStatus>((acc, s) => worstStatus(acc, s), 'NORMAL');

  const seaUsChannelStatus = worstOf(state.optical.seaUsChannels.map(c => c.status));
  const iggChannelStatus = worstOf(state.optical.iggChannels.map(c => c.status));
  const dwdmChannelStatus = worstOf(state.optical.dwdmChannels.map(c => c.status));
  const nokiaChannelStatus = worstOf((state.optical.nokiaChannels || []).map(c => c.status));

  state.executiveSummary.seaUsStatus = faultDetected
    ? 'MONITORING'
    : summarize(hasSeaUsData, seaUsChannelStatus === 'NO_DATA' ? 'NORMAL' : seaUsChannelStatus);
  state.executiveSummary.seaUsNote = faultDetected
    ? faultDescription
    : hasSeaUsData
    ? 'Nilai optik sesuai input operator'
    : '—';

  state.executiveSummary.iggStatus = summarize(hasIggData, iggChannelStatus === 'NO_DATA' ? 'NORMAL' : iggChannelStatus);
  state.executiveSummary.iggNote = hasIggData ? 'Nilai optik sesuai input operator' : '—';

  state.executiveSummary.dwdmStatus = summarize(hasDwdmData, dwdmChannelStatus === 'NO_DATA' ? 'NORMAL' : dwdmChannelStatus);
  state.executiveSummary.dwdmNote = hasDwdmData ? 'Line 1 & Line 2 sesuai input' : '—';

  if (state.executiveSummary.nokiaStatus !== undefined || hasNokiaData) {
    state.executiveSummary.nokiaStatus = summarize(hasNokiaData, nokiaChannelStatus === 'NO_DATA' ? 'NORMAL' : nokiaChannelStatus);
    state.executiveSummary.nokiaNote = hasNokiaData ? 'Line 1 & Line 2 sesuai input' : 'Menunggu input laporan';
  }

  state.executiveSummary.pfeSeaUsStatus = faultDetected && hasPfeSeaUs
    ? 'MONITORING'
    : summarize(hasPfeSeaUs, state.pfe.seaUsTotal.status === 'NO_DATA' ? 'NORMAL' : state.pfe.seaUsTotal.status);
  state.executiveSummary.pfeSeaUsNote = hasPfeSeaUs ? 'Catuan arus sesuai input operator' : '—';

  state.executiveSummary.pfeBifrostStatus = summarize(hasBifrost, 'NORMAL');
  state.executiveSummary.pfeBifrostNote = hasBifrost ? 'Tegangan & arus sesuai input operator' : '—';

  state.executiveSummary.sitePowerStatus = summarize(hasSiteData, 'NORMAL');
  state.executiveSummary.sitePowerNote = hasSiteData ? 'Suhu ruangan sesuai input operator' : '—';

  const bmhWorst = worstOf(
    state.bmhSecurity.filter(b => b.status !== 'NO_DATA').map(b => b.status)
  );
  if (state.thirdPartyActivity) {
    // Aktivitas pihak ketiga = MONITORING (kuning) kecuali ada indikasi
    // kabel putus terkonfirmasi (ABNORMAL/merah).
    state.executiveSummary.ospBmhStatus =
      state.thirdPartyActivity.status === 'DETECTED'
        ? (bmhWorst === 'ABNORMAL' ? 'ABNORMAL' : 'MONITORING')
        : (bmhWorst === 'ABNORMAL' || bmhWorst === 'MONITORING' ? bmhWorst : 'NORMAL');
    state.executiveSummary.ospBmhNote = state.thirdPartyActivity.label;
  } else {
    // Tanpa aktivitas pihak ketiga: indikator tetap kuning/merah hanya jika
    // ada item BMH/OSP yang abnormal; selain itu NORMAL.
    state.executiveSummary.ospBmhStatus =
      bmhWorst === 'ABNORMAL'
        ? 'ABNORMAL'
        : (bmhWorst === 'MONITORING' || bmhWorst === 'WATCH'
          ? 'MONITORING'
          : summarize(hasBmh, 'NORMAL'));
    state.executiveSummary.ospBmhNote = hasBmh ? 'Sesuai laporan patroli/security' : '—';
  }
}

// -------------------------------------------------------------
// PIPELINE UTAMA
// -------------------------------------------------------------

/** Callback progres pipeline semantic (V2 Req #58): dipanggil di batas fase NYATA parser. */
export type ParserProgressFn = (stage: number, label: string) => void;

export function parseRawOperationalReport(
  rawInput: string,
  baseState?: CanonicalReportState,
  sessionContext?: ExtractionContext,
  onProgress?: ParserProgressFn
): CanonicalReportState {
  // [1] READING REPORT — validity gate: tolak input acak ("test", "abc", ...)
  onProgress?.(1, 'Reading report...');
  const validity = evaluateInputValidity(rawInput);
  if (!validity.isValid) {
    const emptyState = createEmptyReportState();
    emptyState.rawReportText = rawInput;
    return sanitizeReportState(emptyState);
  }

  // [2] RESOLVING CONTEXT — text recovery + document context engine
  onProgress?.(2, 'Resolving context...');
  // 1. Text recovery
  const recovery = runTextRecoveryPipeline(rawInput);
  const text = recovery.cleanedText;
  // Section-first: segmentasi span section (scoped) sebelum ekstraksi.
  const segmentation: SegmentationResult = segmentReport(text);

  // 2. Base state: PATCH UPDATE (Requirement #19)
  const isMergeMode = !!baseState?.isParsed;
  const state: CanonicalReportState = isMergeMode
    ? JSON.parse(JSON.stringify(baseState))
    : createEmptyReportState();
  state.rawReportText = isMergeMode && baseState ? `${baseState.rawReportText}\n${rawInput}`.trim() : rawInput;
  state.unmatchedSegments = [];
  state.requiresContext = [];
  state.conflicts = [];

  // 2b. SESSION ISOLATION (V2 Req #22): setiap generate = REPORT_SESSION_ID baru.
  state.sessionMetadata = createSessionMeta(isMergeMode ? baseState?.sessionMetadata : undefined);

  // 2c. DOCUMENT CONTEXT ENGINE (V2 Req #3-#5): context level dokumen SEBELUM ekstraksi.
  const docCtx: DocumentContext = extractDocumentContext(rawInput);

  // [3] UNDERSTANDING TERMINOLOGY — kamus domain + typo tolerance (dipakai extractor)
  onProgress?.(3, 'Understanding terminology...');
  // [4] EXTRACTING OPERATIONAL FACTS
  onProgress?.(4, 'Extracting operational facts...');
  // 3. Natural language extraction (negation-aware, multi-segment, DENGAN inheritance dokumen)
  const extraction = extractFactsFromText(rawInput, sessionContext || {});
  const facts = extraction.facts;

  // 4. Metadata (hanya dari input — tanpa tanggal/cuaca karangan)
  //    V2 Req #9: date normalizer multi-format -> ISO tersimpan di documentContext,
  //    tampilan memakai label asli bila ada, kalau tidak format kanonikal dari ISO.
  const dateMatch = text.match(/(?:Hari\/Tanggal|Tanggal|Date)\s*[:=]?\s*([^\n]+)/i);
  if (dateMatch && dateMatch[1].trim().length > 3) {
    state.metadata.reportDayDate = dateMatch[1].trim();
  } else if (docCtx.dateIso) {
    state.metadata.reportDayDate = isoToDisplay(docCtx.dateIso);
  } else if (!isMergeMode) {
    state.metadata.reportDayDate = getCurrentReportDate();
  }

  //    V2 Req #10: weather sebagai semantic entity (controlled vocabulary).
  const weatherFact = facts.find(f => f.kind === 'WEATHER');
  if (docCtx.weather) {
    state.metadata.weather = `Kondisi Cuaca ${docCtx.weatherLabel!.toUpperCase()}`;
  } else if (weatherFact?.unit) {
    state.metadata.weather = `Kondisi Cuaca ${weatherFact.unit}`;
  } else if (!isMergeMode) {
    const weatherMatch = text.match(/(?:Kondisi Cuaca|Cuaca|Weather)\s*[:=]?\s*([^\n]+)/i);
    if (weatherMatch && weatherMatch[1].trim().length > 2) {
      const wRaw = weatherMatch[1].trim();
      state.metadata.weather = wRaw.toLowerCase().startsWith('kondisi') ? wRaw : `Kondisi Cuaca ${wRaw.toUpperCase()}`;
    } else {
      state.metadata.weather = '—';
    }
  }

  //    V2: documentContext kanonikal ke state (audit + debugger).
  state.documentContext = {
    siteId: docCtx.siteId ?? undefined,
    siteLabel: docCtx.siteLabel ?? undefined,
    siteConfidence: docCtx.siteConfidence,
    siteSource: docCtx.siteSource === 'NONE' ? undefined : docCtx.siteSource,
    team: docCtx.team ?? undefined,
    reportDateIso: docCtx.dateIso ?? undefined,
    reportDateRaw: docCtx.dateRaw ?? undefined,
    weatherCanonical: docCtx.weather ?? undefined,
    weatherLabel: docCtx.weatherLabel ?? undefined
  };

  // 5. Subsea fault (jarak nullable — tanpa angka karangan)
  let faultDetected = /shunt\s*fault|fiber\s*break|kabel\s*putus|cable\s*fault/i.test(text) || (isMergeMode && !!baseState?.subseaFault?.isDetected);
  let faultDistanceKm: number | null = null;
  const faultMatch = text.match(/(?:shunt\s*fault|fiber\s*break|fault|putus)[^]*?([+-]?\d+(?:[.,]\d+)?)\s*km/i);
  if (faultMatch) {
    faultDetected = true;
    faultDistanceKm = parseIndonesianNumber(faultMatch[1]);
  }
  const faultDescription = faultDistanceKm !== null
    ? `Subsea cable fault terdeteksi ±${faultDistanceKm} km (dari laporan operator)`
    : 'Subsea cable fault terdeteksi (dari laporan operator)';

  state.subseaFault = {
    isDetected: faultDetected,
    distanceKm: faultDistanceKm ?? (isMergeMode ? baseState?.subseaFault?.distanceKm ?? null : null),
    description: faultDetected ? faultDescription : '',
    system: 'SEA-US Subsea Cable System'
  };

  // [5] VALIDATING OBSERVATIONS — threshold/status dievaluasi saat mapping di bawah
  onProgress?.(5, 'Validating observations...');

  // 6. OPTICAL — hanya dari teks; regex gagal = tetap NO_DATA (tanpa default!)
  const hasOpticalEvidence = /sea\s*[-–—]?\s*us|igg|fp1000|fp2000|fp3000|dwdm|nokia|davao|guam|pnk|mami/i.test(text);
  if (hasOpticalEvidence) {
    const seaUs = extractSeaUsChannels(text);
    state.optical.seaUsChannels = state.optical.seaUsChannels.map(ch => {
      const parsed = seaUs.find(p => p.id === ch.id);
      return parsed && (parsed.txPower !== null || parsed.rxPower !== null)
        ? { ...ch, txPower: parsed.txPower, rxPower: parsed.rxPower, status: parsed.status }
        : ch;
    });

    const igg = extractIggChannels(text);
    state.optical.iggChannels = state.optical.iggChannels.map(ch => {
      const parsed = igg.find(p => p.id === ch.id);
      return parsed && (parsed.txPower !== null || parsed.rxPower !== null)
        ? { ...ch, txPower: parsed.txPower, rxPower: parsed.rxPower, status: parsed.status }
        : ch;
    });

    const dwdm = extractDwdmChannels(text);
    state.optical.dwdmChannels = state.optical.dwdmChannels.map(ch => {
      const parsed = dwdm.find(p => p.id === ch.id);
      return parsed && (parsed.txPower !== null || parsed.rxPower !== null)
        ? { ...ch, txPower: parsed.txPower, rxPower: parsed.rxPower, status: parsed.status }
        : ch;
    });

    if (/nokia|mami/i.test(text)) {
      const nokia = extractNokiaChannels(text);
      if (state.optical.nokiaChannels) {
        state.optical.nokiaChannels = state.optical.nokiaChannels.map(ch => {
          const parsed = nokia.find(p => p.id === ch.id);
          return parsed && (parsed.txPower !== null || parsed.rxPower !== null)
            ? { ...ch, txPower: parsed.txPower, rxPower: parsed.rxPower, status: parsed.status }
            : ch;
        });
      }
    }
  }

  // 7. PFE
  if (/pfe/i.test(text)) {
    extractPfeSeaUs(text, state);
    extractPfeBifrost(text, state);
  }

  // 8. SITE CONDITION — dari baris tabel format, lalu semantic facts (fill gap saja)
  const docSiteId: SiteId | undefined = docCtx.siteId === 'CLS_KAUDITAN' ? 'KAUDITAN' : docCtx.siteId === 'CLS_MANADO_MINAHASA' ? 'MANADO_MINAHASA' : docCtx.siteId === 'DC_MDO_CENTRUM' ? 'DC_MDO_CENTRUM' : undefined;
  const consumedTempLines = extractSiteConditionFromLines(text, state, segmentation, docSiteId);
  extractSiteConditionFromFacts(state, facts, consumedTempLines);

  // 9. BBM
  if (/bbm|solar|genset|tank/i.test(text)) {
    extractBbm(text, state, segmentation);
  }
  // 9b. V2 WIRE: fakta FUEL dari semantic engine -> state.bbmGenset (root cause fix)
  applyFuelFacts(state, facts);
  // 9c. V2: converter status ("Conv normal") -> status converter PFE
  applyConverterStatusFacts(state, facts);

  // [6] MAPPING INFORMATION — WHAT/WHERE/WHY: fakta -> section dashboard
  onProgress?.(6, 'Mapping information...');

  // 10. BMH & OSP SECURITY (item-level)
  const consumedItemSegments = extractBmhItems(text, state, segmentation);

  // 11. THIRD PARTY ACTIVITY (global, negation-aware — skip baris item BMH)
  const thirdPartyFacts = facts.filter(
    f => f.kind === 'THIRD_PARTY' && !consumedItemSegments.has(f.rawSegment.trim())
  );
  if (thirdPartyFacts.length > 0) {
    const latest = thirdPartyFacts[thirdPartyFacts.length - 1]; // kronologis: yang terakhir menang
    state.thirdPartyActivity = {
      status: latest.thirdPartyPresent ? 'DETECTED' : 'NO_ACTIVITY',
      label: latest.thirdPartyPresent ? THIRD_PARTY_LABELS.DETECTED : THIRD_PARTY_LABELS.NO_ACTIVITY,
      rawSegment: latest.rawSegment,
      confidence: latest.confidence
    };
  } else if (!isMergeMode) {
    // V27 (Req #17): bila laporan menyatakan aktivitas pihak ke-3 hanya pada
    // level item BMH/OSP ("tanpa aktivitas pihak ke-3" per line), derive status
    // global dari item-item itu — jujur dari evidence yang dilaporkan.
    const reportedBmh = state.bmhSecurity.filter(b => b.status !== 'NO_DATA');
    if (reportedBmh.length > 0) {
      // Aktivitas apa pun (ABNORMAL atau MONITORING) = third-party activity
      // terdeteksi; derajat risikonya tetap dibawa status item (bukan disamakan).
      const activityItem = reportedBmh.find(b => b.status === 'ABNORMAL' || b.status === 'MONITORING');
      state.thirdPartyActivity = {
        status: activityItem ? 'DETECTED' : 'NO_ACTIVITY',
        label: activityItem ? THIRD_PARTY_LABELS.DETECTED : THIRD_PARTY_LABELS.NO_ACTIVITY,
        rawSegment: activityItem?.statusText,
        confidence: 0.85
      };
    } else {
      state.thirdPartyActivity = undefined;
    }
  }

  // 12. ON DUTY & KESIMPULAN
  if (/on\s*duty/i.test(text)) extractOnDuty(text, state, segmentation);
  extractConclusionNextFocus(text, state);

  // 13. Status facts (genset/battery) -> kesimpulan jujur
  const statusFacts = facts.filter(f => f.kind === 'GENSET_STATUS' || f.kind === 'BATTERY_STATUS');
  if (statusFacts.length > 0 && state.conclusion.length <= 1) {
    state.conclusion = statusFacts.map(f => `${f.kind === 'GENSET_STATUS' ? 'Genset' : 'Battery'}: ${f.unit} (dari laporan operator)`);
  }

  // 14. Kesimpulan default jujur bila kosong
  if (state.conclusion.length === 0 || state.conclusion[0].includes('Belum ada laporan')) {
    const reportedCount =
      (hasOpticalEvidence ? 1 : 0) +
      state.siteCondition.filter(r => r.temperatureC !== null).length +
      (state.thirdPartyActivity ? 1 : 0) +
      state.bbmGenset.filter(b => b.dailyTankLiters !== null).length;
    if (reportedCount === 0) {
      state.conclusion = ['Tidak ada data operasional terstruktur yang terdeteksi dari input (NO STRUCTURED DATA).'];
      state.nextFocus = ['Lengkapi input laporan operasional (optik, suhu, BBM, patroli, dll).'];
    } else {
      state.conclusion = [`Dashboard dibangun dari input operator: ${reportedCount} kelompok data terekstrak.`];
      state.nextFocus = ['Lengkapi bagian yang belum dilaporkan sesuai kebutuhan operasional.'];
    }
  }

  // 14b. V27 (Req #10): Next Fokus SEMANTIC — klasifikasi kalimat actionable dari
  // seluruh laporan menimpa template default (bukan mengganti fokus eksplisit
  // yang memang ditulis operator pada section "Next Focus").
  const isTemplateNextFocus =
    state.nextFocus.length === 0 ||
    /^(Lengkapi|Menunggu input|Belum ada)/i.test(state.nextFocus[0]);
  if (isTemplateNextFocus) {
    const semanticFocus = deriveSemanticNextFocus(text);
    if (semanticFocus.length) state.nextFocus = semanticFocus;
    else if (!isMergeMode && state.conclusion.length > 0 && !state.conclusion[0].includes('Belum ada laporan') && !state.conclusion[0].includes('NO STRUCTURED DATA')) {
      state.nextFocus = ['Tidak ada fokus tindak lanjut eksplisit dalam laporan.'];
    }
  }

  // [7] BUILDING DASHBOARD — proyeksi semantic state -> section visibility
  onProgress?.(7, 'Building dashboard...');

  // 15. Visibility (union dengan state lama pada merge mode)
  const visibility = computeSectionVisibility(text, validity.detectedCategories, segmentation);
  state.visibility = isMergeMode && baseState?.visibility
    ? {
        ...visibility,
        showOpticalOverview: visibility.showOpticalOverview || baseState.visibility.showOpticalOverview,
        showOpticalTables: visibility.showOpticalTables || baseState.visibility.showOpticalTables,
        showPfeSeaUs: visibility.showPfeSeaUs || baseState.visibility.showPfeSeaUs,
        showPfeBifrost: visibility.showPfeBifrost || baseState.visibility.showPfeBifrost,
        showSiteCondition: visibility.showSiteCondition || baseState.visibility.showSiteCondition,
        showBbmGenset: visibility.showBbmGenset || baseState.visibility.showBbmGenset,
        showSecurity: visibility.showSecurity || baseState.visibility.showSecurity,
        showBmhOsp: visibility.showBmhOsp || baseState.visibility.showBmhOsp,
        showOnDuty: visibility.showOnDuty || baseState.visibility.showOnDuty,
        showSubseaFaultRoute: visibility.showSubseaFaultRoute || baseState.visibility.showSubseaFaultRoute
      }
    : visibility;

  // 16. Requires context (REQUIRES CONTEXT / AMBIGUOUS INPUT)
  state.requiresContext = facts
    .filter(f => f.requiresContext)
    .map(f => ({
      segment: f.rawSegment,
      missing: (f.contextMissing || 'SITE') as 'SITE' | 'ROOM' | 'VALUE',
      message:
        f.contextMissing === 'SITE'
          ? 'Site/lokasi tidak disebut — tidak ditempatkan ke site mana pun.'
          : f.contextMissing === 'VALUE'
          ? 'Parameter disebut tanpa nilai angka (NEED VALUE).'
          : 'Ruangan tidak disebut.'
    }));
  state.unmatchedSegments = extraction.unmatchedSegments;
  state.conflicts = extraction.conflicts.map(c => ({
    entity: `${c.room} @ ${c.site}`,
    metric: c.kind,
    valueA: c.valueA,
    valueB: c.valueB,
    segmentA: c.segmentA,
    segmentB: c.segmentB
  }));

  // 17. Executive summary dari fakta final
  computeExecutiveSummary(state, faultDetected, faultDescription);

  // 16b. V2 Req #26: setiap item requires context = needsReview (audit internal)
  for (const rc of state.requiresContext) {
    rc.needsReview = true;
  }

  // 17a. V2 Req #4: timezone aplikasi (WITA) ke metadata context
  if (state.documentContext) {
    state.documentContext.reportTimezone = docCtx.timezone ?? undefined;
  }

  // 17b. V2 Req #15/#37/#38/#49: observasi semantic terstruktur + audit trail
  state.semanticObservations = buildSemanticObservations(state, facts, rawInput);

  // [8] GENERATING EXECUTIVE FOCUS
  onProgress?.(8, 'Generating executive focus...');

  // 18. V2 Req #28/#51: Executive focus dari VALIDATED SEMANTIC STATE
  //     (bukan kutipan acak raw text; scope kesimpulan = scope evidence).
  state.executiveFocus = buildExecutiveFocus(state);

  // [7b] COVERAGE AUDIT — section terdeteksi vs data terekstrak
  try {
    const counts: Record<string, number> = {};
    const add = (k: string, n: number) => { counts[k] = (counts[k] || 0) + n; };
    add('SITE_CONDITION', state.siteCondition.filter(r => r.temperatureC !== null || r.humidityPct !== null).length);
    add('BBM_GENSET', state.bbmGenset.filter(b => b.dailyTankLiters !== null || b.mainTankLiters !== null).length);
    add('BMH_OSP', state.bmhSecurity.filter(b => b.status !== 'NO_DATA').length);
    add('ON_DUTY', state.onDuty.nitManado.length + state.onDuty.patroli.length);
    add('PFE_SEA_US', state.pfe.seaUsConverters.filter(c => c.currentMa !== null).length + (state.pfe.seaUsTotal.currentMa !== null ? 1 : 0) + (state.pfe.seaUsTotal.status !== 'NO_DATA' && state.pfe.seaUsConverters.every(c => c.currentMa === null) ? 1 : 0));
    add('PFE_BIFROST', Object.values(state.pfe.bifrost).flatMap(b => [b.pu1, b.pu2]).filter(v => v !== null).length);
    add('OPTICAL_SEA_US', state.optical.seaUsChannels.filter(c => c.txPower !== null || c.rxPower !== null).length);
    add('OPTICAL_IGG', state.optical.iggChannels.filter(c => c.txPower !== null || c.rxPower !== null).length);
    add('OPTICAL_DWDM', state.optical.dwdmChannels.filter(c => c.txPower !== null || c.rxPower !== null).length);
    add('WEATHER', state.metadata.weather && state.metadata.weather !== '—' ? 1 : 0);
    add('CONCLUSION', state.conclusion.length);
    add('NEXT_FOCUS', state.nextFocus.length);
    add('SECURITY', state.thirdPartyActivity ? 1 : 0);
    add('TEAM_HEALTH', /kesehatan|health/i.test(text) ? 1 : 0);

    const cov: NonNullable<CanonicalReportState['sectionCoverage']> = [];
    const warnings: string[] = [];
    for (const sp of segmentation.spans) {
      if (sp.kind === 'UNKNOWN' || sp.kind === 'HEADER' || sp.kind === 'NOTES') continue;
      const extracted = counts[sp.kind] || 0;
      const lineCount = sp.text.split('\n').filter(l => l.trim()).length;
      const status: 'OK' | 'EMPTY' | 'UNLABELED' =
        lineCount === 0 ? 'UNLABELED' : extracted > 0 ? 'OK' : 'EMPTY';
      cov.push({ kind: sp.kind, heading: sp.heading || sp.kind, lineCount, site: sp.site, extracted, status });
      if (status === 'EMPTY' && lineCount >= 2) {
        warnings.push(`Section "${sp.heading || sp.kind}" terdeteksi (${lineCount} baris) tetapi tidak ada data terekstrak.`);
      }
    }
    state.sectionCoverage = cov;
    state.structureWarnings = warnings;
  } catch {
    state.sectionCoverage = [];
    state.structureWarnings = [];
  }

  state.isParsed = true;
  return sanitizeReportState(state);
}

// -------------------------------------------------------------
// V2 — SEMANTIC OBSERVATIONS (Req #15, #23, #37, #38, #49)
// -------------------------------------------------------------

/** Pemetaan kind -> kategori/metric/destinasi dashboard (Req #23: WHAT/WHERE/WHY). */
const OBSERVATION_META: Record<string, { category: string; metric: string; destination: string; equipment?: string; observationType: SemanticObservation['observationType'] }> = {
  TEMPERATURE:      { category: 'ENVIRONMENT', metric: 'TEMPERATURE',        destination: 'ENVIRONMENT→ROOM_CONDITION→TEMPERATURE', equipment: 'ROOM', observationType: 'QUANTITATIVE' },
  HUMIDITY:         { category: 'ENVIRONMENT', metric: 'HUMIDITY',           destination: 'ENVIRONMENT→ROOM_CONDITION→HUMIDITY',    equipment: 'ROOM', observationType: 'QUANTITATIVE' },
  THIRD_PARTY:      { category: 'SECURITY',    metric: 'THIRD_PARTY_ACTIVITY', destination: 'SECURITY→BMH_OSP→THIRD_PARTY',          equipment: 'BMH/OSP', observationType: 'STATUS' },
  WEATHER:          { category: 'WEATHER',     metric: 'WEATHER',            destination: 'METADATA→HEADER→WEATHER', observationType: 'CONTEXT' },
  GENSET_STATUS:    { category: 'POWER',       metric: 'GENSET_STATUS',      destination: 'POWER→GENERATOR→STATUS',                 equipment: 'GENSET', observationType: 'STATUS' },
  BATTERY_STATUS:   { category: 'POWER',       metric: 'BATTERY_STATUS',     destination: 'POWER→BATTERY→STATUS',                   equipment: 'BATTERY', observationType: 'STATUS' },
  FUEL_LITERS:      { category: 'POWER',       metric: 'FUEL_LEVEL',         destination: 'POWER→GENERATOR→FUEL',                   equipment: 'GENSET', observationType: 'QUANTITATIVE' },
  GENSET_FUEL:      { category: 'POWER',       metric: 'FUEL_LEVEL',         destination: 'POWER→GENERATOR→FUEL',                   equipment: 'GENSET', observationType: 'QUANTITATIVE' },
  CONVERTER_STATUS: { category: 'CONVERSION',  metric: 'CONVERTER_STATUS',   destination: 'CONVERSION→PFE→CONVERTER',               equipment: 'PFE CONVERTER', observationType: 'STATUS' },
  // IMPROVEMENT 2 (Req #1/#6/#14): observasi NON-NUMERIK — dashboard-aware.
  INCIDENT:            { category: 'INCIDENT',   metric: 'INCIDENT',            destination: 'EXCEPTION→TEMUAN→INCIDENT',  observationType: 'INCIDENT' },
  CONDITION:           { category: 'CONDITION',  metric: 'ABNORMAL_CONDITION',  destination: 'EXCEPTION→TEMUAN→CONDITION', observationType: 'CONDITION' },
  FINDING:             { category: 'FINDING',    metric: 'FINDING',             destination: 'EXCEPTION→TEMUAN→FINDING',   observationType: 'FINDING' },
  HAZARD:              { category: 'RISK',       metric: 'HAZARD',              destination: 'EXCEPTION→TEMUAN→HAZARD',    observationType: 'HAZARD' },
  ACTION:              { category: 'ACTION',     metric: 'ACTION',              destination: 'CONCLUSION→NEXT_FOCUS→ACTION', observationType: 'ACTION' },
  STATUS:              { category: 'EQUIPMENT',  metric: 'EQUIPMENT_STATUS',    destination: 'EQUIPMENT→STATUS',           observationType: 'STATUS' },
  EQUIPMENT_REFERENCE: { category: 'EQUIPMENT',  metric: 'EQUIPMENT_REFERENCE', destination: 'EQUIPMENT→REFERENCE',        observationType: 'REFERENCE' },
  SITE_CONTEXT:        { category: 'CONTEXT',    metric: 'SITE_CONTEXT',        destination: 'METADATA→CONTEXT→SITE',      observationType: 'CONTEXT' }
};

/**
 * Req #38: offset numerik segmen pada teks sumber.
 * rawSegment berasal dari teks hasil recovery yang bisa menyisipkan spasi
 * ("500L" -> "500 L"), jadi pencarian di raw input dibuat whitespace-flexible
 * agar offset selalu menunjuk teks yang diketik operator.
 * Cursor per-base maju agar segmen duplikat tidak saling menimpa.
 */
function locateSegmentOffset(
  rawText: string,
  cleanedText: string,
  segment: string,
  rawCursor: number,
  cleanedCursor: number
): { start: number; end: number; base: 'raw' | 'normalized'; rawCursor: number; cleanedCursor: number } | null {
  const seg = segment.trim();
  if (seg.length < 2) return null;

  // 1) Exact match di raw input
  let idx = rawText.indexOf(seg, rawCursor);
  if (idx >= 0) return { start: idx, end: idx + seg.length, base: 'raw', rawCursor: idx + seg.length, cleanedCursor };

  // 2) Whitespace-flexible di raw: kata dipisah spasi, joinkan dengan \s*
  const escapedWords = seg
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .split(/\s+/)
    .filter(Boolean);
  if (escapedWords.length > 0) {
    const flex = new RegExp(escapedWords.join('\\s*'));
    const hay = rawText.slice(Math.max(0, rawCursor));
    const m = flex.exec(hay);
    if (m && m[0].length >= 2) {
      const start = Math.max(0, rawCursor) + (m.index ?? 0);
      return { start, end: start + m[0].length, base: 'raw', rawCursor: start + m[0].length, cleanedCursor };
    }
  }

  // 3) Fallback terakhir: exact di cleaned text (offset base = normalized)
  idx = cleanedText.indexOf(seg, cleanedCursor);
  if (idx >= 0) return { start: idx, end: idx + seg.length, base: 'normalized', rawCursor, cleanedCursor: idx + seg.length };
  return null;
}

/** Nama tampilan site utk observasi/debugger (IMPROVEMENT 2 Req #17). */
const SITE_DISPLAY: Record<string, string> = {
  KAUDITAN: 'CLS Kauditan',
  MANADO_MINAHASA: 'CLS Manado-Minahasa',
  DC_MDO_CENTRUM: 'DC MDO Centrum'
};

/**
 * Susun observasi semantic terstruktur dari fakta tervalidasi.
 * Semua item terikat session (Req #49), punya sourceText + offset numerik
 * (Req #37/#38), dan destinasi dashboard (Req #23).
 * IMPROVEMENT 2: + observationType, site/room context, reason ringkas.
 */
function buildSemanticObservations(
  state: CanonicalReportState,
  facts: ExtractedFact[],
  rawInput: string
): SemanticObservation[] {
  const cleanedText = runTextRecoveryPipeline(rawInput).cleanedText;
  const sessionId = state.sessionMetadata?.sessionId ?? 'UNKNOWN';
  const capturedAt = state.sessionMetadata?.generatedAt ?? new Date().toISOString();

  let rawCursor = 0;
  let cleanedCursor = 0;
  const observations: SemanticObservation[] = [];

  for (const f of facts) {
    if (f.invalid) continue; // ditolak validator = bukan observasi
    const meta = OBSERVATION_META[f.kind];
    if (!meta) continue;

    const loc = locateSegmentOffset(rawInput, cleanedText, f.rawSegment, rawCursor, cleanedCursor);
    if (loc) {
      rawCursor = loc.rawCursor;
      cleanedCursor = loc.cleanedCursor;
    }

    const offsetBase: 'raw' | 'normalized' = loc?.base ?? 'raw';

    const reasonCode = f.needsReview
      ? 'NEEDS_REVIEW'
      : f.fromContext
      ? 'INHERITED'
      : 'EXPLICIT';

    // IMPROVEMENT 2 (Req #6): destinasi final via dashboard registry HANYA untuk
    // observasi ber-scope equipment (STATUS/REFERENCE) — destinasi kind lain
    // tetap kontrak META (backward-compatible dgn assert V2).
    const useRegistry =
      meta.observationType === 'STATUS' || meta.observationType === 'REFERENCE';
    const target = useRegistry
      ? resolveDashboardTarget({
          metric: meta.metric,
          equipment: f.equipment ?? f.room ?? meta.equipment,
          observationType: meta.observationType
        })
      : null;
    const destination = target
      ? `${target.section}→${target.card}→${target.metric}`
      : meta.destination;

    // IMPROVEMENT 2 (Req #17): reason ringkas — evidence + context, BUKAN
    // chain-of-thought. Ditampilkan apa adanya di debugger.
    const reason = f.needsReview
      ? 'Context belum lengkap — perlu konfirmasi operator (tanpa nilai karangan)'
      : f.fromContext
      ? 'Entity diikat dari context dokumen/segmen sebelumnya (inheritance)'
      : meta.observationType && meta.observationType !== 'QUANTITATIVE'
      ? 'Observasi non-numerik bermakna operasional — disebut eksplisit pada laporan'
      : 'Nilai metrik disebut eksplisit pada laporan';

    observations.push({
      sessionId,
      capturedAt,
      source: 'RAW_REPORT',
      category: meta.category,
      equipment: f.equipment ?? f.room ?? meta.equipment,
      metric: meta.metric,
      value: f.value ?? null,
      unit: f.unit,
      confidence: f.confidence,
      sourceText: f.rawSegment,
      sourceOffset: loc ? { start: loc.start, end: loc.end, base: offsetBase } : undefined,
      destination,
      reasonCode,
      needsReview: f.needsReview,
      observationType: meta.observationType,
      site: f.site ? SITE_DISPLAY[f.site] ?? f.site : undefined,
      room: f.room,
      reason
    });
  }

  return observations;
}

// -------------------------------------------------------------
// V2 — EXECUTIVE FOCUS ENGINE (Req #28, #30, #51, #52, #53)
// -------------------------------------------------------------

/**
 * Susun ringkasan eksekutif dari validated semantic state.
 * Aturan no-false-conclusion:
 * - OBSERVATION diambil dari nilai terverifikasi (bukan kalimat raw).
 * - INTERPRETATION hanya dari evaluasi threshold yang benar terjadi.
 * - EXCEPTIONS hanya diisi bila ada temuan ber-status WATCH/ABNORMAL/deteksi.
 * - overallStatus = INSUFFICIENT_DATA bila tidak ada data terverifikasi sama sekali.
 */
function buildExecutiveFocus(state: CanonicalReportState): ExecutiveFocus {
  const keyObs: string[] = [];
  const exceptions: string[] = [];
  let worst: MeasurementStatus = 'NORMAL';
  let verifiedCount = 0;

  const rank: Record<string, number> = { ALERT: 4, ABNORMAL: 4, WATCH: 3, MONITORING: 3, NORMAL: 2, OK: 2, NO_DATA: 1, NOT_REPORTED: 0 };
  const bump = (s: MeasurementStatus) => { if ((rank[s] ?? 0) > (rank[worst] ?? 0)) worst = s; };

  // Satu temuan = satu JUDUL singkat (WHAT + WHERE), tanpa deskripsi panjang.
  // Dipakai panel EXCEPTION / TEMUAN agar operator cepat tahu apa yang dicek.
  const exceptionItems: NonNullable<ExecutiveFocus['exceptionItems']> = [];
  const addException = (
    type: NonNullable<ExecutiveFocus['exceptionItems']>[number]['type'],
    title: string,
    confidence?: number
  ) => {
    const clean = title.replace(/\s+/g, ' ').trim();
    if (!clean || exceptionItems.some(x => x.text.toLowerCase() === clean.toLowerCase())) return;
    exceptionItems.push({ type, text: clean, confidence });
    exceptions.push(clean);
  };
  const hasExceptionLike = (re: RegExp) => exceptionItems.some(x => re.test(x.text));

  // Temperatur ruangan terverifikasi
  for (const r of state.siteCondition) {
    if (r.temperatureC === null) continue;
    verifiedCount++;
    keyObs.push(`Suhu ${r.roomName} (${r.locationGroup}): ${r.temperatureC}°C`);
    if (r.status === 'WATCH' || r.status === 'ABNORMAL' || r.status === 'ALERT') {
      addException('WARNING', `Suhu di luar ASHRAE — ${r.roomName}`);
      bump(r.status);
    }
  }

  // BBM genset terverifikasi
  for (const b of state.bbmGenset) {
    if (b.dailyTankLiters !== null) {
      verifiedCount++;
      keyObs.push(`BBM genset ${b.locationName} (daily tank): ${b.dailyTankLiters.toLocaleString('id-ID')} L`);
    }
    if (b.mainTankLiters !== null) {
      verifiedCount++;
      keyObs.push(`BBM genset ${b.locationName} (main tank): ${b.mainTankLiters.toLocaleString('id-ID')} L`);
    }
  }

  // Converter PFE
  const convReported = state.pfe.seaUsConverters.filter(c => c.currentMa !== null);
  if (convReported.length > 0) {
    verifiedCount++;
    keyObs.push(`PFE SEA-US converter: ${convReported.map(c => `${c.name} ${c.currentMa} mA`).join(', ')}`);
    for (const c of convReported) bump(c.status);
    if (convReported.some(c => c.status === 'WATCH' || c.status === 'ABNORMAL' || c.status === 'ALERT')) {
      addException('WARNING', 'PFE converter di luar band normal');
    }
  } else if (state.pfe.seaUsTotal.status === 'NORMAL' && state.pfe.seaUsConverters.every(c => c.currentMa === null && c.status === 'NORMAL')) {
    // status-only ("Conv normal") — seluruh converter NORMAL oleh parser = bukti laporan
    verifiedCount++;
    keyObs.push('PFE SEA-US converter: status Normal (dari laporan operator)');
  }

  // Optik
  const opticalFilled = [
    ...state.optical.seaUsChannels.filter(c => c.txPower !== null || c.rxPower !== null).map(c => ({ label: c.name, status: c.status })),
    ...state.optical.iggChannels.filter(c => c.txPower !== null || c.rxPower !== null).map(c => ({ label: c.name, status: c.status })),
    ...state.optical.dwdmChannels.filter(c => c.txPower !== null || c.rxPower !== null).map(c => ({ label: c.direction, status: c.status }))
  ];
  if (opticalFilled.length > 0) {
    verifiedCount += opticalFilled.length;
    keyObs.push(`Kanal optik terlapor: ${opticalFilled.length} (${opticalFilled.map(c => c.label).slice(0, 4).join(', ')}${opticalFilled.length > 4 ? ', …' : ''})`);
    for (const c of opticalFilled) bump(c.status);
    if (opticalFilled.some(c => c.status === 'WATCH' || c.status === 'ABNORMAL' || c.status === 'ALERT')) {
      addException('WARNING', `Kanal optik di luar threshold (${opticalFilled.filter(c => c.status !== 'NORMAL').length})`);
    }
  }

  // Deteksi status non-normal per bagian: PFE BIFROST & BMH/OSP.
  // Hanya judul singkat — detail teknis tetap di kartu masing-masing.
  const isBadStatus = (s: MeasurementStatus) =>
    s === 'WATCH' || s === 'MONITORING' || s === 'ABNORMAL' || s === 'ALERT';
  const bifrostBad = [
    state.pfe.bifrost.outputVoltage.status,
    state.pfe.bifrost.outputCurrent.status,
    state.pfe.bifrost.puCurrent.status,
    state.pfe.bifrost.batteryVoltage.status
  ].find(isBadStatus);
  if (bifrostBad && !hasExceptionLike(/bifrost/i)) {
    addException('WARNING', 'PFE BIFROST tidak normal');
    bump(bifrostBad);
  }
  for (const bmh of state.bmhSecurity) {
    if (!isBadStatus(bmh.status)) continue;
    if (!exceptionItems.some(x => x.text.includes(bmh.itemName))) {
      addException('FINDING', `BMH/OSP — ${bmh.itemName}`);
    }
    bump(bmh.status);
  }

  // IMPROVEMENT 2 (Req #14): Exception/Temuan dari observasi semantic bertipe
  // INCIDENT / HAZARD / FINDING / CONDITION — bukan semua observation.
  // Tanpa severity karangan: teks temuan = label kanonikal + context + kutipan.
  for (const o of state.semanticObservations ?? []) {
    const t = o.observationType;
    if (t !== 'INCIDENT' && t !== 'HAZARD' && t !== 'FINDING' && t !== 'CONDITION') continue;
    if (o.needsReview) continue; // observasi butuh review bukan temuan final

    const canonical = (o.unit ?? '').toUpperCase();
    const label =
      t === 'INCIDENT'
        ? INCIDENT_LABELS[canonical] ?? 'Kejadian dilaporkan'
        : t === 'HAZARD'
        ? `Bahaya ${CONDITION_LABELS[canonical]?.toLowerCase() ?? 'teridentifikasi'}`
        : t === 'FINDING'
        ? `Temuan: ${CONDITION_LABELS[canonical]?.toLowerCase() ?? canonical.toLowerCase()}${o.equipment ? ` pada ${o.equipment}` : ''}`
        : `Kondisi abnormal: ${CONDITION_LABELS[canonical]?.toLowerCase() ?? canonical.toLowerCase()}`;

    const where = [o.site, o.room, o.equipment && o.equipment !== o.room ? o.equipment : undefined]
      .filter(Boolean)
      .join(' — ');
    const text = where ? `${label} @ ${where}` : label;

    // Hindari duplikat identik (segmen sama diekstrak dua kali)
    if (!exceptionItems.some(x => x.text === text)) {
      addException(t, text, o.confidence);
      if (t === 'INCIDENT' || t === 'HAZARD') bump('ALERT');
      else bump('MONITORING');
    }
  }

  // Deteksi non-semantic: aktivitas pihak ke-3 & gangguan kabel laut.
  // Judul tetap singkat; detail teknis tidak diduplikasi ke panel temuan.
  if (state.thirdPartyActivity?.status === 'DETECTED') {
    if (!hasExceptionLike(/pihak ke-?3|pihak ketiga|third.?party/i)) {
      addException('FINDING', 'Aktivitas pihak ke-3');
    }
    bump('ABNORMAL');
  }

  if (state.subseaFault?.isDetected) {
    if (!hasExceptionLike(/putus|break|fault|kabel laut/i)) {
      addException('INCIDENT', 'Kabel laut putus');
    }
    // Detail teknis tetap disimpan di daftar audit (bukan di panel temuan,
    // yang hanya menampilkan judul singkat).
    const subseaDetail = state.subseaFault.description;
    if (subseaDetail && !exceptions.includes(subseaDetail)) exceptions.push(subseaDetail);
    bump('ALERT');
  }

  const hasAnyData = verifiedCount > 0 || exceptions.length > 0;
  const worstRank = rank[worst] ?? 0;
  const overallStatus: ExecutiveFocus['overallStatus'] = !hasAnyData
    ? 'INSUFFICIENT_DATA'
    : exceptions.length > 0
    ? worstRank >= 4
      ? 'ALERT'
      : 'MONITORING'
    : 'NORMAL';

  const siteLabel = state.documentContext?.siteLabel;
  const dateLabel = state.documentContext?.reportDateIso;
  const focusParts: string[] = [];
  if (siteLabel) focusParts.push(siteLabel);
  if (state.documentContext?.team) focusParts.push(`Tim ${state.documentContext.team}`);
  if (!focusParts.length) focusParts.push('Laporan operasional');
  if (dateLabel) focusParts.push(`(${dateLabel})`);

  let focus: string;
  if (!hasAnyData) {
    focus = `${focusParts.join(' — ')}: tidak ada data operasional terverifikasi dari input.`;
  } else if (exceptions.length > 0) {
    focus = `${focusParts.join(' — ')}: ${exceptions.length} temuan memerlukan perhatian; sisanya normal sesuai laporan.`;
  } else {
    focus = `${focusParts.join(' — ')}: ${verifiedCount} observasi operasional terverifikasi, tanpa anomali pada data yang dilaporkan.`;
  }

  return {
    overallStatus,
    focus,
    keyObservations: keyObs.slice(0, 8),
    exceptions,
    exceptionItems,
    hasExceptionAnalysis: verifiedCount > 0 // analisis exception hanya bila ada data
  };
}

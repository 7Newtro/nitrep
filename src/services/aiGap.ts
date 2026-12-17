/**
 * Smart AI gate — menentukan apakah Gemini benar-benar perlu dipanggil.
 *
 * Prinsip:
 * - Parser deterministik adalah sumber utama. Gemini hanya dipanggil bila ada
 *   celah nyata (segmen operasional ambigu) ATAU parser hampir tidak memahami
 *   laporan. Baris terstruktur/heading/roster yang sudah ditangani parser BUKAN
 *   celah, sehingga tidak memicu panggilan API (hemat kuota).
 * - Maksimal satu panggilan AI per Generate Dashboard:
 *   'extract' untuk celah kecil, 'analyze' untuk laporan yang belum dikenali.
 */

import type { CanonicalReportState } from '../schema/types';

export type AiAssistAction = 'none' | 'extract' | 'analyze';

export interface AiAssistDecision {
  action: AiAssistAction;
  /** Segmen ambigu bermakna yang dikirim ke endpoint extract (maks. terbatas). */
  gapSegments: string[];
  /** Teks ringkas yang dikirim ke endpoint analyze (hanya bila action='analyze'). */
  analyzeText?: string;
  /** Jumlah kelompok data yang sudah berhasil dibaca parser deterministik. */
  coverageGroups: number;
}

const MAX_GAP_SEGMENTS = 10;
const MAX_GAP_CHARS = 1200;
const MAX_ANALYZE_CHARS = 5000;

// Baris yang sudah ditangani parser terstruktur atau bukan data operasional.
const STRUCTURED_OR_NOISE: RegExp[] = [
  /^[\s=*_#~\-–—.:|]+$/,
  /^[-*•·⦁]\s*/,
  /\b(TX|RX)\s*[:=]/i,
  /\b\d+(?:[.,]\d+)?\s*(dBm|dB)\b/i,
  /^line\s*\d+\b/i,
  /^from\s+\S+\s*[-–]?\s*to\s+\S+/i,
  /^(FP\d+|DWDM|OSP|PFE|BMH|NIT)\b/i,
  /\b(SEA[\s-]?US|IGG|BIFROST|CIENA\s*6500|NOKIA|MDO|MAMI|PNK|JRG|BTM)\b/i,
  /\b(PAC|Split AC|Cassette AC|Rectifier|Conv(erter)?|PU\s*\d|PFE|CCTV|Display|Non-display)\b/i,
  /\b(Daily tank|Main tank|BBM|Genset|Battery|Voltage|Current|Output|mA|WITA)\b/i,
  /\b(ON DUTY|STANDBY|STAND BY|OFF|ON|OK|Baik|Good|Secure|Aman)\b/i,
  /^DB\s*\d+/i,
  /\b(Periode|Period|Daily Report|Network Indonesia Timur|Telkom|Building Security Report|Manado Area)\b/i,
  /^(Selamat\s+(pagi|siang|sore|malam)|Terima\s*kasih|Thank\s*you|Salam)\b/i,
  /^(Weather|Kondisi Cuaca|Security on Duty|Patroli On Duty|On Duty|Catatan|Notes?|Kesimpulan|Conclusion|Security)\b\s*:?\s*$/i,
  /^\d{1,2}[.:]\d{2}\s*(AM|PM|WITA)?\b/i,
  /^(1st|2nd|3rd|4th|\d+(st|nd|rd|th))\s*(floor|lantai)\b/i,
  /^(Total|Jumlah)\b/i,
  /^(Kordinat|Koordinat|Ruas|Pos|Jalur|Segmen|Seg\b)/i,
  /\b(All\s*Ok|No Pressure|Low Pressure|Stand\s*By|Operational Vehicles|Cars?|Motorcycle)\b/i,
  /^[A-Z][A-Za-z'.-]*(?:\s+[A-Z][A-Za-z'.-]*){0,3}\s*$/ // nama orang / judul pendek
];

// Kata kunci yang menandakan sebuah segmen benar-benar berisi informasi operasional.
const OPERATIONAL_SIGNAL = /\b(kebakaran|banjir|bocor|rusak|mati|padam|alarm|trip|gangguan|error|gagal|pencurian|mencuri|hilang|kehilangan|aktivitas|pihak\s*ke-?3|pekerjaan|perbaikan|maintenance|ganti|penggantian|overheat|panas|lembap|lembab|asap|berbau|tidak\s*normal|abnormal|darurat|insiden|kecelakaan|terkendali|pengawalan|suhu|cuaca|hujan|badai|angin|genset|bbm|battery|baterai|ups|rectifier|ac\b|pendingin|kelembapan|kelembaban)\b/i;

/** Nilai dari segmen sudah tertangkap di state? (cegah kirim ulang ke AI) */
function isAlreadyCaptured(state: CanonicalReportState, seg: string): boolean {
  const nums = (seg.match(/-?\d+(?:[.,]\d+)?/g) || []).map(n => parseFloat(n.replace(',', '.')));
  if (nums.length === 0) return false;
  if (/suhu|temperature|°c|\bderajat\b/i.test(seg)) {
    const temps = (state.siteCondition || [])
      .map(r => r.temperatureC)
      .filter((v): v is number => v !== null && v !== undefined);
    if (nums.some(n => temps.includes(n))) return true;
  }
  if (/bbm|fuel|solar|liter|\bL\b/i.test(seg)) {
    const fuels = (state.bbmGenset || [])
      .flatMap(b => [b.dailyTankLiters, b.mainTankLiters])
      .filter((v): v is number => v !== null && v !== undefined);
    if (nums.some(n => fuels.includes(n))) return true;
  }
  return false;
}

function isMeaningfulGap(raw: string): boolean {
  const seg = raw.replace(/\s+/g, ' ').trim();
  if (seg.length < 8) return false;
  // Placeholder nilai kosong ("Temperature : -") tidak bisa diisi AI.
  if (/:\s*[-–—]+\s*$/.test(seg)) return false;
  // Heading/label tanpa nilai ("Solar Panel :*").
  if (/^[^:]{2,48}\s*:\s*\*?\s*$/.test(seg)) return false;
  // Roster personel (sakit/standby/izin) bukan fakta yang diambil AI.
  if (/^(Sakit|Standby|Stand\s*By|Izin|Cuti|Hadir|Alpa|Dinas)\s*:/i.test(seg)) return false;
  // Jumlah personel sudah jelas dari teks, bukan tugas ekstraksi fakta.
  if (/personil\s+(lengkap|hadir)?\s*\d+\s*orang/i.test(seg)) return false;
  if (STRUCTURED_OR_NOISE.some(re => re.test(seg))) return false;
  // Harus ada sinyal operasional jelas, bukan sekadar teks acak.
  return OPERATIONAL_SIGNAL.test(seg);
}

export function selectGapSegments(state: CanonicalReportState): string[] {
  const candidates: string[] = [];
  for (const rc of state.requiresContext ?? []) {
    const seg = (rc as { segment?: unknown })?.segment;
    if (typeof seg === 'string') candidates.push(seg);
  }
  for (const seg of state.unmatchedSegments ?? []) {
    if (typeof seg === 'string') candidates.push(seg);
  }

  const seen = new Set<string>();
  const selected: string[] = [];
  let chars = 0;
  for (const raw of candidates) {
    const norm = raw.replace(/\s+/g, ' ').trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    if (!isMeaningfulGap(norm)) continue;
    if (isAlreadyCaptured(state, norm)) continue;
    if (selected.length >= MAX_GAP_SEGMENTS) break;
    if (chars + norm.length > MAX_GAP_CHARS) break;
    selected.push(norm);
    chars += norm.length + 1;
  }
  return selected;
}

export function countCoverageGroups(state: CanonicalReportState): number {
  let groups = 0;
  const opt = state.optical;
  if (opt) {
    const hasVal = (arr?: { txPower?: number | null; rxPower?: number | null }[]) =>
      (arr || []).some(c => c.txPower !== null && c.txPower !== undefined || c.rxPower !== null && c.rxPower !== undefined);
    if (hasVal(opt.seaUsChannels)) groups++;
    if (hasVal(opt.iggChannels)) groups++;
    if (hasVal(opt.dwdmChannels)) groups++;
    if (hasVal(opt.nokiaChannels)) groups++;
  }
  const pfe = state.pfe;
  if (pfe) {
    if ((pfe.seaUsConverters || []).length > 0 || pfe.seaUsTotal?.currentMa != null || pfe.seaUsTotal?.voltageV != null) groups++;
    const b = pfe.bifrost;
    if (b && (
      b.outputVoltage?.pu1 != null || b.outputVoltage?.pu2 != null ||
      b.outputCurrent?.pu1 != null || b.batteryVoltage?.pu1 != null ||
      b.puCurrent?.pu1 != null
    )) groups++;
  }
  if ((state.siteCondition || []).some(r => r.temperatureC !== null && r.temperatureC !== undefined)) groups++;
  if ((state.bbmGenset || []).some(b => b.dailyTankLiters !== null && b.dailyTankLiters !== undefined || b.mainTankLiters !== null && b.mainTankLiters !== undefined)) groups++;
  if ((state.bmhSecurity || []).some(b => b.status && b.status !== 'NO_DATA')) groups++;
  if ((state.onDuty?.nitManado || []).length > 0 || (state.onDuty?.patroli || []).length > 0) groups++;
  if (state.metadata?.weather || state.metadata?.reportDayDate) groups++;
  if ((state.conclusion || []).some(c => c && !/Belum ada laporan/i.test(c))) groups++;
  return groups;
}

/**
 * Tentukan aksi AI untuk satu kali Generate Dashboard.
 * - 'extract' : ada celah sempit yang layak ditanya ke AI (teks gap saja).
 * - 'analyze' : parser hampir tidak paham laporan -> minta pemetaan field.
 * - 'none'    : parser sudah cukup memahami laporan -> tanpa panggilan AI.
 */
export function decideAiAssist(state: CanonicalReportState, rawInput: string): AiAssistDecision {
  const coverageGroups = countCoverageGroups(state);
  const gapSegments = selectGapSegments(state);

  if (gapSegments.length > 0 && coverageGroups >= 1) {
    return { action: 'extract', gapSegments, coverageGroups };
  }

  const raw = (rawInput || '').trim();
  if (coverageGroups <= 1 && raw.length >= 40) {
    return {
      action: 'analyze',
      gapSegments,
      analyzeText: raw.slice(0, MAX_ANALYZE_CHARS),
      coverageGroups
    };
  }

  return { action: 'none', gapSegments, coverageGroups };
}

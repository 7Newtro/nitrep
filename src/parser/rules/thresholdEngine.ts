/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Threshold Engine (Configurable)
 *
 * Hierarki sumber ambang batas:
 * 1. USER_OVERRIDE   -> dikonfigurasi operator via UI (tersimpan di localStorage)
 * 2. SITE_DEFAULT    -> default spesifik site/perangkat/vendor (bila ada)
 * 3. GLOBAL_DEFAULT  -> default industri (ASHRAE, ITU-T, NOC instruction, dll.)
 *
 * Prinsip: threshold TIDAK hard-coded di parser/dashboard. Nilai status
 * (NORMAL/WATCH/ALERT) selalu dievaluasi lewat engine ini sehingga dapat
 * disesuaikan per vendor/perangkat/link/site/SOP tanpa mengubah kode.
 */

import { MeasurementStatus } from '../../schema/types';

export type ThresholdLevel = 'warning' | 'critical';

/**
 * Arah kritis metric (Requirement #6):
 * - HIGHER_IS_WORSE : suhu naik -> makin buruk
 * - LOWER_IS_WORSE  : RX optik makin negatif -> makin buruk
 * - BAND            : dua sisi (voltage/current: LOW & HIGH sama-sama buruk)
 */
export type MetricDirection = 'HIGHER_IS_WORSE' | 'LOWER_IS_WORSE' | 'BAND';

export interface ThresholdBand {
  /** null = tidak dibatasi di sisi tersebut */
  min: number | null;
  max: number | null;
}

export interface ThresholdDefinition {
  parameter: string;          // 'TEMPERATURE' | 'RX_POWER' | 'TX_POWER' | 'FUEL_LITERS' | ...
  unit: string;
  direction: MetricDirection;
  warning: ThresholdBand;
  critical: ThresholdBand;
  source: 'USER_OVERRIDE' | 'SITE_DEFAULT' | 'GLOBAL_DEFAULT';
  referenceName: string;
  /** Bounded range untuk skala visual (axis bar/gauge) */
  visualMin?: number;
  visualMax?: number;
}

export interface ThresholdQuery {
  parameter: string;
  site?: string;
  room?: string;
}

// -------------------------------------------------------------
// DEFAULT REGISTRY (industri / NOC / OEM — bukan angka karangan)
// - TEMPERATURE : ASHRAE TC 9.9 Class A1 recommended 18-27°C, allowable 15-32°C
// - RX_POWER    : Telin Subsea NOC Optical Standard Instruction
// - TX_POWER    : OEM Subsea Terminal Equipment (ITU-T G.650.3 margin)
// - PFE_CURRENT : OEM PFE constant current 1200 mA target
// - FUEL        : SOP ketahanan energi 72 jam (site Kauditan)
// -------------------------------------------------------------

const GLOBAL_DEFAULTS: Record<string, ThresholdDefinition> = {
  TEMPERATURE: {
    parameter: 'TEMPERATURE',
    unit: '°C',
    direction: 'HIGHER_IS_WORSE',
    warning: { min: 18, max: 27 },
    critical: { min: 15, max: 32 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'ASHRAE TC 9.9 Thermal Guidelines (Class A1 Recommended)',
    visualMin: 10,
    visualMax: 40
  },
  HUMIDITY: {
    parameter: 'HUMIDITY',
    unit: '%RH',
    direction: 'BAND',
    warning: { min: 30, max: 60 },
    critical: { min: 20, max: 70 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'ASHRAE TC 9.9 (Class A1, max 60% RH)',
    visualMin: 0,
    visualMax: 100
  },
  // V27 (Req #13): default optical operator — MIN = -40 dBm, MAX = +24 dBm
  // (sesuai instruksi laporan tim: "treshold tidak lebih dari -40 dBm dan +30 dBm"
  // yang dikoreksi menjadi +24). Satu band penuh: di luar band = ALERT.
  RX_POWER: {
    parameter: 'RX_POWER',
    unit: 'dBm',
    direction: 'BAND',
    warning: { min: -40, max: 24 },
    critical: { min: -40, max: 24 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'Telin NIT Optical Threshold (RX: -40 s/d +24 dBm)',
    visualMin: -45,
    visualMax: 30
  },
  TX_POWER: {
    parameter: 'TX_POWER',
    unit: 'dBm',
    direction: 'BAND',
    warning: { min: -40, max: 24 },
    critical: { min: -40, max: 24 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'Telin NIT Optical Threshold (TX: -40 s/d +24 dBm)',
    visualMin: -45,
    visualMax: 30
  },
  // SPAN LOSS DWDM — turunan TX−RX (lihat opticalMath.ts).
  // Rujukan: Cisco NCS 1010/1014 mendefinisikan span loss sebagai selisih TX
  // (near end) dan RX (far end) dan memicu alarm bila di luar ambang. Target
  // desain span 20-24 dB (FiberMall); budget span 25 dB (Cisco ONS 15454).
  SPAN_LOSS: {
    parameter: 'SPAN_LOSS',
    unit: 'dB',
    direction: 'HIGHER_IS_WORSE',
    warning: { min: null, max: 24 },
    critical: { min: null, max: 25 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'Cisco NCS 1010/1014 Span Loss; target span 20-24 dB (FiberMall), span budget 25 dB (Cisco ONS 15454)',
    visualMin: 0,
    visualMax: 35
  },
  PFE_CURRENT: {
    parameter: 'PFE_CURRENT',
    unit: 'mA',
    direction: 'BAND',
    warning: { min: -1250, max: -1150 },
    critical: { min: -1350, max: -1050 },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'PFE High Voltage Feeding Specification (1200 mA target)',
    visualMin: -1400,
    visualMax: -1000
  },
  // BIFROST berbeda perangkat/system — band 1200 mA SEA-US TIDAK boleh dipakai.
  // Default netral (tanpa band) sampai operator memasukkan SOP/OEM via UI threshold.
  BIFROST_CURRENT: {
    parameter: 'BIFROST_CURRENT',
    unit: 'mA',
    direction: 'BAND',
    warning: { min: null, max: null },
    critical: { min: null, max: null },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'Belum ada band default untuk BIFROST — konfigurasikan via UI Threshold',
    visualMin: -1400,
    visualMax: 0
  },
  PFE_VOLTAGE: {
    parameter: 'PFE_VOLTAGE',
    unit: 'V',
    direction: 'BAND',
    warning: { min: null, max: null },
    critical: { min: null, max: null },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'PFE High Voltage Feeding Specification',
    visualMin: -60,
    visualMax: 0
  },
  FUEL_LITERS: {
    parameter: 'FUEL_LITERS',
    unit: 'L',
    direction: 'LOWER_IS_WORSE',
    warning: { min: 4000, max: null },
    critical: { min: 2500, max: null },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'SOP Ketahanan Energi CLS (72 Jam Otonom)',
    visualMin: 0,
    visualMax: 12000
  }
};

// Default spesifik site/room (contoh: NMS lebih dingin sesuai praktik site).
const SITE_DEFAULTS: Array<{
  parameter: string;
  site?: RegExp;
  room?: RegExp;
  override: Partial<Omit<ThresholdDefinition, 'parameter' | 'source'>> & { source?: ThresholdDefinition['source'] };
}> = [
  {
    parameter: 'TEMPERATURE',
    room: /nms/i,
    override: {
      warning: { min: 18, max: 25 },
      critical: { min: 15, max: 30 },
      referenceName: 'Site Practice CLS: Ruang NMS lebih dingin (kontrol peralatan)',
      source: 'SITE_DEFAULT'
    }
  }
];

// -------------------------------------------------------------
// USER OVERRIDES (dari UI, disimpan di localStorage bila tersedia)
// -------------------------------------------------------------

export interface UserThresholdOverride {
  parameter: string;
  /** Canonical site ID dari siteRegistry ('' = semua site). BUKAN free text. */
  site?: string;
  room?: string;
  warning: ThresholdBand;
  critical: ThresholdBand;
  referenceName?: string;
  visualMin?: number;
  visualMax?: number;
}

const STORAGE_KEY = 'telin_nit_threshold_overrides_v1';

let userOverrides: UserThresholdOverride[] = [];
let storageLoaded = false;

function loadFromStorage(): void {
  if (storageLoaded) return;
  storageLoaded = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) userOverrides = JSON.parse(raw) || [];
    }
  } catch {
    userOverrides = [];
  }
}

function persistToStorage(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userOverrides));
    }
  } catch {
    /* non-fatal: override tetap aktif di memori */
  }
}

/**
 * V2 Req #34/#35: Web Worker tidak punya localStorage — overrides dioperkan
 * dari main thread lewat pesan worker (bukan dibaca ulang di worker).
 */
export function getThresholdOverridesForWorker(): UserThresholdOverride[] {
  loadFromStorage();
  return [...userOverrides];
}

export function setThresholdOverridesFromWorker(overrides: UserThresholdOverride[]): void {
  userOverrides = [...overrides];
  storageLoaded = true; // jangan baca localStorage di worker (tidak tersedia)
}

export function setUserThresholdOverride(ov: UserThresholdOverride): void {
  userOverrides = userOverrides.filter(
    o => !(o.parameter === ov.parameter && o.site === ov.site && o.room === ov.room)
  );
  userOverrides.push(ov);
  persistToStorage();
}

export function removeUserThresholdOverride(parameter: string, site?: string, room?: string): void {
  userOverrides = userOverrides.filter(
    o => !(o.parameter === parameter && o.site === site && o.room === room)
  );
  persistToStorage();
}

export function resetUserThresholdOverrides(): void {
  userOverrides = [];
  persistToStorage();
}

export function getUserThresholdOverrides(): UserThresholdOverride[] {
  loadFromStorage();
  return [...userOverrides];
}

// -------------------------------------------------------------
// RESOLUSI THRESHOLD
// Spesifisitas menang: user(room) > user(site) > user(global) >
// site-default(room) > global-default
// -------------------------------------------------------------

const norm = (s?: string) => (s || '').trim().toLowerCase();

export function resolveThreshold(q: ThresholdQuery): ThresholdDefinition {
  loadFromStorage();

  const param = q.parameter.toUpperCase();

  // 1. User overrides (paling spesifik dulu)
  const candidates = userOverrides.filter(o => o.parameter.toUpperCase() === param);
  const matchUser =
    candidates.find(o => norm(o.site) === norm(q.site) && norm(o.room) === norm(q.room)) ||
    candidates.find(o => norm(o.site) === norm(q.site) && !o.room) ||
    candidates.find(o => !o.site && !o.room);

  if (matchUser) {
    return {
      parameter: param,
      unit: GLOBAL_DEFAULTS[param]?.unit ?? '',
      direction: GLOBAL_DEFAULTS[param]?.direction ?? 'BAND',
      warning: matchUser.warning,
      critical: matchUser.critical,
      source: 'USER_OVERRIDE',
      referenceName: matchUser.referenceName || 'Konfigurasi Operator (User Override)',
      visualMin: matchUser.visualMin ?? GLOBAL_DEFAULTS[param]?.visualMin,
      visualMax: matchUser.visualMax ?? GLOBAL_DEFAULTS[param]?.visualMax
    };
  }

  // 2. Site defaults (room-specific practice)
  const siteDefault = SITE_DEFAULTS.find(
    sd =>
      sd.parameter === param &&
      (!sd.room || sd.room.test(q.room || '')) &&
      (!sd.site || sd.site.test(q.site || ''))
  );
  if (siteDefault) {
    const base = GLOBAL_DEFAULTS[param];
    return {
      ...base,
      ...siteDefault.override,
      source: 'SITE_DEFAULT'
    } as ThresholdDefinition;
  }

  // 3. Global default industri
  const global = GLOBAL_DEFAULTS[param];
  if (global) return { ...global };

  // Fallback netral: parameter tak dikenal tidak boleh mengarang band
  return {
    parameter: param,
    unit: '',
    direction: 'BAND',
    warning: { min: null, max: null },
    critical: { min: null, max: null },
    source: 'GLOBAL_DEFAULT',
    referenceName: 'Belum ada threshold terdaftar untuk parameter ini'
  };
}

/**
 * Level arah untuk metric tipe BAND (voltage/current/battery):
 * LOW / NORMAL / HIGH — untuk interpretasi operasional, bukan severity.
 */
export function getMetricLevel(
  value: number,
  q: ThresholdQuery
): 'LOW' | 'NORMAL' | 'HIGH' {
  const rule = resolveThreshold(q);
  if (rule.warning.min !== null && value < rule.warning.min) return 'LOW';
  if (rule.warning.max !== null && value > rule.warning.max) return 'HIGH';
  return 'NORMAL';
}

export interface ThresholdEvaluation {
  status: 'NORMAL' | 'WATCH' | 'ALERT';
  note: string;
  rule: ThresholdDefinition;
}

/**
 * Evaluasi satu nilai numerik terhadap threshold parameter terkait.
 * Null/NaN -> NOT_REPORTED (dipanggil di sini agar parser konsisten).
 */
export function evaluateThresholdValue(
  value: number | null | undefined,
  q: ThresholdQuery
): ThresholdEvaluation | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const rule = resolveThreshold(q);

  const inBand = (v: number, b: ThresholdBand) =>
    (b.min === null || v >= b.min) && (b.max === null || v <= b.max);

  if (!inBand(value, rule.critical)) {
    return {
      status: 'ALERT',
      note: `${value} ${rule.unit} di luar batas kritis [Rujukan: ${rule.referenceName}]`,
      rule
    };
  }
  if (!inBand(value, rule.warning)) {
    return {
      status: 'WATCH',
      note: `${value} ${rule.unit} mendekati/melewati batas peringatan [Rujukan: ${rule.referenceName}]`,
      rule
    };
  }
  return {
    status: 'NORMAL',
    note: `${value} ${rule.unit} dalam batas normal [Rujukan: ${rule.referenceName}]`,
    rule
  };
}

// -------------------------------------------------------------
// KOMPATIBILITAS API LAMA (dipakai kode lama bila ada)
// -------------------------------------------------------------

export interface ThresholdRule {
  fieldPattern: string;
  sourcePriority: 'OEM' | 'NOC_INSTRUCTION' | 'SITE_SOP' | 'INTERNATIONAL_STANDARD' | 'INTERNAL_RULE';
  referenceName: string;
  warningMin?: number;
  warningMax?: number;
  alertMin?: number;
  alertMax?: number;
  unit: string;
  description: string;
}

export const THRESHOLD_REGISTRY: ThresholdRule[] = [
  {
    fieldPattern: '.*\\.rx',
    sourcePriority: 'NOC_INSTRUCTION',
    referenceName: 'Telin NIT Optical Threshold (RX: -40 s/d +24 dBm)',
    warningMin: -40.0,
    warningMax: 24.0,
    alertMin: -40.0,
    alertMax: 24.0,
    unit: 'dBm',
    description: 'Daya terima optik (RX) kabel laut SEA-US/IGG'
  },
  {
    fieldPattern: '.*\\.tx',
    sourcePriority: 'OEM',
    referenceName: 'Telin NIT Optical Threshold (TX: -40 s/d +24 dBm)',
    warningMin: -40.0,
    warningMax: 24.0,
    alertMin: -40.0,
    alertMax: 24.0,
    unit: 'dBm',
    description: 'Daya transmisi optik (TX)'
  },
  {
    fieldPattern: 'env\\..*\\.temp',
    sourcePriority: 'INTERNATIONAL_STANDARD',
    referenceName: 'ASHRAE TC 9.9 Thermal Guidelines (Class A1 Recommended)',
    warningMin: 18.0,
    warningMax: 27.0,
    alertMin: 15.0,
    alertMax: 30.0,
    unit: '°C',
    description: 'Suhu lingkungan ruang NMS dan perangkat data center'
  },
  {
    fieldPattern: 'pfe\\..*\\.current',
    sourcePriority: 'OEM',
    referenceName: 'PFE High Voltage Feeding Specification',
    warningMin: 1150,
    warningMax: 1250,
    alertMin: 1050,
    alertMax: 1350,
    unit: 'mA',
    description: 'Arus konstan catuan kabel laut SEA-US (1200 mA target)'
  },
  {
    fieldPattern: 'fuel\\.total',
    sourcePriority: 'SITE_SOP',
    referenceName: 'SOP Ketahanan Energi CLS Kauditan (72 Jam Otonom)',
    warningMin: 4000,
    alertMin: 2500,
    unit: 'L',
    description: 'Volume cadangan solar genset'
  }
];

export function evaluateThreshold(
  fieldId: string,
  val: number | null
): { status: MeasurementStatus; note: string; rule?: ThresholdRule } {
  if (val === null || isNaN(val)) {
    return { status: 'NOT_REPORTED', note: 'Data tidak dilaporkan (Not Reported)' };
  }
  for (const rule of THRESHOLD_REGISTRY) {
    const reg = new RegExp(rule.fieldPattern, 'i');
    if (reg.test(fieldId)) {
      if (rule.alertMin !== undefined && val < rule.alertMin) {
        return { status: 'ALERT', note: `Nilai ${val} ${rule.unit} di bawah batas kritis (${rule.alertMin} ${rule.unit}) [Rujukan: ${rule.referenceName}]`, rule };
      }
      if (rule.alertMax !== undefined && val > rule.alertMax) {
        return { status: 'ALERT', note: `Nilai ${val} ${rule.unit} melebihi batas kritis (${rule.alertMax} ${rule.unit}) [Rujukan: ${rule.referenceName}]`, rule };
      }
      if (rule.warningMin !== undefined && val < rule.warningMin) {
        return { status: 'WATCH', note: `Nilai ${val} ${rule.unit} mendekati batas bawah peringatan (${rule.warningMin} ${rule.unit}) [Rujukan: ${rule.referenceName}]`, rule };
      }
      if (rule.warningMax !== undefined && val > rule.warningMax) {
        return { status: 'WATCH', note: `Nilai ${val} ${rule.unit} mendekati batas atas peringatan (${rule.warningMax} ${rule.unit}) [Rujukan: ${rule.referenceName}]`, rule };
      }
      return { status: 'OK', note: `Nilai ${val} ${rule.unit} dalam batas normal (${rule.warningMin ?? '-'} s/d ${rule.warningMax ?? '-'} ${rule.unit}) [Rujukan: ${rule.referenceName}]`, rule };
    }
  }
  return { status: 'OK', note: 'Nilai terpantau dalam status normal tanpa ambang khusus.' };
}

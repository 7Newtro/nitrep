/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Canonical Data Schema & Types
 *
 * Struktur data kanonikal sesuai master visual Contoh 1 Dashboard.
 * Tambahan (patch, backward-compatible):
 * - DataProvenance: asal-usul setiap nilai (user/stored/default/calculated/none)
 * - thirdPartyActivity: status pihak ke-3 hasil parsing negation-aware
 * - requiresContext: daftar fakta ambigu yang butuh konteks dari operator
 * - DashboardFontSizeConfig: font size per kategori teks (editable output)
 * - customBackground / customLogo: aset kustom dari operator
 */

import { SectionVisibilityState } from '../parser/visibility/sectionVisibilityEngine';
import type { DynamicSection } from './documentIR';

export type MeasurementStatus = 'NORMAL' | 'MONITORING' | 'ABNORMAL' | 'NO_DATA' | 'WATCH' | 'OK' | 'ALERT' | 'NOT_REPORTED';
export type IncidentStatus = 'NORMAL' | 'MONITORING' | 'INCIDENT' | 'FAULT' | 'RECOVERING';
export type DataQualityStatus = 'VERIFIED' | 'LIKELY' | 'AMBIGUOUS' | 'CONFLICT' | 'NOT_REPORTED' | 'NO_DATA' | 'UNVERIFIED';

/** Asal-usul data (Requirement #8 - Data Provenance) */
export type DataProvenance =
  | 'USER_PROVIDED'      // diekstrak dari input laporan saat ini
  | 'PREVIOUSLY_STORED'  // dari state sebelumnya (patch update)
  | 'SYSTEM_DEFAULT'     // template struktural (tanpa nilai operasional)
  | 'CALCULATED'         // dihitung sistem
  | 'UNKNOWN';           // tidak diberikan user -> NO DATA

// -------------------------------------------------------------
// V2 SEMANTIC AI ENGINE — controlled vocabulary & session model
// -------------------------------------------------------------

/** Cuaca kanonikal (controlled vocabulary — Req V2 #10). Sumber: corpus laporan tim. */
export type WeatherCanonical =
  | 'CLEAR'
  | 'PARTLY_CLOUDY'
  | 'CLOUDY'
  | 'OVERCAST'
  | 'RAIN'
  | 'HEAVY_RAIN'
  | 'DRIZZLE'
  | 'WINDY'
  | 'STORM'
  | 'HUMID';

/** Identitas sesi laporan (Req V2 #22, #49): setiap Generate = session baru. */
export interface ReportSessionMeta {
  sessionId: string;
  generatedAt: string;          // ISO timestamp pembuatan
  sourceSessionId?: string;     // session asal saat merge (patch update)
}

/** Konteks dokumen tingkat laporan (Req V2 #3-#5) — untuk audit & debugger. */
export interface DocumentContextMeta {
  siteId?: string;
  siteLabel?: string;
  siteConfidence?: number;
  siteSource?: 'HEADER' | 'BODY' | 'SESSION';
  team?: string;                // mis. CME / OSP / NIT
  reportDateIso?: string;       // YYYY-MM-DD
  reportDateRaw?: string;
  weatherCanonical?: WeatherCanonical;
  weatherLabel?: string;
  /** V2 Req #4: timezone aplikasi untuk timestamp (site/report context = WITA) */
  reportTimezone?: string;
}

/** Ringkasan eksekutif dari validated semantic state (Req V2 #28, #51) — bukan kutipan raw. */
export interface ExecutiveFocus {
  overallStatus: 'NORMAL' | 'MONITORING' | 'ALERT' | 'INSUFFICIENT_DATA';
  focus: string;
  keyObservations: string[];
  exceptions: string[];
  hasExceptionAnalysis: boolean;
  /** IMPROVEMENT 2 (Req #14): exception bertipe dari observasi semantic
   *  (incident/hazard/finding/condition/warning) — dipakai panel Exception/Temuan. */
  exceptionItems?: Array<{
    type: 'INCIDENT' | 'HAZARD' | 'FINDING' | 'CONDITION' | 'WARNING';
    text: string;
    confidence?: number;
  }>;
}

/**
 * IMPROVEMENT 2 (Req #1): tipe observasi semantic — TIDAK hanya numerik.
 * Setiap observasi punya tipe makna operasional yang menentukan target dashboard.
 */
export type ObservationType =
  | 'QUANTITATIVE'   // temperature = 30°C, fuel = 500 L
  | 'STATUS'         // working / standby / normal / down
  | 'INCIDENT'       // kebakaran / cable break / alarm
  | 'CONDITION'      // kondisi terpantau (BMH kotor, ruangan panas)
  | 'FINDING'        // temuan patroli/inspeksi
  | 'HAZARD'         // bahaya kelembapan tinggi, dsb.
  | 'ACTION'         // monitoring / mitigasi / perbaikan / follow-up
  | 'PERSONNEL'      // On Duty / Patroli
  | 'REFERENCE'      // entity dirujuk tanpa status ("PAC 1 dan PAC 2")
  | 'CONTEXT';       // site/room/equipment/date/weather

/**
 * IMPROVEMENT 2 (Req #6): Dashboard Schema Registry — semantic target.
 * Section → Card → Site → Room → Equipment → Metric → Visualization.
 * Dipakai semantic engine untuk menempatkan observasi ke bagian dashboard
 * yang BENAR (bukan keyword terdekat).
 */
export interface DashboardSchemaNode {
  section: string;          // mis. 'ENVIRONMENT' | 'OPTICAL' | 'POWER' | ...
  card: string;             // mis. 'ROOM_CONDITION' | 'PFE_SEAUS' | ...
  /** Site/room/equipment scope yang dilayani card ini (regex, case-insensitive). */
  equipment?: string[];     // token equipment yang cocok
  metric: string;           // nama metric kanonikal
  visualization: string;    // 'table' | 'badge' | 'gauge' | 'bar' | 'list' | 'exception-panel' | 'next-focus'
  label: string;            // label human-readable utk debugger
}

/**
 * Observasi semantic terstruktur + jejak audit (Req V2 #15, #37, #38, #49).
 * Ini adalah "strict structured output" yang diterima dashboard — bukan prose.
 * Setiap item dapat dilacak kembali ke teks sumber dan terikat session.
 */
export interface SemanticObservation {
  /** Req #49: tiap observasi terikat REPORT_SESSION_ID (no stale data) */
  sessionId: string;
  /** Req #49: timestamp pembuatan observasi (ISO) */
  capturedAt: string;
  /** Req #49: asal fakta */
  source: 'RAW_REPORT';
  category: string;             // POWER | ENVIRONMENT | OPTICAL | CONVERSION | SECURITY | WEATHER | OTHER
  equipment?: string;
  metric: string;
  value?: number | null;
  unit?: string;
  confidence: number;
  /** Req #37/#38: teks sumber asli per fakta */
  sourceText: string;
  /** Req #38: offset numerik teks sumber (start/end pada raw input).
   *  base: 'raw' (default) = offset ke raw input operator;
   *  'normalized' = offset ke teks hasil recovery (raw tak memuat segmen). */
  sourceOffset?: { start: number; end: number; base?: 'raw' | 'normalized' };
  /** Req #23: destinasi dashboard (WHAT/WHERE/WHY), mis. "POWER→GENERATOR→FUEL" */
  destination?: string;
  /** Bagaimana fakta lahir: EXPLICIT | INHERITED | SEMANTIC_INFERENCE | NEEDS_REVIEW */
  reasonCode?: string;
  needsReview?: boolean;
  /** IMPROVEMENT 2 (Req #1/#17): tipe observasi non/numerik untuk debugger & Exception */
  observationType?: ObservationType;
  /** IMPROVEMENT 2 (Req #17): context yang berhasil di-resolve (untuk debugger) */
  site?: string;
  room?: string;
  /** IMPROVEMENT 2 (Req #17): alasan ringkas penempatan (bukan chain-of-thought) */
  reason?: string;
}

export type DashboardTheme =
  | 'PROFESSIONAL'
  | 'ENGINEERING'
  | 'LIGHT'
  | 'DARK'
  | 'MONO'
  | 'CUSTOM'
  | 'REFERENCE_EXECUTIVE'
  | 'REFERENCE_ENGINEERING'
  // IMPROVEMENT 2 (Req #18): tema profesional tambahan
  | 'DARK_INDUSTRIAL'
  | 'MIDNIGHT_BLUE'
  | 'SLATE'
  | 'GRAPHITE'
  | 'STEEL'
  | 'ARCTIC'
  | 'FOREST'
  | 'AMBER'
  | 'NEUTRAL_LIGHT'
  | 'HIGH_CONTRAST';

/** Label tampilan tema (Req #18) — dipakai selector di toolbar. */
export const DASHBOARD_THEME_OPTIONS: Array<{ value: DashboardTheme; label: string }> = [
  { value: 'PROFESSIONAL', label: 'Professional (Executive)' },
  { value: 'ENGINEERING', label: 'Engineering (High-Density)' },
  { value: 'DARK_INDUSTRIAL', label: 'Dark Industrial' },
  { value: 'MIDNIGHT_BLUE', label: 'Midnight Blue' },
  { value: 'SLATE', label: 'Slate' },
  { value: 'GRAPHITE', label: 'Graphite' },
  { value: 'STEEL', label: 'Steel' },
  { value: 'ARCTIC', label: 'Arctic' },
  { value: 'FOREST', label: 'Forest' },
  { value: 'AMBER', label: 'Amber' },
  { value: 'NEUTRAL_LIGHT', label: 'Neutral Light' },
  { value: 'HIGH_CONTRAST', label: 'High Contrast' },
  { value: 'DARK', label: 'Dark (Engineering Night)' },
  { value: 'MONO', label: 'Mono (Monokrom)' },
  { value: 'CUSTOM', label: 'Custom Theme' }
];

/** IMPROVEMENT 2 (Req #15): preset font scale — Small → WhatsApp Large. */
export const FONT_SCALE_PRESETS: Array<{ value: number; label: string }> = [
  { value: 85, label: 'Small (85%)' },
  { value: 100, label: 'Medium (100%)' },
  { value: 115, label: 'Large (115%)' },
  { value: 130, label: 'XL (130%)' },
  { value: 150, label: 'WhatsApp Large (150%)' }
];

export type DashboardBackground =
  | 'PLAIN'
  | 'GRID'
  | 'SUBTLE'
  | 'CLEAN_TECH'
  | 'DARK_TECH'
  | 'DOTS';
export type DashboardFont = 'Inter' | 'Segoe UI' | 'Arial' | 'Roboto' | 'System';

/** Kategori teks untuk kontrol font size granular (Requirement #10) */
export type FontCategory =
  | 'title'
  | 'sectionTitle'
  | 'body'
  | 'label'
  | 'value'
  | 'table'
  | 'footer'
  | 'status';

export interface DashboardFontSizeConfig {
  title: number;        // px
  sectionTitle: number;
  body: number;
  label: number;
  value: number;
  table: number;
  footer: number;
  status: number;
}

export const DEFAULT_FONT_SIZES: DashboardFontSizeConfig = {
  title: 24,
  sectionTitle: 14,
  body: 12,
  label: 11,
  value: 12,
  table: 12,
  footer: 11,
  status: 10
};

export interface CustomBackground {
  dataUrl: string;      // base64 PNG/JPG dari upload operator
  opacity: number;      // 0-100, menjaga readability teks
  /** CSS background-size value */
  size: 'cover' | 'contain' | 'auto';
}

export interface IngestedReport {
  id: string;
  sourceName: string;
  rawText: string;
  timestamp?: string;
}

export interface FieldEvidence<T = any> {
  fieldId: string;
  fieldName: string;
  value: T;
  normalizedValue: string | number;
  unit?: string;
  rawText: string;
  reconstructedText?: string;
  sourceFile: string;
  parserMethod: string;
  confidence: number;
  status: DataQualityStatus;
  isOverridden?: boolean;
  originalParsedValue?: T;
  overrideNote?: string;
  warningThreshold?: string | number;
  alertThreshold?: string | number;
  ruleReference?: string;
  provenance?: DataProvenance;
}

export interface OpticalChannelItem {
  id: string;
  name: string; // e.g. "Davao Line 1"
  txPower: number | null; // in dBm
  rxPower: number | null; // in dBm
  status: MeasurementStatus;
}

// Backwards compatibility alias
export type OpticalChannel = OpticalChannelItem;

export interface DwdmChannelItem {
  id: string;
  direction: string; // e.g. "MDO -> PNK"
  lineGroup: 'Line 1 (Working)' | 'Line 2 (Standby)';
  rxPower: number | null;
  txPower: number | null;
  status: MeasurementStatus;
}

export interface PfeConverterItem {
  id: string;
  name: string; // e.g. "Conv 1"
  currentMa: number | null;
  voltageV: number | null;
  status: MeasurementStatus;
}

export interface RoomConditionItem {
  id: string;
  /** Group dinamis: baris tanpa site diwariskan JUJUR sebagai "SITE TIDAK DISEBUT"
   *  (needsReview) — bukan ditolak atau ditempel ke site tebakan. */
  locationGroup: 'CLS KAUDITAN' | 'DC MDO CENTRUM' | 'CLS MANADO - MINAHASA' | 'SITE TIDAK DISEBUT';
  roomName: string; // e.g. "R. SEA-US"
  unitAc: string; // e.g. "PAC 1 | PAC 2"
  temperatureC: number | null;
  /** Kelembaban %RH — dari format "Temperature: 21°C/62" (building security) */
  humidityPct?: number | null;
  status: MeasurementStatus;
}

export interface BbmGensetItem {
  id: string;
  locationName: string; // e.g. "CLS Kauditan"
  dailyTankLiters: number | null;
  mainTankLiters: number | null;
}

export interface BmhSecurityItem {
  id: string;
  itemName: string; // e.g. "BMH SEA-US", "SEA-US Line 1"
  statusText: string; // e.g. "BIR", "No 3rd Party Activity"
  status: MeasurementStatus;
}

export interface RequiresContextFact {
  segment: string;
  missing: 'SITE' | 'ROOM' | 'VALUE';
  message: string;
  /** V2 Req #26: flag internal; tidak boleh muncul di export produksi */
  needsReview?: boolean;
}

/** Kontradiksi nilai pada entity yang sama (Requirement #27) */
export interface DataConflictFact {
  entity: string;      // mis. "MMR @ CLS Manado-Minahasa"
  metric: string;
  valueA: number;
  valueB: number;
  segmentA: string;
  segmentB: string;
}

export interface CanonicalReportState {
  isParsed: boolean; // false jika empty state
  rawReportText: string;
  metadata: {
    reportTitle: string;
    subTitle: string;
    reportDayDate: string; // e.g. "Rabu, 23 September 2026"
    weather: string; // e.g. "Kondisi Cuaca CERAH"
    sloganLeft: string; // "CONNECTING INDONESIA TO A BRIGHTER TOMORROW"
    sloganRight: string; // "Stable Network Stronger Indonesia"
  };
  executiveSummary: {
    seaUsStatus: MeasurementStatus;
    seaUsNote: string;
    iggStatus: MeasurementStatus;
    iggNote: string;
    dwdmStatus: MeasurementStatus;
    dwdmNote: string;
    nokiaStatus?: MeasurementStatus;
    nokiaNote?: string;
    pfeSeaUsStatus: MeasurementStatus;
    pfeSeaUsNote: string;
    pfeBifrostStatus: MeasurementStatus;
    pfeBifrostNote: string;
    sitePowerStatus: MeasurementStatus;
    sitePowerNote: string;
    ospBmhStatus: MeasurementStatus;
    ospBmhNote: string;
  };
  optical: {
    seaUsChannels: OpticalChannelItem[];
    iggChannels: OpticalChannelItem[];
    dwdmChannels: DwdmChannelItem[];
    nokiaChannels?: DwdmChannelItem[];
  };
  pfe: {
    seaUsTotal: {
      currentMa: number | null;
      voltageV: number | null;
      status: MeasurementStatus;
    };
    seaUsConverters: PfeConverterItem[];
    bifrost: {
      outputVoltage: { pu1: number | null; pu2: number | null; status: MeasurementStatus };
      outputCurrent: { pu1: number | null; pu2: number | null; status: MeasurementStatus };
      puCurrent: { pu1: number | null; pu2: number | null; status: MeasurementStatus };
      batteryVoltage: { pu1: number | null; pu2: number | null; status: MeasurementStatus };
    };
  };
  siteCondition: RoomConditionItem[];
  bbmGenset: BbmGensetItem[];
  bmhSecurity: BmhSecurityItem[];
  onDuty: {
    nitManado: string[];
    patroli: string[];
  };
  conclusion: string[];
  nextFocus: string[];
  evidences: Record<string, FieldEvidence>;
  visibility?: SectionVisibilityState;
  subseaFault?: {
    isDetected: boolean;
    distanceKm: number | null;
    description: string;
    system: string;
  };
  /** Ringkasan eksekutif semantic (V2 Req #28) — turunan validated state */
  executiveFocus?: ExecutiveFocus;
  /** Metadata sesi laporan (V2 Req #22) */
  sessionMetadata?: ReportSessionMeta;
  /** Konteks dokumen hasil context engine (V2 Req #4) */
  documentContext?: DocumentContextMeta;
  /** Observasi semantic terstruktur + audit trail (V2 Req #15/#37/#38/#49) */
  semanticObservations?: SemanticObservation[];
  /** Status pihak ke-3 hasil parsing (Requirement #2) */
  thirdPartyActivity?: {
    status: 'NO_ACTIVITY' | 'DETECTED' | 'NOT_REPORTED';
    label: string;
    rawSegment?: string;
    confidence?: number;
  };
  /** Fakta ambigu yang membutuhkan konfirmasi operator (Requirement #6) */
  requiresContext?: RequiresContextFact[];
  /** Segmen input yang tidak mengandung data operasional (transparansi) */
  unmatchedSegments?: string[];
  /** Cakupan section hasil segmentasi (audit penempatan) */
  sectionCoverage?: Array<{
    kind: string;
    heading: string;
    lineCount: number;
    site?: string;
    extracted: number;
    status: 'OK' | 'EMPTY' | 'UNLABELED';
  }>;
  /** Peringatan struktur (section terdeteksi tapi tidak ada data terekstrak) */
  structureWarnings?: string[];
  /** Kontradiksi nilai pada entity sama dalam sesi input (Requirement #27) */
  conflicts?: DataConflictFact[];
  /** Dynamic sections produced by DUSE (optional, backward-compatible). */
  dynamicSections?: DynamicSection[];
}

// -------------------------------------------------------------
// Backwards Compatibility Types for adapters
// -------------------------------------------------------------

export interface SeaUsSystem {
  systemName: 'SEA-US';
  status: IncidentStatus;
  channels: Record<string, OpticalChannelItem>;
  notes?: string;
}

export interface PfeUnit {
  id: string;
  name: string;
  system: 'SEA-US' | 'BIFROST';
  currentMa: number | null;
  voltageV: number | null;
  converterStatus: string;
  status: MeasurementStatus;
  evidenceCurrent?: FieldEvidence<number>;
}

export interface RoomEnvironment {
  roomId: string;
  roomName: string;
  site: string;
  temperatureC: number | null;
  humidityPct: number | null;
  dewPointC?: number | null;
  status: MeasurementStatus;
  guidanceText: string;
  pacStatus?: string;
  evidenceTemp?: FieldEvidence<number>;
}

export interface PowerInfrastructure {
  pln: any;
  rectifier: any;
  battery: any;
  ups: any;
  ats: any;
  pueComputation: any;
}

export interface GeneratorFuelSystem {
  gensetStatus: string;
  controlMode: string;
  fuelTotalLiters: number | null;
  fuelCapacityLiters: number | null;
  fuelLevelPct: number | null;
  fuelTankA_Liters?: number | null;
  fuelTankB_Liters?: number | null;
  estimatedRuntimeHours: number | null;
  batteryStarterVoltage: number | null;
  status: MeasurementStatus;
  evidenceFuel?: FieldEvidence<number>;
}

export interface SecurityShiftReport {
  site: string;
  shift: string;
  guardsOnDuty: string[];
  situation: string;
  perimeterCheck: string;
  cctvOnlineChannels: number | null;
  cctvTotalChannels: number | null;
  cctvStatus: MeasurementStatus;
  aparStatus: MeasurementStatus;
  visitorCount: number;
  logSummary: string;
  evidence?: FieldEvidence;
}

export interface CoordinateLocation {
  latitude: number;
  longitude: number;
  label?: string;
  isValid: boolean;
  warning?: string;
}

export interface PatrolOspReport {
  routeInspected: string;
  patrolTeam: string[];
  bmhCondition: string;
  cableMarkersStatus: string;
  coordinates?: CoordinateLocation;
  weather: string;
  thirdPartyThreats: string;
  summary: string;
  evidence?: FieldEvidence;
}

export interface TeamHealthSummary {
  teamName: string;
  totalReported: number;
  fitCount: number;
  withSymptomsCount: number;
  compliancePct: number;
  aggregateStatus: string;
  redactedNotes: string;
}

export interface DataConflict {
  id: string;
  fieldId: string;
  fieldName: string;
  sourceA: any;
  sourceB: any;
  resolvedValue?: any;
  resolutionStatus: string;
  resolutionNote?: string;
}

/**
 * Membuat Empty State laporan yang bersih tanpa dummy data palsu (Rule 2, 8, 45, 46, 47).
 * Semua nilai operasional = null + status NO_DATA (UNKNOWN tidak boleh jadi angka).
 */
export function getCurrentReportDate(): string {
  const now = new Date();
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const day = String(now.getDate()).padStart(2, '0');
  return `${day} ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
}

export function createEmptyReportState(): CanonicalReportState {
  return {
    isParsed: false,
    rawReportText: '',
    metadata: {
      reportTitle: 'DAILY REPORT',
      subTitle: 'Perangkat & ALPRO',
      reportDayDate: getCurrentReportDate(),
      weather: '—',
      sloganLeft: 'CONNECTING INDONESIA TO A BRIGHTER TOMORROW',
      sloganRight: 'Stable Network Stronger Indonesia'
    },
    executiveSummary: {
      seaUsStatus: 'NO_DATA',
      seaUsNote: 'Menunggu input laporan',
      iggStatus: 'NO_DATA',
      iggNote: 'Menunggu input laporan',
      dwdmStatus: 'NO_DATA',
      dwdmNote: 'Menunggu input laporan',
      nokiaStatus: 'NO_DATA',
      nokiaNote: 'Menunggu input laporan',
      pfeSeaUsStatus: 'NO_DATA',
      pfeSeaUsNote: 'Menunggu input laporan',
      pfeBifrostStatus: 'NO_DATA',
      pfeBifrostNote: 'Menunggu input laporan',
      sitePowerStatus: 'NO_DATA',
      sitePowerNote: 'Menunggu input laporan',
      ospBmhStatus: 'NO_DATA',
      ospBmhNote: 'Menunggu input laporan'
    },
    optical: {
      seaUsChannels: [
        { id: 'sea-1', name: 'Davao Line 1', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'sea-2', name: 'Davao Line 2', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'sea-3', name: 'Guam Line 1', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'sea-4', name: 'Guam Line 2', txPower: null, rxPower: null, status: 'NO_DATA' }
      ],
      iggChannels: [
        { id: 'igg-1', name: 'FP1000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'igg-2', name: 'FP1000 L2', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'igg-3', name: 'FP2000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'igg-4', name: 'FP2000 L2', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'igg-5', name: 'FP3000 L1', txPower: null, rxPower: null, status: 'NO_DATA' },
        { id: 'igg-6', name: 'FP3000 L2', txPower: null, rxPower: null, status: 'NO_DATA' }
      ],
      dwdmChannels: [
        { id: 'dwdm-1', direction: 'MDO -> PNK', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'dwdm-2', direction: 'PNK -> MDO', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'dwdm-3', direction: 'MDO -> PNK', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'dwdm-4', direction: 'PNK -> MDO', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' }
      ],
      nokiaChannels: [
        { id: 'nokia-1', direction: 'MDO -> MAMI', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'nokia-2', direction: 'MAMI -> MDO', lineGroup: 'Line 1 (Working)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'nokia-3', direction: 'MDO -> MAMI', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' },
        { id: 'nokia-4', direction: 'MAMI -> MDO', lineGroup: 'Line 2 (Standby)', rxPower: null, txPower: null, status: 'NO_DATA' }
      ]
    },
    pfe: {
      seaUsTotal: { currentMa: null, voltageV: null, status: 'NO_DATA' },
      seaUsConverters: [
        { id: 'conv-1', name: 'Conv 1', currentMa: null, voltageV: null, status: 'NO_DATA' },
        { id: 'conv-2', name: 'Conv 2', currentMa: null, voltageV: null, status: 'NO_DATA' },
        { id: 'conv-3', name: 'Conv 3', currentMa: null, voltageV: null, status: 'NO_DATA' },
        { id: 'conv-4', name: 'Conv 4', currentMa: null, voltageV: null, status: 'NO_DATA' },
        { id: 'conv-5', name: 'Conv 5', currentMa: null, voltageV: null, status: 'NO_DATA' }
      ],
      bifrost: {
        outputVoltage: { pu1: null, pu2: null, status: 'NO_DATA' },
        outputCurrent: { pu1: null, pu2: null, status: 'NO_DATA' },
        puCurrent: { pu1: null, pu2: null, status: 'NO_DATA' },
        batteryVoltage: { pu1: null, pu2: null, status: 'NO_DATA' }
      }
    },
    siteCondition: [
      { id: 'kdt-1', locationGroup: 'CLS KAUDITAN', roomName: 'R. SEA-US', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'kdt-2', locationGroup: 'CLS KAUDITAN', roomName: 'R. Rectifier 1', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'kdt-3', locationGroup: 'CLS KAUDITAN', roomName: 'R. Rectifier 2', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'kdt-4', locationGroup: 'CLS KAUDITAN', roomName: 'R. NMS', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mdo-1', locationGroup: 'DC MDO CENTRUM', roomName: 'R. Data Center', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mdo-2', locationGroup: 'DC MDO CENTRUM', roomName: 'R. Rectifier', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mnh-1', locationGroup: 'CLS MANADO - MINAHASA', roomName: 'R. Co-Location', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mnh-2', locationGroup: 'CLS MANADO - MINAHASA', roomName: 'R. Rectifier A', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mnh-3', locationGroup: 'CLS MANADO - MINAHASA', roomName: 'R. Rectifier B', unitAc: '—', temperatureC: null, status: 'NO_DATA' },
      { id: 'mnh-4', locationGroup: 'CLS MANADO - MINAHASA', roomName: 'R. NMS', unitAc: '—', temperatureC: null, status: 'NO_DATA' }
    ],
    bbmGenset: [
      { id: 'bbm-1', locationName: 'CLS Kauditan', dailyTankLiters: null, mainTankLiters: null },
      { id: 'bbm-2', locationName: 'CLS Manado-Minahasa (Main Genset)', dailyTankLiters: null, mainTankLiters: null },
      { id: 'bbm-3', locationName: 'CLS Manado-Minahasa (Backup Genset)', dailyTankLiters: null, mainTankLiters: null }
    ],
    bmhSecurity: [
      { id: 'bmh-1', itemName: 'BMH SEA-US', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-2', itemName: 'BMH BIFROST', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-3', itemName: 'SEA-US Line 1', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-4', itemName: 'SEA-US Line 2', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-5', itemName: 'IGG Line 1', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-6', itemName: 'IGG Line 2', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-7', itemName: 'OSP Telin Seg 1', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-8', itemName: 'OSP Telin Seg 2', statusText: '—', status: 'NO_DATA' },
      { id: 'bmh-9', itemName: 'OSP Telin Seg 3', statusText: '—', status: 'NO_DATA' }
    ],
    onDuty: {
      nitManado: [],
      patroli: []
    },
    conclusion: ['Belum ada laporan yang dimuat. Silakan paste laporan operasional mentah di atas lalu klik "GENERATE DASHBOARD".'],
    nextFocus: ['Menunggu input laporan untuk merumuskan fokus tindak lanjut.'],
    evidences: {},
    requiresContext: [],
    unmatchedSegments: []
  };
}

/**
 * V2 Req #22/#49: setiap Generate menciptakan sesi baru.
 * Dipanggil masterParser di awal pipeline (bukan di UI) agar
 * seluruh fakta terekspor selalu punya session id yang jelas.
 */
export function createSessionMeta(previous?: ReportSessionMeta): ReportSessionMeta {
  const sessionId = `RPT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  return previous
    ? { sessionId, generatedAt: new Date().toISOString(), sourceSessionId: previous.sessionId }
  : { sessionId, generatedAt: new Date().toISOString() };
}

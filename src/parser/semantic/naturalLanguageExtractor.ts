/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Natural Language Report Extractor (Deterministic, No-Hallucination)
 *
 * Alur (sesuai requirement #7 / #15):
 *   INPUT TEXT -> SEGMENTATION -> ENTITY EXTRACTION -> PARAMETER EXTRACTION
 *   -> SITE/LOCATION MAPPING -> VALUE+UNIT EXTRACTION -> VALIDATION -> PATCH
 *
 * Aturan inti:
 * - Negation-aware: "Tidak ada pekerjaan pihak ke-3" != "Ada pekerjaan pihak ke-3".
 * - Tidak ada default data: hanya teks yang benar-benar diberikan user yang
 *   menghasilkan fakta. Segmen tanpa makna operasional -> unmatchedSegments.
 * - Context session eksplisit (currentSite/currentRoom) hanya dipakai bila
 *   dibuat oleh input sebelumnya, dan selalu ditandai confidence lebih rendah.
 * - Nilai di luar rentang fisik masuk akal ditolak (invalid), bukan dipaksa masuk.
 */

import { runTextRecoveryPipeline } from '../recovery/textRecovery';
import { resolveSite, canonicalToLegacy } from '../vocabulary/siteRegistry';
import { extractDocumentContext, resolveWeatherFromText, DocumentContext } from './documentContext';

// -------------------------------------------------------------
// TIPE
// -------------------------------------------------------------

export type FactKind =
  | 'TEMPERATURE'
  | 'HUMIDITY'
  | 'THIRD_PARTY'
  | 'WEATHER'
  | 'GENSET_STATUS'
  | 'BATTERY_STATUS'
  | 'FUEL_LITERS'
  | 'GENSET_FUEL'
  | 'CONVERTER_STATUS'
  /** V2.1: deklarasi site eksplisit tanpa metrik ("CLS Manado Minahasa") —
   *  audit trail context; TIDAK dipetakan ke section dashboard mana pun. */
  | 'SITE_CONTEXT'
  // IMPROVEMENT 2 (Req #1): observasi NON-NUMERIK yang bermakna operasional.
  | 'INCIDENT'            // kebakaran / cable break / alarm / banjir ...
  | 'CONDITION'           // kondisi terpantau (kelembapan tinggi, ruangan lembab)
  | 'FINDING'             // temuan patroli/inspeksi (BMH kotor, patok retak)
  | 'HAZARD'              // bahaya / risiko ("bahaya kelembapan tinggi")
  | 'ACTION'              // monitoring / mitigasi / perbaikan / follow-up
  | 'STATUS'              // status perangkat (PAC 1 Working, UPS normal)
  | 'ACTIVITY_STATUS'     // status aktivitas/pekerjaan (planned..closed)
  | 'SAFETY'              // safety/permit observation (domain O)
  | 'EQUIPMENT_REFERENCE' // entity dirujuk tanpa status ("PAC 1 dan PAC 2");
                          // TANPA status karangan — jujur "status unknown".
  | 'ACTIVITY'            // aktivitas operasional bebas (penggalian, pengecekan, patroli)
                          // tanpa status/nilai — disimpan sebagai preliminary info.

export type SiteId = 'KAUDITAN' | 'MANADO_MINAHASA' | 'DC_MDO_CENTRUM';

export interface ExtractedFact {
  kind: FactKind;
  site?: SiteId;            // undefined = tidak disebut (tidak boleh ditebak)
  room?: string;            // canonical: MMR, NMS, SEA-US, RECTIFIER 1, ...
  value?: number | null;    // null = disebut tanpa angka (NEED VALUE)
  unit?: string;
  /** IMPROVEMENT 2: equipment terdeteksi ("BMH", "PAC 1", "Genset Backup") */
  equipment?: string;
  /** THIRD_PARTY: true = aktivitas terdeteksi, false = tidak ada aktivitas */
  thirdPartyPresent?: boolean;
  confidence: number;
  rawSegment: string;
  requiresContext: boolean; // site/room tidak diketahui -> REQUIRES CONTEXT
  contextMissing?: 'SITE' | 'ROOM' | 'VALUE';
  fromContext?: boolean;    // site/room diikat dari session context
  invalid?: boolean;        // nilai di luar rentang fisik -> ditolak validator
  needsReview?: boolean;    // V2 Req #26: flag internal (tidak tampil di export)
}

export interface ExtractionContext {
  /** V2: site level-DOKUMEN hasil Document Context Engine — diwariskan ke semua fakta.
   *  HANYA aktif untuk laporan single-site (dokumen multi-site dilarang inherit
   *  untuk mencegah kebocoran antar-section — no leakage). */
  docSite?: SiteId;
  docSiteConfidence?: number;
  docSiteSource?: 'HEADER' | 'BODY';
  /** Legacy session context antar-generate (App) — prioritas di BAWAH docSite. */
  currentSite?: SiteId;
  currentRoom?: string;
}

export interface ExtractionResult {
  facts: ExtractedFact[];
  segmentCount: number;
  unmatchedSegments: string[];
  context: ExtractionContext; // context terbaru setelah input ini
  /** Kontradiksi: entity sama (site+room+metric), nilai beda (Requirement #27) */
  conflicts: DataConflictItem[];
}

export interface DataConflictItem {
  site?: SiteId;
  room?: string;
  kind: FactKind;
  valueA: number;
  valueB: number;
  segmentA: string;
  segmentB: string;
}

// -------------------------------------------------------------
// KAMUS ROOM (site kini via canonical siteRegistry — Requirement #5/#70)
// -------------------------------------------------------------

const ROOM_PATTERNS: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: 'MMR', patterns: [/\bmmr\b/i, /\bmain\s*machine\s*room\b/i] },
  { canonical: 'NMS', patterns: [/\bnms\b/i, /\br\.\s*nms\b/i] },
  // "SEA-US" telanjang juga dikenali: segmenter membelah "R." (huruf+titik+spasi)
  // dan format laporan nyata kadang menulis "SEA-US: ..." tanpa prefix R.
  { canonical: 'SEA-US', patterns: [/\br\.\s*sea\s*-?\s*us\b/i, /\broom\s*sea\s*-?\s*us\b/i, /\bsea\s*-?\s*us\b/i] },
  { canonical: 'RECTIFIER 1', patterns: [/\br\.?\s*rectifier\s*1\b/i, /\brectifier\s*1\b/i] },
  { canonical: 'RECTIFIER 2', patterns: [/\br\.?\s*rectifier\s*2\b/i, /\brectifier\s*2\b/i] },
  { canonical: 'RECTIFIER A', patterns: [/\br\.?\s*rectifier\s*a\b/i, /\brectifier\s*a\b/i] },
  { canonical: 'RECTIFIER B', patterns: [/\br\.?\s*rectifier\s*b\b/i, /\brectifier\s*b\b/i] },
  { canonical: 'RECTIFIER', patterns: [/\br\.?\s*rectifier\b/i, /\brectifier\b/i] },
  { canonical: 'DATA CENTER', patterns: [/\br\.?\s*data\s*center\b/i, /\bdata\s*center\b/i] },
  { canonical: 'CO-LOCATION', patterns: [/\bco\s*-?\s*location\b/i, /\bcolo\b/i] }
];

// -------------------------------------------------------------
// SEGMENTASI (multi-laporan dalam satu input)
// -------------------------------------------------------------

export function segmentReportText(rawText: string): string[] {
  const recovery = runTextRecoveryPipeline(rawText);
  const text = recovery.cleanedText;

  const rawSegments = text
    .split(/\n+/) // baris baru = pemisah kuat
    .flatMap(line =>
      // Pemisah kalimat: titik/koma-titik/semicolon/bullet diikuti spasi.
      // Desimal ("13.2", "2.500") aman karena tidak ada spasi setelah titik.
      line.split(/(?:[;•]|(?<!\d)-)\s+|(?<![Rr])\.\s+(?=\S)/)
    )
    .flatMap(seg =>
      // Pemisah klausa bebas: koma diikuti keyword metrik/entitas -> klausa baru
      // (mencegah satu segmen memuat suhu + humidity sekaligus, yang akan
      //  kehilangan salah satu). Koma desimal ("2,750") aman: tidak ada spasi.
      seg.split(/,\s+(?=(?:suhu|temp|temperature|humidity|kelembapan|kelembaban|bank|rectifier|pac|\bac\b|genset|bbm|solar|mmr|nms|ruangan|battery|baterai)\b)/i)
    )
    // Buang bullet/nomor urut TANPA melahap nilai numerik ("31°C di..." tetap utuh):
    // - bullet: karakter non-digit di awal
    // - numbering: digit HANYA jika diikuti titik/kurung + spasi ("1. item")
    .map(s => s
      .replace(/^[\s*•\-–—]+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .trim())
    .filter(s => s.length > 1);

  return rawSegments;
}

// -------------------------------------------------------------
// HELPER ENTITY
// -------------------------------------------------------------

/**
 * Site resolution via canonical registry (Requirement #5, #59-60):
 * exact alias dulu, lalu fuzzy typo DENGAN context evidence.
 * Fuzzy hanya boleh aktif bila segmen punya sinyal operasional lain
 * (metrik/ruangan/angka) — mencegah "abc 31" dipaksa jadi site (#65).
 */
function detectSite(seg: string): { site?: SiteId; confidence: number; fuzzy?: boolean } {
  // Hitung context evidence: ruangan dikenal + sinyal metrik/angka
  const roomHit = detectRoomBase(seg);
  const metricHit = /(suhu|temp|panas|dingin|derajat|°|dbm|pihak|party|genset|battery|bbm|solar|kelembaban|humidity|%)/i.test(seg);
  const numberHit = /\d/.test(seg);
  const evidence = (roomHit ? 1 : 0) + (metricHit ? 1 : 0) + (numberHit ? 1 : 0);

  const res = resolveSite(seg, evidence);
  if (res.siteId && res.method === 'EXACT_ALIAS') {
    // "manado" polos (tanpa Minahasa/MaMi/CLS) = kata umum wilayah, BUKAN site
    // laporan. Jangan jadikan site -> docSite inheritance tetap berlaku.
    const isWeak = /\bmanado\b/i.test(seg) && !/minahasa|mami|cls/i.test(seg);
    if (isWeak) return { confidence: 0 };
    return { site: canonicalToLegacy(res.siteId), confidence: res.confidence };
  }
  if (res.siteId && res.method === 'FUZZY_CONTEXT') {
    // Typo dipulihkan secara kontekstual — confidence lebih rendah + penanda review
    return { site: canonicalToLegacy(res.siteId), confidence: Math.min(res.confidence, 0.72), fuzzy: true };
  }
  return { confidence: 0 };
}

/** Deteksi room dasar (dipakai detectSite utk evidence & pipeline utama) */
function detectRoomBase(seg: string): boolean {
  return /\b(mmr|nms|rectifier|sea\s*-?\s*us|data\s*center|co\s*-?\s*location|colo|battery\s*room)\b/i.test(seg);
}

/**
 * Normalisasi angka-kata Indonesia (Requirement #21):
 * "tiga puluh satu" -> 31. Hanya rentang aman 0-199.
 */
const ID_UNITS: Record<string, number> = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7,
  delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, duabelas: 12, tigabelas: 13,
  empatbelas: 14, limabelas: 15, enambelas: 16, tujuhbelas: 17, delapanbelas: 18,
  sembilanbelas: 19, 'dua puluh': 20, 'tiga puluh': 30, 'empat puluh': 40,
  'lima puluh': 50, 'enam puluh': 60, 'tujuh puluh': 70, 'delapan puluh': 80,
  'sembilan puluh': 90, seratus: 100
};

export function normalizeNumberWords(seg: string): { text: string; value?: number } {
  const lower = seg.toLowerCase();
  // Komposit "tiga puluh satu" -> 31 (diproses sebelum kata tunggal)
  for (const [tensWord, tensVal] of Object.entries(ID_UNITS)) {
    if (!tensWord.includes(' puluh')) continue;
    const re = new RegExp(tensWord + '\\s+(\\w+)');
    const m = lower.match(re);
    if (m && ID_UNITS[m[1]] !== undefined && ID_UNITS[m[1]] < 10) {
      const value = tensVal + ID_UNITS[m[1]];
      return { text: seg.replace(re, String(value)), value };
    }
  }
  // Kata tunggal ("lima" -> 5)
  for (const [word, val] of Object.entries(ID_UNITS)) {
    const re = new RegExp('\\b' + word + '\\b');
    if (re.test(lower)) {
      return { text: seg.replace(re, String(val)), value: val };
    }
  }
  return { text: seg };
}

function detectRoom(seg: string): { room?: string; confidence: number } {
  // 1. Ruangan umum/aparat ber-­room yang mungkin belum ada di knowledge base
  //    (Requirement #22/#23/#66: "Battery Room C" = NEW ENTITY, bukan dibuang).
  //    V2.1 FIX (Master #5): sufiks HANYA huruf — "Battery Room 24" berarti
  //    ruangan "Battery Room" + NILAI 24, bukan ruangan baru bernama "Battery Room 24".
  const genericRoom = seg.match(
    /\b((?:battery|power|control|equipment|transmission|server)\s+room(?:\s+[a-z]+)?|room\s+[a-z]+)\b/i
  );
  if (genericRoom) {
    return { room: genericRoom[1].replace(/\s+/g, ' ').trim(), confidence: 0.85 };
  }

  // 2. Ruangan canonical (knowledge base)
  for (const entry of ROOM_PATTERNS) {
    if (entry.patterns.some(p => p.test(seg))) {
      return { room: entry.canonical, confidence: 0.95 };
    }
  }
  return { confidence: 0 };
}

/**
 * Angka pertama dalam segmen (dukung desimal koma & titik).
 * V2.1 FIX: ribuan Indonesia ber-titik ("8.000", "12.000") -> 8000/12000 —
 * bukan desimal 8.0/12.0 (root cause BBM main tank terbaca 8 L).
 */
function extractNumber(seg: string): { value: number; raw: string } | null {
  const m = seg.match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const s = m[0];
  let value: number;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    value = parseFloat(s.replace(/\./g, '')); // ribuan: 8.000 -> 8000
  } else {
    value = parseFloat(s.replace(',', '.')); // desimal koma: 13,2 -> 13.2
  }
  return Number.isNaN(value) ? null : { value, raw: m[0] };
}

const TEMP_HINT = /(suhu|temperatur|temperature|\btemp\b|panas|dingin|derajat|°\s*c|\d\s*c\b|\bc\b(?=\s*\d)|celsius|celcius)/i;
/** V2 Req #19: typo umum "temprature" + varian penulisan lain. */
const TEMP_HINT_TYPO = /tempratur|temprature|tempreture|temperture|temperatur\b/i;
const HUMIDITY_HINT = /(kelembaban|kelembapan|humidity|\brh\b)/i;

// -------------------------------------------------------------
// NEGATION-AWARE THIRD-PARTY DETECTION (Bug #2)
// -------------------------------------------------------------

const THIRD_PARTY_KEYWORD =
  /(pihak\s*ke\s*[-–—]?\s*(3|tiga|3rd)|pihak\s*ketiga|3rd\s*party|third\s*party|kontraktor|aktivitas\s*eksternal|pekerjaan\s*(pihak|eksternal|luar))/i;

/** Kata negasi yang membalik makna keberadaan. */
const NEGATION_CUES = /\b(tidak|belum|nihil|tanpa|bukan|no|tidak\s*ada|belum\s*ada)\b/i;

/** Kata keberadaan yang menegaskan aktivitas berlangsung. */
const PRESENCE_CUES = /\b(terdapat|ditemukan|menemukan|terdeteksi|ada|sedang|berlangsung|menggunakan)\b/i;

export function extractThirdPartyStatus(seg: string): ExtractedFact | null {
  const kwMatch = seg.match(THIRD_PARTY_KEYWORD);
  if (!kwMatch) return null;

  const kwIndex = kwMatch.index ?? 0;
  // Jendela konteks sebelum keyword: negasi harus mendahului frasa pihak ke-3
  const windowBefore = seg.slice(Math.max(0, kwIndex - 45), kwIndex);
  const segmentBefore = seg.slice(0, kwIndex);

  const negated =
    NEGATION_CUES.test(windowBefore) ||
    /^\s*(tidak|belum|nihil|tanpa)\b/i.test(seg); // kalimat dibuka negasi

  if (negated) {
    return {
      kind: 'THIRD_PARTY',
      thirdPartyPresent: false,
      confidence: 0.95,
      rawSegment: seg,
      requiresContext: false
    };
  }

  if (PRESENCE_CUES.test(segmentBefore) || PRESENCE_CUES.test(seg)) {
    return {
      kind: 'THIRD_PARTY',
      thirdPartyPresent: true,
      confidence: 0.9,
      rawSegment: seg,
      requiresContext: false
    };
  }

  // Pernyataan keberadaan tanpa verb eksplisit:
  // "Pekerjaan pihak ke-3 di sekitar area CLS." -> aktivitas ada (confidence moderat)
  return {
    kind: 'THIRD_PARTY',
    thirdPartyPresent: true,
    confidence: 0.7,
    rawSegment: seg,
    requiresContext: false
  };
}

// -------------------------------------------------------------
// TEMPERATURE / HUMIDITY / LAINNYA
// -------------------------------------------------------------

/**
 * V27 (Req #2): hilangkan SEMUA token nama ruangan dari segmen.
 * Dipakai untuk membedakan "R. Rectifier 1" (HEADING — angka 1 = penomoran
 * ruangan, bukan nilai metrik) dari "R. SEA-US 19" (nilai 19 setelah nama room).
 */
function stripRoomTokens(seg: string): string {
  let out = seg;
  for (const entry of ROOM_PATTERNS) {
    for (const p of entry.patterns) {
      out = out.replace(new RegExp(p.source, 'gi'), ' ');
    }
  }
  return out
    .replace(/\b((?:battery|power|control|equipment|transmission|server)\s+room(?:\s+[a-z]+)?|room\s+[a-z0-9]+)\b/gi, ' ')
    .replace(/\b(rectifier|battery|nms|mmr|pac|conv(?:erter)?|pu|fp|line|seg(?:men)?|ruas)\s+\d+\b/gi, ' ')
    .replace(/\br\.?\s*/gi, ' ')
    .trim();
}

/**
 * V27 (Req #2): nomor heading/list/penomoran entity TIDAK BOLEH dianggap nilai
 * metrik ("Rectifier 1", "Conv 2", "Line 3", "PU 1"). Bila seluruh angka pada
 * segmen adalah bagian dari nama entity → bukan data.
 */
function isEntityNumberingOnly(seg: string): boolean {
  const s = seg.replace(/[*:]+/g, ' ').replace(/\s+/g, ' ').trim();
  const residual = stripRoomTokens(s);
  if (/\d/.test(residual)) return false; // masih ada angka di luar nama room → nilai
  // Angka hanya pada nama entity (rectifier/conv/line/pac/fp/pu + room generic)
  return /^(r\.?\s*)?((?:rectifier|battery|nms|mmr|pac)\s+(?:room\s*)?\d+|rectifier\s*[a-z]|conv(?:erter)?\s*\d+|line\s*\d+|pac\s*\d+|ac\s*\d+|fp\d+|pu\s*\d+|seg(?:men)?\s*\d+|ruas\s*\d+)$/i.test(s);
}

function extractEnvironmentFact(seg: string, force?: 'TEMP' | 'HUM'): ExtractedFact | null {
  const isTemp = force === 'TEMP' ? true : force === 'HUM' ? false : (TEMP_HINT.test(seg) || TEMP_HINT_TYPO.test(seg));
  const isHum = force === 'HUM' ? true : force === 'TEMP' ? false : HUMIDITY_HINT.test(seg);

  // V2 (Req #2/#18): "MMR 31" — angka telanjang setelah ruangan dikenal
  // dianggap suhu ruangan (domain corpus: satu-satunya metrik numerik room).
  // DIGUNAKAN bila segmen memuat satuan metrik lain (%, dBm, mA, V, km, liter)
  // agar "MMR 31%"/"MMR -12 dBm" tidak salah telan sebagai suhu.
  // V27 (Req #2): heading/penomoran entity ("Rectifier 1") TIDAK jadi nilai.
  if (!isTemp && !isHum) {
    const roomFirst = detectRoomBase(seg);
    const num = extractNumber(seg);
    const hasOtherUnit = /%|dbm|\bmA\b|\bV\b|\bkm\b|\bliter\b|\bL\b/i.test(seg);
    if (roomFirst && num && !hasOtherUnit && num.value >= -20 && num.value <= 100) {
      if (isEntityNumberingOnly(seg)) return null; // heading/list number, bukan data
      // "Co Location 2nd Floor" / "3rd Floor" -> nomor lantai, bukan suhu.
      if (/\b\d+(?:st|nd|rd|th)\b|\bfloor\b/i.test(seg)) return null;
      return {
        kind: 'TEMPERATURE',
        value: num.value,
        unit: '°C',
        confidence: 0.7, // lebih rendah: tanpa unit eksplisit
        rawSegment: seg,
        requiresContext: false
      };
    }
    return null;
  }

  // V2 FIX ROOT-CAUSE: nilai = angka yang TERIKAT UNIT suhu/humidity
  // ("R. Rectifier 1: PAC 1 | PAC 2 | 22 °C" -> 22, BUKAN digit "1" pada
  // nama ruangan/PAC). Fallback angka pertama hanya bila tak ada unit
  // ("MMR 31", "temprature 31").
  const unitNum = force === 'HUM'
    ? seg.match(/(\d+(?:[.,]\d+)?)\s*(?:%|\brh\b)/i)
    : force === 'TEMP'
      ? seg.match(/(\d+(?:[.,]\d+)?)\s*(?:°\s*C\b|C\b|derajat|celcius|celsius)/i)
      : seg.match(/(\d+(?:[.,]\d+)?)\s*(?:°\s*C\b|C\b|derajat|celcius|celsius|%|\brh\b)/i);
  const num2 = unitNum
    ? { value: parseFloat(unitNum[1].replace(',', '.')), raw: unitNum[1] }
    : extractNumber(seg.replace(/\b(rectifier|pac|ac|conv(?:erter)?|line|seg(?:men)?|ruas|pu|fp)\s*\d+[a-z]?\b/gi, ' '));

  const num = extractNumber(seg);
  const hasTempUnit = /(?:°\s*|deg|derajat|celcius|celsius|\bC\b)/i.test(seg);
  const hasPctUnit = /%|\brh\b/i.test(seg);

  // Validasi rentang fisik (validator anti-hallucination)
  const invalid = isTemp
    ? num2 !== null && (num2.value < -20 || num2.value > 100)
    : num2 !== null && (num2.value < 0 || num2.value > 100);

  const kind: FactKind = isTemp && !isHum ? 'TEMPERATURE' : isHum ? 'HUMIDITY' : 'TEMPERATURE';
  const unit = isHum ? '%' : '°C';

  // "30C" / "30 C" (tanpa simbol derajat) dihitung sebagai suhu eksplisit
  // Nilai tanpa angka: "MMR panas." -> NEED VALUE, bukan angka karangan
  if (!num2) {
    return {
      kind,
      value: null,
      unit,
      confidence: 0.6,
      rawSegment: seg,
      requiresContext: true,
      contextMissing: 'VALUE',
      invalid: false
    };
  }

  // Confidence: unit eksplisit > kata sifat ("panas sekitar 30") > angka telanjang
  let confidence = 0.85;
  if (hasTempUnit || hasPctUnit) confidence = 0.95;
  else if (/panas|dingin|sekitar|naik|turun/i.test(seg)) confidence = 0.8;
  else if (!TEMP_HINT.test(seg)) confidence = 0.5; // angka tanpa petunjuk suhu sama sekali

  return {
    kind,
    value: num2.value,
    unit,
    confidence,
    rawSegment: seg,
    requiresContext: false,
    invalid
  };
}

/**
 * V2 Req #7 — Semantic mapping BBM/bahan bakar/fuel/diesel/solar/isi BBM/stok BBM
 * -> equipment GENSET, metric FUEL_LEVEL. "BBM genset 500 L", "500 L BBM genset",
 * "solar genset 500 liter" -> GENSET_FUEL value 500 unit L.
 * BARIS TELANJANG ("500 liter") TANPA kata fuel TIDAK dianggap fuel di level
 * segmen; konsumen dapat memutuskannya dengan context DOKUMEN via
 * `docHasFuelContext` (mis. dokumen penuh kata BBM/genset/tank).
 */
/**
 * V27 (Req #5): parent-child section — cek apakah segmen-segmen SETELAH `idx`
 * mengandung nilai environment nyata (child lines). Dipakai agar label parent
 * ("Air Conditioner Temperature :") yang diikuti child ber-nilai tidak jatuh
 * jadi NEED VALUE palsu.
 */
function lookaheadHasEnvironmentValue(segments: string[], idx: number): boolean {
  for (let k = idx + 1; k < Math.min(idx + 5, segments.length); k++) {
    const child = normalizeNumberWords(segments[k]).text;
    // Section berubah → window parent berakhir
    if (/^[a-z]\.?\s*lokasi|^kesimpulan|^next\s*focus|on\s*duty|^bbm|genset\b/i.test(child)) return false;
    const cf = extractEnvironmentFact(child);
    if (cf && cf.value !== null && cf.value !== undefined) return true;
  }
  return false;
}

function extractFuelFact(seg: string, docHasFuelContext = false): ExtractedFact | null {
  const fuelWord = seg.match(/\b(bbm|solar|fuel|diesel|bahan\s*bakar|tangki|tank)\b/i);
  const gensetWord = /\bgenset\b/i.test(seg);
  const hasLiter = /\b\d+(?:[.,]\d+)?\s*(?:l|liter|liters?|ltr)\b/i.test(seg);
  if (!fuelWord && !gensetWord && !(docHasFuelContext && hasLiter)) return null;
  const num = extractNumber(seg);
  if (!num || !hasLiter) return null;
  if (num.value < 0 || num.value > 200000) return null; // validator rentang fisik

  const isGensetFuel = gensetWord || !!fuelWord;
  return {
    kind: isGensetFuel ? 'GENSET_FUEL' : 'FUEL_LITERS',
    value: num.value,
    unit: 'L',
    confidence: 0.9,
    rawSegment: seg,
    // V2.1 (Master #5/#6): fuel = atribut EQUIPMENT (genset), bukan properti site —
    // persis seperti CONVERTER_STATUS yang site-agnostik. Site TETAP diisi bila
    // diketahui (inheritance), tapi ketiadaan site TIDAK menjadikan fakta ini
    // REQUIRES CONTEXT (datanya valid untuk ditampilkan di level genset).
    requiresContext: false
  };
}

function extractStatusFacts(seg: string): ExtractedFact | null {
  // Genset / Battery status sederhana tanpa angka
  if (/\bgenset\b/i.test(seg)) {
    const st = /standby|siaga/i.test(seg)
      ? 'STANDBY'
      : /running|jalan|on\b/i.test(seg)
      ? 'RUNNING'
      : /normal/i.test(seg)
      ? 'NORMAL'
      : null;
    if (st) {
      return { kind: 'GENSET_STATUS', value: null, unit: st, confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
  }
  if (/\b(battery|baterai|batre)\b/i.test(seg)) {
    if (/abnormal/i.test(seg)) {
      return { kind: 'BATTERY_STATUS', value: null, unit: 'ABNORMAL', confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
    if (/normal/i.test(seg)) {
      return { kind: 'BATTERY_STATUS', value: null, unit: 'NORMAL', confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
  }
  return null;
}

/**
 * V2 Req #8 — Converter status ("Conv normal", "Conv 2 unit normal").
 * Dalam corpus NIT, "Conv" = converter Power Feed PFE SEA-US (Conv 1-5).
 * SITE-AGNOSTIK: konverter milik PFE (perangkat), bukan milik site —
 * persis seperti BIFROST/SEA-US channel yang tidak di-bind ke site.
 * Nilai (jika ada) = nomor converter; unit = status kanonikal.
 */
export function extractConverterStatus(seg: string): ExtractedFact | null {
  const m = seg.match(/\bconv(?:erter)?\s*(\d)?\b/i);
  if (!m) return null;
  const norm = seg.toLowerCase();
  const st = /normal/i.test(norm)
    ? 'NORMAL'
    : /(fault|gangguan|trip|down|mati)/i.test(norm)
    ? 'FAULT'
    : /(standby|siaga)/i.test(norm)
    ? 'STANDBY'
    : null;
  if (!st) return null;
  return {
    kind: 'CONVERTER_STATUS',
    value: m[1] ? parseInt(m[1], 10) : null,
    unit: st,
    confidence: 0.9,
    rawSegment: seg,
    requiresContext: false
  };
}

/**
 * Weather fact (V2 Req #10): label "cuaca/weather" ATAU kata cuaca standalone
 * ("berawan", "cerah berawan") pada segmen pendek. Dipetakan ke controlled
 * vocabulary di documentContext. Tanpa label & tanpa kata cuaca = tidak ada fakta
 * (angka metrik lain tidak boleh tertelan sebagai cuaca).
 */
function extractWeatherFact(seg: string): ExtractedFact | null {
  const m = seg.match(/\b(?:cuaca|weather)\b[^]*?\b(cerah|berawan|hujan|mendung|panas|berangin|sumbang)\b/i);
  if (m) {
    return { kind: 'WEATHER', value: null, unit: m[1].toUpperCase(), confidence: 0.9, rawSegment: seg, requiresContext: false };
  }
  // Standalone: segmen pendek yang SELURUHNYA kata cuaca ("berawan", "Cerah Berawan")
  const isShortWeather = seg.length <= 30 && !/\d/.test(seg);
  if (isShortWeather) {
    const resolved = resolveWeatherFromText(seg);
    if (resolved && resolved.raw.toLowerCase() === seg.trim().toLowerCase().replace(/^cuaca\s+/i, '')) {
      return { kind: 'WEATHER', value: null, unit: resolved.label.toUpperCase(), confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
  }
  return null;
}

// -------------------------------------------------------------
// IMPROVEMENT 2 (Req #1/#2): ANALISIS BERLAPIS — OBSERVASI NON-NUMERIK
// Vokabular operational knowledge corpus (contoh inputan laporan tim).
// Urutan resolusi: clause/phrase -> entity+context -> meaning -> target.
// TIDAK mensyaratkan nilai numerik; TIDAK mengarang status/severity.
// -------------------------------------------------------------

/** Kejadian/incident kanonikal (corpus: kebakaran, cable break, alarm, dll). */
const INCIDENT_VOCAB: Array<{ canonical: string; re: RegExp; label: string }> = [
  { canonical: 'FIRE',         re: /kebakaran|\bfire\b|kebakaran\s*hutan/i, label: 'Kebakaran' },
  { canonical: 'CABLE_BREAK',  re: /kabel\s*putus|cable\s*break|fiber\s*break|\bputus\b/i, label: 'Kabel Putus / Break' },
  { canonical: 'FAULT',        re: /shunt\s*fault|short\s*fault|\bfault\b|gangguan/i, label: 'Gangguan / Fault' },
  { canonical: 'ALARM',        re: /\balarm\b/i, label: 'Alarm' },
  { canonical: 'FLOOD',        re: /\bbanjir\b|genangan/i, label: 'Banjir' },
  { canonical: 'LANDSLIDE',    re: /\blongsor\b/i, label: 'Longsor' },
  { canonical: 'LIGHTNING',    re: /\bpetir\b|sambaran\s*petir/i, label: 'Sambaran Petir' },
  { canonical: 'THEFT',        re: /pencurian|vandalisme/i, label: 'Pencurian / Vandalisme' }
];

/** Kondisi/temuan fisik kanonikal — TANPA nilai karangan (Req #3). */
const CONDITION_VOCAB: Array<{ canonical: string; re: RegExp; label: string }> = [
  { canonical: 'HIGH_HUMIDITY', re: /kelembapa?[a-z]*\s*(?:yang\s*)?tinggi|kelembaban\s*tinggi|\blembab\b|\blembap\b|\bhumid\b/i, label: 'Kelembapan Tinggi' },
  { canonical: 'LOW_HUMIDITY',  re: /kelembapa?[a-z]*\s*rendah|kelembaban\s*rendah/i, label: 'Kelembapan Rendah' },
  { canonical: 'DIRTY',         re: /\bkotor\b/i, label: 'Kotor' },
  { canonical: 'DUSTY',         re: /berdebu|\bdebu\b/i, label: 'Berdebu' },
  { canonical: 'RUSTY',         re: /berkarat|\bkarat\b/i, label: 'Berkarat' },
  { canonical: 'CRACKED',       re: /\bretak\b/i, label: 'Retak' },
  { canonical: 'DAMAGED',       re: /\brusak\b|pecah|berlubang|tidak\s*berfungsi|malfungsi|\berror\b/i, label: 'Rusak / Tidak Berfungsi' },
  { canonical: 'LEAK',          re: /\bbocor\b/i, label: 'Bocor' }
];

/** Kata hazard/risk (Req #1: RISK/HAZARD layer). */
const HAZARD_CUE = /\bbahaya\b|risiko|hazard|danger|waspada|ancaman/i;

/** Action/mitigation kanonikal (Req #1: ACTION/MITIGATION layer). */
const ACTION_VOCAB: Array<{ canonical: string; re: RegExp }> = [
  { canonical: 'MONITORING',   re: /\bmonitoring\b|\bmonitor\b|pantau|pemantauan|pengawasan/i },
  { canonical: 'MITIGATION',   re: /mitigasi|pemadaman|membasahi|pembasahan/i },
  { canonical: 'REPAIR',       re: /perbaikan|perbaiki|\brepair\b/i },
  { canonical: 'FOLLOW_UP',    re: /follow[\s-]*up|tindak\s*lanjut|lanjuti/i },
  { canonical: 'COORDINATION', re: /koordinasi|koordinir|berkoordinasi/i },
  { canonical: 'UPDATE',       re: /\bupdate\b/i },
  { canonical: 'EVALUATION',   re: /evaluasi|tinjau\s*kembali/i },
  { canonical: 'MAINTENANCE',  re: /maintenance|perawatan|servis|pembersihan|dibersihkan|membersihkan/i },
  { canonical: 'REPLACEMENT',  re: /penggantian|diganti|mengganti|pemasangan|dipasang|memasang|\binstall\b/i },
  { canonical: 'VERIFICATION', re: /verifikasi|pengecekan|pemeriksaan|cross-?check|\botdr\b/i }
];

/**
 * Entity perangkat ber-unit (PAC 1, AC B, SPLIT AC A).
 * Dipakai untuk STATUS (dengan kata status) & EQUIPMENT_REFERENCE (tanpa status).
 * Catatan: conv/pu/rectifier/ups sengaja TIDAK masuk — conv/pu ditangani parser
 * PFE numerik, dan "Rectifier 1" pada ALPRO adalah HEADING ruangan (bukan
 * referensi perangkat; memasukkannya bikin room context bocor).
 */
const EQUIPMENT_UNIT_RE = /\b(pac|split\s*ac|ac)\s*(\d+|[a-d])\b/gi;
const STATUS_WORD_RE = /\b(working|standby|stanby|normal|abnormal|down|trip|fault|mati|jalan|siaga|on|off)\b/i;

function canonicalEquipmentStatus(raw: string): string {
  const s = raw.toLowerCase();
  if (/working|jalan|\bon\b/.test(s)) return 'WORKING';
  if (/standby|stanby|siaga/.test(s)) return 'STANDBY';
  if (/abnormal/.test(s)) return 'ABNORMAL';
  if (/normal/.test(s)) return 'NORMAL';
  if (/down|trip|fault|mati/.test(s)) return 'DOWN';
  return raw.toUpperCase();
}

/**
 * INCIDENT (Req #1/#3): "kebakaran cls kauditan" -> INCIDENT FIRE @ KAUDITAN.
 * Tanpa severity karangan — kejadian yang dilaporkan itu yang dicatat.
 */
export function extractIncidentFact(seg: string): ExtractedFact | null {
  // FAULT level-PERANGKAT ("Conv 3 fault") bukan INCIDENT — itu domain
  // CONVERTER_STATUS/STATUS. Incident fault = level sistem/subsea.
  const isEquipmentScopedFault = /\b(conv(?:erter)?\s*\d*|pfe|rectifier\s*[\da-z]?|pac\s*\d*|ups)\b/i.test(seg);
  for (const v of INCIDENT_VOCAB) {
    if (v.canonical === 'FAULT' && isEquipmentScopedFault) continue;
    if (v.re.test(seg)) {
      return {
        kind: 'INCIDENT',
        value: null,
        unit: v.canonical,
        confidence: 0.92,
        rawSegment: seg,
        requiresContext: false
      };
    }
  }
  return null;
}

/**
 * CONDITION / FINDING (Req #1/#3): "bmh kotor site kauditan" -> FINDING DIRTY;
 * "kelembapan tinggi di MMR" -> CONDITION HIGH_HUMIDITY (TANPA % karangan).
 * FINDING bila entity-nya aset luar/bmh/patroli; CONDITION bila room/perangkat.
 */
export function extractConditionFact(seg: string): ExtractedFact | null {
  for (const v of CONDITION_VOCAB) {
    if (v.re.test(seg)) {
      const isFinding = /\b(bmh|gembok|patok|kabel|cable|tower|menara|pagar|marka|rute|route|cctv|apar)\b/i.test(seg);
      // Designator BMH hanya digit/huruf A-D ("BMH 1", "BMH A") — JANGAN menyerap
      // kata kondisi berikutnya ("bmh kotor" → equipment "BMH", bukan "BMH KOTOR").
      const equipM = seg.match(/\b(bmh(?:\s+\d+|\s+[a-d])?)\b/i);
      return {
        kind: isFinding ? 'FINDING' : 'CONDITION',
        value: null,
        unit: v.canonical,
        equipment: equipM ? equipM[1].toUpperCase() : undefined,
        confidence: 0.88,
        rawSegment: seg,
        requiresContext: false
      };
    }
  }
  return null;
}

/**
 * HAZARD (Req #3): "bahaya kelembapan tinggi di ruangan rectifier cls kauditan"
 * -> HAZARD HIGH_HUMIDITY @ RECTIFIER @ KAUDITAN — tanpa % karangan.
 * Metric bahaya diambil dari clause yang sama (incident/condition di dalamnya);
 * bila tidak ditemukan -> GENERIC (tidak mengarang).
 */
export function extractHazardFact(seg: string): ExtractedFact | null {
  if (!HAZARD_CUE.test(seg)) return null;
  const cond = extractConditionFact(seg);
  const inc = extractIncidentFact(seg);
  const unit = inc?.unit ?? cond?.unit ?? 'GENERIC';
  const equipM = seg.match(/\b(bmh(?:\s+\d+|\s+[a-d])?|pac\s*\d+|rectifier(?:\s*\d+|\s*[a-d])?|genset(?:\s*\w+)?)\b/i);
  return {
    kind: 'HAZARD',
    value: null,
    unit,
    equipment: equipM ? equipM[1].toUpperCase() : undefined,
    confidence: 0.85,
    rawSegment: seg,
    requiresContext: false
  };
}

/**
 * ACTIVITY STATUS (Iteration 3): state machine for work/activity status.
 * Maps natural language (ID/EN/mixed) to a canonical state. Most specific
 * patterns first. Does not infer completion from past tense alone; "selesai
 * tetapi belum diuji" -> AWAITING_VERIFICATION, not COMPLETED.
 */
const ACTIVITY_STATE_PATTERNS: Array<{ state: string; re: RegExp }> = [
  { state: 'AWAITING_VERIFICATION', re: /belum\s*(diuji|diverifikasi|dites)|not\s*verified|verification\s*pending|awaiting\s*verification|selesai\s*(tapi|tetapi|namun)\s*belum/i },
  { state: 'VERIFIED', re: /telah\s*(diuji|diverifikasi)|sudah\s*(diuji|diverifikasi)|verified|diuji\s*ok/i },
  { state: 'RESTORED', re: /sudah\s*up|telah\s*pulih|restored|kembali\s*normal|link\s*(up|normal)|pulih/i },
  { state: 'CLOSED', re: /ditutup|closed/i },
  { state: 'COMPLETED', re: /selesai\s*(?!.*belum)|completed|done\b|telah\s*selesai|sudah\s*selesai/i },
  { state: 'NOT_STARTED', re: /belum\s*(dimulai|mulai)|not\s*started|spare\s*part\s*sudah\s*tersedia/i },
  { state: 'BLOCKED', re: /tertunda|blocked|kendala|terhambat/i },
  { state: 'PENDING', re: /menunggu|pending|waiting/i },
  { state: 'IN_PROGRESS', re: /sedang\s*(melakukan|diperbaiki|berjalan|koordinasi|proses)|in\s*progress|on\s*going\s*work/i },
  { state: 'ONGOING', re: /masih\s*berjalan|monitoring\s*(masih|lanjutan)|ongoing|berlangsung/i },
  { state: 'SCHEDULED', re: /dijadwalkan|scheduled|agenda/i },
  { state: 'PLANNED', re: /akan\s*(melakukan|diperbaiki|dilakukan)|planned|rencana/i }
];

export function extractActivityStatusFact(seg: string): ExtractedFact | null {
  const low = seg.toLowerCase();
  // "belum selesai" overrides completed
  if (/belum\s*selesai|not\s*completed|tidak\s*selesai/i.test(low)) return { kind: 'ACTIVITY_STATUS', value: null, unit: 'IN_PROGRESS', confidence: 0.85, rawSegment: seg, requiresContext: false };
  for (const p of ACTIVITY_STATE_PATTERNS) {
    if (p.re.test(seg)) {
      return { kind: 'ACTIVITY_STATUS', value: null, unit: p.state, confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
  }
  return null;
}

/**
 * SAFETY / WORK PERMIT (Domain O, Iteration 3). Distinguishes permit states
 * and safety observations vs confirmed incidents.
 */
const PERMIT_STATE_PATTERNS: Array<{ state: string; re: RegExp }> = [
  { state: 'REQUESTED', re: /diminta|requested|pengajuan/i },
  { state: 'APPROVED', re: /disetujui|approved|diterbitkan/i },
  { state: 'ACTIVE', re: /aktif|active|berlaku/i },
  { state: 'SUSPENDED', re: /ditangguhkan|suspended/i },
  { state: 'CLOSED', re: /ditutup|closed/i }
];

export function extractSafetyFact(seg: string): ExtractedFact | null {
  const safetyKw = /(permit\s*to\s*work|ptw|work\s*permit|jsa|job\s*safety\s*analysis|hiradc|hazard\s*identification|risk\s*assessment|ppe|apd|loto|lockout|tagout|isolasi\s*listrik|electrical\s*isolation|working\s*at\s*height|confined\s*space|hot\s*work|safety\s*briefing|toolbox\s*meeting|near\s*miss|unsafe\s*act|unsafe\s*condition|safety\s*inspection|keselamatan|k3)/i;
  if (!safetyKw.test(seg)) return null;
  // permit state
  for (const p of PERMIT_STATE_PATTERNS) {
    if (p.re.test(seg)) {
      return { kind: 'SAFETY', value: null, unit: `PERMIT_${p.state}`, confidence: 0.85, rawSegment: seg, requiresContext: false };
    }
  }
  // safety observation vs incident
  if (/near\s*miss|unsafe\s*act|unsafe\s*condition/i.test(seg)) {
    return { kind: 'SAFETY', value: null, unit: 'SAFETY_OBSERVATION', confidence: 0.85, rawSegment: seg, requiresContext: false };
  }
  if (/kecelakaan|accident|insiden|incident/i.test(seg)) {
    return { kind: 'SAFETY', value: null, unit: 'SAFETY_INCIDENT', confidence: 0.85, rawSegment: seg, requiresContext: false };
  }
  return { kind: 'SAFETY', value: null, unit: 'SAFETY_INFO', confidence: 0.8, rawSegment: seg, requiresContext: false };
}

/**
 * ACTION / MITIGATION (Req #1): "Status: Monitoring, koordinasi dengan NOC"
 * -> ACTION MONITORING. Satu fakta per segmen (kutipan pertama), tanpa
 * mengarang tindakan yang tidak tertulis.
 */
export function extractActionFact(seg: string): ExtractedFact | null {
  for (const v of ACTION_VOCAB) {
    if (v.re.test(seg)) {
      return {
        kind: 'ACTION',
        value: null,
        unit: v.canonical,
        confidence: 0.8,
        rawSegment: seg,
        requiresContext: false
      };
    }
  }
  return null;
}

/**
 * STATUS perangkat ber-unit (Req #1: STATUS layer):
 * "PAC 1 Working", "AC B (Working)", "Rectifier A normal" -> STATUS fact
 * dengan equipment + status kanonikal. TANPA status karangan.
 */
export function extractEquipmentStatusFacts(seg: string): ExtractedFact[] {
  const out: ExtractedFact[] = [];
  if (!STATUS_WORD_RE.test(seg)) return out;
  EQUIPMENT_UNIT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = EQUIPMENT_UNIT_RE.exec(seg)) !== null) {
    // Status word harus ada DI SEGMENT ini (window kecil setelah entity)
    const after = seg.slice(m.index, m.index + 60);
    const stM = after.match(/\(\s*(working|standby|stanby|normal|down|trip|fault|mati|jalan|siaga|on|off)\s*\)|\b(working|standby|stanby|normal|down|trip|fault|mati|jalan|siaga|on|off)\b/i);
    if (!stM) continue;
    const token = `${m[1]} ${m[2]}`.toUpperCase().replace(/\s+/g, ' ');
    out.push({
      kind: 'STATUS',
      value: /\d/.test(m[2]) ? parseInt(m[2], 10) : null,
      unit: canonicalEquipmentStatus(stM[0]),
      equipment: token,
      confidence: 0.85,
      rawSegment: seg,
      requiresContext: false
    });
  }
  return out;
}

/**
 * COMPONENT STATUS (Iteration 3): hierarchical equipment status for any
 * component (rectifier, battery bank, ups, genset, pac, pln, ats, sensor,
 * pfe, link, optical, network). Returns STATUS facts per detected component.
 */
const COMPONENT_NAME_RE = /\b(rectifier|battery\s*bank\s*[a-z0-9]+|battery|ups|genset|pln|ats|sensor|pfe|link|optical|network|pac)\b/gi;
export function extractComponentStatusFacts(seg: string): ExtractedFact[] {
  const out: ExtractedFact[] = [];
  if (!STATUS_WORD_RE.test(seg)) return out;
  COMPONENT_NAME_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = COMPONENT_NAME_RE.exec(seg)) !== null) {
    const name = m[0].trim();
    const after = seg.slice(m.index, m.index + 60);
    const stM = after.match(/\(\s*(working|standby|stanby|normal|abnormal|down|trip|fault|mati|jalan|siaga|on|off)\s*\)|\b(working|standby|stanby|normal|abnormal|down|trip|fault|mati|jalan|siaga|on|off)\b/i);
    if (!stM) continue;
    const token = name.toUpperCase();
    const key = token + '|' + stM[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      kind: 'STATUS',
      value: null,
      unit: canonicalEquipmentStatus(stM[0]),
      equipment: token,
      confidence: 0.85,
      rawSegment: seg,
      requiresContext: false
    });
  }
  return out;
}

/**
 * EQUIPMENT_REFERENCE (Req #3): "pac 1 dan pac 2" (tanpa status)
 * -> PAC 1 referenced + PAC 2 referenced, status UNKNOWN — BUKAN karangan.
 */
export function extractEquipmentReferenceFacts(seg: string): ExtractedFact[] {
  const out: ExtractedFact[] = [];
  if (STATUS_WORD_RE.test(seg)) return out; // ada status -> STATUS fact yang menangani
  EQUIPMENT_UNIT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = EQUIPMENT_UNIT_RE.exec(seg)) !== null) {
    const token = `${m[1]} ${m[2]}`.toUpperCase().replace(/\s+/g, ' ');
    out.push({
      kind: 'EQUIPMENT_REFERENCE',
      value: null,
      unit: 'REFERENCED',
      equipment: token,
      confidence: 0.75,
      rawSegment: seg,
      requiresContext: false
    });
  }
  return out;
}

/**
 * ACTIVITY (context-free message intelligence): menangkap aktivitas operasional
 * bebas (penggalian, pengecekan, perbaikan, patroli, monitoring) yang tidak
 * memiliki nilai numerik/status, agar pesan pendek tidak hilang. Disimpan
 * sebagai preliminary (requiresContext SITE) — tidak diarang.
 */
export function extractActivityFact(seg: string): ExtractedFact | null {
  // Headings/roster lines are NOT activity reports.
  if (/on\s*duty|kesimpulan|next\s*focus|kondisi\s*cuaca|\bcuaca\b/i.test(seg)) return null;
  const kw = /\b(pekerjaan|penggalian|excavation|pengecekan|pemeriksaan|perbaikan|patroli|patrol|monitoring|pemeliharaan|inspeksi|inspection|activity|work)\b/i;
  if (!kw.test(seg)) return null;
  const lineM = seg.match(/\bline\s*(\d+)\b/i);
  const equipment = lineM ? `Line ${lineM[1]}` : undefined;
  return {
    kind: 'ACTIVITY',
    value: null,
    unit: 'REPORTED',
    equipment,
    confidence: 0.7,
    rawSegment: seg,
    requiresContext: true,
    contextMissing: 'SITE'
  };
}

// -------------------------------------------------------------
// PIPELINE UTAMA
// -------------------------------------------------------------

export function extractFactsFromText(
  rawInput: string,
  ctx: ExtractionContext = {}
): ExtractionResult {
  const segments = segmentReportText(rawInput);
  const facts: ExtractedFact[] = [];
  const unmatched: string[] = [];
  const conflicts: DataConflictItem[] = [];

  // Context lokal per panggilan (jangan mutasi objek caller)
  const context: ExtractionContext = { ...ctx };

  // V2 (Req #3-#6): Document Context Engine berjalan SEBELUM ekstraksi fakta.
  // Site level-dokumen diwariskan ke fakta tanpa site — TIDAK menjadi REQUIRES CONTEXT.
  // PENTING (no leakage): inheritance hanya untuk laporan SINGLE-SITE. Laporan
  // multi-site (mis. ALPRO: A. Kauditan / B. DC Centrum / C. Minahasa) TIDAK boleh
  // mewarisi satu site ke semua fakta — biarkan per-section/line-based yang bekerja.
  const doc: DocumentContext = extractDocumentContext(rawInput);
  const detectedSites = new Set<SiteId>();
  for (const rawSeg of segments) {
    const s = detectSite(normalizeNumberWords(rawSeg).text);
    if (s.site) detectedSites.add(s.site);
  }
  const isSingleSiteDoc = detectedSites.size <= 1;
  if (doc.siteId && isSingleSiteDoc) {
    context.docSite =
      doc.siteId === 'CLS_KAUDITAN'
        ? 'KAUDITAN'
        : doc.siteId === 'CLS_MANADO_MINAHASA'
        ? 'MANADO_MINAHASA'
        : 'DC_MDO_CENTRUM';
    context.docSiteConfidence = doc.siteConfidence;
    if (doc.siteSource && doc.siteSource !== 'NONE') context.docSiteSource = doc.siteSource;
  }

  // V2 Req #7: context fuel level-DOKUMEN ("BBM genset 500L\n500 liter") —
  // baris telanjang ber-liter dianggap fuel HANYA bila dokumen memang
  // membahas BBM/genset/solar/tank (bukan angka karangan).
  const docHasFuelContext = /\b(bbm|solar|fuel|genset|tangki|tank)\b/i.test(rawInput);

  for (let si = 0; si < segments.length; si++) {
    const rawSeg = segments[si];
    // Normalisasi angka-kata Indonesia ("tiga puluh satu" -> 31) sebelum ekstraksi
    const { text: seg } = normalizeNumberWords(rawSeg);
    const siteDet = detectSite(seg);
    const roomDet = detectRoom(seg);

    // Site declaration tanpa fakta ("Site CLS Manado Minahasa.") tetap
    // memperbarui session context walau tidak menghasilkan fakta baru.
    // V2.1 (Master #5): deklarasi site eksplisit TIDAK boleh jatuh ke
    // unmatchedSegments — simpan sebagai fakta SITE_CONTEXT (audit trail;
    // tanpa kind metrik sehingga tidak mengubah dashboard).
    const isSiteDeclarationOnly =
      siteDet.site &&
      !/\d/.test(seg) &&
      !/suhu|temp|panas|dingin|pihak|party|mmr|nms|rectifier|dbm|lux|%|kelembaban|humidity/i.test(seg) &&
      // IMPROVEMENT 2 (Req #3/#4): kalimat bermakna operasional ("kebakaran cls
      // kauditan", "bmh kotor site kauditan") BUKAN deklarasi site — harus
      // diekstrak sebagai observasi (incident/condition/finding/hazard/...).
      !/kotor|berdebu|debu|berkarat|retak|rusak|bocor|lembab|lembap|kelembapa|bahaya|risiko|kebakaran|\bfire\b|incident|alarm|gangguan|fault|banjir|longsor|petir|pencurian|putus|\bbreak\b|\bfiber\b|\bcable\b|monitoring|mitigasi|koordinasi|follow|tindak|\bbmh\b|\bpac\b|\bac\b|\bups\b|patroli|patrol/i.test(seg) &&
      // V27 (Req #9/#6): "Manado On Duty" dsb. BUKAN deklarasi site —
      // jangan biarkan baris roster mengubah currentSite dokumen.
      !/on\s*duty|patroli|kesimpulan|next\s*focus/i.test(seg);
    if (isSiteDeclarationOnly) {
      context.currentSite = siteDet.site;
      // V27 (Req #6): site berganti section → room context lama tidak boleh bocor
      // ke section site berikutnya (no cross-site leakage).
      context.currentRoom = undefined;
      facts.push({
        kind: 'SITE_CONTEXT', // tidak dipetakan ke section mana pun (audit trail)
        site: siteDet.site,
        value: null,
        unit: undefined,
        confidence: siteDet.confidence,
        rawSegment: seg,
        requiresContext: false,
        fromContext: false
      });
      continue;
    }

    // IMPROVEMENT 2 (Req #2): analisis berlapis — incident/hazard/condition
    // dievaluasi SEBELUM metrik numerik agar "kelembapan tinggi" (tanpa %)
    // menjadi observasi bermakna, BUKAN NEED VALUE palsu.
    const envFacts: ExtractedFact[] = (TEMP_HINT.test(seg) && HUMIDITY_HINT.test(seg))
      ? [extractEnvironmentFact(seg, 'TEMP'), extractEnvironmentFact(seg, 'HUM')].filter((x): x is ExtractedFact => !!x)
      : [extractEnvironmentFact(seg)].filter((x): x is ExtractedFact => !!x);

    let fact: ExtractedFact | null =
      extractThirdPartyStatus(seg) ||
      extractActivityStatusFact(seg) ||
      extractSafetyFact(seg) ||
      extractIncidentFact(seg) ||
      extractHazardFact(seg) ||
      extractConditionFact(seg) ||
      (envFacts.length && !(TEMP_HINT.test(seg) && HUMIDITY_HINT.test(seg)) ? envFacts[0] : null) ||
      extractFuelFact(seg, docHasFuelContext) ||
      extractStatusFacts(seg) ||
      extractConverterStatus(seg) ||
      extractWeatherFact(seg) ||
      extractActionFact(seg) ||
      extractActivityFact(seg);

    // IMPROVEMENT 2 (Req #1/#3): observasi STATUS perangkat ber-unit &
    // EQUIPMENT_REFERENCE ("pac 1 dan pac 2") — SELALU diekstrak, bahkan saat
    // segmen juga memuat metrik lain ("MMR ... 30 derajat pac 1 dan pac 2").
    const extraFacts: ExtractedFact[] = [];
    const rawEqFacts = [...extractEquipmentStatusFacts(seg), ...extractComponentStatusFacts(seg), ...extractEquipmentReferenceFacts(seg)];
    const seenEq = new Set<string>();
    const eqFacts = rawEqFacts.filter(f => {
      const key = (f.equipment || '') + '|' + (f.unit || '') + '|' + f.kind;
      if (seenEq.has(key)) return false;
      seenEq.add(key);
      return true;
    });
    if (!fact) {
      if (eqFacts.length > 0) {
        fact = eqFacts[0];
        extraFacts.push(...eqFacts.slice(1));
      }
    } else {
      for (const cand of eqFacts) {
        if (cand.kind === fact.kind && cand.equipment === fact.equipment) continue;
        extraFacts.push(cand);
      }
    }

    // V2 Iter2: preserve all environment metrics present in the same segment
    // (temp + humidity must not collapse into one).
    for (const cand of envFacts) {
      if (!cand) continue;
      // Do not inject NEED VALUE env facts when a higher-level semantic fact
      // (incident/hazard/condition/action/status) was already found in segment.
      if (cand.value == null && fact && fact.kind !== 'TEMPERATURE' && fact.kind !== 'HUMIDITY') continue;
      if (fact && cand === fact) continue;
      if (fact && cand.kind === fact.kind && cand.value !== null && cand.value === fact.value) continue;
      extraFacts.push(cand);
    }

    if (!fact && envFacts.length > 0) {
      fact = envFacts[0];
      const idx = extraFacts.indexOf(fact);
      if (idx >= 0) extraFacts.splice(idx, 1);
    }

    if (!fact) {
      // IMPROVEMENT 2 (root-cause false conflict): heading ruangan ("R. SEA-US",
      // "R.NMS", "Rectifier 1") adalah CONTEXT — tetap memperbarui room context
      // walau segmen tidak menghasilkan fakta. Tanpa ini, room context basi dari
      // heading sebelumnya bocor ke baris child berikutnya.
      if (roomDet.room) {
        context.currentRoom = roomDet.room;
      }
      unmatched.push(seg);
      continue;
    }

    // V27 (Req #5): label metrik TANPA nilai yang diikuti child lines ber-nilai
    // ("Air Conditioner Temperature :" → "* R.SEA-US" → "PAC ... 19°C") adalah
    // PARENT HEADING — BUKAN NEED VALUE. Nilai milik anak-anaknya.
    if (
      fact.value === null &&
      fact.contextMissing === 'VALUE' &&
      (fact.kind === 'TEMPERATURE' || fact.kind === 'HUMIDITY') &&
      lookaheadHasEnvironmentValue(segments, si)
    ) {
      continue; // parent heading — skip tanpa NEED VALUE
    }

    // --- SITE / ROOM BINDING (V2: inheritance dokumen > session > meminta context) ---
    // CONVERTER_STATUS: site-agnostik (converter milik PFE, bukan milik site).
    if (
      fact.kind !== 'WEATHER' &&
      fact.kind !== 'THIRD_PARTY' &&
      fact.kind !== 'CONVERTER_STATUS'
    ) {
      if (siteDet.site) {
        fact.site = siteDet.site;
        fact.confidence = Math.min(fact.confidence, siteDet.confidence);
        context.currentSite = siteDet.site; // input eksplisit memperbarui context
      } else if (context.docSite) {
        // INHERITANCE DOKUMEN (Req #3): single-site report, site dari header/body
        // diwariskan ke fakta yang tidak menyebut site — bukan REQUIRES CONTEXT.
        fact.site = context.docSite;
        fact.fromContext = true;
        fact.confidence = Math.min(fact.confidence, Math.min(context.docSiteConfidence ?? 0.9, 0.9));
      } else if (context.currentSite) {
        // Legacy session context (dibuat input/generate sebelumnya) -> ikat dengan tanda
        fact.site = context.currentSite;
        fact.fromContext = true;
        fact.confidence = Math.min(fact.confidence, 0.75);
      } else if (
        fact.kind === 'FUEL_LITERS' ||
        fact.kind === 'GENSET_FUEL' ||
        // IMPROVEMENT 2 (Req #4): tipe agnostik-site — datanya sah tanpa site
        // (action milik tim, status/ref milik perangkat) — BUKAN REQUIRES CONTEXT.
        fact.kind === 'ACTION' ||
        fact.kind === 'STATUS' ||
        fact.kind === 'EQUIPMENT_REFERENCE'
      ) {
        // Site dibiarkan undefined (jujur); slot equipment yang menampung.
      } else {
        // Tidak ada site & tidak ada context: JANGAN MENGARANG
        fact.requiresContext = true;
        fact.contextMissing = 'SITE';
      }

      if (roomDet.room) {
        fact.room = roomDet.room;
        context.currentRoom = roomDet.room;
      } else if (
        context.currentRoom &&
        // V27 (Req #4/#6): fuel = atribut GENSET (equipment), BUKAN properti room —
        // tidak boleh mewarisi room context dari baris lain (root cause false
        // conflict "Daily vs Main tank @ RECTIFIER 2").
        fact.kind !== 'FUEL_LITERS' &&
        fact.kind !== 'GENSET_FUEL' &&
        // IMPROVEMENT 2: INCIDENT adalah kejadian BARU — tidak boleh mewarisi
        // room context lama ("kebakaran cls kauditan" ≠ kejadian di MMR).
        fact.kind !== 'INCIDENT'
      ) {
        // Room dari context session (dibuat input sebelumnya)
        fact.room = context.currentRoom;
        fact.fromContext = true;
      } else if (fact.kind === 'TEMPERATURE' || fact.kind === 'HUMIDITY') {
        // Temperature/humidity TANPA room:
        // - Bila site diwarisi dokumen & nilai ada -> fakta TETAP SAH (bukan
        //   REQUIRES CONTEXT): parser membuat baris dinamis jujur "ruangan tidak
        //   disebut" di site tersebut (Req #24 dynamic observation; no data loss).
        // - Selain itu (tanpa nilai / tanpa site): REVIEW, jangan ditempel sembarangan.
        if (fact.site && fact.fromContext && fact.value !== null && fact.value !== undefined) {
          fact.needsReview = true;
        } else {
          fact.requiresContext = true;
          if (!fact.contextMissing) fact.contextMissing = fact.value == null ? 'VALUE' : 'ROOM';
        }
      }
    }

    // V2 Req #26: fakta yang butuh konfirmasi operator selalu ditandai needsReview
    // (internal-only; tidak boleh bocor ke export produksi).
    if (fact.requiresContext) fact.needsReview = true;

    // CONTRADICTION CHECK (#27): entity sama, nilai beda -> simpan KEDUA sumber,
    // jangan diam-diam pilih salah satu.
    // IMPROVEMENT 2: hanya METRIK NUMERIK yang bisa kontradiktif — nomor unit
    // (PAC 1 vs PAC 2) bukan kontradiksi.
    const isNumericMetricKind =
      fact.kind === 'TEMPERATURE' ||
      fact.kind === 'HUMIDITY' ||
      fact.kind === 'FUEL_LITERS' ||
      fact.kind === 'GENSET_FUEL';
    if (isNumericMetricKind && fact.value !== null && fact.value !== undefined && fact.site && fact.room) {
      const dup = facts.find(
        f =>
          f.kind === fact.kind &&
          f.site === fact.site &&
          f.room === fact.room &&
          f.value !== null &&
          f.value !== fact.value
      );
      if (dup) {
        // V27 (Req #4): Daily tank vs Main tank = DUA METRIK BERBEDA pada genset
        // yang sama (generator.daily_tank / generator.main_tank) — BUKAN conflict.
        const tankType = (s: string): 'main' | 'daily' | null =>
          /main\s*tank/i.test(s) ? 'main' : /daily\s*tank/i.test(s) ? 'daily' : null;
        const isFuel = fact.kind === 'GENSET_FUEL' || fact.kind === 'FUEL_LITERS';
        const tankA = tankType(dup.rawSegment);
        const tankB = tankType(fact.rawSegment);
        if (isFuel && tankA && tankB && tankA !== tankB) {
          // metrik berbeda — bukan kontradiksi; jangan buat conflict
        } else {
          conflicts.push({
            site: fact.site,
            room: fact.room,
            kind: fact.kind,
            valueA: dup.value as number,
            valueB: fact.value as number,
            segmentA: dup.rawSegment,
            segmentB: fact.rawSegment
          });
        }
      }
    }

    facts.push(fact);

    // IMPROVEMENT 2: fakta tambahan per segmen (PAC 1 + PAC 2, dst.) mewarisi
    // binding site/room dari fakta utama segmen yang sama.
    for (const ex of extraFacts) {
      ex.site = fact.site;
      ex.room = fact.room;
      ex.fromContext = fact.fromContext;
      facts.push(ex);
    }
  }

  return {
    facts,
    segmentCount: segments.length,
    unmatchedSegments: unmatched,
    context: { ...context }, // context level-dokumen + session (audit)
    conflicts
  };
}

// -------------------------------------------------------------
// LABEL KANONIKAL UNTUK DASHBOARD (single source of truth teks status)
// -------------------------------------------------------------

export const THIRD_PARTY_LABELS = {
  NO_ACTIVITY: 'No 3rd Party Activity',
  DETECTED: '3rd Party Activity Detected',
  UNKNOWN: '3rd Party: Not Reported'
} as const;

/** Label bahasa Indonesia kanonikal (sumber tunggal utk dashboard & debugger). */
export const INCIDENT_LABELS: Record<string, string> = Object.fromEntries(
  INCIDENT_VOCAB.map(v => [v.canonical, v.label])
);

export const CONDITION_LABELS: Record<string, string> = Object.fromEntries(
  CONDITION_VOCAB.map(v => [v.canonical, v.label])
);

/** Label action kanonikal. */
export const ACTION_LABELS: Record<string, string> = {
  MONITORING: 'Monitoring',
  MITIGATION: 'Mitigasi',
  REPAIR: 'Perbaikan',
  FOLLOW_UP: 'Follow-up',
  COORDINATION: 'Koordinasi',
  UPDATE: 'Update',
  EVALUATION: 'Evaluasi',
  MAINTENANCE: 'Pemeliharaan',
  REPLACEMENT: 'Penggantian/Pemasangan',
  VERIFICATION: 'Verifikasi/Pengecekan'
};

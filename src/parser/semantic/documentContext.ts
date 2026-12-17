/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Document Context Engine (V2 — Req #3, #4, #5, #6, #9, #10)
 *
 * Tugas: membaca CONTEXT level-dokumen SEBELUM ekstraksi fakta berjalan:
 *   SITE / DATE / TIME / TEAM / WEATHER / REPORT TYPE
 * lalu mewariskannya (context inheritance) ke seluruh segment body.
 *
 * Prinsip no-hallucination:
 * - Nilai context hanya lahir dari teks input, bukan default/karangan.
 * - Tanggal dinormalisasi ke ISO 8601 (YYYY-MM-DD) HANYA jika benar-benar
 *   terbaca; timezone Asia/Makassar (WITA) dipakai untuk timestamp lengkap.
 * - Weather dinormalisasi ke controlled vocabulary dari corpus laporan tim.
 * - Site resolution punya confidence + source (HEADER/BODY) agar
 *   REQUIRES CONTEXT hanya muncul saat context benar-benar tak tersedia.
 */

import { CanonicalSiteId, CANONICAL_SITES } from '../vocabulary/siteRegistry';

// -------------------------------------------------------------
// TIPE PUBLIK
// -------------------------------------------------------------

export interface DocumentContext {
  /** Site level-dokumen (dari header ATAU teks site-nya sendiri di body). */
  siteId: CanonicalSiteId | null;
  siteLabel: string | null;
  siteConfidence: number;   // 0..1
  siteSource: 'HEADER' | 'BODY' | 'NONE';
  team: string | null;
  /** ISO 8601 YYYY-MM-DD (atau YYYY-MM-DDTHH:mm:ss bila timestamp lengkap). */
  dateIso: string | null;
  dateRaw: string | null;
  /** Weather kanonikal dari controlled vocabulary. */
  weather: WeatherCode | null;
  weatherLabel: string | null;
  weatherRaw: string | null;
  /** V2 Req #4: timezone aplikasi (site/report context = WITA). */
  timezone: string | null;
  /** TRUE hanya bila seluruh dokumen benar-benar tanpa context apapun. */
  hasAnyContext: boolean;
}

export type WeatherCode =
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

// -------------------------------------------------------------
// KONTROLLED VOCABULARY CUACA (sumber: corpus laporan tim NIT)
// -------------------------------------------------------------

/**
 * Dipetakan dari kata aktual yang dipakai tim (laporan patroli/security):
 * "cerah", "Cerah Berawan", "cuaca mendung", "hujan deras", "gerimis",
 * "angin kencang", "clear", "cloudy", "rain", "heavy rain", dst.
 * Urutan penting: frasa spesifik dicek sebelum generik.
 */
const WEATHER_VOCAB: Array<{ code: WeatherCode; label: string; patterns: RegExp[] }> = [
  { code: 'HEAVY_RAIN', label: 'Hujan Deras', patterns: [/hujan\s*deras/i, /heavy\s*rain/i, /hujan\s*lebat/i] },
  { code: 'RAIN', label: 'Hujan', patterns: [/\bhujan\b/i, /\brain\b/i] },
  { code: 'DRIZZLE', label: 'Gerimis', patterns: [/gerimis/i, /drizzle/i] },
  { code: 'STORM', label: 'Badai', patterns: [/\bbadai\b/i, /\bstorm\b/i, /puting\s*beliung/i] },
  { code: 'WINDY', label: 'Angin Kencang', patterns: [/angin\s*kencang/i, /berangin/i, /berangin/i, /windy/i, /angin/i] },
  { code: 'PARTLY_CLOUDY', label: 'Cerah Berawan', patterns: [/cerah\s*berawan/i, /berawan\s*cerah/i, /partly\s*cloudy/i] },
  { code: 'OVERCAST', label: 'Mendung', patterns: [/mendung/i, /overcast/i] },
  { code: 'CLOUDY', label: 'Berawan', patterns: [/berawan/i, /cloudy/i] },
  { code: 'CLEAR', label: 'Cerah', patterns: [/cerah(?!s)/i, /\bclear\b/i, /sunny/i] },
  { code: 'HUMID', label: 'Lembap', patterns: [/\blembap\b/i, /\blembab\b/i, /\bhumid\b/i] }
];

// -------------------------------------------------------------
// DATE NORMALIZER (Req #9) — multi-format -> ISO 8601
// -------------------------------------------------------------

const MONTHS_ID: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, agu: 8, agt: 8, sep: 9,
  okt: 10, nov: 11, des: 12,
  january: 1, february: 2, march: 3, may: 5, june: 6, july: 7,
  august: 8, october: 10, december: 12
};

const WEEKDAYS_ID = /\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

const MONTH_WORDS_RE = Object.keys(MONTHS_ID).join('|');

/** Deteksi label yang MEMANG menandai tanggal, agar angka lain tak salah telan. */
const DATE_LABEL_RE = /(?:hari\s*\/\s*tanggal|tanggal|date|periode|period)\s*[:=]?/i;

/** Konversi dua digit -> tahun 4 digit (window 1970-2069; dokumen laporan modern). */
function expandYear2(y: number): number {
  return y < 70 ? 2000 + y : 1900 + y;
}

/**
 * Normalisasi tanggal dari teks ke ISO 8601.
 * Mendukung format aktual di corpus + varian umum:
 *   01/10/2026, 01-10-2026, 01.10.2026, 01/10/26
 *   01 October 2026, 1 Okt 2026, 01 Oktober 2026
 *   Kamis, 1 Oktober 2026
 *   2026-10-01 (sudah ISO)
 * Timestamp lengkap (dd/mm/yyyy HH:mm[:ss]) -> YYYY-MM-DDTHH:mm:ss.
 * Mengembalikan null bila tidak ada tanggal yang bisa dibaca (no-hallucination).
 */
export function normalizeDateToIso(text: string): { iso: string; raw: string; hasTime: boolean } | null {
  const t = text.trim();

  // --- Sudah ISO: 2026-10-01 atau 2026-10-01T08:00:00 ---
  // V2 Req #4: timestamp tanpa offset eksplisit dinormalisasi ke timezone
  // aplikasi (Asia/Makassar, UTC+08:00) sesuai context site/report WITA.
  let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?\b/);
  if (m) {
    const hasTime = m[4] !== undefined;
    const offset = m[7];
    let timeIso = '';
    if (hasTime) {
      timeIso = `T${m[4]}:${m[5]}:${m[6] ?? '00'}`;
      if (offset) {
        timeIso += offset === 'Z' ? '+00:00' : offset.includes(':') ? offset : `${offset.slice(0, 3)}:${offset.slice(3)}`;
      } else {
        timeIso += '+08:00'; // WITA (Asia/Makassar) — timezone aplikasi
      }
    }
    return {
      iso: `${m[1]}-${m[2]}-${m[3]}${timeIso}`,
      raw: m[0],
      hasTime
    };
  }

  // --- Berlabel: "Hari/Tanggal: Kamis, 01 Oktober 2026" (ambil setelah label) ---
  const labelMatch = t.match(new RegExp(DATE_LABEL_RE.source + '\\s*([^\\n]+)', 'i'));
  if (labelMatch) {
    const inner = normalizeDateToIso(labelMatch[1]);
    if (inner) return inner;
  }

  // --- Nama bulan: "1 Oktober 2026" / "01 October 2026" / "1 Okt 26" ---
  const monthRe = new RegExp(
    `\\b(\\d{1,2})\\s+(${MONTH_WORDS_RE})\\.?\\s*(?:,|-)?\\s*(\\d{4}|\\d{2})\\b`,
    'i'
  );
  m = t.match(monthRe);
  if (m) {
    const day = parseInt(m[1], 10);
    const mon = MONTHS_ID[m[2].toLowerCase()];
    const year = m[3].length === 2 ? expandYear2(parseInt(m[3], 10)) : parseInt(m[3], 10);
    if (day >= 1 && day <= 31 && mon >= 1 && mon <= 12 && year >= 1970 && year <= 2100) {
      return { iso: formatIso(year, mon, day), raw: m[0], hasTime: false };
    }
  }

  // --- Bulan dulu: "October 01, 2026" / "Desember 09 , 2026" / "Oct 1 2026" ---
  // Spasi sebelum koma harus diterima: corpus nyata menulis "Desember 09 , 2026".
  m = t.match(new RegExp(`\\b(${MONTH_WORDS_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s+(\\d{4})\\b`, 'i'));
  if (m) {
    const mon = MONTHS_ID[m[1].toLowerCase()];
    const day = parseInt(m[2], 10);
    const year = parseInt(m[3], 10);
    if (day >= 1 && day <= 31) return { iso: formatIso(year, mon, day), raw: m[0], hasTime: false };
  }

  // --- Numerik: 01/10/2026 | 01-10-2026 | 01.10.2026 | 01/10/26 ---
  // Konvensi corpus: dd/mm/yyyy (Indonesia).
  // Trade-off (Req #9 vs no-hallucination):
  //  - Tahun 4 digit (01/10/2026): pola tanggal jelas -> diterima tanpa sinyal lain.
  //  - Tahun 2 digit (01/10/26): ambigu dengan angka umum -> wajib ada label tanggal
  //    ATAU sinyal konteks laporan (weekday/hari/jam) agar tak salah telan.
  const numericRe = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})\b/;
  const numeric = t.match(numericRe);
  if (numeric) {
    const is4DigitYear = numeric[3].length === 4;
    const hasDateSignal =
      DATE_LABEL_RE.test(t) ||
      WEEKDAYS_ID.test(t) ||
      /\b(hari|tanggal|date|report|laporan|daily)\b/i.test(t) ||
      /\d{1,2}:\d{2}/.test(t); // jam menandai header laporan
    if (is4DigitYear || hasDateSignal) {
      const a = parseInt(numeric[1], 10);
      const b = parseInt(numeric[2], 10);
      const year = numeric[3].length === 2 ? expandYear2(parseInt(numeric[3], 10)) : parseInt(numeric[3], 10);
      // dd/mm/yyyy bila masuk akal; else mm/dd/yyyy
      const day = a > 12 ? a : b > 12 ? b : a; // ambigu -> dd/mm (konvensi lokal)
      const mon = a > 12 ? b : b > 12 ? a : b;
      if (day >= 1 && day <= 31 && mon >= 1 && mon <= 12 && year >= 1970 && year <= 2100) {
        return { iso: formatIso(year, mon, day), raw: numeric[0], hasTime: false };
      }
    }
  }

  return null;
}

function formatIso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Tampilkan tanggal ISO sebagai format laporan (mis. "01 October 2026"). */
export function isoToDisplay(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return `${m[3]} ${monthNames[parseInt(m[2], 10) - 1]} ${m[1]}`;
}

// -------------------------------------------------------------
// SITE / TEAM / WEATHER / CONTEXT PARSER
// -------------------------------------------------------------

/** Label header eksplisit: "SITE: CLS Kauditan" / "Lokasi: ..." */
const SITE_HEADER_RE = /^\s*\**\s*(?:site|lokasi|location)\s*[:=]\s*(.+)$/i;

/** Pola header site tanpa label (dipakai bila ada sinyal operasional lain). */
const SITE_HINT_WORDS = /\b(cls|stasiun|site)\b/i;

export function resolveWeatherFromText(text: string): { code: WeatherCode; label: string; raw: string } | null {
  for (const entry of WEATHER_VOCAB) {
    for (const p of entry.patterns) {
      const m = text.match(p);
      if (m) return { code: entry.code, label: entry.label, raw: m[0] };
    }
  }
  return null;
}

/** Fuzzy ratio kecil (reuse pola levenshtein dari siteRegistry). */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

const SITE_TERM_SKIP = /^(?:cls|stasiun|site)$/i;

/**
 * Resolusi site level-dokumen dengan TIGA tingkat (Req #5 context hierarchy):
 *  1. Header eksplisit  ("SITE: ..." / "Lokasi: ..." / "A. Lokasi CLS ...")
 *  2. Baris site mandiri ("CLS Kauditan" sendirian = deklarasi site dokumen)
 *  3. Teks site di baris apa pun (dengan sinyal operasional di dokumen)
 * Typo (kaudtan/kuditan/KDT) dipulihkan lewat alias + levenshtein >= 0.75.
 */
export function resolveDocumentSite(text: string): {
  siteId: CanonicalSiteId | null;
  label: string | null;
  confidence: number;
  source: 'HEADER' | 'BODY' | 'NONE';
} {
  const lines = text.split('\n');

  // --- Fuzzy per-kata terhadap alias registry ---
  const fuzzyResolveWord = (word: string): { id: CanonicalSiteId; label: string; score: number } | null => {
    if (word.length < 4) return null;
    let best: { id: CanonicalSiteId; label: string; score: number } | null = null;
    for (const site of CANONICAL_SITES) {
      for (const alias of site.aliases) {
        const head = alias.split(' ')[0];
        if (head.length < 4) continue;
        const dist = levenshtein(word, head);
        const score = 1 - dist / Math.max(word.length, head.length);
        if (!best || score > best.score) best = { id: site.siteId, label: site.displayName, score };
      }
    }
    return best && best.score >= 0.75 ? best : null;
  };

  const tryMatchLine = (line: string): { id: CanonicalSiteId; label: string; confidence: number; source: 'HEADER' | 'BODY' } | null => {
    const clean = line.replace(/[*_~]/g, '').trim();
    // >= 3 agar singkatan registry seperti "KDT" lolos
    if (clean.length < 3 || clean.length > 80) return null;
    if (/\d/.test(clean)) return null; // baris site header tidak mengandung angka

    const lower = clean.toLowerCase();
    const isHeader = SITE_HEADER_RE.test(clean);

    // Exact alias dari registry
    for (const site of CANONICAL_SITES) {
      for (const alias of site.aliases) {
        const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(lower)) {
          // Baris yang berisi kata kerja/metrik lain bukan header site;
          // tapi tetap valid sebagai BODY site mention.
          const headerBonus = isHeader || isSiteHeaderLine(clean) ? 0.05 : 0;
          const standalone = isStandaloneSiteLine(clean) ? 0.02 : 0;
          return { id: site.siteId, label: site.displayName, confidence: Math.min(0.98, 0.9 + headerBonus + standalone), source: headerBonus ? 'HEADER' : 'BODY' };
        }
      }
    }

    // Fuzzy per kata (typo: kaudtan, kuditan, kaudittan)
    for (const wordRaw of clean.split(/[\s,]+/)) {
      const word = wordRaw.replace(/[^a-z0-9-]/gi, '');
      const hit = fuzzyResolveWord(word);
      if (hit) {
        const needsSignal = SITE_HINT_WORDS.test(clean) || isSiteHeaderLine(clean) || isStandaloneSiteLine(clean);
        if (!needsSignal) continue;
        return { id: hit.id, label: hit.label, confidence: Math.min(0.8, 0.6 + hit.score * 0.2), source: isSiteHeaderLine(clean) ? 'HEADER' : 'BODY' };
      }
    }
    return null;
  };

  const isSiteHeaderLine = (line: string): boolean =>
    SITE_HEADER_RE.test(line) ||
    /^\s*[a-z][.)]?\s*lokasi\b/i.test(line) || // "A. Lokasi CLS KAUDITAN"
    (SITE_HINT_WORDS.test(line) && !/suhu|temp|bbm|conv|mmr|dbm|solar/i.test(line));

  const isStandaloneSiteLine = (line: string): boolean => {
    const words = line.trim().split(/\s+/).filter(Boolean);
    if (words.length > 5 || words.length === 0) return false;
    // Kandidat baris site: mulai CLS/site/stasiun, ATAU baris pendek (<=2 kata)
    // tanpa digit & tanpa colon (mis. "Kaudittan", "KDT") — fuzzy terhadap
    // registry dengan threshold 0.75 memastikan tak salah telan kata lain.
    const startsWithSiteTerm = SITE_TERM_SKIP.test(words[0]);
    const shortNoValue = words.length <= 2 && !/\d/.test(line) && !line.includes(':');
    if (!startsWithSiteTerm && !shortNoValue) return false;
    if (!/^[^:]*$/.test(line)) return false; // colon = label nilai
    return true;
  };

  // --- PASS 1: header eksplisit (baris teratas menang) ---
  for (const line of lines.slice(0, 15)) {
    const clean = line.replace(/[*_~]/g, '').trim();
    const headerMatch = clean.match(SITE_HEADER_RE);
    if (headerMatch) {
      const res = tryMatchLine(headerMatch[1].trim());
      if (res) return { siteId: res.id, label: res.label, confidence: Math.max(0.97, res.confidence), source: 'HEADER' };
    }
    const lokasiMatch = clean.match(/^\s*[a-z][.)]?\s*lokasi\s+(.+)$/i);
    if (lokasiMatch) {
      const res = tryMatchLine(lokasiMatch[1].trim());
      if (res) return { siteId: res.id, label: res.label, confidence: Math.max(0.97, res.confidence), source: 'HEADER' };
    }
  }

  // --- PASS 1b: judul laporan building security ("CLS Manado Minahasa Building Security Report ...") ---
  for (const line of lines.slice(0, 5)) {
    const clean = line.replace(/[*_~]/g, '').trim();
    if (!/building|security|report/i.test(clean)) continue;
    const m = clean.match(/cls\s+(kauditan|manado\s*[- ]?\s*minahasa)/i);
    if (m) {
      const id: CanonicalSiteId = /kauditan/i.test(m[1]) ? 'CLS_KAUDITAN' : 'CLS_MANADO_MINAHASA';
      const site = CANONICAL_SITES.find(s => s.siteId === id);
      return { siteId: id, label: site?.displayName ?? m[0].toUpperCase(), confidence: 0.95, source: 'HEADER' };
    }
  }

  // --- PASS 2: baris site mandiri ("CLS Kauditan" sendirian) ---
  for (const line of lines.slice(0, 25)) {
    if (/\bmanado\b/i.test(line) && !/minahasa|mami|cls/i.test(line)) continue;
    if (!isStandaloneSiteLine(line.trim())) continue;
    const res = tryMatchLine(line.trim());
    if (res) return { siteId: res.id, label: res.label, confidence: Math.max(res.confidence, 0.94), source: 'BODY' };
  }

  // --- PASS 3: mention site di baris body awal ---
  // Kata lemah "manado" polos (tanpa Minahasa/MaMi/CLS) tidak cukup kuat
  // menentukan site level-dokumen (muncul di judul laporan multi-site).
  for (const line of lines.slice(0, 25)) {
    if (/\bmanado\b/i.test(line) && !/minahasa|mami|cls/i.test(line)) continue;
    const res = tryMatchLine(line.trim());
    if (res) return { siteId: res.id, label: res.label, confidence: res.confidence, source: 'BODY' };
  }

  return { siteId: null, label: null, confidence: 0, source: 'NONE' };
}

/** TEAM header: "TEAM: CME" / "CME:" / "Tim: OSP" */
const TEAM_HEADER_RE = /^\s*\**\s*(?:team|tim)\s*[:=]\s*([A-Za-z][A-Za-z0-9 \-/]*)$/i;

export function resolveDocumentTeam(text: string): string | null {
  for (const line of text.split('\n').slice(0, 15)) {
    const clean = line.replace(/[*_~]/g, '').trim();
    const m = clean.match(TEAM_HEADER_RE);
    if (m) return m[1].trim().toUpperCase();
  }
  // "CME:" sendirian (section header gaya laporan CME)
  for (const line of text.split('\n').slice(0, 15)) {
    const clean = line.replace(/[*_~]/g, '').trim();
    if (/^(CME|OSP|NIT)\s*:?\s*$/i.test(clean)) return clean.replace(/[:]/g, '').trim().toUpperCase();
  }
  return null;
}

// -------------------------------------------------------------
// ENTRY POINT: extractDocumentContext
// -------------------------------------------------------------

/**
 * Baca context level-dokumen dari SELURUH input.
 * Dipanggil SEBELUM ekstraksi fakta; hasilnya diwariskan ke tiap fakta.
 */
export function extractDocumentContext(rawText: string): DocumentContext {
  const text = rawText ?? '';
  const cleaned = text.replace(/[*_~]/g, '');

  // --- SITE (header > standalone body > body mention) ---
  const site = resolveDocumentSite(text);

  // --- DATE ---
  const dateNorm = normalizeDateToIso(cleaned);

  // --- WEATHER: label eksplisit dulu, lalu kata cuaca standalone ---
  let weather: { code: WeatherCode; label: string; raw: string } | null = null;
  const weatherLabelMatch = cleaned.match(/(?:kondisi\s*cuaca|cuaca|weather(?:\s*conditions?)?)\s*[:=*]*\s*([^\n]*)(?:\n\s*[•*\-]?\s*([^\n]*))?/i);
  if (weatherLabelMatch) {
    weather = resolveWeatherFromText(`${weatherLabelMatch[1] ?? ''} ${weatherLabelMatch[2] ?? ''}`);
  }
  if (!weather) {
    weather = resolveWeatherFromText(cleaned);
  }

  // --- TEAM ---
  const team = resolveDocumentTeam(text);

  const hasAnyContext = !!(site.siteId || dateNorm || weather || team);

  return {
    siteId: site.siteId,
    siteLabel: site.label,
    siteConfidence: site.confidence,
    siteSource: site.source,
    team,
    dateIso: dateNorm?.iso ?? null,
    dateRaw: dateNorm?.raw ?? null,
    weather: weather?.code ?? null,
    weatherLabel: weather?.label ?? null,
    weatherRaw: weather?.raw ?? null,
    timezone: 'Asia/Makassar (WITA, UTC+08:00)',
    hasAnyContext
  };
}

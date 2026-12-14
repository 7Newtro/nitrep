/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Input Validity Gate & Operational Relevance Checker
 * 
 * Memvalidasi apakah teks input benar-benar memiliki muatan data operasional
 * sebelum dialirkan ke parser dan dashboard generator (Rules B, C, D, E).
 * 
 * Mencegah input acak seperti "A", "test", "hello", "today is sunny"
 * memicu pembuatan data dashboard palsu.
 */

export interface ValidityCheckResult {
  isValid: boolean;
  reason?: string;
  detectedCategories: OperationalCategory[];
  operationalScore: number;
}

export type OperationalCategory = 
  | 'OPTICAL' 
  | 'PFE' 
  | 'SITE_ENVIRONMENT' 
  | 'BBM_GENSET' 
  | 'SECURITY' 
  | 'PATROL_BMH_OSP' 
  | 'HEALTH' 
  | 'INCIDENT_FAULT';

interface DomainKeywordRule {
  category: OperationalCategory;
  primaryKeywords: RegExp[];
  contextValidators: RegExp[];
}

const DOMAIN_RULES: DomainKeywordRule[] = [
  {
    category: 'OPTICAL',
    primaryKeywords: [
      /\b(sea\s*[-–—]?\s*us|igg|dwdm|davao|guam|fp1000|fp2000|fp3000|pnk\s*[-–—]?\s*mdo)\b/i
    ],
    contextValidators: [
      /\b(tx|rx|dbm|optical|transponder|power|loss|margin)\b/i,
      /[+-]?\d+(?:[.,]\d+)?\s*(?:dbm|db)\b/i
    ]
  },
  {
    category: 'PFE',
    primaryKeywords: [
      /\b(pfe|power\s*feed|bifrost\s*pfe|sea\s*[-–—]?\s*us\s*pfe)\b/i
    ],
    contextValidators: [
      /\b(pu1|pu2|converter|conv|current|voltage|arus|tegangan|ma|v)\b/i,
      /[+-]?\d+\s*(?:ma|v)\b/i
    ]
  },
  {
    category: 'SITE_ENVIRONMENT',
    primaryKeywords: [
      /\b(suhu|temperature|temp|kelembaban|kelembapan|humidity|pac|ac|kauditan|centrum|minahasa|mmr|nms)\b/i
    ],
    contextValidators: [
      /\d+(?:[.,]\d+)?\s*(?:°c|c|%|rh)\b/i,
      /\b(pac\s*\d|split\s*ac|standby|running|deg|celsius|celcius|derajat|degree)\b/i
    ]
  },
  {
    category: 'BBM_GENSET',
    primaryKeywords: [
      /\b(bbm|genset|solar|fuel|tangki|daily\s*tank|main\s*tank)\b/i,
      // V2 Req #7: "BBM genset 500L" harus lolos gate (frasa genset + bbm)
      /\bbbm\s*genset\b/i
    ],
    contextValidators: [
      /\d+(?:[.,]\d+)?\s*(?:l|liter|ltr|%)\b/i,
      /\b(standby|auto|on|off|kapasitas|level)\b/i
    ]
  },
  {
    category: 'SECURITY',
    primaryKeywords: [
      /\b(security|satpam|keamanan|cctv|apar|gate|pagar|danru|shift)\b/i
    ],
    contextValidators: [
      /\b(aman|kondusif|normal|waspada|siaga|online|terkunci|lengkap|nihil)\b/i,
      /\d+\s*\/\s*\d+/i // e.g. 16/16
    ]
  },
  {
    category: 'PATROL_BMH_OSP',
    primaryKeywords: [
      /\b(bmh|osp|patroli|patrol|beach\s*manhole|rute\s*kabel|joint\s*box|row)\b/i,
      /\bpihak\s*ke\s*[-–—]?\s*(3|tiga)\b/i,
      /\bpihak\s*ketiga\b/i,
      /\b(3rd|third)\s*party\b/i
    ],
    contextValidators: [
      /\b(aman|bir|terkunci|utuh|galian|3rd\s*party|pihak\s*ke\s*[-–—]?\s*3|pihak\s*ketiga|aktivitas|activity|pekerjaan|kontraktor)\b/i,
      /\b(koordinat|gps|lat|lon|\d+\.\d+)\b/i
    ]
  },
  {
    category: 'HEALTH',
    primaryKeywords: [
      /\b(kesehatan|health|kondisi\s*fisik|team\s*health|petugas|personil|team\s*patroli)\b/i
    ],
    contextValidators: [
      /\b(sehat|fit|sakit|gejala|normal|baik|100%|nihil\s*keluhan)\b/i,
      /\d+\s*\/\s*\d+/i,
      // Roster nama personil: "1. Aditya Nugroho dan Keluarga : Baik"
      /\d+\.\s*[A-Z][A-Za-z]+\b/
    ]
  },
  {
    category: 'INCIDENT_FAULT',
    primaryKeywords: [
      /\b(shunt\s*fault|fiber\s*break|break|fault|gangguan|putus|otdr)\b/i
    ],
    contextValidators: [
      /\d+(?:[.,]\d+)?\s*km\b/i,
      /\b(cls|kauditan|subsea|penanganan|monitoring|terdampak)\b/i
    ]
  }
];

/**
 * V2: resolver kata tunggal (typo/istilah domain) untuk gate & inheritance.
 * Menjawab pertanyaan: apakah token ini menunjuk domain operasional?
 * Contoh: "KDT"/"Kaudittan" -> site Kauditan; "temprature" -> temperature.
 */
function levenshteinGate(a: string, b: string): number {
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

export type SingleTokenDomain = 'SITE_KAUDITAN' | 'SITE_MANADO_MINAHASA' | 'SITE_DC_CENTRUM' | 'TEMPERATURE' | 'CONVERTER' | 'FUEL' | 'NONE';

const TOKEN_REFERENCE: Array<{ domain: SingleTokenDomain; ref: string }> = [
  { domain: 'SITE_KAUDITAN', ref: 'kauditan' },
  { domain: 'SITE_KAUDITAN', ref: 'kdt' },
  { domain: 'SITE_MANADO_MINAHASA', ref: 'minahasa' },
  { domain: 'SITE_MANADO_MINAHASA', ref: 'mami' },
  { domain: 'SITE_DC_CENTRUM', ref: 'centrum' },
  { domain: 'TEMPERATURE', ref: 'temperature' },
  { domain: 'TEMPERATURE', ref: 'suhu' },
  { domain: 'CONVERTER', ref: 'converter' },
  { domain: 'CONVERTER', ref: 'conv' },
  { domain: 'FUEL', ref: 'genset' },
  { domain: 'FUEL', ref: 'bbm' },
  { domain: 'FUEL', ref: 'solar' },
  // V2.1 (Master #3/#5): ruangan adalah token domain sah — "MMR 30" / "Battery Room 24"
  // harus lolos gate tanpa unit eksplisit.
  { domain: 'TEMPERATURE', ref: 'mmr' },
  { domain: 'TEMPERATURE', ref: 'nms' },
  { domain: 'TEMPERATURE', ref: 'battery' }
];

export function resolveSingleTokenDomain(token: string): { domain: SingleTokenDomain; score: number } {
  const w = token.toLowerCase().trim();
  if (w.length < 3) return { domain: 'NONE', score: 0 };
  let best: { domain: SingleTokenDomain; score: number } | null = null;
  for (const { domain, ref } of TOKEN_REFERENCE) {
    const dist = levenshteinGate(w, ref);
    const score = 1 - dist / Math.max(w.length, ref.length);
    if (!best || score > best.score) best = { domain, score };
  }
  return best && best.score >= 0.75 ? best : { domain: 'NONE', score: 0 };
}

/**
 * Memvalidasi apakah teks input memiliki bukti semantik operasional yang sah.
 */
export function evaluateInputValidity(rawText: string): ValidityCheckResult {
  if (!rawText) {
    return {
      isValid: false,
      reason: 'Input teks masih kosong.',
      detectedCategories: [],
      operationalScore: 0
    };
  }

  const cleaned = rawText.trim();

  // Rule 2 & 3: Tolak string sangat pendek atau kata tunggal tanpa konteks
  if (cleaned.length < 5) {
    return {
      isValid: false,
      reason: 'Input terlalu pendek dan tidak mengandung data operasional.',
      detectedCategories: [],
      operationalScore: 0
    };
  }

  // Cek kata-kata acak non-operasional umum
  const nonOperationalOnly = /^(?:hello|hi|test|testing|halo|tes|p|pagi|selamat\s*pagi|laporan|random|abc|asdf|qwerty|today\s*is\s*sunny)$/i;
  if (nonOperationalOnly.test(cleaned)) {
    return {
      isValid: false,
      reason: 'Teks terdeteksi sebagai pesan percakapan biasa tanpa metrik atau status operasional.',
      detectedCategories: [],
      operationalScore: 0
    };
  }

  const detectedCategories: OperationalCategory[] = [];
  let score = 0;

  for (const rule of DOMAIN_RULES) {
    const hasPrimary = rule.primaryKeywords.some(kw => kw.test(cleaned));
    if (hasPrimary) {
      const hasContext = rule.contextValidators.some(cv => cv.test(cleaned));
      if (hasContext) {
        detectedCategories.push(rule.category);
        score += 2;
      } else {
        // Kata kunci ada tapi konteks belum tentu cukup kuat
        score += 0.5;
      }
    }
  }

  // V2: token/domain resolver — kata tunggal typo/istilah domain tetap sah
  // ("KDT", "temprature 31", "conv"). Threshold ketat 0.75 mencegah
  // kata acak ("hello", "xyz") lolos.
  const score3 = cleaned.toLowerCase().split(/\s+/).reduce((acc, word) => {
    const r = resolveSingleTokenDomain(word);
    return Math.max(acc, r.score);
  }, 0);
  if (score3 >= 0.75) {
    const hasAnyOperationalValue =
      /\d/.test(cleaned) || /normal|aman|kondusif|standby|siaga/i.test(cleaned);
    if (hasAnyOperationalValue) {
      score = Math.max(score, 2);
      if (!detectedCategories.includes('SITE_ENVIRONMENT')) detectedCategories.push('SITE_ENVIRONMENT');
    }
  }

  // Khusus format universal laporan harian (header eksplisit)
  if (/daily\s*report|laporan\s*harian/i.test(cleaned) && /\b(nit|alpro|kauditan|manado|perangkat)\b/i.test(cleaned)) {
    score += 3;
  }

  // V2.1 (Master #3/#5/#9): RUANGAN + ANGKA TELANJANG = laporan sah.
  // "MMR 30", "Battery Room 24", "MMR 30°C", "suhu MMR sekitar 30".
  // Guard anti-noise: angka telanjang hanya sah BILA di dekatnya ada entity
  // ruangan/site/baterai — "abc 123" tetap ditolak.
  const hasRoomEntity =
    /\b(mmr|nms|sea\s*-?\s*us|rectifier|battery\s*room|data\s*center|co\s*-?\s*location|colo|mmr|kauditan|kdt|minahasa|mami|centrum|cls)\b/i.test(cleaned) ||
    /\b(power|control|equipment|transmission|server)\s+room\b/i.test(cleaned);
  const hasBareNumber = /(^|\s)(\d{1,3}(?:[.,]\d)?)\s*(°?\s*c\b|derajat|$)/im.test(cleaned);
  if (hasRoomEntity && hasBareNumber) {
    if (!detectedCategories.includes('SITE_ENVIRONMENT')) detectedCategories.push('SITE_ENVIRONMENT');
    score = Math.max(score, 2);
  }

  // V2.1 (Master #9): WEATHER-ONLY adalah laporan parsial yang sah —
  // dashboard menampilkan weather saja, bukan menolak input.
  const weatherOnly =
    /^\s*(?:kondisi\s+)?cuaca\s*[:=]?\s*(cerah|berawan|mendung|hujan|gerimis|angin|clear|cloudy|rain|overcast|drizzle|sunny|windy)/i.test(cleaned) ||
    /^(cerah|berawan|mendung|hujan|gerimis|clear|cloudy|rain|overcast|drizzle|sunny|windy)\s*[.!]?$/i.test(cleaned);
  if (weatherOnly) {
    if (!detectedCategories.includes('SITE_ENVIRONMENT')) detectedCategories.push('SITE_ENVIRONMENT');
    score = Math.max(score, 2);
  }

  // V2 (Req #3-#6, #9, #10): SEMANTIC HEADER saja adalah laporan sah.
  // Input semantic-only (site + tanggal ATAU site + cuaca, tanpa metrik) tetap
  // divalidasi sebagai laporan — dashboard menampilkan apa yang ada, bukan menolak.
  const hasSiteTerm =
    /\b(kauditan|kdt|minahasa|centrum|manado\s*minahasa|cls)\b/i.test(cleaned) ||
    cleaned.toLowerCase().split(/\s+/).some(w => resolveSingleTokenDomain(w).domain === 'SITE_KAUDITAN');
  const hasDateTerm =
    /(\b\d{1,2}\s*[\/-]\s*\d{1,2}\b|\b\d{4}-\d{2}-\d{2}\b|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|agt|sep|okt|des|january|february|march|may|june|july|august|october|december)/i.test(cleaned);
  const hasWeatherTerm =
    /\b(cerah|berawan|mendung|hujan|gerimis|angin\s*kencang|clear|cloudy|rain|overcast|drizzle)\b/i.test(cleaned);
  if (hasSiteTerm && (hasDateTerm || hasWeatherTerm)) {
    score = Math.max(score, 2.5);
    if (!detectedCategories.includes('SITE_ENVIRONMENT')) detectedCategories.push('SITE_ENVIRONMENT');
  }

  // Ruangan + petunjuk suhu tanpa angka tetap sah (mis. "MMR panas."):
  // sistem akan menampilkan NEED VALUE / REQUIRES CONTEXT, bukan menolak mentah.
  if (
    /\b(mmr|nms|rectifier|sea-us|data\s*center|co-?location)\b/i.test(cleaned) &&
    /(panas|dingin|suhu|temperature|temp|derajat|degree)/i.test(cleaned)
  ) {
    if (!detectedCategories.includes('SITE_ENVIRONMENT')) detectedCategories.push('SITE_ENVIRONMENT');
    score = Math.max(score, 2);
  }

  // IMPROVEMENT 2 (Req #3/#4): STATEMENT OPERASIONAL NON-NUMERIK adalah laporan
  // sah — "kebakaran cls kauditan", "bmh kotor site kauditan", "bahaya
  // kelembapan tinggi di ruangan rectifier". Makna operasional jelas TIDAK
  // boleh ditolak hanya karena tanpa angka (tanpa nilai karangan).
  // "Fire Extinguishers (APAR)" / "FM 200 Fire Suppression" BUKAN kebakaran —
  // hanya api/fire yang disebut sebagai kejadian (tanpa peralatan pemadam).
  const hasFireIncident =
    /\bfire\b/i.test(cleaned) && !/fire\s*(extinguisher|suppression|apar|alarm|system|detector|pump|blanket)/i.test(cleaned);
  const hasIncidentTerm =
    /\b(kebakaran|banjir|longsor|sambaran\s*petir|pencurian|vandalisme|shunt\s*fault|fiber\s*break|cable\s*break|kabel\s*putus)\b/i.test(cleaned) ||
    hasFireIncident ||
    (/\balarm\b/i.test(cleaned) && !/fire\s*alarm/i.test(cleaned));
  const hasHazardTerm =
    /\b(bahaya|risiko|hazard|waspada|ancaman)\b/i.test(cleaned);
  const hasFindingTerm =
    /\b(bmh|osp|patroli|patrol|rute|patok|gembok|cctv|apar)\b/i.test(cleaned) &&
    /\b(kotor|berdebu|debu|berkarat|karat|retak|rusak|pecah|berlubang|bocor|lembab|lembap|kelembapan\s*tinggi|kelembaban\s*tinggi|tidak\s*berfungsi|terkunci|utuh|galian)\b/i.test(cleaned);
  const hasQualitativeEnv =
    /\b(kelembapan|kelembaban|humidity)\b/i.test(cleaned) &&
    /\b(tinggi|rendah)\b/i.test(cleaned);
  if (hasIncidentTerm || hasHazardTerm || hasFindingTerm || hasQualitativeEnv) {
    if (!detectedCategories.includes('INCIDENT_FAULT')) detectedCategories.push('INCIDENT_FAULT');
    if (!detectedCategories.includes('SECURITY')) detectedCategories.push('SECURITY');
    score = Math.max(score, 2);
  }

  // Jika skor >= 1.5 dan terdeteksi minimal 1 kategori operasional sah
  const isValid = score >= 1.5 && detectedCategories.length > 0;

  return {
    isValid,
    reason: isValid 
      ? `Teridentifikasi ${detectedCategories.length} kategori operasional (${detectedCategories.join(', ')})`
      : 'Tidak terdeteksi entitas perangkat, angka metrik, atau status operasional yang valid.',
    detectedCategories,
    operationalScore: score
  };
}

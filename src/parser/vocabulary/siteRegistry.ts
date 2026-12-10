/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Canonical Site & Room Registry (Knowledge Layer — Requirement #5, #18, #70)
 *
 * Single source of truth untuk entity resolusi:
 * - Semua variasi tulisan (alias, singkatan, typo umum) dipetakan ke CANONICAL ID.
 * - UI (select threshold, dsb.) HANYA boleh memakai canonical ID + displayName,
 *   sehingga typo seperti "kauditan"/"KDT"/"CLS Kauditan." mustahil jadi entity baru.
 * - Parser memetakan teks mentah -> siteId lewat exact alias dulu, lalu fuzzy
 *   dengan context evidence (metric lain di segmen = sinyal pendukung).
 * - rawTerm selalu disimpan (Requirement #62) agar dapat diaudit.
 */

// -------------------------------------------------------------
// CANONICAL SITE MODEL
// -------------------------------------------------------------

export type CanonicalSiteId = 'CLS_KAUDITAN' | 'CLS_MANADO_MINAHASA' | 'DC_MDO_CENTRUM';

export interface CanonicalSite {
  siteId: CanonicalSiteId;
  displayName: string;
  aliases: string[]; // lowercase; dipakai exact-match & fuzzy baseline
}

export const CANONICAL_SITES: CanonicalSite[] = [
  {
    siteId: 'CLS_KAUDITAN',
    displayName: 'CLS Kauditan',
    aliases: [
      'kauditan', 'cls kauditan', 'cls kdt', 'kdt', 'kauditan cls',
      'stasiun kauditan', 'kaudtan', 'kauditan.', 'cls kauditan.'
    ]
  },
  {
    siteId: 'CLS_MANADO_MINAHASA',
    displayName: 'CLS Manado-Minahasa',
    aliases: [
      'manado minahasa', 'cls manado', 'cls manado minahasa', 'cls manado-minahasa',
      'minahasa', 'mami', 'ma-mi', 'manado', 'cls mami'
    ]
  },
  {
    siteId: 'DC_MDO_CENTRUM',
    displayName: 'DC Centrum',
    aliases: [
      'dc centrum', 'dc mdo', 'mdo centrum', 'centrum', 'dc manado centrum',
      'data center centrum', 'dc mdo centrum'
    ]
  }
];

// -------------------------------------------------------------
// CANONICAL ROOM MODEL
// -------------------------------------------------------------

export type CanonicalRoomId =
  | 'MMR' | 'NMS' | 'R_SEAUS' | 'RECTIFIER_1' | 'RECTIFIER_2'
  | 'RECTIFIER_A' | 'RECTIFIER_B' | 'RECTIFIER' | 'DATA_CENTER' | 'CO_LOCATION';

export interface CanonicalRoom {
  roomId: CanonicalRoomId;
  displayName: string; // sesuai tampilan dashboard yang sudah ada (mis. "R. NMS")
  aliases: string[];
  /** Room "bergerak" mengikuti site pada dashboard bila slot default tak spesifik */
  siteAgnostic?: boolean;
}

export const CANONICAL_ROOMS: CanonicalRoom[] = [
  { roomId: 'MMR', displayName: 'R. MMR', aliases: ['mmr', 'main machine room'], siteAgnostic: true },
  { roomId: 'NMS', displayName: 'R. NMS', aliases: ['nms', 'r. nms'], siteAgnostic: true },
  { roomId: 'R_SEAUS', displayName: 'R. SEA-US', aliases: ['sea-us', 'sea us', 'r. sea-us', 'room sea-us'] },
  { roomId: 'RECTIFIER_1', displayName: 'R. Rectifier 1', aliases: ['rectifier 1', 'rect 1', 'r. rectifier 1'] },
  { roomId: 'RECTIFIER_2', displayName: 'R. Rectifier 2', aliases: ['rectifier 2', 'rect 2', 'r. rectifier 2'] },
  { roomId: 'RECTIFIER_A', displayName: 'R. Rectifier A', aliases: ['rectifier a', 'rect a', 'r. rectifier a'] },
  { roomId: 'RECTIFIER_B', displayName: 'R. Rectifier B', aliases: ['rectifier b', 'rect b', 'r. rectifier b'] },
  { roomId: 'RECTIFIER', displayName: 'R. Rectifier', aliases: ['rectifier', 'rect', 'r. rectifier'], siteAgnostic: true },
  { roomId: 'DATA_CENTER', displayName: 'R. Data Center', aliases: ['data center', 'datacenter', 'r. data center'] },
  { roomId: 'CO_LOCATION', displayName: 'R. Co-Location', aliases: ['co-location', 'co location', 'colo', 'co location'] }
];

// -------------------------------------------------------------
// SITE RESOLUTION (exact alias -> fuzzy dengan context evidence)
// -------------------------------------------------------------

export interface SiteResolution {
  siteId: CanonicalSiteId | null;
  displayName: string | null;
  rawTerm: string;
  confidence: number;   // 0..1
  method: 'EXACT_ALIAS' | 'FUZZY_CONTEXT' | 'NONE';
  needsReview: boolean; // confidence < 0.8 -> NEEDS REVIEW (Requirement #26)
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ') // buang titik/kolon/bintang WhatsApp
    .replace(/\s+/g, ' ')
    .trim();

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Resolve site dari segmen teks.
 * @param segment potongan laporan
 * @param contextEvidence sinyal pendukung (mis. segmen juga memuat "MMR"/"suhu" -> operasional)
 */
export function resolveSite(segment: string, contextEvidence = 0): SiteResolution {
  const norm = normalize(segment);

  // 1. Exact alias (paling dipercaya)
  for (const site of CANONICAL_SITES) {
    for (const alias of site.aliases) {
      const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(norm)) {
        return {
          siteId: site.siteId,
          displayName: site.displayName,
          rawTerm: segment,
          confidence: 0.97,
          method: 'EXACT_ALIAS',
          needsReview: false
        };
      }
    }
  }

  // 2. Fuzzy per kata (typo, #59-60): hanya jika ada context evidence >= 1
  //    (mencegah "abc 31" dipaksa jadi site — Requirement #65)
  if (contextEvidence >= 1 && norm.length >= 4) {
    let best: { site: CanonicalSite; score: number; word: string } | null = null;
    for (const word of norm.split(' ')) {
      if (word.length < 4) continue; // kata pendek terlalu ambigu utk fuzzy
      for (const site of CANONICAL_SITES) {
        for (const alias of site.aliases) {
          // bandingkan kata dengan alias utama alias (kata pertama cukup representatif)
          const aliasHead = alias.split(' ')[0];
          if (aliasHead.length < 4) continue;
          const dist = levenshtein(word, aliasHead);
          const maxLen = Math.max(word.length, aliasHead.length);
          const score = 1 - dist / maxLen;
          if (!best || score > best.score) best = { site, score, word };
        }
      }
    }
    // threshold ketat: >=0.75 similarity DAN evidence konteks ada
    if (best && best.score >= 0.75) {
      const confidence = Math.min(0.75, best.score * 0.75 + contextEvidence * 0.05);
      return {
        siteId: best.site.siteId,
        displayName: best.site.displayName,
        rawTerm: segment,
        confidence,
        method: 'FUZZY_CONTEXT',
        needsReview: confidence < 0.8
      };
    }
  }

  return {
    siteId: null,
    displayName: null,
    rawTerm: segment,
    confidence: 0,
    method: 'NONE',
    needsReview: true
  };
}

// -------------------------------------------------------------
// ROOM RESOLUTION
// -------------------------------------------------------------

export interface RoomResolution {
  roomId: CanonicalRoomId | null;
  displayName: string | null;
  rawTerm: string;
  confidence: number;
  method: 'EXACT_ALIAS' | 'NONE';
}

export function resolveRoom(segment: string): RoomResolution {
  const norm = normalize(segment);
  for (const room of CANONICAL_ROOMS) {
    for (const alias of room.aliases) {
      const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(norm)) {
        return {
          roomId: room.roomId,
          displayName: room.displayName,
          rawTerm: segment,
          confidence: 0.95,
          method: 'EXACT_ALIAS',
        };
      }
    }
  }
  return { roomId: null, displayName: null, rawTerm: segment, confidence: 0, method: 'NONE' };
}

// -------------------------------------------------------------
// KONTRAK UI: pilihan untuk <select> (Requirement #5)
// -------------------------------------------------------------

export interface SiteOption {
  value: CanonicalSiteId | 'ALL';
  label: string;
}

export function getSiteSelectOptions(includeAll = true): SiteOption[] {
  const options: SiteOption[] = CANONICAL_SITES.map(s => ({
    value: s.siteId,
    label: s.displayName
  }));
  if (includeAll) {
    return [{ value: 'ALL', label: 'Semua Site' }, ...options];
  }
  return options;
}

/** displayName dari siteId (untuk render label konsisten) */
export function getSiteDisplayName(siteId: string | undefined): string {
  if (!siteId || siteId === 'ALL') return 'Semua Site';
  return CANONICAL_SITES.find(s => s.siteId === siteId)?.displayName ?? siteId;
}

// Konversi dari SiteId lama (naturalLanguageExtractor) ke canonical baru
export type LegacySiteId = 'KAUDITAN' | 'MANADO_MINAHASA' | 'DC_MDO_CENTRUM';
export function legacyToCanonical(site: LegacySiteId): CanonicalSiteId {
  switch (site) {
    case 'KAUDITAN': return 'CLS_KAUDITAN';
    case 'MANADO_MINAHASA': return 'CLS_MANADO_MINAHASA';
    case 'DC_MDO_CENTRUM': return 'DC_MDO_CENTRUM';
  }
}
export function canonicalToLegacy(site: CanonicalSiteId): LegacySiteId {
  switch (site) {
    case 'CLS_KAUDITAN': return 'KAUDITAN';
    case 'CLS_MANADO_MINAHASA': return 'MANADO_MINAHASA';
    case 'DC_MDO_CENTRUM': return 'DC_MDO_CENTRUM';
  }
}

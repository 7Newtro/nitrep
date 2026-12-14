/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Section Segmenter — "section-first, extraction-second"
 *
 * Tujuan: memisahkan laporan mentah menjadi span section yang ter-scoped (site,
 * heading, rentang baris), sehingga ekstraktor tidak lagi memindai SELURUH teks
 * dan tidak bocor antar-bagian ketika format berubah (enter, paragraf, kalimat
 * per kalimat, section menyatu).
 *
 * Prinsip:
 *  - Heading dikenali dari leksikon industri NIT (cuaca, optik, PFE, site,
 *    BBM, BMH/OSP, on duty, security, kesimpulan, next focus, notes).
 *  - Site diwariskan dari header terdekat (CLS Kauditan / DC Centrum / Manado).
 *  - Free-form tanpa heading: semua baris jadi satu span UNKNOWN (fallback
 *    ekstraksi global tetap berjalan, tidak ada data yang dibuang).
 *  - Inline heading ("Kondisi Cuaca: CERAH") dan heading menyatu dengan isi
 *    tetap dikenali; dekorator (====, ----) dianggap batas section.
 */

import type { SiteId } from '../semantic/naturalLanguageExtractor';

export type ReportSectionKind =
  | 'HEADER'
  | 'WEATHER'
  | 'OPTICAL_SEA_US'
  | 'OPTICAL_IGG'
  | 'OPTICAL_DWDM'
  | 'PFE_SEA_US'
  | 'PFE_BIFROST'
  | 'SITE_CONDITION'
  | 'BBM_GENSET'
  | 'BMH_OSP'
  | 'ON_DUTY'
  | 'SECURITY'
  | 'TEAM_HEALTH'
  | 'CONCLUSION'
  | 'NEXT_FOCUS'
  | 'NOTES'
  | 'UNKNOWN';

export interface SectionSpan {
  kind: ReportSectionKind;
  heading: string;
  startLine: number;
  endLine: number;
  text: string;
  site?: SiteId;
  confidence: number;
  isHeading: boolean;
}

export interface ClassifiedLine {
  index: number;
  raw: string;
  kind: ReportSectionKind;
  site?: SiteId;
  isHeading: boolean;
  headingText?: string;
  inlineBody?: string;
}

export interface SegmentationResult {
  spans: SectionSpan[];
  lines: ClassifiedLine[];
  siteHeaders: Array<{ line: number; site: SiteId; text: string }>;
}

// -------------------------------------------------------------
// Site header detection
// -------------------------------------------------------------

const SITE_HEADER_PATTERNS: Array<{ re: RegExp; site: SiteId }> = [
  { re: /kauditan/i, site: 'KAUDITAN' },
  { re: /manado\s*[-–]?\s*minahasa|minahasa|mami\b/i, site: 'MANADO_MINAHASA' },
  { re: /dc\s*mdo\s*centrum|centrum\b/i, site: 'DC_MDO_CENTRUM' }
];

function detectSiteFromLine(clean: string): SiteId | undefined {
  // Header site eksplisit
  const lokasiMatch = clean.match(/^\s*[a-z][.)]?\s*lokasi\s+(.+)$/i);
  const target = lokasiMatch ? lokasiMatch[1] : clean;
  // Jika baris dimulai dengan keyword site, prioritaskan site tersebut
  // (mencegah site keyword di klausa berikutnya menimpa site awal baris).
  const leadMatch = clean.match(/^\s*(?:cls\s*)?(kauditan|manado\s*[-–]?\s*minahasa|minahasa|mami|dc\s*mdo\s*centrum|centrum)/i);
  if (leadMatch) {
    const lead = leadMatch[1];
    if (/kauditan/i.test(lead)) return 'KAUDITAN';
    if (/manado|minahasa|mami/i.test(lead)) return 'MANADO_MINAHASA';
    if (/centrum|dc\s*mdo/i.test(lead)) return 'DC_MDO_CENTRUM';
  }
  if (!/kauditan|manado|minahasa|mami|centrum|cls|dc\s*mdo/i.test(target)) return undefined;
  // "Manado Area" polos (tanpa Minahasa/CLS) bukan site laporan
  if (/\bmanado\b/i.test(target) && !/minahasa|mami|cls/i.test(target)) return undefined;
  for (const p of SITE_HEADER_PATTERNS) {
    if (p.re.test(target)) return p.site;
  }
  // Title line "CLS Kauditan Building Security Report"
  if (/cls\s*kauditan/i.test(clean) && /building|security|report|nit/i.test(clean)) return 'KAUDITAN';
  if (/cls\s*manado\s*minahasa/i.test(clean)) return 'MANADO_MINAHASA';
  return undefined;
}

function isSiteHeaderLine(clean: string): boolean {
  if (/^\s*[a-z][.)]?\s*lokasi\b/i.test(clean)) return true;
  if (/cls\s*kauditan/i.test(clean) && /building|security|report/i.test(clean)) return true;
  if (/cls\s*manado\s*minahasa/i.test(clean) && /report|nit|network/i.test(clean)) return true;
  if (/^network\s*indonesia\s*timur/i.test(clean)) return false; // bukan site
  return false;
}

// -------------------------------------------------------------
// Heading detection
// -------------------------------------------------------------

const STATUS_WORDS = /\b(normal|aman|ok|okay|baik|standby|siaga|working|secure|penuh|low|off|on|trouble|kondusif|waspada)\b/i;

function splitInlineHeading(text: string): { head: string; body: string } | null {
  const colon = text.indexOf(':');
  if (colon >= 0 && colon < text.length - 1) {
    const head = text.slice(0, colon).trim();
    const body = text.slice(colon + 1).trim();
    if (head.length > 0 && head.split(/\s+/).length <= 8) {
      return { head, body };
    }
  }
  return null;
}

function classifyHeading(head: string, rawLine: string): ReportSectionKind | null {
  const h = head.toLowerCase().replace(/[*•⦁●▪◦]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!h) return null;
  const words = h.split(/\s+/).length;

  // Site header (bukan section data)
  if (isSiteHeaderLine(head)) return 'HEADER';

  // Health
  if (/^(laporan\s*)?kesehatan\b/.test(h) || /^team\s*health\b/.test(h)) return 'TEAM_HEALTH';

  // On duty
  if (/\bon\s*duty\b/.test(h) || /^petugas\s*(jaga|on)\b/.test(h) || /^shift\s*(pagi|siang|malam|sore)\b/.test(h)) return 'ON_DUTY';

  // Weather
  if (/^(kondisi\s*)?cuaca\b/.test(h) || /^weather(\s*conditions?)?$/.test(h)) return 'WEATHER';

  // Conclusion
  if (/^(kesimpulan|conclusion|catatan\s*akhir|penutup)\b/.test(h)) return 'CONCLUSION';

  // Next focus
  if (/^(next\s*focus|tindak\s*lanjut|rekomendasi|rencana\s*tindak)\b/.test(h)) return 'NEXT_FOCUS';

  // Notes
  if (/^(notes?|catatan)\b/.test(h)) return 'NOTES';

  // PFE
  if (/^pfe\s*bifrost\b|^bifrost\b/.test(h)) return 'PFE_BIFROST';
  if (/^pfe\s*sea\s*-?\s*us\b/.test(h)) return 'PFE_SEA_US';
  if (/^pfe\b/.test(h) && words <= 6) return 'PFE_SEA_US';
  if (/^conv(erter)?\s*(status|sea|bifrost)\b/.test(h)) return 'PFE_SEA_US';

  // Optical
  if (/^(osp\s*)?sea\s*-?\s*us(\s*status)?$/.test(h)) return 'OPTICAL_SEA_US';
  if (/^(osp\s*)?igg(\s*status)?$/.test(h)) return 'OPTICAL_IGG';
  if (/^dwdm\b/.test(h) && words <= 7) return 'OPTICAL_DWDM';
  if (/^osp\s*telin\b/.test(h)) return 'BMH_OSP';
  if (/^fraunthall\b/.test(h)) return 'BMH_OSP';

  // BBM / fuel
  if (/^(bbm|solar|fuel|genset|generator|tangki|tank|fuel\s*tank|main\s*generator)\b/.test(h) && words <= 6) return 'BBM_GENSET';

  // BMH / patrol
  if (/^(pengecekan\s*patroli|patroli|patrol|laporan\s*patroli|bmh|osp|jalur\s*kabel|rute\s*kabel|koordinat|pos\s*[a-z])\b/.test(h) && words <= 8) return 'BMH_OSP';

  // Security
  if (/^(security|keamanan|satpam|cctv|apar|fire\s*extinguisher|access\s*control)\b/.test(h) && words <= 6) return 'SECURITY';

  // Site condition / room headers
  if (/^(kondisi|site\s*condition|building\s*condition|environment|lingkungan)\b/.test(h)) return 'SITE_CONDITION';
  if (/^(ruangan|room\s*condition|environment)\b/.test(h)) return 'SITE_CONDITION';
  if (/^(floor|lantai|outdoor|indoor)\b/.test(h)) return 'SITE_CONDITION';

  // Room header exact (Title Case, tanpa status word, tanpa titik di akhir)
  const isRoomHeader =
    !STATUS_WORDS.test(h) &&
    !h.endsWith('.') &&
    /^(battery\s*room(\s+[a-z0-9])?|mmr|nms|rectifier(\s*room)?\s*[a-z0-9]*|data\s*center|co\s*-?\s*location(\s+[a-z0-9]*)?|central\s*lobby|spare\s*parts\s*room|sea\s*-?\s*us\s*room|power\s*room|control\s*room|server\s*room|equipment\s*room|hall|lobby\s*room|pantry\s*room|meeting\s*room|manager\s*room|staff\s*room|mushola\s*room|collab\s*area|generator\s*area|crane\s*room)\s*:?$/.test(h) &&
    (/[A-Z]/.test(head) || head.endsWith(':') || words <= 3);
  if (isRoomHeader) return 'SITE_CONDITION';

  // All-caps multi-word heading (e.g. "KONDISI CUACA", "SECURITY ON DUTY")
  if (head === head.toUpperCase() && /[A-Z]/.test(head) && words >= 2 && words <= 8 && !STATUS_WORDS.test(h)) {
    if (/cuaca/.test(h)) return 'WEATHER';
    if (/on\s*duty/.test(h)) return 'ON_DUTY';
    if (/kesimpulan/.test(h)) return 'CONCLUSION';
    if (/next\s*focus/.test(h)) return 'NEXT_FOCUS';
    if (/security|keamanan/.test(h)) return 'SECURITY';
    if (/site|kondisi|ruangan/.test(h)) return 'SITE_CONDITION';
    if (/bbm|solar|genset|fuel/.test(h)) return 'BBM_GENSET';
    if (/optik|optical|sea|igg|dwdm/.test(h)) return 'OPTICAL_SEA_US';
    if (/pfe|conv/.test(h)) return 'PFE_SEA_US';
    if (/patroli|patrol|bmh|osp/.test(h)) return 'BMH_OSP';
    return 'UNKNOWN';
  }

  return null;
}

// -------------------------------------------------------------
// Segmentasi
// -------------------------------------------------------------

function splitLogicalLines(rawText: string): string[] {
  const out: string[] = [];
  for (const raw of rawText.split('\n')) {  // pecah inline heading menyatu
    let parts = [raw];
    // pecah pada keyword yang diikuti ':' (tanpa spasi sebelum keyword)
    const kwSplit = raw.split(/\s+(?=(?:kondisi\s+cuaca|cuaca|bbm|solar|genset|pfe|conv(?:erter)?|suhu|temperature|security|patroli|patrol|catatan|notes|kesimpulan|conclusion|next\s*focus|tindak\s*lanjut)\s*:)/i);
    if (kwSplit.length > 1) parts = kwSplit;
    // pecah pada boundary site (free-form multi-site dalam satu baris)
    parts = parts.flatMap(p => p.split(/(?=\b(?:cls\s*kauditan|dc\s*mdo\s*centrum|cls\s*manado\s*[-–]?\s*minahasa|manado\s*minahasa)\b)/i));
    // pecah pada ';' (aman)
    parts = parts.flatMap(p => p.split(/\s*;\s*/));
    for (const p of parts) {
      if (p.trim()) out.push(p);
    }
  }
  return out;
}

export function segmentReport(rawText: string): SegmentationResult {
  const logical = splitLogicalLines(rawText);
  const lines: ClassifiedLine[] = [];
  const spans: SectionSpan[] = [];
  const siteHeaders: Array<{ line: number; site: SiteId; text: string }> = [];

  let currentSite: SiteId | undefined;
  let currentKind: ReportSectionKind = 'UNKNOWN';
  let currentHeading = '';
  let currentStart = 0;
  let currentLines: string[] = [];
  let currentIsHeading = false;
  let currentHeadingText = '';

  const flush = (endIdx: number) => {
    const text = currentLines.join('\n').trim();
    if (text.length === 0 && currentHeading === '') return;
    spans.push({
      kind: currentKind,
      heading: currentHeading,
      startLine: currentStart,
      endLine: endIdx,
      text,
      site: currentSite,
      confidence: currentIsHeading ? 0.9 : 0.5,
      isHeading: currentIsHeading
    });
  };

  for (let i = 0; i < logical.length; i++) {
    const raw = logical[i];
    const clean = raw.replace(/[*•⦁●▪◦]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) continue;

    // Separator dekoratif -> batas section
    if (/^[=*\-_.\s]{4,}$/.test(clean)) {
      flush(i - 1);
      currentKind = 'UNKNOWN';
      currentHeading = '';
      currentLines = [];
      currentIsHeading = false;
      currentHeadingText = '';
      continue;
    }

    // Site header detection
    const siteFromLine = detectSiteFromLine(clean);
    if (siteFromLine && isSiteHeaderLine(clean)) {
      flush(i - 1);
      currentSite = siteFromLine;
      siteHeaders.push({ line: i, site: siteFromLine, text: clean });
      // Site header sendiri jadi span HEADER
      currentKind = 'HEADER';
      currentHeading = clean;
      currentStart = i;
      currentLines = [raw];
      currentIsHeading = true;
      currentHeadingText = clean;
      flush(i);
      currentKind = 'UNKNOWN';
      currentHeading = '';
      currentLines = [];
      currentIsHeading = false;
      continue;
    }
    // Site mention non-header: update currentSite jika belum set ATAU baris
    // dimulai dengan keyword site (free-form multi-site, setelah split boundary).
    if (siteFromLine) {
      const startsWithSite = /^\s*(?:cls|dc|kauditan|manado|minahasa|centrum)/i.test(clean) &&
        /kauditan|manado|minahasa|centrum/i.test(clean.slice(0, 40));
      if (!currentSite || startsWithSite) {
        currentSite = siteFromLine;
      }
    }

    // Inline heading?
    const inline = splitInlineHeading(clean);
    let headToClassify = clean;
    let inlineBody: string | undefined;
    if (inline) {
      const k = classifyHeading(inline.head, raw);
      if (k) {
        headToClassify = inline.head;
        inlineBody = inline.body;
      }
    }

    const kind = classifyHeading(headToClassify, raw);

    if (kind) {
      // flush previous
      flush(i - 1);
      currentKind = kind;
      currentHeading = headToClassify;
      currentStart = i;
      currentLines = inlineBody ? [inlineBody] : [];
      currentIsHeading = true;
      currentHeadingText = headToClassify;
      // site from heading?
      const s = detectSiteFromLine(headToClassify);
      if (s) currentSite = s;
      lines.push({
        index: i,
        raw,
        kind,
        site: currentSite,
        isHeading: true,
        headingText: headToClassify,
        inlineBody
      });
      if (inlineBody && inlineBody.trim()) {
        // body line classified same kind
        lines.push({
          index: i,
          raw: inlineBody,
          kind,
          site: currentSite,
          isHeading: false
        });
      }
      continue;
    }

    // Body line
    if (currentLines.length === 0 && currentKind === 'UNKNOWN' && currentHeading === '') {
      currentStart = i;
    }
    currentLines.push(raw);
    lines.push({
      index: i,
      raw,
      kind: currentKind,
      site: currentSite,
      isHeading: false
    });
  }

  flush(logical.length - 1);

  // Merge consecutive same-kind spans (kecuali UNKNOWN yang berbeda site)
  const merged: SectionSpan[] = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (
      last &&
      sp.kind === last.kind &&
      sp.kind !== 'UNKNOWN' &&
      sp.site === last.site &&
      sp.startLine === last.endLine + 1
    ) {
      last.endLine = sp.endLine;
      last.text = (last.text + '\n' + sp.text).trim();
    } else {
      merged.push({ ...sp });
    }
  }

  return { spans: merged, lines, siteHeaders };
}

export function sectionsOf(seg: SegmentationResult, kind: ReportSectionKind): SectionSpan[] {
  return seg.spans.filter(s => s.kind === kind);
}

export function spanText(seg: SegmentationResult, kind: ReportSectionKind): string {
  return seg.spans.filter(s => s.kind === kind).map(s => s.text).join('\n');
}

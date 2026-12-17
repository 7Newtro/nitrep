/**
 * Telin NIT Operational Report Intelligence Dashboard
 * AI Extraction Client (Requirement #4, #5, #6, #15, #16)
 *
 * Peran AI: INTERPRETER, bukan penulis fakta.
 * Alur (Requirement #15):
 *   USER TEXT -> DETERMINISTIC PARSER -> (bila ambigu) AI FALLBACK
 *   -> STRUCTURED JSON -> VALIDATION -> PATCH STATE -> DASHBOARD
 *
 * AI mengembalikan JSON terstruktur, lalu DIKONVERSI menjadi kalimat kanonik
 * yang diparsing ulang oleh parser deterministik. Dengan demikian:
 * - Hanya ADA SATU jalur validasi (parser) — AI tidak bisa menyuntik layout/HTML.
 * - Fakta karangan AI otomatis dibuang oleh validator rentang & binding site.
 * - AI hanya dipanggil bila parser deterministik menemukan input ambigu.
 */

import { parseRawOperationalReport } from '../parser/masterParser';
import { extractFactsFromText, ExtractionContext } from '../parser/semantic/naturalLanguageExtractor';
import { CanonicalReportState } from '../schema/types';
import { selectGapSegments } from './aiGap';

interface AiExtractedFact {
  site?: string | null;
  location?: string | null;
  parameter?: string | null;
  value?: number | null;
  unit?: string | null;
  present?: boolean | null;
  confidence?: number | null;
}

/** Konversi JSON AI -> kalimat kanonik yang dipahami parser deterministik. */
function aiFactToCanonicalSentence(f: AiExtractedFact): string | null {
  if (!f || !f.parameter) return null;

  // VALIDATOR: buang fakta tanpa nilai & tanpa status keberadaan (tak bisa diverifikasi)
  const param = f.parameter.toLowerCase().trim();

  switch (param) {
    case 'temperature': {
      if (f.value === null || f.value === undefined || Number.isNaN(f.value)) return null;
      // Validator rentang fisik (sama seperti parser): tolak nilai mustahil
      if (f.value < -20 || f.value > 100) return null;
      const room = f.location ? f.location : '';
      const site = f.site ? ` ${f.site}` : '';
      return `${room ? room + ' ' : ''}${site} suhu ${f.value} derajat.`.trim();
    }
    case 'humidity': {
      if (f.value === null || f.value === undefined || Number.isNaN(f.value)) return null;
      if (f.value < 0 || f.value > 100) return null;
      const room = f.location ? f.location : '';
      const site = f.site ? ` ${f.site}` : '';
      return `${room ? room + ' ' : ''}${site} kelembaban ${f.value}%.`.trim();
    }
    case 'third_party': {
      if (f.present === null || f.present === undefined) return null;
      return f.present
        ? `Terdapat pekerjaan pihak ke-3 di sekitar area CLS.`
        : `Tidak ada pekerjaan pihak ke-3 di sekitar area CLS.`;
    }
    case 'weather': {
      if (!f.unit) return null;
      return `Kondisi Cuaca ${String(f.unit).toUpperCase()}.`;
    }
    case 'fuel': {
      if (f.value === null || f.value === undefined || Number.isNaN(f.value)) return null;
      if (f.value < 0 || f.value > 200000) return null;
      return `BBM ${f.site || 'CLS Kauditan'} ${f.location || 'Daily Tank'} ${f.value} L.`;
    }
    case 'genset_status':
    case 'battery_status': {
      if (!f.unit && !f.value) return null;
      const label = param === 'genset_status' ? 'Genset' : 'Battery';
      return `${label} ${f.site ? f.site : ''} ${f.unit || f.value}.`.trim();
    }
    default:
      return null;
  }
}

export interface AiFallbackResult {
  ok: boolean;
  message: string;
}

/**
 * Memanggil AI hanya untuk segmen yang GAGAL dipahami parser deterministik
 * (requiresContext / unmatched), lalu mem-merge hasil validnya ke state.
 */
export async function runAiFallbackExtraction(
  rawInput: string,
  currentState: CanonicalReportState,
  sessionContext: ExtractionContext
): Promise<AiFallbackResult> {
  // Tentukan apakah AI perlu dipanggil (hemat resource: tidak setiap generate)
  const hasAmbiguity =
    (currentState.requiresContext?.length ?? 0) > 0 ||
    (currentState.unmatchedSegments?.length ?? 0) > 0;

  if (!hasAmbiguity) {
    return { ok: false, message: 'Parser deterministik sudah memahami seluruh input — AI tidak diperlukan.' };
  }

  // Hanya kirim segmen ambigu yang benar-benar bermakna (bukan baris
  // terstruktur/heading/roster yang sudah ditangani parser deterministik).
  const gapSegments = selectGapSegments(currentState);
  if (gapSegments.length === 0) {
    return { ok: false, message: 'Tidak ada celah bermakna — AI tidak diperlukan.' };
  }
  const ambiguousText = gapSegments.join('\n');

  try {
    const res = await fetch('/api/gemini/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: ambiguousText, context: sessionContext })
    });

    if (!res.ok) {
      return { ok: false, message: 'Endpoint AI tidak tersedia.' };
    }

    const data = await res.json();
    if (!data.isAiGenerated || !Array.isArray(data.facts) || data.facts.length === 0) {
      return {
        ok: false,
        message:
          data.note ||
          'AI tidak menghasilkan fakta tambahan. Bagian ambigu ditampilkan sebagai REQUIRES CONTEXT.'
      };
    }

    // Konversi JSON -> kalimat kanonik -> parsing deterministik ulang (validasi tunggal)
    const canonicalSentences = (data.facts as AiExtractedFact[])
      .map(aiFactToCanonicalSentence)
      .filter((s): s is string => !!s);

    if (canonicalSentences.length === 0) {
      return { ok: false, message: 'Hasil AI tidak lolos validator (tidak ada fakta terverifikasi).' };
    }

    const aiText = canonicalSentences.join(' ');
    // Merge ke state saat ini: parser hanya akan meng-update entity yang divalidasi
    const merged = parseRawOperationalReport(aiText, currentState, sessionContext);

    Object.assign(currentState, merged);

    return {
      ok: true,
      message: `AI memahami ${canonicalSentences.length} fakta tambahan (lolos validasi).`
    };
  } catch (err: any) {
    return { ok: false, message: `AI fallback gagal: ${err?.message || 'kesalahan jaringan'}` };
  }
}

/** Helper kecil untuk status ambiguitas (dipakai UI bila perlu). */
export function hasAmbiguousInput(state: CanonicalReportState): boolean {
  return (
    (state.requiresContext?.length ?? 0) > 0 || (state.unmatchedSegments?.length ?? 0) > 0
  );
}

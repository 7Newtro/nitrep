/**
 * Telin NIT Operational Report Intelligence Dashboard
 * SEMANTIC PROVIDER ABSTRACTION (IMPROVEMENT 2 — Req #22, #23)
 *
 * Arsitektur (Req #22):
 *   REPORT CORPUS + DOMAIN SEMANTIC REGISTRY + DASHBOARD SCHEMA
 *   + LOCAL SEMANTIC ENGINE (deterministik, selalu dipakai dulu)
 *   + AI FALLBACK (hanya untuk semantic resolution input ambigu)
 *
 * Kontrak Gemini (Req #23):
 *   RAW REPORT -> semantic interpretation -> STRUCTURED OBSERVATIONS (JSON).
 *   - Gemini TIDAK pernah dipanggil dari frontend langsung:
 *     GeminiSemanticProvider hanya POST ke backend `/api/semantic/interpret`,
 *     API key & model credential tetap server-side.
 *   - Output structured JSON, BUKAN chatbot, BUKAN rendering dashboard.
 *   - Research/interpretation hanya untuk MEMAHAMI ARTI — tidak mengarang
 *     nilai operational data (validator parser tetap satu jalur kebenaran).
 *   - Internal AI status TIDAK diekspos ke UI: provider gagal -> null -> lokal.
 */

import { extractFactsFromText } from '../../parser/semantic/naturalLanguageExtractor';
import type { FactKind } from '../../parser/semantic/naturalLanguageExtractor';

// -------------------------------------------------------------
// KONTRAK STRUCTURED OUTPUT
// -------------------------------------------------------------

/** Tipe observasi semantic — selaras dengan FactKind non-numerik Req #1. */
export type SemanticObservationType =
  | 'QUANTITATIVE'
  | 'STATUS'
  | 'INCIDENT'
  | 'CONDITION'
  | 'HAZARD'
  | 'FINDING'
  | 'ACTION'
  | 'PERSONNEL';

export interface SemanticObservationDraft {
  site?: string;          // canonical: KAUDITAN / MANADO_MINAHASA / DC_MDO_CENTRUM
  room?: string;          // canonical: MMR, NMS, RECTIFIER 1, ...
  equipment?: string;     // BMH, PAC 1, Genset Backup, ...
  type: SemanticObservationType;
  metric?: string;        // temperature, humidity, fire_incident, ...
  value?: string;         // "30°C" — string, BUKAN fakta numerik langsung
  confidence: number;     // 0..1
  reason: string;         // concise reason untuk debugger (bukan chain-of-thought)
  sourceSpan?: string;    // evidence: span teks asal
}

export interface SemanticUnresolved {
  segment: string;
  reason: string;
}

export interface SemanticInterpretation {
  observations: SemanticObservationDraft[];
  unresolved: SemanticUnresolved[];
  provider: string;
}

export interface SemanticProvider {
  readonly name: string;
  isAvailable(): Promise<boolean>;
  interpret(rawReport: string): Promise<SemanticInterpretation | null>;
}

// -------------------------------------------------------------
// LOCAL SEMANTIC PROVIDER (deterministik — selalu tersedia)
// -------------------------------------------------------------

const KIND_TO_TYPE: Record<FactKind, SemanticObservationType | null> = {
  TEMPERATURE: 'QUANTITATIVE',
  HUMIDITY: 'QUANTITATIVE',
  THIRD_PARTY: 'STATUS',
  WEATHER: 'STATUS',
  GENSET_STATUS: 'STATUS',
  BATTERY_STATUS: 'STATUS',
  FUEL_LITERS: 'QUANTITATIVE',
  GENSET_FUEL: 'QUANTITATIVE',
  CONVERTER_STATUS: 'STATUS',
  SITE_CONTEXT: null, // audit trail context, bukan observasi
  INCIDENT: 'INCIDENT',
  CONDITION: 'CONDITION',
  FINDING: 'FINDING',
  HAZARD: 'HAZARD',
  ACTION: 'ACTION',
  STATUS: 'STATUS',
  ACTIVITY_STATUS: 'STATUS',
  SAFETY: 'STATUS',
  ACTIVITY: 'ACTION',
  EQUIPMENT_REFERENCE: 'STATUS'
};

const KIND_TO_METRIC: Partial<Record<FactKind, string>> = {
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  THIRD_PARTY: 'third_party_activity',
  WEATHER: 'weather',
  GENSET_STATUS: 'genset_status',
  BATTERY_STATUS: 'battery_status',
  FUEL_LITERS: 'fuel_level',
  GENSET_FUEL: 'genset_fuel',
  CONVERTER_STATUS: 'converter_status',
  INCIDENT: 'incident',
  CONDITION: 'condition',
  FINDING: 'finding',
  HAZARD: 'hazard',
  ACTION: 'action',
  STATUS: 'equipment_status',
  ACTIVITY_STATUS: 'activity_status',
  SAFETY: 'safety',
  ACTIVITY: 'activity',
  EQUIPMENT_REFERENCE: 'equipment_reference'
};

export class LocalSemanticProvider implements SemanticProvider {
  readonly name = 'local-semantic-engine';

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async interpret(rawReport: string): Promise<SemanticInterpretation | null> {
    if (!rawReport || !rawReport.trim()) return null;

    const result = extractFactsFromText(rawReport);
    const observations: SemanticObservationDraft[] = [];

    for (const fact of result.facts) {
      const type = KIND_TO_TYPE[fact.kind];
      if (!type) continue; // SITE_CONTEXT tidak diekspos sebagai observasi
      observations.push({
        site: fact.site,
        room: fact.room,
        equipment: fact.equipment,
        type,
        metric: KIND_TO_METRIC[fact.kind],
        value:
          fact.value !== undefined && fact.value !== null
            ? `${fact.value}${fact.unit ?? ''}`
            : fact.unit && fact.kind !== 'FUEL_LITERS'
              ? fact.unit
              : undefined,
        confidence: fact.confidence,
        reason: fact.requiresContext
          ? `Entity tidak dapat diikat ke site/room dari analisis dokumen (${fact.contextMissing ?? 'CONTEXT'}).`
          : `Dipahami oleh engine lokal: konteks site/room/equipment resolved dari dokumen.`,
        sourceSpan: fact.rawSegment
      });
    }

    const unresolved: SemanticUnresolved[] = result.unmatchedSegments.map(seg => ({
      segment: seg,
      reason: 'Tidak ada aturan semantic yang cocok — tidak dipaksa ke entity terdekat.'
    }));

    return { observations, unresolved, provider: this.name };
  }
}

// -------------------------------------------------------------
// GEMINI SEMANTIC PROVIDER (fallback, via backend server-side)
// -------------------------------------------------------------

export class GeminiSemanticProvider implements SemanticProvider {
  readonly name = 'gemini-semantic-fallback';

  /**
   * TIDAK mengekspos status internal AI ke UI — hanya dicek internally.
   * Availability ditentukan lewat health endpoint server (key tetap server-side).
   */
  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch('/api/health', { method: 'GET' });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data?.geminiConfigured);
    } catch {
      return false;
    }
  }

  /** POST RAW REPORT ke backend -> structured observations JSON. */
  async interpret(rawReport: string): Promise<SemanticInterpretation | null> {
    if (!rawReport || !rawReport.trim()) return null;
    try {
      const res = await fetch('/api/semantic/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: rawReport })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !Array.isArray(data.observations)) return null;
      return {
        observations: data.observations,
        unresolved: Array.isArray(data.unresolved) ? data.unresolved : [],
        provider: this.name
      };
    } catch {
      // Gemini gagal -> provider mengembalikan null (bukan error ke user)
      return null;
    }
  }
}

// -------------------------------------------------------------
// REGISTRY: lokal dulu, Gemini hanya fallback untuk resolusi ambigu
// -------------------------------------------------------------

const localProvider = new LocalSemanticProvider();
const geminiProvider = new GeminiSemanticProvider();

export function getLocalSemanticProvider(): SemanticProvider {
  return localProvider;
}

export function getGeminiSemanticProvider(): SemanticProvider {
  return geminiProvider;
}

/**
 * interpretWithFallback:
 * 1. Engine lokal dipakai selalu (satu jalur kebenaran tetap di parser).
 * 2. Bila hasil lokal punya unresolved/ambigu dan Gemini tersedia,
 *    hasil Gemini digabung SEBAGAI DRAFT — validasi tetap milik parser.
 */
export async function interpretWithFallback(
  rawReport: string
): Promise<SemanticInterpretation> {
  const local = await localProvider.interpret(rawReport);
  const localResult: SemanticInterpretation = local ?? {
    observations: [],
    unresolved: rawReport.trim()
      ? [{ segment: rawReport.trim(), reason: 'Engine lokal tidak menghasilkan interpretasi.' }]
      : [],
    provider: localProvider.name
  };

  const hasAmbiguity =
    localResult.unresolved.length > 0 ||
    localResult.observations.some(o => o.confidence < 0.5);

  if (!hasAmbiguity) return localResult;

  if (await geminiProvider.isAvailable()) {
    const remote = await geminiProvider.interpret(rawReport);
    if (remote && remote.observations.length > 0) {
      return {
        observations: [...localResult.observations, ...remote.observations],
        unresolved: remote.unresolved.length > 0 ? remote.unresolved : localResult.unresolved,
        provider: `${localProvider.name}+${geminiProvider.name}`
      };
    }
  }

  return localResult;
}

/**
 * Telin NIT — Context-Free Message Intelligence & Context-Aware Operational Processing
 *
 * Modul ini menambahkan lapisan interpretasi PESAN (bukan laporan) di atas engine
 * ekstraksi fakta yang sudah ada. Tidak menggantikan parser laporan; memanfaatkan
 * `extractFactsFromText` sebagai sumber fakta, lalu menambahkan:
 *   - identitas entitas (RawMessage, MessageInterpretation, OperationalFact,
 *     OperationalEvent, ConversationContext, SiteContext)
 *   - intent classification (context-free)
 *   - operational domain classification (hierarchy)
 *   - provenance (raw message, source id, value, entity, domain, site, event,
 *     timestamps, confidence, verification status, extraction method, revision)
 *   - uncertainty/clarification
 *   - context-aware resolution (add/update/correct/confirm/complete/new/unrelated)
 *   - dashboard mapping buckets (confirmed/preliminary/planned/ongoing/completed/unverified)
 *
 * Prinsip no-hallucination: fakta yang tidak tersedia TIDAK diarang. Pesan
 * pendek tetap diproses; informasi parsial disimpan sebagai preliminary.
 */

import { extractFactsFromText, ExtractedFact, ExtractionContext } from './naturalLanguageExtractor';

// -------------------------------------------------------------
// IDENTITAS ENTITAS (Req §2)
// -------------------------------------------------------------

export type VerificationStatus =
  | 'UNVERIFIED'
  | 'REPORTED'
  | 'OBSERVED'
  | 'INFERRED'
  | 'SUSPECTED'
  | 'CONFIRMED'
  | 'VERIFIED';

export type FactOrigin = 'OBSERVED' | 'REPORTED' | 'INFERRED' | 'SUSPECTED' | 'CONFIRMED' | 'VERIFIED';

export type MessageIntent =
  | 'FACT_REPORT'
  | 'STATUS_UPDATE'
  | 'PLANNED_ACTIVITY'
  | 'CORRECTION'
  | 'CONFIRMATION'
  | 'COMPLETION'
  | 'NEW_EVENT'
  | 'QUERY'
  | 'UNRELATED'
  | 'UNKNOWN';

export type ContextRelation =
  | 'NEW_FACT'
  | 'UPDATE_FACT'
  | 'CORRECT_FACT'
  | 'CONFIRM_FACT'
  | 'COMPLETE_EVENT'
  | 'NEW_EVENT'
  | 'UNRELATED'
  | 'AMBIGUOUS';

export interface RawMessage {
  id: string;
  text: string;
  receivedAt: string; // ISO
  conversationId?: string;
  reportId?: string;
  siteId?: string;
}

export interface SiteContext {
  siteId?: string;
  siteLabel?: string;
  confidence?: number;
  source?: 'HEADER' | 'BODY' | 'SESSION' | 'UNKNOWN';
}

export interface ConversationContext {
  conversationId: string;
  reportId?: string;
  eventIds?: string[];
  siteContext?: SiteContext;
  messages?: RawMessage[];
}

export interface OperationalFact {
  id: string;
  rawMessageId: string;
  rawText: string;
  extractedValue: any;
  entity?: string;
  domain: string; // operational domain primary
  domains: string[]; // all matched domains
  site?: string;
  room?: string;
  equipment?: string;
  eventAssociation?: string;
  originalTimestamp?: string;
  inputTimestamp: string;
  confidence: number;
  verificationStatus: VerificationStatus;
  origin: FactOrigin;
  extractionMethod: string;
  revisionHistory: Array<{ at: string; note: string }>;
  kind?: string;
  unit?: string;
  requiresContext?: boolean;
  contextMissing?: string;
  dashboardEligible: boolean;
  preliminary: boolean;
}

export interface OperationalEvent {
  id: string;
  title?: string;
  domain: string;
  site?: string;
  status?: string;
  factIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MessageInterpretation {
  messageId: string;
  rawText: string;
  intent: MessageIntent;
  domains: string[];
  operationalDomain: string;
  facts: OperationalFact[];
  unknowns: string[];
  dashboardEligible: boolean;
  preliminary: boolean;
  clarificationNeeded: boolean;
  clarificationQuestion?: string;
  contextRelation: ContextRelation;
  relatedEventId?: string;
}

export interface ContextResolutionResult {
  relation: ContextRelation;
  confidence: number;
  reason: string;
  shouldMerge: boolean;
  clarificationNeeded: boolean;
}

// -------------------------------------------------------------
// UTIL
// -------------------------------------------------------------

function nowIso(): string { return new Date().toISOString(); }

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

// -------------------------------------------------------------
// INTENT CLASSIFICATION (context-free)
// -------------------------------------------------------------

const INTENT_PATTERNS: Array<{ intent: MessageIntent; re: RegExp }> = [
  { intent: 'CORRECTION', re: /\b(koreksi|salah|sebenarnya|actually|revisi|bukan|perbaikan\s*data|update\s*data)\b/i },
  { intent: 'CONFIRMATION', re: /\b(konfirmasi|confirm|benar|sudah\s*benar|yes|ya|ok(eh)?|betul)\b/i },
  { intent: 'COMPLETION', re: /\b(selesai|completed|done|closed|restored|pulih|kembali\s*normal|up\b|resolved)\b/i },
  { intent: 'PLANNED_ACTIVITY', re: /\b(rencana|planned|akan|besok|jadwal|schedule|agenda|rencananya)\b/i },
  { intent: 'QUERY', re: /[?]|^(apa|how|kapan|where|dimana|berapa|siapa|mengapa|kenapa)\b/i },
  { intent: 'STATUS_UPDATE', re: /\b(status|normal|standby|siaga|abnormal|down|up|working|mati|aktif|berjalan)\b/i }
];

export function classifyIntent(text: string): MessageIntent {
  const t = (text || '').trim();
  if (!t) return 'UNKNOWN';
  // unrelated: greetings / small talk
  if (/^(halo|hai|hi|hello|terima\s*kasih|thanks|ok|oke|sip|siap)\b/i.test(t) && t.length < 40) return 'UNRELATED';
  for (const p of INTENT_PATTERNS) {
    if (p.re.test(t)) return p.intent;
  }
  // default: if contains operational cues -> FACT_REPORT
  if (/\d|suhu|temp|humidity|kelembapan|genset|pln|rectifier|battery|bmh|osp|pac|mmr|nms|alarm|kebakaran|kabel|putus/i.test(t)) {
    return 'FACT_REPORT';
  }
  return 'UNKNOWN';
}

// -------------------------------------------------------------
// OPERATIONAL DOMAIN CLASSIFICATION (hierarchy)
// -------------------------------------------------------------

interface DomainRule { domain: string; patterns: RegExp[]; }

const DOMAIN_RULES: DomainRule[] = [
  { domain: 'OSP / Fiber Optic', patterns: [/\bosp\b/i, /\bfiber\b/i, /\bfibre\b/i, /\bkabel\b/i, /\bcable\b/i] },
  { domain: 'Cable Landing Station', patterns: [/\bcls\b/i, /cable\s*landing/i, /stasiun\s*kabel/i] },
  { domain: 'Submarine Cable', patterns: [/\bsubmarine\b/i, /\bsubsea\b/i, /\bsea\s*-?\s*us\b/i, /\bbifrost\b/i] },
  { domain: 'Optical Transmission', patterns: [/\boptical\b/i, /\btx\b/i, /\brx\b/i, /\bdbm\b/i, /\bigg\b/i, /\bdwdm\b/i, /\bfp\d{4}\b/i] },
  { domain: 'Network', patterns: [/\bnetwork\b/i, /\bnoc\b/i, /\blink\b/i, /\blos\b/i, /\blan\b/i] },
  { domain: 'Data Center', patterns: [/\bdata\s*center\b/i, /\bdc\b/i, /\bcentrum\b/i] },
  { domain: 'Power System', patterns: [/\bpower\b/i, /\blistrik\b/i, /\belectrical\b/i] },
  { domain: 'PLN', patterns: [/\bpln\b/i] },
  { domain: 'ATS', patterns: [/\bats\b/i] },
  { domain: 'Genset', patterns: [/\bgenset\b/i, /\bgenerator\b/i, /\bdiesel\b/i, /\bsolar\b/i, /\bbbm\b/i, /\bfuel\b/i, /\btangki\b/i, /\btank\b/i] },
  { domain: 'UPS', patterns: [/\bups\b/i] },
  { domain: 'Rectifier', patterns: [/\brectifier\b/i] },
  { domain: 'Battery', patterns: [/\bbattery\b/i, /\bbaterai\b/i, /\bbatre\b/i] },
  { domain: 'PFE', patterns: [/\bpfe\b/i, /\bconverter\b/i, /\bconv\b/i, /\bpu\d\b/i] },
  { domain: 'PAC / HVAC', patterns: [/\bpac\b/i, /\bac\b/i, /\bhvac\b/i, /air\s*condition/i, /split\s*ac/i] },
  { domain: 'Environmental Monitoring', patterns: [/\bsuhu\b/i, /\btemp(erature)?\b/i, /\bhumidity\b/i, /\bkelembapan\b/i, /\bkelembaban\b/i, /\bcuaca\b/i, /\bweather\b/i, /\bashrae\b/i] },
  { domain: 'Civil Work', patterns: [/\bgalian\b/i, /\bexcavation\b/i, /\bcivil\b/i, /\bkonstruksi\b/i, /\bconstruction\b/i, /\bpekerjaan\s*penggalian\b/i] },
  { domain: 'Maintenance', patterns: [/\bmaintenance\b/i, /\bperawatan\b/i, /\bservis\b/i, /\bservice\b/i] },
  { domain: 'Preventive Maintenance', patterns: [/\bpreventive\b/i, /\bpreventif\b/i, /\bpm\b/i] },
  { domain: 'Corrective Maintenance', patterns: [/\bcorrective\b/i, /\bkorektif\b/i, /\bcm\b/i] },
  { domain: 'Incident', patterns: [/\bkebakaran\b/i, /\bfire\b/i, /\bputus\b/i, /\bbreak\b/i, /\bfault\b/i, /\bgangguan\b/i, /\bbanjir\b/i, /\balarm\b/i, /\bincident\b/i, /\binsiden\b/i, /\bkecelakaan\b/i, /\baccident\b/i] },
  { domain: 'Safety', patterns: [/\bsafety\b/i, /\bk3\b/i, /\bjsa\b/i, /\bhiradc\b/i, /\bppe\b/i, /\bapd\b/i, /\bloto\b/i, /\blockout\b/i, /\btagout\b/i, /\bnear\s*miss\b/i, /\bunsafe\b/i, /\bkeselamatan\b/i] },
  { domain: 'Security', patterns: [/\bsecurity\b/i, /\bsatpam\b/i, /\bcctv\b/i, /\bapar\b/i, /\bkeamanan\b/i] },
  { domain: 'Work Permit', patterns: [/\bpermit\b/i, /\bptw\b/i, /\bwork\s*permit\b/i, /\bpermit\s*to\s*work\b/i] },
  { domain: 'Inspection', patterns: [/\binspeksi\b/i, /\binspection\b/i, /\bpengecekan\b/i, /\bpemeriksaan\b/i] }
];

export function classifyDomains(text: string): string[] {
  const t = text || '';
  const out: string[] = [];
  for (const r of DOMAIN_RULES) {
    if (r.patterns.some(p => p.test(t))) out.push(r.domain);
  }
  return Array.from(new Set(out));
}

export function classifyPrimaryDomain(text: string, facts?: ExtractedFact[]): string {
  const doms = classifyDomains(text);
  if (doms.length > 0) return doms[0];
  if (facts && facts.length > 0) {
    const k = facts[0].kind || '';
    if (k === 'TEMPERATURE' || k === 'HUMIDITY') return 'Environmental Monitoring';
    if (k === 'INCIDENT') return 'Incident';
    if (k === 'SAFETY') return 'Safety';
    if (k === 'ACTIVITY_STATUS') return 'Maintenance';
    if (k === 'STATUS') return 'Power System';
  }
  return 'Unknown / Unspecified';
}

function detectUnknowns(text: string, facts: ExtractedFact[], intent: MessageIntent): string[] {
  const unknowns: string[] = [];
  const low = (text || '').toLowerCase();
  const hasSite = /\b(cls|kauditan|minahasa|centrum|dc\s*mdo|manado)\b/i.test(text || '') || facts.some(f => !!f.site);
  if (!hasSite) unknowns.push('site');
  const hasTime = /\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}\b|\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i.test(text || '');
  if (!hasTime) unknowns.push('time');
  for (const f of facts) {
    if (f.requiresContext && f.contextMissing && !unknowns.includes(f.contextMissing.toLowerCase())) {
      unknowns.push(f.contextMissing.toLowerCase());
    }
  }
  const doms = classifyDomains(text || '');
  const needsOpsUnknowns = doms.some(d => /civil|maintenance|incident|safety/i.test(d)) || intent === 'PLANNED_ACTIVITY';
  if (needsOpsUnknowns) {
    if (!/\b(kontraktor|vendor|teknisi|petugas|tim|crew)\b/i.test(low)) unknowns.push('contractor');
    if (!/\b(tujuan|purpose|untuk|akibat|dampak|impact)\b/i.test(low)) unknowns.push('purpose');
    if (!/\b(dampak|impact|gangguan\s*jaringan|network\s*impact|pengaruh)\b/i.test(low)) unknowns.push('network_impact');
  }
  if (!unknowns.includes('verification')) unknowns.push('verification');
  return Array.from(new Set(unknowns));
}

function originOf(f: ExtractedFact): FactOrigin {
  if (f.needsReview) return 'SUSPECTED';
  if (f.fromContext) return 'INFERRED';
  return 'REPORTED';
}

function verificationOf(f: ExtractedFact): VerificationStatus {
  if (f.needsReview) return 'SUSPECTED';
  if (f.fromContext) return 'INFERRED';
  if (f.requiresContext) return 'UNVERIFIED';
  return 'REPORTED';
}

function toOperationalFact(
  f: ExtractedFact,
  raw: RawMessage,
  domains: string[],
  primaryDomain: string,
  eventAssociation?: string
): OperationalFact {
  const origin = originOf(f);
  const vStatus = verificationOf(f);
  const now = nowIso();
  const eligible = !!(f.value !== undefined || f.unit || f.thirdPartyPresent !== undefined);
  const preliminary = origin !== 'CONFIRMED' && origin !== 'VERIFIED';
  return {
    id: genId('F'),
    rawMessageId: raw.id,
    rawText: f.rawSegment || raw.text,
    extractedValue: f.value !== undefined ? f.value : (f.unit ?? f.thirdPartyPresent ?? null),
    entity: f.equipment || f.room,
    domain: primaryDomain,
    domains,
    site: f.site,
    room: f.room,
    equipment: f.equipment,
    eventAssociation,
    originalTimestamp: undefined,
    inputTimestamp: raw.receivedAt || now,
    confidence: f.confidence ?? 0.5,
    verificationStatus: vStatus,
    origin,
    extractionMethod: 'naturalLanguageExtractor.extractFactsFromText',
    revisionHistory: [{ at: now, note: 'created from message' }],
    kind: f.kind,
    unit: f.unit,
    requiresContext: f.requiresContext,
    contextMissing: f.contextMissing,
    dashboardEligible: eligible,
    preliminary
  };
}

export interface DashboardBuckets {
  confirmed: OperationalFact[];
  preliminary: OperationalFact[];
  planned: OperationalFact[];
  ongoing: OperationalFact[];
  completed: OperationalFact[];
  unverified: OperationalFact[];
}

export function mapToDashboardBuckets(facts: OperationalFact[]): DashboardBuckets {
  const buckets: DashboardBuckets = {
    confirmed: [], preliminary: [], planned: [], ongoing: [], completed: [], unverified: []
  };
  for (const f of facts) {
    const unit = (f.unit || '').toUpperCase();
    if (f.origin === 'CONFIRMED' || f.origin === 'VERIFIED' || f.verificationStatus === 'CONFIRMED' || f.verificationStatus === 'VERIFIED') {
      buckets.confirmed.push(f);
      continue;
    }
    if (f.origin === 'SUSPECTED' || f.origin === 'INFERRED' || f.verificationStatus === 'SUSPECTED' || f.verificationStatus === 'INFERRED') {
      buckets.unverified.push(f);
    }
    if (unit === 'PLANNED' || unit === 'SCHEDULED' || unit === 'AGENDA') {
      buckets.planned.push(f);
    } else if (unit === 'IN_PROGRESS' || unit === 'ONGOING' || unit === 'PENDING' || unit === 'BLOCKED') {
      buckets.ongoing.push(f);
    } else if (unit === 'COMPLETED' || unit === 'CLOSED' || unit === 'VERIFIED' || unit === 'RESTORED') {
      buckets.completed.push(f);
    } else {
      buckets.preliminary.push(f);
    }
  }
  return buckets;
}

export function resolveContextRelation(
  prevEvent: OperationalEvent | undefined,
  interpretation: MessageInterpretation,
  candidates: OperationalEvent[] = []
): ContextResolutionResult {
  if (!prevEvent) {
    if (interpretation.intent === 'UNRELATED') {
      return { relation: 'UNRELATED', confidence: 0.6, reason: 'no previous event and message unrelated', shouldMerge: false, clarificationNeeded: false };
    }
    return { relation: 'NEW_EVENT', confidence: 0.7, reason: 'no previous event context', shouldMerge: false, clarificationNeeded: false };
  }

  if (candidates.length > 1) {
    const same = candidates.filter(c => c.domain === interpretation.operationalDomain && (!c.site || c.site === (interpretation.facts[0]?.site)));
    if (same.length > 1) {
      return { relation: 'AMBIGUOUS', confidence: 0.4, reason: 'multiple candidate events with same domain/site', shouldMerge: false, clarificationNeeded: true };
    }
  }

  if (interpretation.intent === 'CORRECTION') {
    const factSite = interpretation.facts[0]?.site;
    const sameIdentity = prevEvent.domain === interpretation.operationalDomain &&
      (prevEvent.site === undefined || factSite === undefined || prevEvent.site === factSite);
    if (sameIdentity) {
      return { relation: 'CORRECT_FACT', confidence: 0.8, reason: 'correction intent with matching identity', shouldMerge: true, clarificationNeeded: false };
    }
    return { relation: 'NEW_EVENT', confidence: 0.6, reason: 'correction but identity differs', shouldMerge: false, clarificationNeeded: false };
  }

  if (interpretation.intent === 'CONFIRMATION') {
    return { relation: 'CONFIRM_FACT', confidence: 0.75, reason: 'confirmation intent', shouldMerge: true, clarificationNeeded: false };
  }

  if (interpretation.intent === 'COMPLETION') {
    const factSite = interpretation.facts[0]?.site;
    const sameIdentity = prevEvent.domain === interpretation.operationalDomain &&
      (prevEvent.site === undefined || factSite === undefined || prevEvent.site === factSite);
    if (sameIdentity) {
      return { relation: 'COMPLETE_EVENT', confidence: 0.8, reason: 'completion intent with matching identity', shouldMerge: true, clarificationNeeded: false };
    }
  }

  if (interpretation.intent === 'STATUS_UPDATE') {
    const factSite = interpretation.facts[0]?.site;
    const sameIdentity = prevEvent.domain === interpretation.operationalDomain &&
      (prevEvent.site === undefined || factSite === undefined || prevEvent.site === factSite);
    if (sameIdentity) {
      return { relation: 'UPDATE_FACT', confidence: 0.75, reason: 'status update with matching identity', shouldMerge: true, clarificationNeeded: false };
    }
  }

  if (interpretation.intent === 'UNRELATED') {
    return { relation: 'UNRELATED', confidence: 0.7, reason: 'unrelated intent', shouldMerge: false, clarificationNeeded: false };
  }

  if (prevEvent.domain !== interpretation.operationalDomain) {
    return { relation: 'NEW_EVENT', confidence: 0.65, reason: 'domain differs from previous event', shouldMerge: false, clarificationNeeded: false };
  }

  const factSite = interpretation.facts[0]?.site;
  const factEquip = interpretation.facts[0]?.equipment;
  const sameSite = !prevEvent.site || !factSite || prevEvent.site === factSite;
  const sameEquip = !factEquip;
  if (sameSite && sameEquip && interpretation.facts.length > 0) {
    return { relation: 'NEW_FACT', confidence: 0.6, reason: 'same domain/site, new fact (not merged speculatively)', shouldMerge: false, clarificationNeeded: false };
  }

  return { relation: 'NEW_EVENT', confidence: 0.55, reason: 'identity not proven, treat as new event', shouldMerge: false, clarificationNeeded: false };
}

export interface ProcessMessageOptions {
  conversationContext?: ConversationContext;
  previousEvent?: OperationalEvent;
  candidateEvents?: OperationalEvent[];
  messageId?: string;
  receivedAt?: string;
}

export function processMessage(rawText: string, opts: ProcessMessageOptions = {}): MessageInterpretation {
  const id = opts.messageId || genId('MSG');
  const receivedAt = opts.receivedAt || nowIso();
  const raw: RawMessage = {
    id,
    text: rawText,
    receivedAt,
    conversationId: opts.conversationContext?.conversationId,
    reportId: opts.conversationContext?.reportId,
    siteId: opts.conversationContext?.siteContext?.siteId
  };

  const ctx: ExtractionContext = {};
  if (opts.conversationContext?.siteContext?.siteId) {
    const sid = opts.conversationContext.siteContext.siteId;
    if (sid === 'KAUDITAN' || sid === 'MANADO_MINAHASA' || sid === 'DC_MDO_CENTRUM') {
      ctx.currentSite = sid as any;
    }
  }

  const extraction = extractFactsFromText(rawText, ctx);
  const facts = extraction.facts || [];
  const domains = classifyDomains(rawText);
  const primaryDomain = classifyPrimaryDomain(rawText, facts);
  const intent = classifyIntent(rawText);

  const eventAssociation = opts.previousEvent?.id;

  const opFacts: OperationalFact[] = facts.map(f =>
    toOperationalFact(f, raw, domains.length ? domains : [primaryDomain], primaryDomain, eventAssociation)
  );

  const unknowns = detectUnknowns(rawText, facts, intent);

  const dashboardEligible = opFacts.some(f => f.dashboardEligible);

  const preliminary = opFacts.some(f => f.preliminary) || unknowns.length > 0;

  let clarificationNeeded = false;
  let clarificationQuestion: string | undefined;
  if (opts.candidateEvents && opts.candidateEvents.length > 1) {
    const same = opts.candidateEvents.filter(c => c.domain === primaryDomain);
    if (same.length > 1) {
      clarificationNeeded = true;
      clarificationQuestion = `Pesan ini bisa terkait beberapa event (${same.map(e => e.id).join(', ')}). Event mana yang dimaksud?`;
    }
  }

  const interpretation: MessageInterpretation = {
    messageId: id,
    rawText,
    intent,
    domains: domains.length ? domains : [primaryDomain],
    operationalDomain: primaryDomain,
    facts: opFacts,
    unknowns,
    dashboardEligible,
    preliminary,
    clarificationNeeded,
    clarificationQuestion,
    contextRelation: 'NEW_FACT',
    relatedEventId: eventAssociation
  };

  if (opts.previousEvent) {
    const res = resolveContextRelation(opts.previousEvent, interpretation, opts.candidateEvents || []);
    interpretation.contextRelation = res.relation;
    interpretation.clarificationNeeded = interpretation.clarificationNeeded || res.clarificationNeeded;
    if (res.clarificationNeeded && !interpretation.clarificationQuestion) {
      interpretation.clarificationQuestion = 'Terdapat beberapa kemungkinan event. Mohon klarifikasi.';
    }
    if (res.shouldMerge && opts.previousEvent) {
      interpretation.relatedEventId = opts.previousEvent.id;
    }
  } else {
    interpretation.contextRelation = intent === 'UNRELATED' ? 'UNRELATED' : 'NEW_EVENT';
  }

  return interpretation;
}

export { extractFactsFromText };

/**
 * Telin NIT Operational Report Intelligence Dashboard
 * KNOWLEDGE RETENTION (server/knowledgeRetention.ts)
 *
 * Menyimpan dan memanfaatkan pengetahuan internal (BUKAN fine-tuning model).
 * Siklus hidup tegas:
 *   1. Raw AI Response      — respons mentah dari OpenRouter (rawResponse)
 *   2. AI Proposed Knowledge — pengetahuan yang diusulkan AI (proposed)
 *   3. Validated Knowledge   — lolos validasi (validated)
 *   4. Rejected Knowledge    — ditolak (rejected)
 *   5. Operational Facts     — fakta operasional kritis (operational_fact)
 *   6. User Corrections      — koreksi pengguna sebagai kandidat (user_correction)
 *
 * Provenance: asal-usul, waktu, sumber, model, status validasi.
 * AI tidak boleh otomatis mengubah yang belum diverifikasi menjadi fakta operasional.
 */

import fs from 'fs';
import path from 'path';
import { containsIdentityLeak } from './identity';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.resolve(__dirname, '..', 'data', 'knowledge_retention.json');

export type KnowledgeStatus =
  | 'raw_response'
  | 'proposed'
  | 'validated'
  | 'rejected'
  | 'operational_fact'
  | 'user_correction';

export type KnowledgeKind =
  | 'term'
  | 'synonym'
  | 'fact'
  | 'relation'
  | 'recommendation'
  | 'correction'
  | 'raw';

export type RiskLevel = 'low' | 'medium' | 'high';

export type ValidationStatus = 'unverified' | 'auto_validated' | 'approved' | 'rejected';

export interface KnowledgeProvenance {
  source: 'openrouter' | 'gemini' | 'user' | 'parser' | 'historical' | 'system';
  model?: string;
  rawResponseId?: string;
  inputHash?: string;
  createdAt: string;
}

export interface KnowledgeEntry {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status: KnowledgeStatus;
  kind: KnowledgeKind;
  content: string;          // teks atau JSON string
  normalized?: string;
  riskLevel: RiskLevel;
  provenance: KnowledgeProvenance;
  validation: {
    status: ValidationStatus;
    reason?: string;
    validatedAt?: string;
    validatedBy?: string;
  };
  evidence?: string;         // wajib untuk operational_fact
  tags?: string[];
}

interface KnowledgeBase {
  version: string;
  entries: KnowledgeEntry[];
}

function normalize(s: string): string {
  return (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function hashInput(s: string): string {
  return crypto.createHash('sha256').update(s || '').digest('hex').slice(0, 16);
}

function loadBase(): KnowledgeBase {
  try {
    if (!fs.existsSync(DATA_FILE)) return { version: '1.0', entries: [] };
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.entries)) return { version: '1.0', entries: [] };
    return parsed as KnowledgeBase;
  } catch {
    return { version: '1.0', entries: [] };
  }
}

function saveBase(base: KnowledgeBase): void {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(base, null, 2));
  } catch (err) {
    console.warn('Knowledge retention save gagal:', err instanceof Error ? err.message : String(err));
  }
}

function newId(prefix = 'K'): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function isSafeTerm(content: string): boolean {
  const risky = /password|secret|api[\s_-]?key|token|credential|\.env|system prompt/i.test(content);
  return !risky && content.trim().length > 0 && content.trim().length < 500;
}

function isCriticalFact(content: string): boolean {
  // Fakta operasional kritis: mengandung metrik/status/insiden/keselamatan.
  return /(suhu|temperature|humidity|kelembapan|fault|gangguan|kebakaran|fire|voltage|arus|fuel|bbm|genset|battery|baterai)/i.test(content);
}

// -------------------------------------------------------------
// RAW AI RESPONSE
// -------------------------------------------------------------

export function addRawResponse(raw: string, meta: { model?: string; source?: 'openrouter' | 'gemini'; inputHash?: string } = {}): string {
  const base = loadBase();
  const id = newId('RAW');
  const entry: KnowledgeEntry = {
    id,
    createdAt: new Date().toISOString(),
    status: 'raw_response',
    kind: 'raw',
    content: raw,
    riskLevel: 'low',
    provenance: {
      source: meta.source || 'openrouter',
      model: meta.model,
      inputHash: meta.inputHash,
      createdAt: new Date().toISOString()
    },
    validation: { status: 'unverified' },
    tags: ['raw']
  };
  base.entries.push(entry);
  saveBase(base);
  return id;
}

// -------------------------------------------------------------
// AI PROPOSED KNOWLEDGE
// -------------------------------------------------------------

export interface ProposeInput {
  content: string;
  kind?: KnowledgeKind;
  riskLevel?: RiskLevel;
  provenance?: Partial<KnowledgeProvenance>;
  rawResponseId?: string;
  tags?: string[];
}

export function proposeKnowledge(input: ProposeInput): string {
  const base = loadBase();
  const id = newId('PROP');
  const kind = input.kind || 'fact';
  const content = (input.content || '').trim();
  // Jangan simpan pengetahuan yang mengandung kebocoran identitas.
  if (containsIdentityLeak(content)) {
    return '';
  }
  const risk: RiskLevel = input.riskLevel || (isCriticalFact(content) ? 'high' : (kind === 'term' || kind === 'synonym' ? 'low' : 'medium'));
  const now = new Date().toISOString();
  const entry: KnowledgeEntry = {
    id,
    createdAt: now,
    status: 'proposed',
    kind,
    content,
    normalized: normalize(content),
    riskLevel: risk,
    provenance: {
      source: input.provenance?.source || 'openrouter',
      model: input.provenance?.model,
      rawResponseId: input.rawResponseId,
      inputHash: input.provenance?.inputHash,
      createdAt: now
    },
    validation: { status: 'unverified' },
    tags: input.tags
  };

  // Auto-validation aman untuk istilah/sinonim low-risk.
  if ((kind === 'term' || kind === 'synonym') && risk === 'low' && isSafeTerm(content)) {
    entry.status = 'validated';
    entry.validation = { status: 'auto_validated', reason: 'Auto-validated: safe term/synonym.', validatedAt: now, validatedBy: 'system' };
  }

  base.entries.push(entry);
  saveBase(base);
  return id;
}

// -------------------------------------------------------------
// VALIDATION
// -------------------------------------------------------------

export function validateKnowledge(id: string, opts: { approved: boolean; reason?: string; validator?: string }): boolean {
  const base = loadBase();
  const entry = base.entries.find(e => e.id === id);
  if (!entry) return false;
  const now = new Date().toISOString();
  if (opts.approved) {
    entry.status = 'validated';
    entry.validation = {
      status: 'approved',
      reason: opts.reason || 'Approved by validator.',
      validatedAt: now,
      validatedBy: opts.validator || 'user'
    };
  } else {
    entry.status = 'rejected';
    entry.validation = {
      status: 'rejected',
      reason: opts.reason || 'Rejected by validator.',
      validatedAt: now,
      validatedBy: opts.validator || 'user'
    };
  }
  entry.updatedAt = now;
  saveBase(base);
  return true;
}

export function rejectKnowledge(id: string, reason: string): boolean {
  return validateKnowledge(id, { approved: false, reason });
}

// -------------------------------------------------------------
// OPERATIONAL FACTS (membutuhkan bukti / persetujuan)
// -------------------------------------------------------------

export function promoteToOperationalFact(id: string, evidence: string): boolean {
  const base = loadBase();
  const entry = base.entries.find(e => e.id === id);
  if (!entry) return false;
  const ev = (evidence || '').trim();
  if (!ev) return false;
  // Hanya pengetahuan yang sudah tervalidasi boleh jadi fakta operasional.
  if (entry.validation.status !== 'approved' && entry.validation.status !== 'auto_validated') return false;
  if (entry.status !== 'validated') return false;
  const now = new Date().toISOString();
  entry.status = 'operational_fact';
  entry.evidence = ev;
  entry.riskLevel = 'high';
  entry.updatedAt = now;
  entry.validation = { ...entry.validation, reason: (entry.validation.reason || '') + ' | Promoted to operational fact with evidence.' };
  saveBase(base);
  return true;
}

// -------------------------------------------------------------
// USER CORRECTIONS (kandidat pembelajaran, belum verified)
// -------------------------------------------------------------

export function addUserCorrection(correction: { content: string; context?: string; model?: string }): string {
  const base = loadBase();
  const id = newId('CORR');
  const now = new Date().toISOString();
  const entry: KnowledgeEntry = {
    id,
    createdAt: now,
    status: 'user_correction',
    kind: 'correction',
    content: correction.content,
    normalized: normalize(correction.content),
    riskLevel: 'medium',
    provenance: {
      source: 'user',
      model: correction.model,
      inputHash: correction.context ? hashInput(correction.context) : undefined,
      createdAt: now
    },
    validation: { status: 'unverified', reason: 'User correction — candidate learning, pending validation.' },
    tags: ['user_correction']
  };
  base.entries.push(entry);
  saveBase(base);
  return id;
}

// -------------------------------------------------------------
// RETRIEVAL
// -------------------------------------------------------------

export function retrieveRelevantKnowledge(query: string, limit = 5, statuses?: KnowledgeStatus[]): KnowledgeEntry[] {
  const base = loadBase();
  const allowed = statuses || ['validated', 'operational_fact', 'user_correction'];
  const pool = base.entries.filter(e => allowed.includes(e.status) && !containsIdentityLeak(String(e?.content || '')));
  if (pool.length === 0) return [];
  const qTokens = new Set(normalize(query).split(/[^a-z0-9\u00c0-\u024f]+/i).filter(t => t.length >= 2));
  const scored = pool.map(e => {
    const eTokens = new Set(normalize(e.content).split(/[^a-z0-9\u00c0-\u024f]+/i).filter(t => t.length >= 2));
    let inter = 0;
    for (const t of qTokens) if (eTokens.has(t)) inter++;
    const union = qTokens.size + eTokens.size - inter;
    const score = union > 0 ? inter / union : 0;
    return { e, score };
  }).sort((a, b) => b.score - a.score);
  const filtered = scored.filter(s => s.score > 0);
  const pool2 = filtered.length >= 1 ? filtered : scored;
  return pool2.slice(0, limit).map(s => s.e);
}

export function listKnowledge(status?: KnowledgeStatus): KnowledgeEntry[] {
  const base = loadBase();
  if (!status) return [...base.entries];
  return base.entries.filter(e => e.status === status);
}

export function getKnowledge(id: string): KnowledgeEntry | null {
  const base = loadBase();
  return base.entries.find(e => e.id === id) || null;
}

export function countByStatus(): Record<string, number> {
  const base = loadBase();
  const out: Record<string, number> = {};
  for (const e of base.entries) out[e.status] = (out[e.status] || 0) + 1;
  return out;
}

/**
 * NITREP — External AI Contribution Registry (Objective 7)
 *
 * Mencatat setiap interaksi AI eksternal (berhasil maupun gagal) untuk audit.
 * Penyimpanan flat JSON (tanpa DB) di data/ai_contributions.json.
 * API key/secret TIDAK PERNAH disimpan; output direduksi (redacted) sebelum simpan.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.resolve(__dirname, '..', 'data', 'ai_contributions.json');

export type ProcessingStatus = 'success' | 'failure' | 'timeout' | 'rejected';
export type ValidationStatus = 'unvalidated' | 'accepted' | 'rejected' | 'pending';

export interface AiContribution {
  id: string;
  requestId?: string;
  timestamp: string;
  provider: string;
  model: string;
  modelVersion?: string;
  requestContextRef?: string;
  promptTemplateVersion?: string;
  rawResponseRef?: string;
  structuredResponse?: unknown;
  tokenUsage?: { prompt?: number; completion?: number; total?: number };
  estimatedCost?: number;
  latencyMs?: number;
  processingStatus: ProcessingStatus;
  validationStatus: ValidationStatus;
  evaluationResult?: string;
  userFeedback?: string;
  rejectionReason?: string;
  knowledgeCandidates?: string[];
  reuseCount: number;
  relatedOperationalEvent?: string;
  relatedSourceMessage?: string;
  errorInfo?: string;
  // redacted raw snippet (opsional, diminimalkan)
  rawSnippet?: string;
}

function redact(s: string): string {
  if (!s) return s;
  let out = s;
  // redact common secret patterns
  out = out.replace(/sk-[A-Za-z0-9_-]{10,}/g, '[REDACTED]');
  out = out.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]');
  out = out.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  out = out.replace(/(api[_-]?key|secret|token|password)\s*[:=]\s*\S+/gi, '$1=[REDACTED]');
  return out;
}

function ensureFile(): void {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf-8');
}

function readAll(): AiContribution[] {
  ensureFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeAll(list: AiContribution[]): void {
  ensureFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf-8');
}

function genId(): string {
  return `AIC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export interface RecordContributionInput {
  requestId?: string;
  provider: string;
  model: string;
  modelVersion?: string;
  requestContextRef?: string;
  promptTemplateVersion?: string;
  rawResponse?: string;
  structuredResponse?: unknown;
  tokenUsage?: AiContribution['tokenUsage'];
  estimatedCost?: number;
  latencyMs?: number;
  processingStatus: ProcessingStatus;
  validationStatus?: ValidationStatus;
  evaluationResult?: string;
  userFeedback?: string;
  rejectionReason?: string;
  knowledgeCandidates?: string[];
  relatedOperationalEvent?: string;
  relatedSourceMessage?: string;
  errorInfo?: string;
}

export function recordContribution(input: RecordContributionInput): string {
  const id = genId();
  const entry: AiContribution = {
    id,
    requestId: input.requestId,
    timestamp: new Date().toISOString(),
    provider: input.provider,
    model: input.model,
    modelVersion: input.modelVersion,
    requestContextRef: input.requestContextRef,
    promptTemplateVersion: input.promptTemplateVersion,
    rawResponseRef: input.rawResponse ? `raw:${id}` : undefined,
    structuredResponse: input.structuredResponse,
    tokenUsage: input.tokenUsage,
    estimatedCost: input.estimatedCost,
    latencyMs: input.latencyMs,
    processingStatus: input.processingStatus,
    validationStatus: input.validationStatus ?? 'unvalidated',
    evaluationResult: input.evaluationResult,
    userFeedback: input.userFeedback ? redact(input.userFeedback) : undefined,
    rejectionReason: input.rejectionReason ? redact(input.rejectionReason) : undefined,
    knowledgeCandidates: input.knowledgeCandidates,
    reuseCount: 0,
    relatedOperationalEvent: input.relatedOperationalEvent,
    relatedSourceMessage: input.relatedSourceMessage ? redact(String(input.relatedSourceMessage).slice(0, 500)) : undefined,
    errorInfo: input.errorInfo ? redact(input.errorInfo) : undefined,
    rawSnippet: input.rawResponse ? redact(String(input.rawResponse).slice(0, 1000)) : undefined
  };
  const list = readAll();
  list.push(entry);
  // retention policy: keep last 5000
  if (list.length > 5000) list.splice(0, list.length - 5000);
  writeAll(list);
  return id;
}

export function listContributions(filter?: { status?: ProcessingStatus; validationStatus?: ValidationStatus }): AiContribution[] {
  const list = readAll();
  return list.filter(e => {
    if (filter?.status && e.processingStatus !== filter.status) return false;
    if (filter?.validationStatus && e.validationStatus !== filter.validationStatus) return false;
    return true;
  });
}

export function getContribution(id: string): AiContribution | undefined {
  return readAll().find(e => e.id === id);
}

export function updateContributionValidation(id: string, validationStatus: ValidationStatus, reason?: string): boolean {
  const list = readAll();
  const idx = list.findIndex(e => e.id === id);
  if (idx < 0) return false;
  list[idx].validationStatus = validationStatus;
  if (reason) list[idx].rejectionReason = redact(reason);
  writeAll(list);
  return true;
}

export function incrementReuse(id: string): boolean {
  const list = readAll();
  const idx = list.findIndex(e => e.id === id);
  if (idx < 0) return false;
  list[idx].reuseCount = (list[idx].reuseCount || 0) + 1;
  writeAll(list);
  return true;
}

export function recordUserFeedback(id: string, feedback: string): boolean {
  const list = readAll();
  const idx = list.findIndex(e => e.id === id);
  if (idx < 0) return false;
  list[idx].userFeedback = redact(feedback);
  writeAll(list);
  return true;
}

export function clearContributionsForTests(): void {
  writeAll([]);
}

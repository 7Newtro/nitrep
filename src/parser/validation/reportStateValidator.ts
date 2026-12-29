/**
 * Robust report-state validation/sanitization layer.
 *
 * Memastikan setiap CanonicalReportState bebas NaN/undefined, dengan fallback
 * empty-state bila input kosong/invalid. Mendukung variasi istilah
 * Indonesia/Inggris pada kunci input JSON.
 */

import { CanonicalReportState, createEmptyReportState } from '../../schema/types';

export const TERM_ALIASES: Record<string, string> = {
  suhu: 'temperature', temperature: 'temperature',
  kelembaban: 'humidity', humidity: 'humidity',
  solar: 'fuel', bahanbakar: 'fuel', fuel: 'fuel',
  genset: 'genset', generator: 'genset',
  tegangan: 'voltage', voltage: 'voltage',
  arus: 'current', current: 'current',
  cuaca: 'weather', weather: 'weather',
  lokasi: 'site', site: 'site',
  ruangan: 'room', room: 'room',
};

export function normalizeTermKey(key: string): string {
  const k = String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return TERM_ALIASES[k] || k;
}

function clean(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = clean(v);
    }
    return out;
  }
  return value;
}

export function sanitizeReportState(input: unknown): CanonicalReportState {
  if (!input || typeof input !== 'object') return createEmptyReportState();
  try {
    const cleaned = clean(input) as CanonicalReportState;
    if (!cleaned || typeof cleaned !== 'object') return createEmptyReportState();
    if (!cleaned.metadata) cleaned.metadata = createEmptyReportState().metadata;
    if (!cleaned.executiveSummary) cleaned.executiveSummary = createEmptyReportState().executiveSummary;
    if (!cleaned.optical) cleaned.optical = createEmptyReportState().optical;
    if (!Array.isArray(cleaned.optical.nokiaChannels)) cleaned.optical.nokiaChannels = createEmptyReportState().optical.nokiaChannels;
    if (!cleaned.pfe) cleaned.pfe = createEmptyReportState().pfe;
    if (!Array.isArray(cleaned.siteCondition)) cleaned.siteCondition = createEmptyReportState().siteCondition;
    if (!Array.isArray(cleaned.bbmGenset)) cleaned.bbmGenset = createEmptyReportState().bbmGenset;
    if (!Array.isArray(cleaned.bmhSecurity)) cleaned.bmhSecurity = createEmptyReportState().bmhSecurity;
    if (!cleaned.onDuty) cleaned.onDuty = createEmptyReportState().onDuty;
    if (!Array.isArray(cleaned.conclusion)) cleaned.conclusion = createEmptyReportState().conclusion;
    if (!Array.isArray(cleaned.nextFocus)) cleaned.nextFocus = createEmptyReportState().nextFocus;
    if (!cleaned.evidences) cleaned.evidences = {};
    if (typeof cleaned.isParsed !== 'boolean') cleaned.isParsed = false;
    if (typeof cleaned.rawReportText !== 'string') cleaned.rawReportText = '';
    return cleaned;
  } catch {
    return createEmptyReportState();
  }
}

export function tryParseJsonReport(text: string): CanonicalReportState | null {
  if (!text || !text.trim()) return null;
  const trimmed = text.trim();
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return sanitizeReportState(parsed);
  } catch {
    return null;
  }
}
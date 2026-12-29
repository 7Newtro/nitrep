/**
 * Pure helpers for the "ANALYZE & MAP TO DASHBOARD" apply flow.
 *
 * Extracted from src/App.tsx so the validation logic can be tested in isolation
 * (no React / no browser). Business rules are unchanged.
 */

import { recomputeThresholdStatuses } from '../parser/rules/thresholdReactive';

export const KNOWN_ROOT_KEYS = new Set([
  'isParsed', 'rawReportText', 'metadata', 'executiveSummary', 'optical', 'pfe',
  'siteCondition', 'bbmGenset', 'bmhSecurity', 'onDuty', 'conclusion', 'nextFocus',
  'evidences', 'visibility', 'subseaFault', 'executiveFocus', 'sessionMetadata',
  'documentContext', 'semanticObservations', 'thirdPartyActivity', 'requiresContext',
  'unmatchedSegments', 'sectionCoverage', 'structureWarnings', 'conflicts',
  'dynamicSections'
]);

export const NUMERIC_LEAF_SUFFIXES = new Set([
  'currentMa', 'voltageV', 'temperatureC', 'humidityPct', 'dailyTankLiters',
  'txPower', 'rxPower', 'distanceKm', 'pu1', 'pu2', 'outputVoltage', 'outputCurrent'
]);

export function validateDestinationPath(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const s = path.trim();
  if (!s || s.length > 120) return null;
  if (!/^[a-zA-Z0-9_.\[\]-]+$/.test(s)) return null;
  if (/__proto__|constructor|prototype/i.test(s)) return null;
  const keys = s.split('.');
  if (keys.length === 0 || !KNOWN_ROOT_KEYS.has(keys[0])) return null;
  for (const k of keys) {
    if (k === '') return null;
          if (/^-?\d+$/.test(k)) {
        const n = Number(k);
        if (!Number.isInteger(n) || n < 0) return null;
      }
  }
  return s;
}

export function validateValueForPath(path: string, value: any): { ok: boolean; value: any } {
  const keys = path.split('.');
  const leaf = keys[keys.length - 1];
  if (leaf === 'isDetected') {
    if (typeof value === 'boolean') return { ok: true, value };
    if (value === 'true') return { ok: true, value: true };
    if (value === 'false') return { ok: true, value: false };
    if (value === null) return { ok: true, value: null };
    return { ok: false, value };
  }
  if (NUMERIC_LEAF_SUFFIXES.has(leaf)) {
    if (value === null || value === undefined || value === '') return { ok: true, value: null };
    if (typeof value === 'number') {
      return Number.isFinite(value) ? { ok: true, value } : { ok: false, value };
    }
    const m = String(value).match(/[-+]?\d+(?:[.,]\d+)?/);
    if (m) {
      const n = Number(m[0].replace(',', '.'));
      if (Number.isFinite(n)) return { ok: true, value: n };
    }
    const n2 = Number(String(value).replace(',', '.'));
    if (Number.isFinite(n2)) return { ok: true, value: n2 };
    return { ok: false, value };
  }
  if (path === 'onDuty.nitManado' || path === 'onDuty.patroli' || path === 'conclusion' || path === 'nextFocus') {
    if (Array.isArray(value)) return { ok: true, value };
    if (typeof value === 'string') {
      const arr = value.split(/[,\n]/).map((x: string) => x.trim()).filter(Boolean);
      return { ok: true, value: arr };
    }
    if (value === null) return { ok: true, value: [] };
    return { ok: false, value };
  }
  return { ok: true, value };
}

export function applyFieldToState(prev: any, path: string, value: any, manualPaths?: Set<string>): { ok: boolean; state: any } {
  const validPath = validateDestinationPath(path);
  if (!validPath) return { ok: false, state: prev };
  const { ok: typeOk, value: coerced } = validateValueForPath(validPath, value);
  if (!typeOk) return { ok: false, state: prev };
  const next = JSON.parse(JSON.stringify(prev));
  const keys = validPath.split('.');
  let cur = next;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!cur[keys[i]]) cur[keys[i]] = {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = coerced;
  const mp = manualPaths ?? new Set<string>();
  const { next: recomputed } = recomputeThresholdStatuses(next, mp);
  return { ok: true, state: recomputed };
}

export function applyDashboardMapping(state: any, approvedFields: any[]): { applied: number; rejected: number; state: any } {
  let applied = 0;
  let rejected = 0;
  let cur = state;
  for (const f of approvedFields || []) {
    if (!f?.destinationPath) { rejected += 1; continue; }
    const res = applyFieldToState(cur, f.destinationPath, f.value);
    if (res.ok) { applied += 1; cur = res.state; } else { rejected += 1; }
  }
  return { applied, rejected, state: cur };
}

/**
 * Gabungkan dynamicSections yang disetujui operator dari modal review mapping.
 * Section dengan id/sectionId yang sama diganti; section baru ditambahkan.
 */
export function applyDynamicSections(state: any, sections: any[]): { applied: number; state: any } {
  const list = Array.isArray(sections) ? sections.filter(s => s && typeof s === 'object') : [];
  if (list.length === 0) return { applied: 0, state };
  const next = JSON.parse(JSON.stringify(state));
  const merged = Array.isArray(next.dynamicSections) ? [...next.dynamicSections] : [];
  let applied = 0;
  for (const sec of list) {
    const id = String(sec.sectionId || sec.id || sec.title || '').trim();
    if (!id) continue;
    const key = (x: any) => String(x?.sectionId || x?.id || x?.title || '').trim();
    const idx = merged.findIndex(x => key(x) === id);
    if (idx >= 0) merged[idx] = sec; else merged.push(sec);
    applied += 1;
  }
  next.dynamicSections = merged;
  return { applied, state: next };
}

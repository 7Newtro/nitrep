import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.resolve(__dirname, '..', 'data', 'reports.json');

interface ReportStore { version: string; reports: any[] }

function load(): ReportStore {
  try {
    if (!fs.existsSync(DATA_FILE)) return { version: '1.0', reports: [] };
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.reports)) return { version: '1.0', reports: [] };
    return parsed as ReportStore;
  } catch {
    return { version: '1.0', reports: [] };
  }
}

function save(store: ReportStore): void {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('Report store save gagal:', err instanceof Error ? err.message : String(err));
  }
}

export function listReports(filters?: { category?: string; site?: string; status?: string }): any[] {
  const store = load();
  let reports = store.reports || [];
  if (filters?.category) reports = reports.filter(r => r?.identity?.reportCategory === filters.category);
  if (filters?.site) reports = reports.filter(r => r?.metadata?.site === filters.site);
  if (filters?.status) reports = reports.filter(r => r?.identity?.lifecycle === filters.status);
  return reports;
}

export function getReport(id: string): any | null {
  const store = load();
  return (store.reports || []).find(r => r?.identity?.reportId === id) || null;
}

export function upsertReport(report: any, opts?: { force?: boolean }): { ok: boolean; id?: string; reason?: string } {
  if (!report || !report.identity?.reportId) return { ok: false, reason: 'Invalid report.' };
  const store = load();
  const reports = store.reports || [];
  const idx = reports.findIndex(r => r?.identity?.reportId === report.identity.reportId);
  if (idx >= 0) {
    const existing = reports[idx];
    if (existing?.identity?.lifecycle === 'FINAL' && !opts?.force) {
      return { ok: false, reason: 'Report FINAL tidak dapat ditimpa tanpa force.' };
    }
    const nextRevision = (existing?.identity?.revision || 1) + 1;
    reports[idx] = {
      ...existing,
      ...report,
      identity: {
        ...existing.identity,
        ...report.identity,
        revision: nextRevision,
        modifiedAt: new Date().toISOString()
      }
    };
  } else {
    if (!report.identity.revision) report.identity.revision = 1;
    reports.push(report);
  }
  store.reports = reports;
  save(store);
  return { ok: true, id: report.identity.reportId };
}

export function deleteReport(id: string): boolean {
  const store = load();
  const before = store.reports.length;
  store.reports = (store.reports || []).filter(r => r?.identity?.reportId !== id);
  if (store.reports.length !== before) { save(store); return true; }
  return false;
}

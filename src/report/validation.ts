import { CanonicalReportObject, ReportTemplate } from './types';

const FIELD_GETTERS: Record<string, (r: CanonicalReportObject) => unknown> = {
  site: r => r.metadata.site,
  date: r => r.metadata.date,
  personnel: r => r.metadata.personnel,
  activity: r => r.activity.description,
  thirdPartyStatus: r => r.findings.some(f => /third|pihak/i.test(f.item)),
  fault: r => r.findings.length > 0,
  incident: r => r.findings.length > 0
};

export function validateReport(report: CanonicalReportObject, template: ReportTemplate): { valid: boolean; missingFields: string[]; errors: string[] } {
  const missing: string[] = [];
  const errors: string[] = [];
  for (const f of template.requiredFields) {
    const getter = FIELD_GETTERS[f];
    const val = getter ? getter(report) : undefined;
    if (val === undefined || val === null || (Array.isArray(val) && val.length === 0) || (typeof val === 'string' && val.trim() === '')) {
      missing.push(f);
    }
  }
  // status validity
  const validStatuses = ['NORMAL', 'MONITORING', 'WARNING', 'ABNORMAL', 'CRITICAL'];
  if (!validStatuses.includes(report.operationalStatus)) {
    errors.push('invalid operational status');
  }
  // no empty filler findings
  for (const f of report.findings) {
    if (!f.observation || f.observation.trim() === '') errors.push(`empty finding ${f.id}`);
  }
  const valid = missing.length === 0 && errors.length === 0;
  report.validation = { valid, missingFields: missing, errors };
  if (valid) {
    report.identity.lifecycle = 'VALIDATED';
  }
  return { valid, missingFields: missing, errors };
}

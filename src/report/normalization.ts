import { CanonicalReportState } from '../schema/types';
import { CanonicalReportObject, ReportCategory, ReportStatus, ReportLifecycle, ReportFinding, ReportAction, ReportRecommendation, ReportAttachment } from './types';
import { getTemplate } from './registry';

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeManual(input: {
  category: ReportCategory;
  site: string;
  location?: string;
  date: string;
  time?: string;
  weather?: string;
  personnel: string[];
  shift?: string;
  activity: string;
  findings: Array<{ item: string; observation: string; measurement?: string; status: ReportStatus }>;
  operationalStatus: ReportStatus;
  actions: string[];
  recommendations: string[];
  attachments?: ReportAttachment[];
  technicalMeasurements?: Record<string, string | number | null>;
}): CanonicalReportObject {
  const tpl = getTemplate(input.category)!;
  const now = new Date().toISOString();
  const findings: ReportFinding[] = input.findings.map((f, i) => ({
    id: `F-${i + 1}`,
    item: f.item,
    observation: f.observation,
    measurement: f.measurement,
    status: f.status
  }));
  const actions: ReportAction[] = input.actions.map((a, i) => ({ id: `A-${i + 1}`, description: a }));
  const recommendations: ReportRecommendation[] = input.recommendations.map((r, i) => ({ id: `R-${i + 1}`, description: r }));
  return {
    identity: {
      reportId: newId('RPT'),
      templateId: tpl.templateId,
      templateVersion: tpl.templateVersion,
      reportType: tpl.reportType,
      reportTitle: tpl.reportTitle,
      reportCategory: input.category,
      createdAt: now,
      modifiedAt: now,
      lifecycle: 'DRAFT',
      revision: 1
    },
    metadata: {
      site: input.site,
      location: input.location || input.site,
      date: input.date,
      time: input.time || '',
      weather: input.weather,
      personnel: input.personnel,
      shift: input.shift
    },
    activity: { description: input.activity },
    findings,
    technicalMeasurements: input.technicalMeasurements || {},
    operationalStatus: input.operationalStatus,
    actions,
    recommendations,
    attachments: input.attachments || [],
    sourceProvenance: 'MANUAL',
    validation: { valid: false, missingFields: [], errors: [] },
    aiGenerated: false,
    auditHistory: [{ at: now, event: 'CREATED', detail: 'manual input' }]
  };
}

export function normalizeAutomatic(category: ReportCategory, state: CanonicalReportState): CanonicalReportObject {
  const tpl = getTemplate(category)!;
  const now = new Date().toISOString();
  const findings: ReportFinding[] = [];
  const measurements: Record<string, string | number | null> = {};

  // Site/date/personnel from state
  const site = state.documentContext?.siteLabel || state.metadata?.reportTitle || 'NIT Manado';
  const date = state.documentContext?.reportDateIso || new Date().toISOString().slice(0, 10);
  const weather = state.documentContext?.weatherLabel || state.metadata?.weather;
  const personnel = state.onDuty?.nitManado || [];

  // Findings from conclusion
  (state.conclusion || []).forEach((c, i) => {
    findings.push({ id: `F-${i + 1}`, item: 'Conclusion', observation: c, status: 'MONITORING' });
  });

  // Optical measurements
  try {
    state.optical?.seaUsChannels?.forEach(ch => {
      measurements[`${ch.name}_TX`] = ch.txPower;
      measurements[`${ch.name}_RX`] = ch.rxPower;
    });
    state.optical?.iggChannels?.forEach(ch => {
      measurements[`${ch.name}_TX`] = ch.txPower;
      measurements[`${ch.name}_RX`] = ch.rxPower;
    });
    state.optical?.dwdmChannels?.forEach(ch => {
      measurements[`${ch.direction}_${ch.lineGroup}_RX`] = ch.rxPower;
      measurements[`${ch.direction}_${ch.lineGroup}_TX`] = ch.txPower;
    });
  } catch { /* noop */ }

  // Site condition
  try {
    state.siteCondition?.forEach(r => {
      measurements[`${r.roomName}_TEMP`] = r.temperatureC;
      if (r.humidityPct != null) measurements[`${r.roomName}_HUMIDITY`] = r.humidityPct;
    });
  } catch { /* noop */ }

  // BBM
  try {
    state.bbmGenset?.forEach(b => {
      measurements[`${b.locationName}_DAILY_TANK`] = b.dailyTankLiters;
      measurements[`${b.locationName}_MAIN_TANK`] = b.mainTankLiters;
    });
  } catch { /* noop */ }

  // PFE
  try {
    if (state.pfe?.seaUsTotal) {
      measurements['PFE_SEAUS_CURRENT'] = state.pfe.seaUsTotal.currentMa;
      measurements['PFE_SEAUS_VOLTAGE'] = state.pfe.seaUsTotal.voltageV;
    }
  } catch { /* noop */ }

  // BMH
  try {
    state.bmhSecurity?.forEach(b => {
      findings.push({ id: `F-BMH-${b.id}`, item: b.itemName, observation: b.statusText || '—', status: b.status === 'NORMAL' ? 'NORMAL' : 'MONITORING' });
    });
  } catch { /* noop */ }

  // Third party
  if (state.thirdPartyActivity) {
    findings.push({ id: 'F-TP', item: 'Third Party Activity', observation: state.thirdPartyActivity.label, status: state.thirdPartyActivity.status === 'DETECTED' ? 'WARNING' : 'NORMAL' });
  }

  // Activity from raw text
  const activity = (state.rawReportText || '').slice(0, 800) || 'Imported from dashboard';

  return {
    identity: {
      reportId: newId('RPT'),
      templateId: tpl.templateId,
      templateVersion: tpl.templateVersion,
      reportType: tpl.reportType,
      reportTitle: tpl.reportTitle,
      reportCategory: category,
      createdAt: now,
      modifiedAt: now,
      lifecycle: 'DRAFT',
      revision: 1
    },
    metadata: {
      site,
      location: site,
      date,
      time: '',
      weather,
      personnel,
      shift: undefined
    },
    activity: { description: activity },
    findings,
    technicalMeasurements: measurements,
    operationalStatus: 'MONITORING',
    actions: [],
    recommendations: (state.nextFocus || []).map((n, i) => ({ id: `R-${i + 1}`, description: n })),
    attachments: [],
    sourceProvenance: 'AUTOMATIC',
    validation: { valid: false, missingFields: [], errors: [] },
    aiGenerated: false,
    auditHistory: [{ at: now, event: 'CREATED', detail: 'automatic import from dashboard' }]
  };
}

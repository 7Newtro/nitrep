import { ReportCategory, ReportTemplate } from './types';

const V = '1.0.0';

function tpl(
  category: ReportCategory,
  title: string,
  sections: string[],
  required: string[],
  optional: string[] = [],
  custom: string[] = []
): ReportTemplate {
  return {
    reportType: category,
    reportTitle: title,
    reportCategory: category,
    templateId: `TPL_${category}`,
    templateVersion: V,
    description: `Template laporan ${title}.`,
    requiredFields: required,
    optionalFields: optional,
    customFields: custom,
    sections,
    validationRules: ['required_fields_present', 'no_empty_filler', 'measurements_unchanged'],
    statusRules: ['status_from_validated_data', 'missing_not_normal'],
    terminology: ['NORMAL', 'MONITORING', 'WARNING', 'ABNORMAL', 'CRITICAL'],
    outputConfiguration: { whatsapp: true, pdf: true },
    enabledStatus: true
  };
}

export const REPORT_REGISTRY: ReportTemplate[] = [
  tpl('DAILY_SITE_PATROL', 'Daily Site Patrol Report', ['Header', 'Metadata', 'Activity', 'Inspection/Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'activity'], ['weather', 'attachments']),
  tpl('FIELD_ENGINEERING_ACTIVITY', 'Field Engineering Activity Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'activity'], ['measurements']),
  tpl('SECURITY_MONITORING', 'Security Monitoring Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['cctv', 'guards']),
  tpl('BMH_OSP_MONITORING', 'BMH & OSP Monitoring Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'thirdPartyStatus'], ['coordinates', 'threats']),
  tpl('DWDM_NETWORK_MONITORING', 'DWDM Network Monitoring Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['rxPower', 'txPower', 'channel']),
  tpl('POWER_SYSTEM_MONITORING', 'Power System Monitoring Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['pln', 'rectifier', 'battery']),
  tpl('GENERATOR_OPERATION', 'Generator Operation Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['fuel', 'runtime', 'starterBattery']),
  tpl('BATTERY_INSPECTION_TEST', 'Battery Inspection & Test Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['voltage', 'capacity', 'internalResistance']),
  tpl('PREVENTIVE_MAINTENANCE', 'Preventive Maintenance Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'activity'], ['checklist']),
  tpl('CORRECTIVE_MAINTENANCE', 'Corrective Maintenance Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'fault'], ['repairTime']),
  tpl('OPERATIONAL_INCIDENT', 'Operational Incident Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel', 'incident'], ['impact', 'rootCause']),
  tpl('CUSTOM_OPERATIONAL_REPORT', 'Custom Operational Report', ['Header', 'Metadata', 'Activity', 'Findings', 'Operational Status', 'Action Taken', 'Recommendation', 'Documentation', 'Closing'], ['site', 'date', 'personnel'], ['customFields'])
];

export function getTemplate(category: ReportCategory): ReportTemplate | undefined {
  return REPORT_REGISTRY.find(t => t.reportCategory === category);
}

export function listCategories(): ReportCategory[] {
  return REPORT_REGISTRY.map(t => t.reportCategory);
}

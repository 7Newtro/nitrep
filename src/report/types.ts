/** Unified Report Generator — data model & types. */

export type ReportCategory =
  | 'DAILY_SITE_PATROL'
  | 'FIELD_ENGINEERING_ACTIVITY'
  | 'SECURITY_MONITORING'
  | 'BMH_OSP_MONITORING'
  | 'DWDM_NETWORK_MONITORING'
  | 'POWER_SYSTEM_MONITORING'
  | 'GENERATOR_OPERATION'
  | 'BATTERY_INSPECTION_TEST'
  | 'PREVENTIVE_MAINTENANCE'
  | 'CORRECTIVE_MAINTENANCE'
  | 'OPERATIONAL_INCIDENT'
  | 'CUSTOM_OPERATIONAL_REPORT';

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  DAILY_SITE_PATROL: 'Daily Site Patrol',
  FIELD_ENGINEERING_ACTIVITY: 'Field Engineering Activity',
  SECURITY_MONITORING: 'Security Monitoring',
  BMH_OSP_MONITORING: 'BMH & OSP Monitoring',
  DWDM_NETWORK_MONITORING: 'DWDM Network Monitoring',
  POWER_SYSTEM_MONITORING: 'Power System Monitoring',
  GENERATOR_OPERATION: 'Generator Operation',
  BATTERY_INSPECTION_TEST: 'Battery Inspection & Test',
  PREVENTIVE_MAINTENANCE: 'Preventive Maintenance',
  CORRECTIVE_MAINTENANCE: 'Corrective Maintenance',
  OPERATIONAL_INCIDENT: 'Operational Incident',
  CUSTOM_OPERATIONAL_REPORT: 'Custom Operational Report'
};

export type ReportStatus = 'NORMAL' | 'MONITORING' | 'WARNING' | 'ABNORMAL' | 'CRITICAL';
export type ReportLifecycle = 'DRAFT' | 'VALIDATED' | 'GENERATED' | 'FINAL';

export interface ReportIdentity {
  reportId: string;
  templateId: string;
  templateVersion: string;
  reportType: string;
  reportTitle: string;
  reportCategory: ReportCategory;
  createdAt: string;
  modifiedAt: string;
  lifecycle: ReportLifecycle;
  revision?: number;
}

export interface ReportMetadata {
  site: string;
  location: string;
  date: string; // ISO date
  time: string; // HH:mm
  weather?: string;
  personnel: string[];
  shift?: string;
}

export interface ReportActivity {
  description: string;
  performedBy?: string;
  startTime?: string;
  endTime?: string;
}

export interface ReportFinding {
  id: string;
  item: string;
  observation: string;
  measurement?: string;
  status: ReportStatus;
}

export interface ReportAction {
  id: string;
  description: string;
  performedBy?: string;
  performedAt?: string;
}

export interface ReportRecommendation {
  id: string;
  description: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface ReportAttachment {
  id: string;
  name: string;
  type: string;
  dataUrl?: string;
}

export interface CanonicalReportObject {
  identity: ReportIdentity;
  metadata: ReportMetadata;
  activity: ReportActivity;
  findings: ReportFinding[];
  technicalMeasurements: Record<string, string | number | null>;
  operationalStatus: ReportStatus;
  actions: ReportAction[];
  recommendations: ReportRecommendation[];
  attachments: ReportAttachment[];
  sourceProvenance: 'MANUAL' | 'AUTOMATIC' | 'MIXED';
  validation: { valid: boolean; missingFields: string[]; errors: string[] };
  narrative?: {
    title: string;
    summary: string;
    sections: { heading: string; body: string }[];
    closing: string;
  };
  aiGenerated: boolean;
  auditHistory: Array<{ at: string; event: string; detail?: string }>;
}

export interface ReportTemplate {
  reportType: string;
  reportTitle: string;
  reportCategory: ReportCategory;
  templateId: string;
  templateVersion: string;
  description: string;
  requiredFields: string[];
  optionalFields: string[];
  customFields: string[];
  sections: string[];
  validationRules: string[];
  statusRules: string[];
  terminology: string[];
  outputConfiguration: { whatsapp: boolean; pdf: boolean };
  enabledStatus: boolean;
}

export interface ValidationResult {
  valid: boolean;
  missingFields: string[];
  errors: string[];
}

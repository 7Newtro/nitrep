import { ReportCategory, ReportStatus } from './types';

export type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'date' | 'time' | 'list';

export interface FormField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  unit?: string;
  help?: string;
}

export interface FormSchema {
  category: ReportCategory;
  title: string;
  fields: FormField[];
}

const STATUS_OPTIONS = ['NORMAL', 'MONITORING', 'WARNING', 'ABNORMAL', 'CRITICAL'];

const COMMON: FormField[] = [
  { key: 'site', label: 'Site / Lokasi', type: 'text', required: true, placeholder: 'CLS Manado' },
  { key: 'date', label: 'Tanggal', type: 'date', required: true },
  { key: 'time', label: 'Waktu', type: 'time', required: false },
  { key: 'personnel', label: 'Personil (pisah koma)', type: 'list', required: true },
  { key: 'activity', label: 'Aktivitas', type: 'textarea', required: true }
];

function schema(category: ReportCategory, title: string, extra: FormField[]): FormSchema {
  return {
    category,
    title,
    fields: [
      ...COMMON,
      ...extra,
      { key: 'operationalStatus', label: 'Status Operasional', type: 'select', required: true, options: STATUS_OPTIONS },
      { key: 'actions', label: 'Tindakan (satu per baris)', type: 'textarea', required: false },
      { key: 'recommendations', label: 'Rekomendasi (satu per baris)', type: 'textarea', required: false }
    ]
  };
}

export const FORM_SCHEMAS: Record<ReportCategory, FormSchema> = {
  DAILY_SITE_PATROL: schema('DAILY_SITE_PATROL', 'Daily Site Patrol', [
    { key: 'weather', label: 'Cuaca', type: 'text', required: false },
    { key: 'thirdPartyStatus', label: 'Status Pihak Ketiga', type: 'select', required: true, options: ['NO_ACTIVITY', 'DETECTED', 'NOT_REPORTED'] },
    { key: 'bmhCondition', label: 'Kondisi BMH', type: 'text', required: false },
    { key: 'cctvStatus', label: 'Status CCTV', type: 'text', required: false }
  ]),
  FIELD_ENGINEERING_ACTIVITY: schema('FIELD_ENGINEERING_ACTIVITY', 'Field Engineering Activity', [
    { key: 'equipment', label: 'Peralatan', type: 'text', required: true },
    { key: 'taskType', label: 'Jenis Pekerjaan', type: 'text', required: true },
    { key: 'duration', label: 'Durasi (jam)', type: 'number', required: false, unit: 'jam' }
  ]),
  SECURITY_MONITORING: schema('SECURITY_MONITORING', 'Security Monitoring', [
    { key: 'guards', label: 'Jumlah Petugas', type: 'number', required: false },
    { key: 'cctvOnline', label: 'CCTV Online', type: 'text', required: false },
    { key: 'aparStatus', label: 'Status APAR', type: 'text', required: false },
    { key: 'visitorCount', label: 'Jumlah Pengunjung', type: 'number', required: false }
  ]),
  BMH_OSP_MONITORING: schema('BMH_OSP_MONITORING', 'BMH & OSP Monitoring', [
    { key: 'thirdPartyStatus', label: 'Status Pihak Ketiga', type: 'select', required: true, options: ['NO_ACTIVITY', 'DETECTED', 'NOT_REPORTED'] },
    { key: 'coordinates', label: 'Koordinat GPS', type: 'text', required: false },
    { key: 'threats', label: 'Ancaman Galian Liar', type: 'textarea', required: false },
    { key: 'bmhCondition', label: 'Kondisi BMH', type: 'text', required: false }
  ]),
  DWDM_NETWORK_MONITORING: schema('DWDM_NETWORK_MONITORING', 'DWDM Network Monitoring', [
    { key: 'channel', label: 'Channel', type: 'text', required: false },
    { key: 'rxPower', label: 'RX Power', type: 'number', required: false, unit: 'dBm' },
    { key: 'txPower', label: 'TX Power', type: 'number', required: false, unit: 'dBm' },
    { key: 'lineStatus', label: 'Status Line', type: 'text', required: false }
  ]),
  POWER_SYSTEM_MONITORING: schema('POWER_SYSTEM_MONITORING', 'Power System Monitoring', [
    { key: 'plnStatus', label: 'Status PLN', type: 'text', required: false },
    { key: 'rectifierVoltage', label: 'Tegangan Rectifier', type: 'number', required: false, unit: 'V' },
    { key: 'batteryVoltage', label: 'Tegangan Baterai', type: 'number', required: false, unit: 'V' },
    { key: 'upsStatus', label: 'Status UPS', type: 'text', required: false }
  ]),
  GENERATOR_OPERATION: schema('GENERATOR_OPERATION', 'Generator Operation', [
    { key: 'fuelLevel', label: 'Level BBM', type: 'number', required: false, unit: 'L' },
    { key: 'runtime', label: 'Runtime', type: 'number', required: false, unit: 'jam' },
    { key: 'starterBattery', label: 'Baterai Starter', type: 'text', required: false },
    { key: 'gensetStatus', label: 'Status Genset', type: 'text', required: false }
  ]),
  BATTERY_INSPECTION_TEST: schema('BATTERY_INSPECTION_TEST', 'Battery Inspection & Test', [
    { key: 'voltage', label: 'Tegangan', type: 'number', required: false, unit: 'V' },
    { key: 'capacity', label: 'Kapasitas', type: 'number', required: false, unit: 'Ah' },
    { key: 'internalResistance', label: 'Resistansi Internal', type: 'number', required: false, unit: 'mΩ' },
    { key: 'condition', label: 'Kondisi', type: 'text', required: false }
  ]),
  PREVENTIVE_MAINTENANCE: schema('PREVENTIVE_MAINTENANCE', 'Preventive Maintenance', [
    { key: 'equipment', label: 'Peralatan', type: 'text', required: true },
    { key: 'checklist', label: 'Checklist', type: 'textarea', required: false },
    { key: 'result', label: 'Hasil', type: 'text', required: false }
  ]),
  CORRECTIVE_MAINTENANCE: schema('CORRECTIVE_MAINTENANCE', 'Corrective Maintenance', [
    { key: 'fault', label: 'Gangguan', type: 'textarea', required: true },
    { key: 'rootCause', label: 'Akar Penyebab', type: 'textarea', required: false },
    { key: 'repairTime', label: 'Waktu Perbaikan', type: 'text', required: false },
    { key: 'result', label: 'Hasil Perbaikan', type: 'text', required: false }
  ]),
  OPERATIONAL_INCIDENT: schema('OPERATIONAL_INCIDENT', 'Operational Incident', [
    { key: 'incident', label: 'Insiden', type: 'textarea', required: true },
    { key: 'impact', label: 'Dampak', type: 'textarea', required: false },
    { key: 'rootCause', label: 'Akar Penyebab', type: 'textarea', required: false },
    { key: 'severity', label: 'Severity', type: 'select', required: true, options: STATUS_OPTIONS }
  ]),
  CUSTOM_OPERATIONAL_REPORT: schema('CUSTOM_OPERATIONAL_REPORT', 'Custom Operational Report', [
    { key: 'customFields', label: 'Field Kustom (key=value per baris)', type: 'textarea', required: false }
  ])
};

export function getFormSchema(category: ReportCategory): FormSchema {
  return FORM_SCHEMAS[category];
}

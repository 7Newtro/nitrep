/** Technical rules registry for Unified Report Generator. */

export interface MeasurementRule {
  key: string;
  label: string;
  unit: string;
  warning?: number;
  critical?: number;
  comparator?: 'gt' | 'lt' | 'range';
  range?: [number, number];
  configured: boolean;
  source: string;
}

export const MEASUREMENT_RULES: Record<string, MeasurementRule> = {
  'optical.rx': { key: 'optical.rx', label: 'Optical RX Power', unit: 'dBm', warning: -30, critical: -40, comparator: 'lt', configured: true, source: 'NITREP threshold config' },
  'optical.tx': { key: 'optical.tx', label: 'Optical TX Power', unit: 'dBm', warning: 20, critical: 24, comparator: 'gt', configured: true, source: 'NITREP threshold config' },
  'site.temperature': { key: 'site.temperature', label: 'Room Temperature', unit: '°C', range: [18, 27], comparator: 'range', configured: true, source: 'ASHRAE TC 9.9 guidance' },
  'battery.voltage': { key: 'battery.voltage', label: 'Battery Voltage', unit: 'V', configured: false, source: 'NOT CONFIGURED' },
  'fuel.level': { key: 'fuel.level', label: 'Fuel Level', unit: 'L', configured: false, source: 'NOT CONFIGURED' },
  'generator.runtime': { key: 'generator.runtime', label: 'Generator Runtime', unit: 'h', configured: false, source: 'NOT CONFIGURED' }
};

export function classifyStatus(key: string, value: number | null): 'NORMAL' | 'MONITORING' | 'WARNING' | 'ABNORMAL' | 'CRITICAL' | 'NO_DATA' {
  if (value === null || value === undefined) return 'NO_DATA';
  const rule = MEASUREMENT_RULES[key];
  if (!rule || !rule.configured) return 'NO_DATA';
  if (rule.comparator === 'range' && rule.range) {
    const [lo, hi] = rule.range;
    if (value < lo || value > hi) {
      // distance heuristic
      if (value < lo - 5 || value > hi + 5) return 'CRITICAL';
      return 'WARNING';
    }
    return 'NORMAL';
  }
  if (rule.comparator === 'lt' && rule.critical !== undefined && rule.warning !== undefined) {
    if (value < rule.critical) return 'CRITICAL';
    if (value < rule.warning) return 'WARNING';
    return 'NORMAL';
  }
  if (rule.comparator === 'gt' && rule.critical !== undefined && rule.warning !== undefined) {
    if (value > rule.critical) return 'CRITICAL';
    if (value > rule.warning) return 'WARNING';
    return 'NORMAL';
  }
  return 'MONITORING';
}

export const SEVERITY_ORDER = ['NORMAL', 'MONITORING', 'WARNING', 'ABNORMAL', 'CRITICAL'] as const;

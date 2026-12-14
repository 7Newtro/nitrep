// Iteration 3: hierarchical equipment status reasoning.
// A system cannot be "fully normal" when any component is abnormal.

export type ComponentStatus = 'NORMAL' | 'ABNORMAL' | 'UNKNOWN' | 'STANDBY' | 'FAULT' | 'DOWN';

export interface ComponentStatusEntry {
  name: string;
  status: ComponentStatus;
}

export interface AggregatedStatus {
  overall: 'NORMAL' | 'ABNORMAL' | 'UNKNOWN' | 'PARTIAL';
  abnormalComponents: string[];
  normalComponents: string[];
  unknownComponents: string[];
  subsystems: Record<string, 'NORMAL' | 'ABNORMAL' | 'UNKNOWN'>;
}

const SUBSYSTEM_MAP: Record<string, string> = {
  pln: 'power', ats: 'power', genset: 'power', ups: 'power', rectifier: 'power',
  battery: 'power', pac: 'cooling', sensor: 'environment', optical: 'transmission',
  network: 'network', pfe: 'transmission', link: 'network'
};

export function classifySubsystem(name: string): string {
  const low = name.toLowerCase();
  for (const [k, v] of Object.entries(SUBSYSTEM_MAP)) {
    if (low.includes(k)) return v;
  }
  return 'other';
}

export function aggregateComponentStatus(entries: ComponentStatusEntry[]): AggregatedStatus {
  const abnormalComponents: string[] = [];
  const normalComponents: string[] = [];
  const unknownComponents: string[] = [];
  const subsystems: Record<string, 'NORMAL' | 'ABNORMAL' | 'UNKNOWN'> = {};

  for (const e of entries) {
    if (e.status === 'ABNORMAL' || e.status === 'FAULT' || e.status === 'DOWN') abnormalComponents.push(e.name);
    else if (e.status === 'NORMAL' || e.status === 'STANDBY') normalComponents.push(e.name);
    else unknownComponents.push(e.name);

    const sub = classifySubsystem(e.name);
    if (!subsystems[sub]) subsystems[sub] = 'NORMAL';
    if (e.status === 'ABNORMAL' || e.status === 'FAULT' || e.status === 'DOWN') subsystems[sub] = 'ABNORMAL';
    else if (e.status === 'UNKNOWN' && subsystems[sub] === 'NORMAL') subsystems[sub] = 'UNKNOWN';
  }

  let overall: AggregatedStatus['overall'] = 'NORMAL';
  if (abnormalComponents.length > 0) overall = 'ABNORMAL';
  else if (unknownComponents.length > 0 && normalComponents.length === 0) overall = 'UNKNOWN';
  else if (unknownComponents.length > 0) overall = 'PARTIAL';

  return { overall, abnormalComponents, normalComponents, unknownComponents, subsystems };
}

// A normal component must not overwrite an abnormal condition in the same subsystem.
export function mergeComponentStatus(existing: ComponentStatus, incoming: ComponentStatus): ComponentStatus {
  if (existing === 'ABNORMAL' || existing === 'FAULT' || existing === 'DOWN') return existing;
  if (incoming === 'ABNORMAL' || incoming === 'FAULT' || incoming === 'DOWN') return incoming;
  if (existing === 'UNKNOWN') return incoming === 'UNKNOWN' ? 'UNKNOWN' : incoming;
  return incoming;
}
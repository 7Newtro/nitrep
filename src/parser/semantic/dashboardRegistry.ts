/**
 * Telin NIT Operational Report Intelligence Dashboard
 * Dashboard Schema Registry (IMPROVEMENT 2 — Req #6)
 *
 * Registry ini adalah "semantic target": engine semantic TIDAK menebak
 * keyword terdekat, tetapi menempatkan observasi ke bagian dashboard yang
 * BENAR melalui rantai:
 *
 *   Section → Card → Site → Room → Equipment → Metric → Visualization
 *
 * Prinsip:
 * - Deklaratif: schema dashboard didefinisikan di SATU tempat.
 * - resolveDashboardTarget() dipakai parser & (kelak) GeminiSemanticProvider
 *   agar AI punya kontrak target yang sama dengan engine lokal.
 * - Observasi yang tidak cocok dengan node manapun TIDAK dipaksakan masuk
 *   (unknown/ambiguous — Req #5 semantic resolution).
 */

import { DashboardSchemaNode, ObservationType } from '../../schema/types';

export const DASHBOARD_SCHEMA: DashboardSchemaNode[] = [
  // -------------------------------------------------------------
  // WEATHER (Header)
  // -------------------------------------------------------------
  { section: 'METADATA', card: 'HEADER', metric: 'WEATHER', visualization: 'badge', label: 'Kondisi Cuaca' },

  // -------------------------------------------------------------
  // OPTICAL (Sea-US / IGG / DWDM)
  // -------------------------------------------------------------
  { section: 'OPTICAL', card: 'SEAUS_TABLE', equipment: ['sea-us', 'davao', 'guam'], metric: 'OPTICAL_POWER', visualization: 'table', label: 'SEA-US Optical Power' },
  { section: 'OPTICAL', card: 'IGG_TABLE', equipment: ['igg', 'fp1000', 'fp2000', 'fp3000'], metric: 'OPTICAL_POWER', visualization: 'table', label: 'IGG Optical Power' },
  { section: 'OPTICAL', card: 'DWDM_TABLE', equipment: ['dwdm', 'pnk', 'mdo'], metric: 'OPTICAL_POWER', visualization: 'table', label: 'DWDM CIENA6500 PNK-MDO' },

  // -------------------------------------------------------------
  // CONVERSION (PFE)
  // -------------------------------------------------------------
  { section: 'CONVERSION', card: 'PFE_SEAUS', equipment: ['pfe sea-us', 'conv'], metric: 'PFE_CURRENT', visualization: 'table', label: 'PFE SEA-US Current/Converters' },
  { section: 'CONVERSION', card: 'PFE_SEAUS', equipment: ['pfe sea-us', 'conv'], metric: 'PFE_VOLTAGE', visualization: 'table', label: 'PFE SEA-US Voltage' },
  { section: 'CONVERSION', card: 'PFE_BIFROST', equipment: ['bifrost', 'pu1', 'pu2'], metric: 'PFE_CURRENT', visualization: 'table', label: 'PFE BIFROST' },
  { section: 'CONVERSION', card: 'PFE_BIFROST', equipment: ['bifrost', 'pu1', 'pu2'], metric: 'PFE_VOLTAGE', visualization: 'table', label: 'PFE BIFROST Voltage' },

  // -------------------------------------------------------------
  // ENVIRONMENT (Site condition)
  // -------------------------------------------------------------
  { section: 'ENVIRONMENT', card: 'ROOM_CONDITION', metric: 'TEMPERATURE', visualization: 'table', label: 'Suhu Ruangan per Site' },
  { section: 'ENVIRONMENT', card: 'ROOM_CONDITION', metric: 'HUMIDITY', visualization: 'table', label: 'Kelembapan Ruangan per Site' },
  { section: 'ENVIRONMENT', card: 'ROOM_CONDITION', equipment: ['pac', 'split ac', 'ac'], metric: 'EQUIPMENT_STATUS', visualization: 'table', label: 'Status PAC/AC per Ruangan' },

  // -------------------------------------------------------------
  // POWER (BBM, Genset, Battery, Rectifier)
  // -------------------------------------------------------------
  { section: 'POWER', card: 'BBM_GENSET', equipment: ['genset', 'bbm', 'solar', 'tank'], metric: 'FUEL_LEVEL', visualization: 'table', label: 'BBM Genset (Daily/Main Tank)' },
  { section: 'POWER', card: 'BBM_GENSET', equipment: ['genset'], metric: 'GENSET_STATUS', visualization: 'badge', label: 'Status Genset' },
  { section: 'POWER', card: 'BBM_GENSET', equipment: ['battery', 'baterai'], metric: 'BATTERY_STATUS', visualization: 'badge', label: 'Status Battery' },
  { section: 'POWER', card: 'BBM_GENSET', equipment: ['rectifier', 'pln', 'ups'], metric: 'EQUIPMENT_STATUS', visualization: 'badge', label: 'Status Rectifier/PLN/UPS' },

  // -------------------------------------------------------------
  // SECURITY (BMH & OSP)
  // -------------------------------------------------------------
  { section: 'SECURITY', card: 'BMH_OSP', equipment: ['bmh', 'osp', 'seg'], metric: 'BMH_STATUS', visualization: 'table', label: 'BMH & OSP Status' },
  { section: 'SECURITY', card: 'BMH_OSP', metric: 'THIRD_PARTY_ACTIVITY', visualization: 'badge', label: 'Aktivitas Pihak Ke-3' },

  // -------------------------------------------------------------
  // PERSONNEL (On Duty)
  // -------------------------------------------------------------
  { section: 'PERSONNEL', card: 'ON_DUTY', metric: 'ON_DUTY_LIST', visualization: 'list', label: 'Personil On Duty (NIT & Patroli)' },

  // -------------------------------------------------------------
  // EXCEPTION / TEMUAN (Req #14): incident/hazard/finding/condition/warning
  // -------------------------------------------------------------
  { section: 'EXCEPTION', card: 'TEMUAN', metric: 'INCIDENT', visualization: 'exception-panel', label: 'Exception / Temuan — Incident' },
  { section: 'EXCEPTION', card: 'TEMUAN', metric: 'HAZARD', visualization: 'exception-panel', label: 'Exception / Temuan — Hazard' },
  { section: 'EXCEPTION', card: 'TEMUAN', metric: 'FINDING', visualization: 'exception-panel', label: 'Exception / Temuan — Finding' },
  { section: 'EXCEPTION', card: 'TEMUAN', metric: 'ABNORMAL_CONDITION', visualization: 'exception-panel', label: 'Exception / Temuan — Kondisi Abnormal' },

  // -------------------------------------------------------------
  // CONCLUSION & NEXT FOCUS (Req #13)
  // -------------------------------------------------------------
  { section: 'CONCLUSION', card: 'KESIMPULAN', metric: 'CONCLUSION', visualization: 'list', label: 'Kesimpulan' },
  { section: 'CONCLUSION', card: 'NEXT_FOCUS', metric: 'ACTION', visualization: 'next-focus', label: 'Next Fokus (Action Items)' }
];

/** Keterangan bahaya/kejadian yang selalu masuk panel Exception (Req #14). */
export const EXCEPTION_TYPES: ObservationType[] = ['INCIDENT', 'HAZARD', 'FINDING', 'CONDITION'];

/**
 * Resolve target dashboard untuk sebuah observasi semantic.
 * Return node registry yang paling spesifik (equipment match dulu),
 * atau null bila tidak ada target yang layak (jangan dipaksakan).
 */
export function resolveDashboardTarget(input: {
  metric: string;
  equipment?: string;
  observationType?: ObservationType;
}): DashboardSchemaNode | null {
  const metric = input.metric.toUpperCase();
  const equip = (input.equipment ?? '').toLowerCase();

  // 1) Metric persis pada node tanpa equipment-scope
  const exact = DASHBOARD_SCHEMA.find(n => n.metric === metric && !n.equipment);
  if (exact) return exact;

  // 2) Metric + equipment scope
  if (equip) {
    const scoped = DASHBOARD_SCHEMA.find(
      n => n.metric === metric && n.equipment?.some(e => equip.includes(e))
    );
    if (scoped) return scoped;
  }

  // 3) Tipe observasi exception → panel Exception/Temuan (Req #14)
  if (input.observationType && EXCEPTION_TYPES.includes(input.observationType)) {
    return DASHBOARD_SCHEMA.find(n => n.metric === metric && n.section === 'EXCEPTION') ?? null;
  }

  return null;
}

/** Ringkasan registry untuk debugger / AI prompt (bukan chain-of-thought). */
export function describeDashboardSchema(): string {
  return DASHBOARD_SCHEMA.map(n => `${n.section}→${n.card}→${n.metric} (${n.visualization})`).join('\n');
}

/**
 * Telin NIT Operational Report Intelligence Dashboard
 * REPORT KNOWLEDGE GRAPH (V2 Req #11)
 *
 * Artefak eksplisit dari knowledge base laporan tim (corpus
 * `contoh inputan laporan tim/`): relasi TEAM/SITE/AREA/ROOM/EQUIPMENT/
 * METRIC/UNIT/STATUS/EVENT. Sumbernya canonical registries + kamus domain
 * yang dipakai parser — BUKAN hard-code dari satu contoh.
 *
 * Dipakai untuk: (a) audit semantic mapping, (b) debugger, (c) anchor
 * klasifikasi domain pada AI layer, (d) dokumentasi.
 */

import { CANONICAL_SITES, CANONICAL_ROOMS } from '../vocabulary/siteRegistry';
import { DOMAIN_DICTIONARY } from '../vocabulary/domainDictionary';

export type KgNodeType =
  | 'TEAM'
  | 'SITE'
  | 'AREA'
  | 'ROOM'
  | 'EQUIPMENT'
  | 'METRIC'
  | 'UNIT'
  | 'STATUS'
  | 'EVENT'
  | 'SYSTEM';

export interface KnowledgeGraphNode {
  id: string;
  type: KgNodeType;
  label: string;
}

export interface KnowledgeGraphEdge {
  from: string;
  to: string;
  relation: string;
}

export interface ReportKnowledgeGraph {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
}

let cached: ReportKnowledgeGraph | null = null;

export function buildReportKnowledgeGraph(): ReportKnowledgeGraph {
  if (cached) return cached;

  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];

  const add = (id: string, type: KgNodeType, label: string) => {
    if (!nodes.some(n => n.id === id)) nodes.push({ id, type, label });
  };
  const link = (from: string, to: string, relation: string) => {
    if (!edges.some(e => e.from === from && e.to === to && e.relation === relation)) {
      edges.push({ from, to, relation });
    }
  };

  // --- TEAM (dari corpus: laporan CME, patroli OSP, on-duty NIT) ---
  for (const team of ['CME', 'OSP', 'NIT']) {
    add(`TEAM:${team}`, 'TEAM', team);
  }

  // --- SITE + AREA + ROOM (dari canonical siteRegistry = corpus) ---
  const SITE_AREA: Record<string, string> = {
    CLS_KAUDITAN: 'Minahasa Utara',
    CLS_MANADO_MINAHASA: 'Manado / Minahasa',
    DC_MDO_CENTRUM: 'Manado City'
  };
  for (const s of CANONICAL_SITES) {
    add(`SITE:${s.siteId}`, 'SITE', s.displayName);
    const areaId = `AREA:${SITE_AREA[s.siteId] ?? s.siteId}`;
    add(areaId, 'AREA', SITE_AREA[s.siteId] ?? s.siteId);
    link(`SITE:${s.siteId}`, areaId, 'LOCATED_IN');
    for (const team of ['CME', 'OSP', 'NIT']) {
      link(`TEAM:${team}`, `SITE:${s.siteId}`, 'OPERATES');
    }
  }
  for (const r of CANONICAL_ROOMS) {
    add(`ROOM:${r.roomId}`, 'ROOM', r.displayName);
    if (r.siteAgnostic) {
      for (const s of CANONICAL_SITES) link(`SITE:${s.siteId}`, `ROOM:${r.roomId}`, 'HAS_ROOM');
    } else {
      // Room spesifik (mis. R. SEA-US, Rectifier A/B) milik site landing/DC utama.
      link('SITE:CLS_KAUDITAN', `ROOM:${r.roomId}`, 'HAS_ROOM');
    }
    link(`ROOM:${r.roomId}`, 'METRIC:TEMPERATURE', 'MONITORS');
    link(`ROOM:${r.roomId}`, 'METRIC:HUMIDITY', 'MONITORS');
  }

  // --- SYSTEM (dari domain dictionary = istilah aktual laporan tim) ---
  for (const term of Object.values(DOMAIN_DICTIONARY)) {
    if (term.category === 'SYSTEM') {
      add(`SYSTEM:${term.canonical}`, 'SYSTEM', term.canonical);
    }
  }
  add('SYSTEM:SEA-US', 'SYSTEM', 'SEA-US'); // jaminan kehadiran
  link('SYSTEM:SEA-US', 'SITE:CLS_KAUDITAN', 'LANDS_AT');
  link('SYSTEM:BIFROST', 'SITE:CLS_KAUDITAN', 'TRANSITS');
  link('SYSTEM:IGG', 'SITE:CLS_MANADO_MINAHASA', 'PASSES');

  // --- EQUIPMENT ---
  const EQUIPMENTS: Array<{ id: string; label: string; metrics: string[]; system?: string }> = [
    { id: 'EQUIPMENT:GENSET', label: 'Genset', metrics: ['FUEL_LEVEL', 'GENSET_STATUS'] },
    { id: 'EQUIPMENT:BATTERY', label: 'Battery Bank', metrics: ['BATTERY_STATUS'] },
    { id: 'EQUIPMENT:PFE_CONVERTER', label: 'PFE Converter', metrics: ['CONVERTER_CURRENT', 'CONVERTER_VOLTAGE', 'CONVERTER_STATUS'], system: 'SYSTEM:SEA-US' },
    { id: 'EQUIPMENT:PFE_BIFROST', label: 'PFE Bifrost', metrics: ['CONVERTER_VOLTAGE', 'CONVERTER_CURRENT'], system: 'SYSTEM:BIFROST' },
    { id: 'EQUIPMENT:OPTICAL_CHANNEL', label: 'Optical Channel', metrics: ['TX_POWER', 'RX_POWER'] },
    { id: 'EQUIPMENT:DWDM', label: 'DWDM', metrics: ['RX_POWER', 'TX_POWER'], system: 'SYSTEM:IGG' },
    { id: 'EQUIPMENT:PAC', label: 'PAC (Precision AC)', metrics: ['TEMPERATURE', 'HUMIDITY'] },
    { id: 'EQUIPMENT:RECTIFIER', label: 'Rectifier', metrics: ['TEMPERATURE'] },
    { id: 'EQUIPMENT:BMH', label: 'BMH (Manhole)', metrics: ['THIRD_PARTY_ACTIVITY'] }
  ];
  for (const eq of EQUIPMENTS) {
    add(eq.id, 'EQUIPMENT', eq.label);
    for (const m of eq.metrics) link(eq.id, `METRIC:${m}`, 'REPORTS');
    if (eq.system) link(eq.id, eq.system, 'PART_OF');
  }

  // --- METRIC + UNIT (metrik yang benar-benar dipakai parser/threshold) ---
  const METRICS: Array<{ id: string; label: string; unit: string }> = [
    { id: 'METRIC:TEMPERATURE', label: 'Room Temperature', unit: 'UNIT:°C' },
    { id: 'METRIC:HUMIDITY', label: 'Relative Humidity', unit: 'UNIT:%RH' },
    { id: 'METRIC:FUEL_LEVEL', label: 'Fuel Level', unit: 'UNIT:L' },
    { id: 'METRIC:CONVERTER_CURRENT', label: 'Converter Current', unit: 'UNIT:mA' },
    { id: 'METRIC:CONVERTER_VOLTAGE', label: 'Converter Voltage', unit: 'UNIT:V' },
    { id: 'METRIC:TX_POWER', label: 'Transmit Power', unit: 'UNIT:dBm' },
    { id: 'METRIC:RX_POWER', label: 'Receive Power', unit: 'UNIT:dBm' },
    { id: 'METRIC:CONVERTER_STATUS', label: 'Converter Status', unit: 'UNIT:STATUS' },
    { id: 'METRIC:GENSET_STATUS', label: 'Genset Status', unit: 'UNIT:STATUS' },
    { id: 'METRIC:BATTERY_STATUS', label: 'Battery Status', unit: 'UNIT:STATUS' },
    { id: 'METRIC:THIRD_PARTY_ACTIVITY', label: 'Third Party Activity', unit: 'UNIT:STATUS' }
  ];
  for (const m of METRICS) {
    add(m.id, 'METRIC', m.label);
    add(m.unit, 'UNIT', m.unit.replace('UNIT:', ''));
    link(m.id, m.unit, 'MEASURED_IN');
  }

  // --- STATUS (controlled vocabulary dashboard) ---
  for (const st of ['NORMAL', 'MONITORING', 'WATCH', 'ABNORMAL', 'ALERT', 'NO_DATA']) {
    add(`STATUS:${st}`, 'STATUS', st);
    link('METRIC:CONVERTER_STATUS', `STATUS:${st}`, 'TAKES_VALUE');
  }

  // --- EVENT (dari logika parser yang benar-benar ada) ---
  add('EVENT:SUBSEA_FAULT', 'EVENT', 'Subsea Cable Fault');
  add('EVENT:THIRD_PARTY_DETECTED', 'EVENT', 'Third Party Activity Detected');
  link('EVENT:SUBSEA_FAULT', 'SYSTEM:SEA-US', 'AFFECTS');
  link('EVENT:SUBSEA_FAULT', 'SYSTEM:BIFROST', 'AFFECTS');
  link('EVENT:THIRD_PARTY_DETECTED', 'EQUIPMENT:BMH', 'OCCURS_AT');

  cached = { nodes, edges };
  return cached;
}

/** Ringkasan graf untuk debugger (jumlah node per tipe + jumlah edge). */
export function describeKnowledgeGraph(): {
  totalNodes: number;
  totalEdges: number;
  byType: Record<string, number>;
} {
  const g = buildReportKnowledgeGraph();
  const byType: Record<string, number> = {};
  for (const n of g.nodes) byType[n.type] = (byType[n.type] ?? 0) + 1;
  return { totalNodes: g.nodes.length, totalEdges: g.edges.length, byType };
}

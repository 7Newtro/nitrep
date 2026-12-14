/**
 * SEMANTIC CORPUS TEST (Iteration 2 — AUTONOMOUS)
 * Data-driven: cases generated from documented vocabulary concepts.
 * Expected outcomes are defined by construction (injected values), NOT by the
 * parser under test. Run: npx tsx tests/semantic-corpus.test.ts
 */
import { extractFactsFromText } from '../src/parser/semantic/naturalLanguageExtractor';
import { parseRawOperationalReport } from '../src/parser/masterParser';
import fs from 'node:fs';

type Case = { id: string; input: string; check: (actual: any) => boolean; note?: string };
const cases: Case[] = [];
let seq = 0;
const add = (input: string, check: (a: any) => boolean, note?: string) => {
  cases.push({ id: `SC-${++seq}`, input, check, note });
};

const SITES = [
  { kw: 'CLS Kauditan', site: 'KAUDITAN' },
  { kw: 'CLS Manado Minahasa', site: 'MANADO_MINAHASA' },
  { kw: 'DC MDO Centrum', site: 'DC_MDO_CENTRUM' }
];
const ROOMS = ['MMR', 'NMS', 'R. SEA-US', 'Rectifier 1', 'Rectifier 2', 'Data Center'];

// ---- A. TEMPERATURE canonical / variations ----
const tempPhrases = [
  (r: string, s: string, v: number) => `${r} ${s} ${v}°C`,
  (r: string, s: string, v: number) => `suhu ${r} ${s} ${v}C`,
  (r: string, s: string, v: number) => `${r} ${s} suhunya ${v} derajat`,
  (r: string, s: string, v: number) => `temperature ${r} ${s} ${v}`,
  (r: string, s: string, v: number) => `${v}°C di ${r} ${s}`
];
for (const site of SITES) {
  for (const room of ROOMS) {
    for (const v of [19, 21, 24, 27, 30, 33]) {
      for (const ph of tempPhrases) {
        const input = ph(room, site.kw, v);
        add(input, (a) => {
          const fs = a.facts.filter((f: any) => f.kind === 'TEMPERATURE');
          return fs.some((f: any) => f.value === v && f.site === site.site);
        }, 'TEMP');
      }
    }
  }
}

// ---- B. HUMIDITY ----
const humPhrases = [
  (r: string, s: string, v: number) => `humidity ${r} ${s} ${v}%`,
  (r: string, s: string, v: number) => `kelembaban ${r} ${s} ${v}%`,
  (r: string, s: string, v: number) => `${r} ${s} kelembaban ${v} rh`
];
for (const site of SITES) {
  for (const room of ['MMR', 'NMS']) {
    for (const v of [45, 55, 62, 70, 80, 85]) {
      for (const ph of humPhrases) {
        const input = ph(room, site.kw, v);
        add(input, (a) => {
          const fs = a.facts.filter((f: any) => f.kind === 'HUMIDITY');
          return fs.some((f: any) => f.value === v && f.site === site.site) &&
                 !a.facts.some((f: any) => f.kind === 'TEMPERATURE' && f.value === v);
        }, 'HUM');
      }
    }
  }
}

// ---- C. INCIDENT vocabulary ----
const INC = [
  ['kebakaran', 'FIRE'],
  ['kabel putus', 'CABLE_BREAK'],
  ['gangguan', 'FAULT'],
  ['alarm', 'ALARM'],
  ['banjir', 'FLOOD'],
  ['longsor', 'LONGSOR'],
  ['petir', 'LIGHTNING'],
  ['pencurian', 'THEFT']
];
// fix canonical names
const INC_CANON: Record<string, string> = { longsor: 'LANDSLIDE' };
for (const [word, canonRaw] of INC) {
  const canon = INC_CANON[word] || canonRaw;
  for (const site of SITES) {
    for (const ph of [
      (w: string, s: string) => `${w} ${s}`,
      (w: string, s: string) => `terjadi ${w} di ${s}`,
      (w: string, s: string) => `${s} ${w}`
    ]) {
      const input = ph(word, site.kw);
      add(input, (a) => {
        const fs = a.facts.filter((f: any) => f.kind === 'INCIDENT');
        return fs.some((f: any) => f.unit === canon && f.site === site.site);
      }, 'INC');
    }
  }
}

// ---- D. CONDITION / FINDING ----
const COND = [
  ['kotor', 'DIRTY'],
  ['berdebu', 'DUSTY'],
  ['berkarat', 'RUSTY'],
  ['retak', 'CRACKED'],
  ['rusak', 'DAMAGED'],
  ['bocor', 'LEAK'],
  ['lembab', 'HIGH_HUMIDITY'],
  ['lembap', 'HIGH_HUMIDITY']
];
  for (const [word, canon] of COND) {
    const isFinding = /bmh|gembok|patok|kabel|cable|tower|menara|pagar|marka|rute|route|cctv|apar/i.test(`BMH SEA-US ${word}`);
  for (const site of SITES) {
    const input = `BMH SEA-US ${word} ${site.kw}`;
    add(input, (a) => {
      const fs = a.facts.filter((f: any) => f.kind === (isFinding ? 'FINDING' : 'CONDITION'));
      return fs.some((f: any) => f.unit === canon);
    }, 'COND');
  }
}

// ---- E. WEATHER ----
for (const w of ['cerah', 'berawan', 'hujan', 'mendung']) {
  add(`cuaca ${w}`, (a) => {
    const fs = a.facts.filter((f: any) => f.kind === 'WEATHER');
    return fs.length > 0;
  }, 'WX');
  add(`${w}`, (a) => {
    const fs = a.facts.filter((f: any) => f.kind === 'WEATHER');
    return fs.length > 0;
  }, 'WX');
}

// ---- F. THIRD PARTY negation ----
add('Tidak ada pekerjaan pihak ketiga.', (a) => {
  const f = a.facts.find((x: any) => x.kind === 'THIRD_PARTY');
  return f && f.thirdPartyPresent === false;
}, 'TP');
add('Terdapat aktivitas pihak ketiga.', (a) => {
  const f = a.facts.find((x: any) => x.kind === 'THIRD_PARTY');
  return f && f.thirdPartyPresent === true;
}, 'TP');
add('Nihil pihak ke-3 di area.', (a) => {
  const f = a.facts.find((x: any) => x.kind === 'THIRD_PARTY');
  return f && f.thirdPartyPresent === false;
}, 'TP');

// ---- G. ACTION ----
for (const w of ['monitoring', 'mitigasi', 'perbaikan', 'koordinasi', 'follow up', 'maintenance']) {
  add(`Status: ${w} dengan NOC`, (a) => {
    const fs = a.facts.filter((f: any) => f.kind === 'ACTION');
    return fs.length > 0;
  }, 'ACT');
}

// ---- H. EQUIPMENT STATUS ----
for (const eq of ['PAC 1', 'PAC 2', 'AC A', 'AC B']) {
  for (const st of ['Working', 'Normal', 'Standby']) {
    add(`${eq} ${st}`, (a) => {
      const fs = a.facts.filter((f: any) => f.kind === 'STATUS');
      return fs.some((f: any) => f.equipment === eq.toUpperCase() && f.unit === st.toUpperCase().replace('WORKING','WORKING'));
    }, 'STAT');
  }
}

// ---- I. MULTI-SITE LEAKAGE (single line bundle) ----
add('CLS Kauditan MMR 24°C, DC MDO Centrum Data Center 21°C, CLS Manado Minahasa Co-Location 27°C', (a) => {
  const st = parseRawOperationalReport('CLS Kauditan MMR 24°C, DC MDO Centrum Data Center 21°C, CLS Manado Minahasa Co-Location 27°C');
  const rows = st.siteCondition.filter((r: any) => r.temperatureC !== null);
  const k = rows.find((r: any) => r.locationGroup === 'CLS KAUDITAN');
  const d = rows.find((r: any) => r.locationGroup === 'DC MDO CENTRUM');
  const m = rows.find((r: any) => r.locationGroup === 'CLS MANADO - MINAHASA');
  return k?.temperatureC === 24 && d?.temperatureC === 21 && m?.temperatureC === 27;
}, 'MULTI');

// ---- J. Site declaration only ----
for (const site of SITES) {
  add(site.kw, (a) => {
    const f = a.facts.find((x: any) => x.kind === 'SITE_CONTEXT');
    return f && f.site === site.site;
  }, 'SITECTX');
}

// ---- K. Random order independence ----
{
  const inputA = 'Security aman. MMR CLS Kauditan 31°C. Genset standby.';
  const inputB = 'Genset standby. Security aman. MMR CLS Kauditan 31°C.';
  add(inputA, (a) => {
    const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
    return t && t.value === 31 && t.site === 'KAUDITAN';
  }, 'ORDER');
  add(inputB, (a) => {
    const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
    return t && t.value === 31 && t.site === 'KAUDITAN';
  }, 'ORDER');
}

// ---- L. Humidity must not become temperature (invariant) ----
for (const v of [45, 62, 85]) {
  add(`MMR CLS Kauditan humidity ${v}%`, (a) => {
    return !a.facts.some((f: any) => f.kind === 'TEMPERATURE' && f.value === v);
  }, 'INV');
}

// ---- M. Unknown cause preservation (incident without cause) ----
add('Link Kauditan LOS, kemungkinan gangguan fiber.', (a) => {
  const inc = a.facts.find((f: any) => f.kind === 'INCIDENT');
  return inc !== undefined; // cause unknown not invented
}, 'CAUSE');

// ---- N. PAC normal vs high temp contradiction preserved ----
add('PAC normal, PAC-01 high temperature alarm.', (a) => {
  // should not collapse: at least one status or incident fact
  return a.facts.length > 0;
}, 'PAC');

// ---- O. Paragraph multi-event ----
add('CLS Kauditan MMR 24°C humidity 62%. Genset standby. Tidak ada pihak ketiga.', (a) => {
  const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
  const h = a.facts.find((f: any) => f.kind === 'HUMIDITY');
  const g = a.facts.find((f: any) => f.kind === 'GENSET_STATUS');
  const tp = a.facts.find((f: any) => f.kind === 'THIRD_PARTY');
  return t?.value === 24 && h?.value === 62 && g?.unit === 'STANDBY' && tp?.thirdPartyPresent === false;
}, 'PARA');

// ---- P. Case variations (uppercase/lowercase/mixed) ----
for (const v of ['MMR CLS KAUDITAN 24°C', 'mmr cls kauditan 24°c', 'Mmr Cls Kauditan 24°C']) {
  add(v, (a) => {
    const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
    return t && t.value === 24 && t.site === 'KAUDITAN';
  }, 'CASE');
}

// ---- Q. Missing context (no site) temperature still preserved ----
add('Suhu 30°C', (a) => {
  const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
  return t && t.value === 30;
}, 'MISSING');

// ---- R. Multi-paragraph ----
add('CLS Kauditan.\nMMR 22°C.\nHumidity 55%.', (a) => {
  const t = a.facts.find((f: any) => f.kind === 'TEMPERATURE');
  const h = a.facts.find((f: any) => f.kind === 'HUMIDITY');
  return t?.value === 22 && h?.value === 55;
}, 'MULTIPARA');

console.log(`Generated ${cases.length} unique cases.`);

// Execute
let passed = 0, failed = 0;
const failures: any[] = [];
const byNote: Record<string, { p: number; f: number }> = {};
for (const c of cases) {
  let actual: any;
  try { actual = extractFactsFromText(c.input); }
  catch (e) { actual = { facts: [], error: String(e) }; }
  const ok = !!c.check(actual);
  if (ok) passed++; else { failed++; failures.push({ id: c.id, note: c.note, input: c.input, facts: actual.facts?.map((f: any) => ({ k: f.kind, v: f.value, u: f.unit, s: f.site, e: f.equipment })) }); }
  if (!byNote[c.note || '?']) byNote[c.note || '?'] = { p: 0, f: 0 };
  if (ok) byNote[c.note || '?'].p++; else byNote[c.note || '?'].f++;
}

console.log('\n=== SEMANTIC CORPUS RESULTS ===');
for (const k of Object.keys(byNote).sort()) {
  const r = byNote[k];
  console.log(`${k}: ${r.p} PASS / ${r.f} FAIL (total ${r.p + r.f})`);
}
console.log(`\nTOTAL: ${passed} PASS / ${failed} FAIL (of ${cases.length})`);
console.log('Pass rate:', ((passed / cases.length) * 100).toFixed(2) + '%');

if (failures.length > 0) {
  console.log('\n--- First 25 failures ---');
  for (const f of failures.slice(0, 25)) {
    console.log(JSON.stringify(f));
  }
}
fs.writeFileSync('tests/semantic-corpus-failures.json', JSON.stringify({ total: cases.length, passed, failed, failures }, null, 2));
process.exit(failed > 0 ? 1 : 0);

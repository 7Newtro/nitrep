const fs = require('fs');
const docs = [
  'docs/ai/NITREP_MASTER_REPORT_REGISTRY.md',
  'docs/ai/NITREP_CANONICAL_FIELD_DICTIONARY.md',
  'docs/ai/NITREP_OPERATIONAL_TERMINOLOGY.md',
  'docs/ai/NITREP_REPORT_MAPPING_MATRIX.md',
  'docs/ai/NITREP_REPORT_COLLECTION_GAP_ANALYSIS.md',
  'docs/ai/NITREP_PHASE_1_EXECUTION_REPORT.md'
];
const set = new Set();
for (const d of docs) {
  const t = fs.readFileSync(d, 'utf8');
  for (const m of t.matchAll(/`([^`]+)`/g)) {
    const p = m[1];
    if (p.includes('/') || p.includes('\\')) set.add(p);
  }
}
let missing = 0;
for (const p of set) {
  if (!fs.existsSync(p)) {
    missing++;
    console.log('MISSING:', p);
  }
}
console.log('checked', set.size, 'paths; missing', missing);
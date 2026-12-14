/**
 * Data Storage Test — verifies data/knowledge_examples.json & data/error_logs.json
 * Jalankan: npx tsx tests/data-storage.test.ts
 */
import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { passed++; console.log(`  ✅ PASS: ${name}`); }
  else { failed++; console.log(`  ❌ FAIL: ${name}${detail ? ' — ' + detail : ''}`); }
}

const root = path.resolve(process.cwd());
const kePath = path.join(root, 'data', 'knowledge_examples.json');
const elPath = path.join(root, 'data', 'error_logs.json');

console.log('\n=== DATA STORAGE FILES ===');
check('knowledge_examples.json exists', fs.existsSync(kePath));
check('error_logs.json exists', fs.existsSync(elPath));

let ke: any, el: any;
try { ke = JSON.parse(fs.readFileSync(kePath, 'utf8')); check('knowledge_examples.json valid JSON', true); }
catch (e) { check('knowledge_examples.json valid JSON', false, String(e)); }
try { el = JSON.parse(fs.readFileSync(elPath, 'utf8')); check('error_logs.json valid JSON', true); }
catch (e) { check('error_logs.json valid JSON', false, String(e)); }

check('knowledge_examples has examples array', Array.isArray(ke?.examples) && ke.examples.length > 0);
check('error_logs has entries array', Array.isArray(el?.entries) && el.entries.length > 0);

for (const ex of (ke?.examples || [])) {
  check(`example ${ex.id} has inputText`, typeof ex.inputText === 'string' && ex.inputText.length >= 0);
  check(`example ${ex.id} has dashboard`, typeof ex.dashboard === 'object' && ex.dashboard !== null);
  check(`example ${ex.id} dashboard has isParsed boolean`, typeof ex.dashboard?.isParsed === 'boolean');
  check(`example ${ex.id} dashboard rawReportText string`, typeof ex.dashboard?.rawReportText === 'string');
  // no NaN in serialized dashboard
  const serialized = JSON.stringify(ex.dashboard);
  check(`example ${ex.id} no NaN in dashboard`, !serialized.includes('NaN'));
}

for (const e of (el?.entries || [])) {
  check(`error entry ${e.id} has inputText`, typeof e.inputText === 'string');
  check(`error entry ${e.id} has failureType`, typeof e.failureType === 'string');
}

console.log(`\n===========================================`);
console.log(`HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

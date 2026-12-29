/**
 * DASHBOARD MAPPING UNIT TESTS (Phase 2.3B)
 *
 * Jalankan: npx tsx tests/dashboard-mapping.test.ts
 */
import { createEmptyReportState } from '../src/schema/types';
import {
  KNOWN_ROOT_KEYS,
  NUMERIC_LEAF_SUFFIXES,
  validateDestinationPath,
  validateValueForPath,
  applyFieldToState,
  applyDashboardMapping,
  applyDynamicSections
} from '../src/utils/dashboardMapping';
import { sanitizeReportState } from '../src/parser/validation/reportStateValidator';

let passed = 0;
let failed = 0;
const failures: string[] = [];
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { passed++; console.log(`  ✅ PASS: ${name}`); }
  else { failed++; failures.push(name); console.log(`  ❌ FAIL: ${name}${detail ? ' — ' + detail : ''}`); }
}

// 1. Known canonical root acceptance
{
  const p = validateDestinationPath('metadata.reportDayDate');
  check('1. known root accepted', p === 'metadata.reportDayDate', String(p));
  const p2 = validateDestinationPath('optical.seaUsChannels.0.txPower');
  check('1b. nested known root accepted', p2 === 'optical.seaUsChannels.0.txPower', String(p2));
  check('1c. all KNOWN_ROOT_KEYS non-empty', KNOWN_ROOT_KEYS.size > 20);
}

// 2. Unknown root rejection
{
  check('2. unknown root rejected', validateDestinationPath('foo.bar') === null);
  check('2b. arbitrary root rejected', validateDestinationPath('constructor.prototype') === null);
}

// 3. Invalid destination path rejection
{
  check('3. empty path rejected', validateDestinationPath('') === null);
  check('3b. null rejected', validateDestinationPath(null) === null);
  check('3c. number rejected', validateDestinationPath(42 as any) === null);
  check('3d. too long rejected', validateDestinationPath('a.'.repeat(70)) === null);
  check('3e. special chars rejected', validateDestinationPath('metadata.x$y') === null);
  check('3f. empty segment rejected', validateDestinationPath('metadata..x') === null);
}

// 4. Dangerous property path rejection
{
  check('4. __proto__ rejected', validateDestinationPath('__proto__.x') === null);
  check('4b. constructor rejected', validateDestinationPath('metadata.constructor') === null);
  check('4c. prototype rejected', validateDestinationPath('optical.prototype.txPower') === null);
  check('4d. bracket injection rejected', validateDestinationPath('metadata[x]') === null || validateDestinationPath('metadata[x]') === null);
}

// 5. Numeric validation
{
  const r = validateValueForPath('optical.seaUsChannels.0.txPower', 13.2);
  check('5. number accepted', r.ok === true && r.value === 13.2);
  const r2 = validateValueForPath('siteCondition.0.temperatureC', -5);
  check('5b. negative number accepted', r2.ok === true && r2.value === -5);
  const bad = validateValueForPath('optical.seaUsChannels.0.txPower', NaN);
  check('5c. NaN rejected', bad.ok === false);
  const bad2 = validateValueForPath('optical.seaUsChannels.0.txPower', Infinity);
  check('5d. Infinity rejected', bad2.ok === false);
}

// 6. Boolean validation
{
  const r = validateValueForPath('siteCondition.0.isDetected' as any, true);
  // isDetected not in known? use a path ending isDetected under known root
  const r2 = validateValueForPath('metadata.isDetected' as any, 'true');
  check('6. boolean string coerced', r2.ok === true && r2.value === true);
  const r3 = validateValueForPath('metadata.isDetected' as any, false);
  check('6b. boolean accepted', r3.ok === true && r3.value === false);
  const r4 = validateValueForPath('metadata.isDetected' as any, 'nope');
  check('6c. invalid boolean rejected', r4.ok === false);
  const r5 = validateValueForPath('metadata.isDetected' as any, null);
  check('6d. null boolean accepted', r5.ok === true && r5.value === null);
}

// 7. Array validation
{
  const r = validateValueForPath('conclusion', ['a', 'b']);
  check('7. array accepted', r.ok === true && Array.isArray(r.value) && r.value.length === 2);
  const r2 = validateValueForPath('nextFocus', 'x, y');
  check('7b. string coerced to array', r2.ok === true && Array.isArray(r2.value) && r2.value.length === 2);
  const r3 = validateValueForPath('conclusion', null);
  check('7c. null coerced to empty array', r3.ok === true && Array.isArray(r3.value) && r3.value.length === 0);
}

// 8. String-with-unit coercion
{
  const r = validateValueForPath('optical.seaUsChannels.0.txPower', '+13.2 dBm');
  check('8. +13.2 dBm -> 13.2', r.ok === true && r.value === 13.2);
  const r2 = validateValueForPath('siteCondition.0.temperatureC', '19 C');
  check('8b. 19 C -> 19', r2.ok === true && r2.value === 19);
  const r3 = validateValueForPath('pfe.seaUsTotal.currentMa', '-1199.8 mA');
  check('8c. -1199.8 mA -> -1199.8', r3.ok === true && r3.value === -1199.8);
  const r4 = validateValueForPath('optical.seaUsChannels.0.txPower', '13,2 dBm');
  check('8d. comma decimal coerced', r4.ok === true && r4.value === 13.2);
}

// 9. Invalid coercion rejection
{
  const r = validateValueForPath('optical.seaUsChannels.0.txPower', 'abc');
  check('9. non-numeric string rejected', r.ok === false);
  const r2 = validateValueForPath('siteCondition.0.temperatureC', {});
  check('9b. object rejected for numeric', r2.ok === false);
}

// 10. Conflict handling (apply with CONFLICT fields not applied by caller; validator itself accepts null)
{
  // A CONFLICT field carries value null + INVALID path? Test null handling + path validation.
  const r = validateValueForPath('metadata.weather', null);
  check('10. null accepted for default field', r.ok === true && r.value === null);
}

// 11. Null value handling
{
  const r = applyFieldToState(createEmptyReportState(), 'metadata.reportDayDate', null);
  check('11. null value applied', r.ok === true);
  const st: any = r.state;
  check('11b. value set to null', st.metadata.reportDayDate === null);
}

// 12. Missing field handling (NOT_REPORTED -> NOT_CONFIGURED handled server-side; frontend accepts null)
{
  const r = applyFieldToState(createEmptyReportState(), 'metadata.weather', null);
  check('12. missing field null applied', r.ok === true);
}

// 13. Approve/reject individual field
{
  const state = createEmptyReportState();
  const field = { destinationPath: 'metadata.reportDayDate', value: '14 Desember 2026' };
  const res = applyDashboardMapping(state, [field]);
  check('13. approved field applied count 1', res.applied === 1 && res.rejected === 0);
  const rej = applyDashboardMapping(state, [{ destinationPath: '', value: 'x' }]);
  check('13b. rejected field count 1', rej.applied === 0 && rej.rejected === 1);
}

// 14. Partial apply
{
  const state = createEmptyReportState();
  const fields = [
    { destinationPath: 'metadata.reportDayDate', value: '14 Desember 2026' },
    { destinationPath: 'invalid.path', value: 'x' },
    { destinationPath: 'siteCondition.0.temperatureC', value: 19 }
  ];
  const res = applyDashboardMapping(state, fields);
  check('14. partial apply: 2 applied', res.applied === 2);
  check('14b. partial apply: 1 rejected', res.rejected === 1);
  const st: any = res.state;
  check('14c. applied value present', st.metadata.reportDayDate === '14 Desember 2026');
}

// 15. Applied/rejected count reconciliation
{
  const state = createEmptyReportState();
  const fields = [
    { destinationPath: 'metadata.reportDayDate', value: 'a' },
    { destinationPath: 'metadata.weather', value: 'b' },
    { destinationPath: 'foo.bar', value: 'c' },
    { destinationPath: null, value: 'd' }
  ];
  const res = applyDashboardMapping(state, fields);
  check('15. counts sum to input length', res.applied + res.rejected === fields.length);
}

// 16. Preservation of unrelated existing dashboard values
{
  const state: any = createEmptyReportState();
  state.metadata.site = 'CLS Kauditan';
  state.optical.seaUsChannels = [{ channel: 'L1', txPower: 5, rxPower: 1, status: 'NORMAL' }];
  const before = JSON.stringify(state);
  const res = applyDashboardMapping(state, [{ destinationPath: 'metadata.reportDayDate', value: '14 Des 2026' }]);
  const after: any = res.state;
  check('16. unrelated site preserved', after.metadata.site === 'CLS Kauditan');
  check('16b. unrelated txPower preserved', after.optical.seaUsChannels[0].txPower === 5);
  check('16c. applied value set', after.metadata.reportDayDate === '14 Des 2026');
}

// Additional: known roots set matches server? (basic)
check('roots include metadata', KNOWN_ROOT_KEYS.has('metadata'));

// Dangerous traversal via array index negative
check('negative index rejected', validateDestinationPath('siteCondition.-1.temperatureC') === null);

// 17. Dynamic sections dari modal review ikut diterapkan (tidak hilang)
{
  const state: any = createEmptyReportState();
  const sec1 = { sectionId: 'sec-1', title: 'Catatan Tambahan', items: [] };
  const r1 = applyDynamicSections(state, [sec1]);
  check('17. dynamic section ditambahkan', r1.applied === 1 && r1.state.dynamicSections.length === 1);
  const r2 = applyDynamicSections(r1.state, [{ ...sec1, title: 'Catatan Revisi' }, { sectionId: 'sec-2', title: 'Lain' }]);
  check('17b. section id sama diganti, section baru ditambah', r2.applied === 2 && r2.state.dynamicSections.length === 2 && r2.state.dynamicSections[0].title === 'Catatan Revisi');
  check('17c. tanpa section = state tidak berubah', applyDynamicSections(state, []).applied === 0);
}

// 18. JSON input berkey proto tidak mencemari prototype
{
  const polluted = JSON.parse('{"__proto__":{"polluted":true},"isParsed":true}');
  const st: any = sanitizeReportState(polluted);
  check('18. __proto__ tidak mencemari prototype', ({} as any).polluted === undefined && (st as any).polluted === undefined);
  check('18b. key berbahaya dibuang dari state', !Object.prototype.hasOwnProperty.call(st, '__proto__') || st.__proto__ === Object.prototype);
}

console.log(`\n===========================================`);
console.log(`DASHBOARD MAPPING UNIT TESTS: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
if (failed > 0) { console.log('Failures:'); failures.forEach(f => console.log('  - ' + f)); process.exitCode = 1; }

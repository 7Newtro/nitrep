import { computeHealthScore } from '../src/health/healthScore';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

console.log('# Health score');
// all normal valid -> 100, OK
const allNormal = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null },
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null }
] });
ok('all normal -> 100', allNormal.overall === 100 && allNormal.status === 'OK');
ok('coverage 1', allNormal.coverage === 1);

// no data must not be counted as normal
const withNoData = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null },
  { dataQuality: 'NO_DATA', operational: null, alarmState: null }
] });
ok('no-data not normal: overall 100 (only valid)', withNoData.overall === 100);
ok('coverage 0.5 -> PARTIAL', withNoData.coverage === 0.5 && withNoData.status === 'PARTIAL_COVERAGE');
ok('noData count 1', withNoData.counts.noData === 1);

// insufficient data
const insuf = computeHealthScore({ parameters: [
  { dataQuality: 'NO_DATA', operational: null, alarmState: null },
  { dataQuality: 'NO_DATA', operational: null, alarmState: null },
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null }
] });
ok('coverage 0.33 -> INSUFFICIENT_DATA', insuf.status === 'INSUFFICIENT_DATA' && insuf.overall === null);

// critical lowers score
const crit = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null },
  { dataQuality: 'VALID', operational: 'CRITICAL', alarmState: 'ACTIVE' }
] });
ok('critical -> 50', crit.overall === 50);
ok('alarm count 1', crit.counts.alarm === 1);

// alarm ACTIVE pada parameter NORMAL harus 0 (methodology: ALARM=0)
const alarmNormal = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: 'ACTIVE' },
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: null }
] });
ok('alarm ACTIVE on NORMAL contributes 0 -> 50', alarmNormal.overall === 50);
const alarmLegacy = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: 'NORMAL', alarmState: 'ALARM' }
] });
ok('alarm ALARM (legacy) contributes 0', alarmLegacy.overall === 0);
const unknownCond = computeHealthScore({ parameters: [
  { dataQuality: 'VALID', operational: null, alarmState: null }
] });
ok('valid unknown condition -> neutral 50', unknownCond.overall === 50);

// empty
const empty = computeHealthScore({ parameters: [] });
ok('empty -> INSUFFICIENT_DATA', empty.status === 'INSUFFICIENT_DATA' && empty.overall === null);

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);

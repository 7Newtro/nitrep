import assert from 'assert';
import { evaluateAlarm, evaluateDataQuality, evaluateOperationalCondition } from '../src/alarm/alarmEngine';
import { ThresholdSpec } from '../src/alarm/alarmEngine';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

console.log('# Data quality');
ok('null -> NO_DATA', evaluateDataQuality({ value: null }) === 'NO_DATA');
ok('empty string -> NO_DATA', evaluateDataQuality({ value: '' }) === 'NO_DATA');
ok('zero -> VALID (value present)', evaluateDataQuality({ value: 0, lastUpdated: Date.now() }) === 'VALID');
ok('NaN -> INVALID', evaluateDataQuality({ value: NaN, lastUpdated: Date.now() }) === 'INVALID');
ok('future timestamp -> INVALID', evaluateDataQuality({ value: 1, lastUpdated: Date.now() + 100000 }) === 'INVALID');
ok('old timestamp -> STALE', evaluateDataQuality({ value: 1, lastUpdated: Date.now() - 1000000, expectedIntervalMs: 1000 }) === 'STALE');
ok('unit mismatch -> INVALID', evaluateDataQuality({ value: 1, lastUpdated: Date.now(), unit: 'C', expectedUnit: 'F' }) === 'INVALID');
ok('missing timestamp -> UNKNOWN', evaluateDataQuality({ value: 1 }) === 'UNKNOWN');

console.log('# Operational condition');
const t: ThresholdSpec = { configured: true, warningMin: 18, warningMax: 27, criticalMin: 15, criticalMax: 32 };
ok('normal', evaluateOperationalCondition(22, t) === 'NORMAL');
ok('warning high', evaluateOperationalCondition(29, t) === 'WARNING');
ok('critical high', evaluateOperationalCondition(35, t) === 'CRITICAL');
ok('critical low', evaluateOperationalCondition(10, t) === 'CRITICAL');
ok('no threshold -> THRESHOLD_NOT_CONFIGURED', evaluateOperationalCondition(22, { configured: false }) === 'THRESHOLD_NOT_CONFIGURED');

console.log('# Alarm lifecycle');
const r1 = evaluateAlarm({ value: 35, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t, debounceMs: 0 });
ok('critical triggers ACTIVE', r1.alarmState === 'ACTIVE' && r1.triggered);
ok('global ALARM', r1.globalStatus === 'ALARM');
// acknowledged does not clear
const r2 = evaluateAlarm({ value: 35, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t, debounceMs: 0, acknowledged: true, previous: { operational: 'CRITICAL', alarmState: 'ACTIVE', conditionSince: Date.now() - 1000 } });
ok('acknowledged stays ACKNOWLEDGED', r2.alarmState === 'ACKNOWLEDGED');
// recovery with hysteresis: value normal but outside recovery band -> not cleared
const t2: ThresholdSpec = { configured: true, warningMin: 18, warningMax: 27, criticalMin: 15, criticalMax: 32, recoveryMin: 20, recoveryMax: 25 };
const r3 = evaluateAlarm({ value: 19, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t2, hysteresis: true, previous: { operational: 'CRITICAL', alarmState: 'ACTIVE', conditionSince: Date.now() - 1000 } });
ok('hysteresis not cleared when outside recovery band', r3.alarmState === 'ACTIVE' && !r3.recoveryMet);
const r4 = evaluateAlarm({ value: 22, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t2, hysteresis: true, previous: { operational: 'CRITICAL', alarmState: 'ACTIVE', conditionSince: Date.now() - 1000 } });
ok('recovery met clears', r4.alarmState === 'CLEARED' && r4.recoveryMet);
// debounce pending
const r5 = evaluateAlarm({ value: 35, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t, debounceMs: 10000, previous: { operational: null, alarmState: null, conditionSince: Date.now() } });
ok('debounce pending no trigger', !r5.triggered);
// maintenance does not normalize
const r6 = evaluateAlarm({ value: 22, dataQualityMeta: { lastUpdated: Date.now() }, threshold: t, maintenance: true, previous: { operational: 'CRITICAL', alarmState: 'ACTIVE', conditionSince: Date.now() - 1000 } });
ok('maintenance retains alarm', r6.alarmState === 'ACTIVE');
ok('maintenance workflow', r6.workflow === 'MAINTENANCE');

console.log('# No-data not normal');
const r7 = evaluateAlarm({ value: null, dataQualityMeta: { lastUpdated: Date.now() } });
ok('null value -> NO_DATA global', r7.globalStatus === 'NO_DATA');
ok('null value operational null', r7.operational === null);

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);

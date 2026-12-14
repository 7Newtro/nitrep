import assert from 'assert';
import {
  globalStatusFromDimensions, isEmptyValue, isNoData, isStale, isInvalid,
  isUnknown, isValid, legacyMeasurementToOperational
} from '../src/status/statusStandard';
import { StatusDimensions } from '../src/status/statusStandard';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

console.log('# Status standard');
// data quality dominates
ok('NO_DATA -> NO_DATA', globalStatusFromDimensions({ operational: 'NORMAL', dataQuality: 'NO_DATA', alarm: null, workflow: null }) === 'NO_DATA');
ok('STALE -> STALE_DATA', globalStatusFromDimensions({ operational: 'NORMAL', dataQuality: 'STALE', alarm: null, workflow: null }) === 'STALE_DATA');
ok('INVALID -> INVALID_DATA', globalStatusFromDimensions({ operational: 'NORMAL', dataQuality: 'INVALID', alarm: null, workflow: null }) === 'INVALID_DATA');
ok('UNKNOWN -> UNKNOWN', globalStatusFromDimensions({ operational: 'NORMAL', dataQuality: 'UNKNOWN', alarm: null, workflow: null }) === 'UNKNOWN');
// alarm acknowledged does not become normal
ok('acknowledged stays ACKNOWLEDGED', globalStatusFromDimensions({ operational: 'CRITICAL', dataQuality: 'VALID', alarm: 'ACKNOWLEDGED', workflow: 'ONGOING' }) === 'ACKNOWLEDGED');
// maintenance does not become normal
ok('maintenance stays MAINTENANCE', globalStatusFromDimensions({ operational: 'CRITICAL', dataQuality: 'VALID', alarm: null, workflow: 'MAINTENANCE' }) === 'MAINTENANCE');
// alarm active -> ALARM (separate from critical)
ok('active alarm -> ALARM', globalStatusFromDimensions({ operational: 'CRITICAL', dataQuality: 'VALID', alarm: 'ACTIVE', workflow: 'ONGOING' }) === 'ALARM');
// operational critical without alarm -> CRITICAL
ok('critical no alarm -> CRITICAL', globalStatusFromDimensions({ operational: 'CRITICAL', dataQuality: 'VALID', alarm: null, workflow: null }) === 'CRITICAL');
ok('normal -> NORMAL', globalStatusFromDimensions({ operational: 'NORMAL', dataQuality: 'VALID', alarm: null, workflow: null }) === 'NORMAL');

console.log('# Empty value semantics');
ok('null empty', isEmptyValue(null));
ok('undefined empty', isEmptyValue(undefined));
ok('empty string empty', isEmptyValue(''));
ok('zero NOT empty', !isEmptyValue(0));
ok('false NOT empty', !isEmptyValue(false));

console.log('# Helpers');
ok('isNoData', isNoData('NO_DATA') && !isNoData('VALID'));
ok('legacy ALERT->CRITICAL', legacyMeasurementToOperational('ALERT') === 'CRITICAL');
ok('legacy OK->NORMAL', legacyMeasurementToOperational('OK') === 'NORMAL');

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);

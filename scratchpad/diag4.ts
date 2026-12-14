import { parseRawOperationalReport } from '../src/parser/masterParser';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';
const state = parseRawOperationalReport(MASTER_SAMPLE_REPORT_TEXT);
console.log('siteCondition count:', state.siteCondition.length);
const re = /-?\d+(?:[.,]\d+)?\s*°C/g;
const m = MASTER_SAMPLE_REPORT_TEXT.match(re);
console.log('°C occurrences:', m?.length, m);

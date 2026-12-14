import { parseRawOperationalReport } from '../src/parser/masterParser';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';
const state = parseRawOperationalReport(MASTER_SAMPLE_REPORT_TEXT);
console.log(JSON.stringify(state.optical.iggChannels.map((c:any)=>c.txPower), null, 2));

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { syncRawReportText } from '../src/utils/rawReportSync';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';

const text = MASTER_SAMPLE_REPORT_TEXT;
const state = parseRawOperationalReport(text);
function get(obj:any,p:string){let c=obj;for(const k of p.split('.')){if(c==null)return undefined;c=c[k];}return c;}
const p='optical.dwdmChannels.0.txPower';
const oldVal=get(state,p);
const out=syncRawReportText(text,p,oldVal,77.7);
// print DWDM section in both
function dwdmSection(t:string){const i=t.indexOf('DWDM 6500');const j=t.indexOf('PFE SEA',i);return t.slice(i, j+20);}
console.log('--- BEFORE ---');
console.log(dwdmSection(text));
console.log('--- AFTER ---');
console.log(dwdmSection(out));

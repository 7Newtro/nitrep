import { parseRawOperationalReport } from '../src/parser/masterParser';
import { syncRawReportText } from '../src/utils/rawReportSync';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';
const text = MASTER_SAMPLE_REPORT_TEXT;
const state = parseRawOperationalReport(text);
function get(obj:any,p:string){let c=obj;for(const k of p.split('.')){if(c==null)return undefined;c=c[k];}return c;}
const p='optical.iggChannels.1.txPower';
const oldVal=get(state,p);
const out=syncRawReportText(text,p,oldVal,77.7);
const a=text.split('\n');const b=out.split('\n');
for(let i=0;i<a.length;i++){if(a[i]!==b[i]) console.log('LINE',i,':',b[i],' (was:',a[i]+')');}

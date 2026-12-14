import { parseRawOperationalReport } from '../src/parser/masterParser';
import { syncRawReportText } from '../src/utils/rawReportSync';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';
const text = MASTER_SAMPLE_REPORT_TEXT;
const state = parseRawOperationalReport(text);
function get(obj:any,p:string){let c=obj;for(const k of p.split('.')){if(c==null)return undefined;c=c[k];}return c;}
for (const p of ['bbmGenset.0.mainTankLiters','siteCondition.1.temperatureC']) {
  const oldVal=get(state,p);
  const nv=(oldVal as number)+5;
  const out=syncRawReportText(text,p,oldVal,nv);
  // show changed lines
  const a=text.split('\n'); const b=out.split('\n');
  for(let i=0;i<a.length;i++){if(a[i]!==b[i]) console.log(p,'::',b[i]);}
}

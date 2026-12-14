import { parseRawOperationalReport } from '../src/parser/masterParser';
import { syncRawReportText } from '../src/utils/rawReportSync';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';
const text = MASTER_SAMPLE_REPORT_TEXT;
const state = parseRawOperationalReport(text);
function get(obj:any,p:string){let c=obj;for(const k of p.split('.')){if(c==null)return undefined;c=c[k];}return c;}
const paths = [
  'optical.iggChannels.0.txPower',
  'optical.iggChannels.0.rxPower',
  'bbmGenset.0.mainTankLiters',
  'bbmGenset.1.dailyTankLiters',
  'siteCondition.1.temperatureC',
];
for (const p of paths) {
  const oldVal = get(state,p);
  const nv = typeof oldVal === 'number' ? (oldVal as number)+5 : 'XXX';
  const out = syncRawReportText(text,p,oldVal,nv);
  console.log(p, 'old=',JSON.stringify(oldVal),'changed=',out!==text);
}

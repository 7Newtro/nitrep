import { parseRawOperationalReport } from '../src/parser/masterParser';
import { syncRawReportText } from '../src/utils/rawReportSync';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';

const text = MASTER_SAMPLE_REPORT_TEXT;
const state = parseRawOperationalReport(text);

function get(obj: any, path: string): any {
  const keys = path.split('.');
  let cur: any = obj;
  for (const k of keys) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[k];
  }
  return cur;
}

const cases: { path: string; newValue: any }[] = [
  { path: 'metadata.reportDayDate', newValue: '10 Desember 2026' },
  { path: 'metadata.weather', newValue: 'Kondisi Cuaca HUJAN' },
  { path: 'optical.dwdmChannels.0.txPower', newValue: 99.9 },
  { path: 'optical.dwdmChannels.0.rxPower', newValue: 5.5 },
  { path: 'optical.dwdmChannels.1.txPower', newValue: 88.8 },
  { path: 'optical.seaUsChannels.0.txPower', newValue: 99.9 },
  { path: 'pfe.seaUsTotal.currentMa', newValue: -1500 },
  { path: 'pfe.seaUsTotal.voltageV', newValue: -1400 },
  { path: 'pfe.seaUsConverters.0.currentMa', newValue: 1201 },
  { path: 'siteCondition.0.temperatureC', newValue: 25 },
  { path: 'bbmGenset.0.dailyTankLiters', newValue: 5000 },
];

for (const c of cases) {
  const oldVal = get(state, c.path);
  const out = syncRawReportText(text, c.path, oldVal, c.newValue);
  const changed = out !== text;
  console.log(`\n=== ${c.path} === oldValue=${JSON.stringify(oldVal)} newValue=${JSON.stringify(c.newValue)} changed=${changed}`);
  if (changed) {
    // find line containing newValue
    const lines = out.split('\n');
    for (let i=0;i<lines.length;i++) {
      if (lines[i].includes(String(c.newValue).replace('.','').slice(0,4)) || lines[i].includes(String(c.newValue))) {
        console.log('  -> ' + lines[i]);
      }
    }
  } else {
    console.log('  NO CHANGE');
  }
}

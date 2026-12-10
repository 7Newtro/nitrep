/**
 * Fixture Regression Check (Requirement #21 / STEP 7)
 * Memastikan laporan lengkap (sample fixture) tetap terisi penuh oleh parser
 * baru — tidak ada fitur lama yang rusak oleh penghapusan default data.
 * SALINAN DEPLOY: MASTER_SAMPLE kini fixture SINTETIS (nilai/identitas diganti,
 * Jalankan: npm run test:fixture
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { MASTER_SAMPLE_REPORT_TEXT } from '../src/fixtures/sampleReports';

const s = parseRawOperationalReport(MASTER_SAMPLE_REPORT_TEXT);
const cnt = (arr: (number | null)[]) => arr.filter(v => v !== null).length;

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } else {
    failed++;
    console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('\n=== FIXTURE REGRESSION — SAMPLE REPORT LENGKAP ===');
check('SEA-US TX/RX terisi 8/8', cnt(s.optical.seaUsChannels.flatMap(c => [c.txPower, c.rxPower])) === 8, `got ${cnt(s.optical.seaUsChannels.flatMap(c => [c.txPower, c.rxPower]))}`);
check('IGG TX/RX terisi 12/12', cnt(s.optical.iggChannels.flatMap(c => [c.txPower, c.rxPower])) === 12, `got ${cnt(s.optical.iggChannels.flatMap(c => [c.txPower, c.rxPower]))}`);
check('DWDM TX/RX terisi 8/8', cnt(s.optical.dwdmChannels.flatMap(c => [c.txPower, c.rxPower])) === 8, `got ${cnt(s.optical.dwdmChannels.flatMap(c => [c.txPower, c.rxPower]))}`);
check('Suhu 10/10 ruangan terisi', cnt(s.siteCondition.map(r => r.temperatureC)) === 10, `got ${cnt(s.siteCondition.map(r => r.temperatureC))}`);
check('Suhu Kauditan R. SEA-US = 20', s.siteCondition.find(r => r.id === 'kdt-1')?.temperatureC === 20, `got ${s.siteCondition.find(r => r.id === 'kdt-1')?.temperatureC}`);
check('Suhu Minahasa R. NMS = 22', s.siteCondition.find(r => r.id === 'mnh-4')?.temperatureC === 22, `got ${s.siteCondition.find(r => r.id === 'mnh-4')?.temperatureC}`);
check('BBM terisi (daily+main)', cnt(s.bbmGenset.flatMap(b => [b.dailyTankLiters, b.mainTankLiters])) === 5, `got ${cnt(s.bbmGenset.flatMap(b => [b.dailyTankLiters, b.mainTankLiters]))} (Backup Genset main tank memang "-" di fixture)`);
check('PFE Total current -1248.6', s.pfe.seaUsTotal.currentMa === -1248.6, `got ${s.pfe.seaUsTotal.currentMa}`);
check('PFE 5 converter terisi', cnt(s.pfe.seaUsConverters.map(c => c.currentMa)) === 5, `got ${cnt(s.pfe.seaUsConverters.map(c => c.currentMa))}`);
check('BIFROST 8 nilai PU1/PU2 terisi', cnt(Object.values(s.pfe.bifrost).flatMap(b => [b.pu1, b.pu2])) === 8, `got ${cnt(Object.values(s.pfe.bifrost).flatMap(b => [b.pu1, b.pu2]))}`);
check('BMH 9 item terisi', s.bmhSecurity.filter(b => b.status !== 'NO_DATA').length === 9, `got ${s.bmhSecurity.filter(b => b.status !== 'NO_DATA').length}`);
check('Third-party = NO_ACTIVITY (fixture: "No 3rd Party Activity")', s.thirdPartyActivity?.status === 'NO_ACTIVITY', `got ${s.thirdPartyActivity?.status}`);
check('OnDuty NIT 8 orang', s.onDuty.nitManado.length === 8, `got ${s.onDuty.nitManado.length}`);
check('OnDuty Patroli 4 orang', s.onDuty.patroli.length === 4, `got ${s.onDuty.patroli.length}`);
check('Tanggal dari input (bukan default)', s.metadata.reportDayDate.includes('01 October 2026'), `got ${s.metadata.reportDayDate}`);
check('Cuaca CERAH dari input', /CERAH/i.test(s.metadata.weather), `got ${s.metadata.weather}`);
check('Subsea fault terdeteksi, jarak 4.2 km dari input', s.subseaFault?.isDetected === true && s.subseaFault?.distanceKm === 4.2, `got ${s.subseaFault?.isDetected}, ${s.subseaFault?.distanceKm}`);
check('Kesimpulan dari input (bukan template)', s.conclusion.some(c => /mancarli/i.test(c)), `got ${JSON.stringify(s.conclusion)}`);
check('Next Focus dari input', s.nextFocus.some(f => /Monitoring PFE/i.test(f)), `got ${JSON.stringify(s.nextFocus)}`);

console.log(`\n===========================================`);
console.log(`HASIL FIXTURE: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

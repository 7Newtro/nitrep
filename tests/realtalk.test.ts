/**
 * REAL REPORT STATE VERIFICATION
 * Mengukur hasil nyata: apakah laporan tim (fixture SINTETIS di salinan deploy —
 * format & cakupan identik, nilai/identitas diganti) mengisi state dashboard?
 * Jalankan: npm run test:real
 */

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { parseRawOperationalReport } from '../src/parser/masterParser';
import { CanonicalReportState } from '../src/schema/types';

const DIR = join(process.cwd(), 'contoh inputan laporan tim');
// File dump source code dikecualikan dari pengukuran
const SKIP = /^Telin_NIT_.*_v\d/i;

const files = readdirSync(DIR).filter(f => /\.txt$/i.test(f) && !SKIP.test(f));

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`); }
}

const filled = (s: CanonicalReportState) => ({
  seaUs: s.optical.seaUsChannels.filter(c => c.txPower !== null || c.rxPower !== null).length,
  igg: s.optical.iggChannels.filter(c => c.txPower !== null || c.rxPower !== null).length,
  dwdm: s.optical.dwdmChannels.filter(c => c.txPower !== null || c.rxPower !== null).length,
  temp: s.siteCondition.filter(r => r.temperatureC !== null).length,
  hum: s.siteCondition.filter(r => r.humidityPct != null).length,
  bmh: s.bmhSecurity.filter(b => b.status !== 'NO_DATA').length,
  pfeTotal: s.pfe.seaUsTotal.currentMa !== null,
  conv: s.pfe.seaUsConverters.filter(c => c.currentMa !== null).length,
  bifrost: Object.values(s.pfe.bifrost).filter(b => b.pu1 !== null || b.pu2 !== null).length,
  bbm: s.bbmGenset.filter(b => b.dailyTankLiters !== null || b.mainTankLiters !== null).length
});

console.log(`\n=== VERIFIKASI LAPORAN ASLI (${files.length} file) ===\n`);

for (const f of files) {
  const raw = readFileSync(join(DIR, f), 'utf-8');
  const st = parseRawOperationalReport(raw);
  const v = filled(st);
  console.log(`📄 ${f}`);
  console.log(`   scope=${st.visibility?.reportScopeLabel} | opt:${v.seaUs}+${v.igg}+${v.dwdm} temp:${v.temp} hum:${v.hum} bmh:${v.bmh} pfe:${v.pfeTotal ? 1 : 0}+${v.conv}+${v.bifrost} bbm:${v.bbm} 3rd:${st.thirdPartyActivity?.status ?? '-'}`);
}

// --- Pernyataan kunci per format ---
console.log('\n=== PERNYATAAN KUNCI ===\n');

// 1. DAILY REPORT ALPRO (format multiline TX/RX terpisah)
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'DAILY REPORT Perangkat & ALPRO NIT.txt'), 'utf-8'));
  const v = filled(st);
  check('ALPRO: SEA-US 4/4 channel terisi (TX/RX multiline)', v.seaUs === 4, `got ${v.seaUs}`);
  check('ALPRO: IGG >= 5/6 channel terisi', v.igg >= 5, `got ${v.igg}`);
  check('ALPRO: DWDM 4/4 terisi (From MDO - To PNK)', v.dwdm === 4, `got ${v.dwdm}`);
  check('ALPRO: PFE Total current -1248.6', st.pfe.seaUsTotal.currentMa === -1248.6, `got ${st.pfe.seaUsTotal.currentMa}`);
  check('ALPRO: PFE 5/5 converter terisi (multiline mA/V)', v.conv === 5, `got ${v.conv}`);
  check('ALPRO: BIFROST 4/4 blok metric terisi (8 nilai PU1/PU2)', v.bifrost === 4, `got ${v.bifrost}`);
  check('ALPRO: Suhu >= 10 ruangan (3 site header A./B./C.)', v.temp >= 10, `got ${v.temp}`);
  check('ALPRO: BMH+OSP 9 item terisi', v.bmh >= 9, `got ${v.bmh}`);
  check('ALPRO: Fault 4.2 km terdeteksi', st.subseaFault?.isDetected === true && st.subseaFault?.distanceKm === 4.2, `got ${st.subseaFault?.distanceKm}`);
}

// 2. Building Security English (Temperature: 21°C/62)
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'CLS Kauditan Building Security Report 1.txt'), 'utf-8'));
  const v = filled(st);
  check('BldgSec KDT: suhu >= 6 ruangan terisi', v.temp >= 6, `got ${v.temp}`);
  check('BldgSec KDT: humidity terbaca dari format "21°C/62"', v.hum >= 5, `got ${v.hum}`);
  check('BldgSec KDT: Battery Room terdeteksi sebagai room', st.siteCondition.some(r => /battery/i.test(r.roomName)));
  check('BldgSec KDT: Rectifier Room 1 & 2 terdeteksi', st.siteCondition.some(r => /rectifier 1/i.test(r.roomName)) && st.siteCondition.some(r => /rectifier 2/i.test(r.roomName)));
}

// 3. Manado Minahasa Building Security (site dari judul, PFE PU blok)
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'CLS Manado Minahasa Building Security 1.txt'), 'utf-8'));
  const v = filled(st);
  check('BldgSec MaMi: suhu >= 5 ruangan', v.temp >= 5, `got ${v.temp}`);
  check('BldgSec MaMi: MMR Room terdeteksi', st.siteCondition.some(r => /mmr/i.test(r.roomName)));
  check('BldgSec MaMi: NMS Room dgn suhu 22.5', st.siteCondition.some(r => /nms/i.test(r.roomName) && r.temperatureC === 22.5));
}

// 4. Patrol Report (Ket: pattern, third-party per line)
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'Patrol Report.txt'), 'utf-8'));
  const v = filled(st);
  check('Patrol: item BMH/OSP >= 6 terisi', v.bmh >= 6, `got ${v.bmh}`);
  check(
    'Patrol: ada item ABNORMAL (IGG Line 1 ada pekerjaan pihak ke-3)',
    st.bmhSecurity.some(b => b.status === 'ABNORMAL'),
    JSON.stringify(st.bmhSecurity.filter(b => b.status !== 'NO_DATA').map(b => `${b.itemName}=${b.status}`))
  );
  check(
    'Patrol: item NORMAL juga ada (TIDAK ADA AKTIVITAS)',
    st.bmhSecurity.some(b => b.status === 'NORMAL')
  );
}

// 5. Patroli Gedung (suhu inline + PAC editable + voltage)
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'Laporan Patroli Gedung.txt'), 'utf-8'));
  const v = filled(st);
  check('PatroliGedung: suhu DC 21.9 terisi', st.siteCondition.some(r => r.temperatureC === 21.9), JSON.stringify(st.siteCondition.filter(r => r.temperatureC).map(r => `${r.roomName}=${r.temperatureC}`)));
  check('PatroliGedung: suhu Rectifier 23.5 terisi', st.siteCondition.some(r => /rectifier/i.test(r.roomName) && r.temperatureC === 23.5));
}

// 6. WhatsApp free-form dgn typo "Kaudtan"
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, '07-whatsapp-freeform.txt'), 'utf-8'));
  check('WA free-form: Kaudtan -> site terdeteksi (context)', st.isParsed);
  check('WA free-form: third-party = NO', st.thirdPartyActivity?.status === 'NO_ACTIVITY', `got ${st.thirdPartyActivity?.status}`);
}

// 7. Health reports: tidak menghasilkan data operasional palsu
{
  const st = parseRawOperationalReport(readFileSync(join(DIR, 'Laporan Kesehatan Team Patroli.txt'), 'utf-8'));
  check('Health: tidak ada suhu karangan', st.siteCondition.every(r => r.temperatureC === null));
  check('Health: tidak ada optical karangan', st.optical.seaUsChannels.every(c => c.txPower === null));
}

console.log(`\n===========================================`);
console.log(`REAL REPORT HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

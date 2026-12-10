/**
 * GOLDEN TEST — DAILY REPORT Perangkat & ALPRO NIT (fixture SINTETIS, 1 Oktober 2026)
 * V27 (Req #17/#18): laporan lengkap dari knowledge corpus tim
 * SALINAN DEPLOY: file corpus diganti fixture sintetis — format/typo/struktur
 * IDENTIK asli, seluruh nilai teknis & identitas personil diganti milik sendiri.
 * ("contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt").
 * Mengunci perilaku semantic end-to-end pada format laporan asli operator:
 * heading/list-number bukan data, hierarchy SITE→ROOM→EQUIPMENT→METRIC,
 * tanpa false conflict / false NEED VALUE, Conv 1-5 Voltage, On Duty,
 * Next Fokus semantic, Exception/Temuan.
 * Jalankan: npm run test:golden-alpro
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { readFileSync } from 'fs';

const RAW = readFileSync(
  'contoh inputan laporan tim/DAILY REPORT Perangkat & ALPRO NIT.txt',
  'utf-8'
);
const s = parseRawOperationalReport(RAW);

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

// -------------------------------------------------------------
// [1] SEA-US Line 1/2 Davao & Line 1/2 Guam (nilai persis dari input)
// -------------------------------------------------------------
console.log('\n=== [1] SEA-US Davao/Guam ===');
const sea = (n: string) => s.optical.seaUsChannels.find(c => c.name === n);
check('Davao Line 1 TX=+14.1 RX=+2.4', sea('Davao Line 1')?.txPower === 14.1 && sea('Davao Line 1')?.rxPower === 2.4, JSON.stringify(sea('Davao Line 1')));
check('Davao Line 2 TX=+15.7 RX=+0.9', sea('Davao Line 2')?.txPower === 15.7 && sea('Davao Line 2')?.rxPower === 0.9, JSON.stringify(sea('Davao Line 2')));
check('Guam Line 1 TX=+12.8 RX=-1.9', sea('Guam Line 1')?.txPower === 12.8 && sea('Guam Line 1')?.rxPower === -1.9, JSON.stringify(sea('Guam Line 1')));
check('Guam Line 2 TX=+16.2 RX=+4.3', sea('Guam Line 2')?.txPower === 16.2 && sea('Guam Line 2')?.rxPower === 4.3, JSON.stringify(sea('Guam Line 2')));

// -------------------------------------------------------------
// [2] IGG FP1000/2000/3000 — Line binding scope-based, tanpa salinan antar-line
// -------------------------------------------------------------
console.log('\n=== [2] IGG FP1000/FP2000/FP3000 ===');
const igg = (n: string) => s.optical.iggChannels.find(c => c.name === n);
check('FP1000 L1 TX=8.4 RX=-2.7', igg('FP1000 L1')?.txPower === 8.4 && igg('FP1000 L1')?.rxPower === -2.7, JSON.stringify(igg('FP1000 L1')));
check('FP1000 L2 TX=10.6 RX=-3.4', igg('FP1000 L2')?.txPower === 10.6 && igg('FP1000 L2')?.rxPower === -3.4, JSON.stringify(igg('FP1000 L2')));
check('FP2000 L1 TX=15.3 RX=4.1', igg('FP2000 L1')?.txPower === 15.3 && igg('FP2000 L1')?.rxPower === 4.1, JSON.stringify(igg('FP2000 L1')));
check('FP2000 L2 TX=13.8 RX=-5.2', igg('FP2000 L2')?.txPower === 13.8 && igg('FP2000 L2')?.rxPower === -5.2, JSON.stringify(igg('FP2000 L2')));
check('FP3000 L1 TX=7.6 RX=-3.9', igg('FP3000 L1')?.txPower === 7.6 && igg('FP3000 L1')?.rxPower === -3.9, JSON.stringify(igg('FP3000 L1')));
check('FP3000 L2 TX=11.4 RX=-2.8 (typo "*Line" tanpa nomor)', igg('FP3000 L2')?.txPower === 11.4 && igg('FP3000 L2')?.rxPower === -2.8, JSON.stringify(igg('FP3000 L2')));

// -------------------------------------------------------------
// [3] DWDM 6500 PNK-MDO Working/Standby (arah dua baris terpisah)
// -------------------------------------------------------------
console.log('\n=== [3] DWDM 6500 ===');
const dwdm = (dir: string, grp: string) => s.optical.dwdmChannels.find(c => c.direction === dir && c.lineGroup === grp);
check('Line1 MDO->PNK RX=-0.23 TX=15.8', dwdm('MDO -> PNK', 'Line 1 (Working)')?.rxPower === -0.23 && dwdm('MDO -> PNK', 'Line 1 (Working)')?.txPower === 15.8);
check('Line1 PNK->MDO RX=-3.41 TX=16.2', dwdm('PNK -> MDO', 'Line 1 (Working)')?.rxPower === -3.41 && dwdm('PNK -> MDO', 'Line 1 (Working)')?.txPower === 16.2);
check('Line2 MDO->PNK RX=-5.74 TX=15.9', dwdm('MDO -> PNK', 'Line 2 (Standby)')?.rxPower === -5.74 && dwdm('MDO -> PNK', 'Line 2 (Standby)')?.txPower === 15.9);
check('Line2 PNK->MDO RX=-6.88 TX=16.5', dwdm('PNK -> MDO', 'Line 2 (Standby)')?.rxPower === -6.88 && dwdm('PNK -> MDO', 'Line 2 (Standby)')?.txPower === 16.5);

// -------------------------------------------------------------
// [4] PFE SEA-US total + Conv 1-5 (Voltage & Current — Req #8)
// -------------------------------------------------------------
console.log('\n=== [4] PFE SEA-US + Conv 1-5 ===');
check('Total mA = -1248.6', s.pfe.seaUsTotal.currentMa === -1248.6, `got ${s.pfe.seaUsTotal.currentMa}`);
check('Total V = -52 (dari "*V : -0052")', s.pfe.seaUsTotal.voltageV === -52, `got ${s.pfe.seaUsTotal.voltageV}`);
const convVals = [[1249, 21], [1248, 24], [1249, 20], [1248, 22], [1248, 25]];
for (let i = 0; i < 5; i++) {
  const c = s.pfe.seaUsConverters[i];
  check(
    `Conv ${i + 1}: mA=${convVals[i][0]} V=${convVals[i][1]}`,
    c.currentMa === convVals[i][0] && c.voltageV === convVals[i][1],
    `got mA=${c.currentMa} V=${c.voltageV}`
  );
}
check('Status PFE total & converter NORMAL (sign-agnostic, sesuai 🆗 operator)', s.pfe.seaUsTotal.status === 'NORMAL' && s.pfe.seaUsConverters.every(c => c.status === 'NORMAL'));

// -------------------------------------------------------------
// [5] PFE BIFROST PU1/PU2
// -------------------------------------------------------------
console.log('\n=== [5] PFE BIFROST PU1/PU2 ===');
const bf = s.pfe.bifrost;
check('OutputVoltage -1187 / -1194', bf.outputVoltage.pu1 === -1187 && bf.outputVoltage.pu2 === -1194, JSON.stringify(bf.outputVoltage));
check('OutputCurrent -1032 / -1029', bf.outputCurrent.pu1 === -1032 && bf.outputCurrent.pu2 === -1029, JSON.stringify(bf.outputCurrent));
check('PU Current -561 / -478', bf.puCurrent.pu1 === -561 && bf.puCurrent.pu2 === -478, JSON.stringify(bf.puCurrent));
check('Battery 55.4 / 56.2', bf.batteryVoltage.pu1 === 55.4 && bf.batteryVoltage.pu2 === 56.2, JSON.stringify(bf.batteryVoltage));

// -------------------------------------------------------------
// [6] Temperature semua room + hierarchy SITE→ROOM (Req #2/#3/#6)
// -------------------------------------------------------------
console.log('\n=== [6] Site Condition (10 room, hierarchy benar) ===');
const slot = (id: string) => s.siteCondition.find(r => r.id === id);
const tempExpect: Array<[string, string, number]> = [
  ['kdt-1', 'R. SEA-US', 20],
  ['kdt-2', 'R. Rectifier 1', 21],
  ['kdt-3', 'R. Rectifier 2', 24],
  ['kdt-4', 'R. NMS', 18],
  ['mdo-1', 'R. Data Center', 23],
  ['mdo-2', 'R. Rectifier', 21.6],
  ['mnh-1', 'R. Co-Location', 21],
  ['mnh-2', 'R. Rectifier A', 24],
  ['mnh-3', 'R. Rectifier B', 19],
  ['mnh-4', 'R. NMS', 22]
];
for (const [id, room, val] of tempExpect) {
  const r = slot(id);
  check(`${room} = ${val}°C di slot ${id}`, r?.roomName === room && r?.temperatureC === val, `got ${r?.roomName} ${r?.temperatureC}`);
}
check('TIDAK ada baris dinamis palsu (heading/list number bukan data)', !s.siteCondition.some(r => r.id.startsWith('dyn')), JSON.stringify(s.siteCondition.filter(r => r.id.startsWith('dyn')).map(r => `${r.locationGroup}|${r.roomName}|${r.temperatureC}`)));
check('Tidak ada room yang tertukar antar-site (Rectifier A/B hanya di Minahasa)', !s.siteCondition.some(r => r.locationGroup === 'CLS KAUDITAN' && /Rectifier [AB]/i.test(r.roomName)));

// -------------------------------------------------------------
// [7] BBM Daily vs Main — BUKAN conflict (Req #4)
// -------------------------------------------------------------
console.log('\n=== [7] BBM Genset ===');
const bbm = (id: string) => s.bbmGenset.find(b => b.id === id);
check('Kauditan daily=265 main=2750', bbm('bbm-1')?.dailyTankLiters === 265 && bbm('bbm-1')?.mainTankLiters === 2750, JSON.stringify(bbm('bbm-1')));
check('Minahasa Main daily=410 main=7500 (ribuan "7.500")', bbm('bbm-2')?.dailyTankLiters === 410 && bbm('bbm-2')?.mainTankLiters === 7500, JSON.stringify(bbm('bbm-2')));
check('Minahasa Backup daily=355', bbm('bbm-3')?.dailyTankLiters === 355, `got ${bbm('bbm-3')?.dailyTankLiters}`);
check('Daily tank vs Main tank TIDAK menghasilkan conflict', !(s.conflicts ?? []).some(c => c.metric.includes('FUEL')), JSON.stringify(s.conflicts));

// -------------------------------------------------------------
// [8] ZERO conflict & ZERO false NEED VALUE (Req #1/#2 acceptance)
// -------------------------------------------------------------
console.log('\n=== [8] Conflict & Ambiguity ===');
check('ZERO conflict (heading/room/fuel false-conflict hilang)', (s.conflicts?.length ?? 0) === 0, JSON.stringify(s.conflicts));
check('ZERO REQUIRES CONTEXT / NEED VALUE palsu', (s.requiresContext?.length ?? 0) === 0, JSON.stringify(s.requiresContext));

// -------------------------------------------------------------
// [9] BMH & OSP
// -------------------------------------------------------------
console.log('\n=== [9] BMH / OSP ===');
check('BMH 9 item terisi', s.bmhSecurity.filter(b => b.status !== 'NO_DATA').length === 9, `got ${s.bmhSecurity.length}`);
check('BMH SEA-US & BIFROST = BIR (normal)', s.bmhSecurity.filter(b => /BMH/.test(b.itemName)).every(b => b.status === 'NORMAL'), JSON.stringify(s.bmhSecurity.map(b => `${b.itemName}:${b.status}`)));
check('Third-party global = NO_ACTIVITY (dari item-level)', s.thirdPartyActivity?.status === 'NO_ACTIVITY', `got ${s.thirdPartyActivity?.status}`);

// -------------------------------------------------------------
// [10] On Duty (Req #9)
// -------------------------------------------------------------
console.log('\n=== [10] On Duty ===');
check('NIT Manado On Duty = 8 nama', s.onDuty.nitManado.length === 8, JSON.stringify(s.onDuty.nitManado));
check('Nama pertama = Andi Pratama', s.onDuty.nitManado[0] === 'Andi Pratama', `got ${s.onDuty.nitManado[0]}`);
check('Patroli On Duty = 4 nama', s.onDuty.patroli.length === 4, JSON.stringify(s.onDuty.patroli));
check('Nama pertama patroli = Indra Maulana', s.onDuty.patroli[0] === 'Indra Maulana', `got ${s.onDuty.patroli[0]}`);

// -------------------------------------------------------------
// [11] Kesimpulan & Next Fokus semantic (Req #10)
// -------------------------------------------------------------
console.log('\n=== [11] Kesimpulan & Next Fokus ===');
check('Kesimpulan dari input ("mancarli")', s.conclusion.some(c => /mancarli/i.test(c)), JSON.stringify(s.conclusion));
check('Next Fokus BUKAN template ("Menunggu input"/"Lengkapi")', !s.nextFocus.some(f => /^(Lengkapi|Menunggu input)/i.test(f)), JSON.stringify(s.nextFocus));
check('Next Fokus berisi monitoring PFE (dari Notes)', s.nextFocus.some(f => /monitoring/i.test(f) && /PFE|current/i.test(f)), JSON.stringify(s.nextFocus));
check('Next Fokus berisi koordinasi NOC/NEC', s.nextFocus.some(f => /koordinasi|NOC|NEC/i.test(f)), JSON.stringify(s.nextFocus));
check('Next Fokus BUKAN salinan data mentah (tanpa "TX :")', !s.nextFocus.some(f => /TX\s*[:=]/i.test(f)), JSON.stringify(s.nextFocus));

// -------------------------------------------------------------
// [12] Exception / Temuan & fault (Req #11/#17)
// -------------------------------------------------------------
console.log('\n=== [12] Exception / Temuan ===');
const ef = s.executiveFocus;
check('Subsea fault terdeteksi ±4.2 km dari input', s.subseaFault?.isDetected === true && s.subseaFault?.distanceKm === 4.2, `got ${s.subseaFault?.isDetected}, ${s.subseaFault?.distanceKm}`);
check('Exception berisi temuan subsea fault', !!ef && ef.exceptions.some(e => /fault|Shunt|Fiber/i.test(e)), JSON.stringify(ef?.exceptions));
check('Exception TIDAK berisi temuan palsu suhu/optik (semua 🆗 oleh operator)', !!ef && !ef.exceptions.some(e => /Suhu|Kanal optik/i.test(e)), JSON.stringify(ef?.exceptions));
check('overallStatus = ALERT (fault nyata)', ef?.overallStatus === 'ALERT', `got ${ef?.overallStatus}`);

// -------------------------------------------------------------
// [13] Metadata & status optik (threshold -40..+24 — Req #13)
// -------------------------------------------------------------
console.log('\n=== [13] Metadata & Threshold ===');
check('Tanggal = 2026-10-01 (dari "Kamis,1 Oktober 2026")', s.documentContext?.reportDateIso === '2026-10-01', `got ${s.documentContext?.reportDateIso}`);
check('Cuaca = CERAH', /CERAH/i.test(s.metadata.weather), `got ${s.metadata.weather}`);
const allOptical = [...s.optical.seaUsChannels, ...s.optical.iggChannels, ...s.optical.dwdmChannels].filter(c => c.txPower !== null || c.rxPower !== null);
check(`Semua ${allOptical.length} kanal optik terisi & NORMAL (band -40..+24)`, allOptical.length === 14 && allOptical.every(c => c.status === 'NORMAL'), JSON.stringify(allOptical.map(c => `${(c as { name?: string }).name ?? (c as { direction?: string }).direction ?? '?'}:${c.status}`)));

// -------------------------------------------------------------
// [14] Observasi semantic machine-readable (Req #7)
// -------------------------------------------------------------
console.log('\n=== [14] Semantic Observations ===');
check('Semantic observations terisi (machine-readable)', (s.semanticObservations?.length ?? 0) > 0, `got ${s.semanticObservations?.length}`);
check('Setiap observasi punya destination dashboard', (s.semanticObservations ?? []).every(o => !!o.destination), 'ada observasi tanpa destination');

console.log(`\n===========================================`);
console.log(`GOLDEN ALPRO HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

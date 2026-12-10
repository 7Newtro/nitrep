/**
 * Validation Test Suite (Requirement #21)
 * Menjalankan test kasus TEST 1-6 langsung terhadap parser.
 * Jalankan: npm run test:validation
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import {
  extractFactsFromText,
  extractThirdPartyStatus
} from '../src/parser/semantic/naturalLanguageExtractor';
import { createEmptyReportState, CanonicalReportState } from '../src/schema/types';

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

// TEST 1 — THIRD PARTY (negation)
console.log('\n=== TEST 1 — THIRD PARTY (negation-aware) ===');
{
  const neg1 = extractThirdPartyStatus('Tidak ada pekerjaan pihak ke-3 di sekitar area CLS.');
  check('"Tidak ada pekerjaan pihak ke-3" -> NO', neg1?.thirdPartyPresent === false);

  const neg2 = extractThirdPartyStatus('Tidak ditemukan pekerjaan pihak ketiga.');
  check('"Tidak ditemukan pekerjaan pihak ketiga" -> NO', neg2?.thirdPartyPresent === false);

  const neg3 = extractThirdPartyStatus('Belum terdapat pekerjaan pihak ketiga.');
  check('"Belum terdapat pekerjaan pihak ketiga" -> NO', neg3?.thirdPartyPresent === false);

  const neg4 = extractThirdPartyStatus('Tidak ada aktivitas pihak ketiga.');
  check('"Tidak ada aktivitas pihak ketiga" -> NO', neg4?.thirdPartyPresent === false);

  const pos1 = extractThirdPartyStatus('Terdapat pekerjaan pihak ke-3 di sekitar area CLS.');
  check('"Terdapat pekerjaan pihak ke-3" -> YES', pos1?.thirdPartyPresent === true);

  const pos2 = extractThirdPartyStatus('Ditemukan aktivitas pihak ketiga.');
  check('"Ditemukan aktivitas pihak ketiga" -> YES', pos2?.thirdPartyPresent === true);

  const pos3 = extractThirdPartyStatus('Ada pekerjaan pihak ketiga di sekitar area CLS.');
  check('"Ada pekerjaan pihak ketiga..." -> YES', pos3?.thirdPartyPresent === true);

  const pos4 = extractThirdPartyStatus('Tim patroli menemukan aktivitas kontraktor eksternal.');
  check('"Tim patroli menemukan aktivitas kontraktor eksternal" -> YES', pos4?.thirdPartyPresent === true);

  // End-to-end melalui parser
  const stNeg = parseRawOperationalReport('Tidak ada pekerjaan pihak ketiga.');
  check(
    'Parser: "Tidak ada pekerjaan pihak ketiga." -> NO THIRD-PARTY ACTIVITY',
    stNeg.thirdPartyActivity?.status === 'NO_ACTIVITY',
    `got: ${JSON.stringify(stNeg.thirdPartyActivity)}`
  );

  const stPos = parseRawOperationalReport('Ada pekerjaan pihak ketiga.');
  check(
    'Parser: "Ada pekerjaan pihak ketiga." -> THIRD-PARTY ACTIVITY DETECTED',
    stPos.thirdPartyActivity?.status === 'DETECTED',
    `got: ${JSON.stringify(stPos.thirdPartyActivity)}`
  );
}

// TEST 2 — SITE TEMPERATURE (no leakage)
console.log('\n=== TEST 2 — SITE TEMPERATURE (no leakage) ===');
{
  const st = parseRawOperationalReport('Suhu ruangan pada MMR CLS Manado Minahasa 30°C.');
  const mnh = st.siteCondition.filter(r => r.locationGroup === 'CLS MANADO - MINAHASA');
  const mmrRow = st.siteCondition.find(r => /mmr/i.test(r.roomName));
  check('R. MMR ada di state (slot baru dari input)', !!mmrRow);
  check('MMR = 30°C', mmrRow?.temperatureC === 30, `got: ${mmrRow?.temperatureC}`);

  const others = st.siteCondition.filter(r => r.temperatureC !== null && !/mmr/i.test(r.roomName));
  check('Site lain tetap NO DATA (tidak bocor)', others.length === 0, `leaked: ${JSON.stringify(others.map(r => ({ room: r.roomName, t: r.temperatureC })))}`);
  void mnh;
}

// TEST 3 — RANDOM INPUT
console.log('\n=== TEST 3 — RANDOM INPUT ===');
{
  const st = parseRawOperationalReport('test');
  check('"test" -> tidak parsed (empty state)', st.isParsed === false);
  const st2 = parseRawOperationalReport('abc');
  check('"abc" -> tidak parsed (empty state)', st2.isParsed === false);
  const st3 = parseRawOperationalReport('1');
  check('"1" -> tidak parsed (empty state)', st3.isParsed === false);
  check(
    'Empty state tidak mengandung angka karangan',
    st.siteCondition.every(r => r.temperatureC === null) &&
      st.optical.iggChannels.every(c => c.txPower === null)
  );
}

// TEST 4 — MULTI DATA (patch update, tidak merusak parameter lain)
console.log('\n=== TEST 4 — MULTI DATA ===');
{
  const base = parseRawOperationalReport('MMR CLS Manado Minahasa 30°C.');
  const st = parseRawOperationalReport('Tidak ada pekerjaan pihak ketiga.', base);
  const mmrRow = st.siteCondition.find(r => /mmr/i.test(r.roomName));
  check('Suhu MMR tetap 30°C setelah merge', mmrRow?.temperatureC === 30, `got: ${mmrRow?.temperatureC}`);
  check('Third-party = NO', st.thirdPartyActivity?.status === 'NO_ACTIVITY', `got: ${st.thirdPartyActivity?.status}`);
  check(
    'Optical tidak berubah (tetap NO_DATA)',
    st.optical.seaUsChannels.every(c => c.txPower === null && c.rxPower === null)
  );
}

// TEST 5 — CONTEXT (site di input sebelumnya)
console.log('\n=== TEST 5 — CONTEXT SESSION ===');
{
  // V2: inheritance berbasis Document Context — site dari body laporan
  // diwariskan ke fakta tanpa site dalam LAPORAN YANG SAMA.
  const first = extractFactsFromText('Site CLS Manado Minahasa.\nMMR 30°C.');
  check('Context dokumen menangkap site MANADO_MINAHASA', first.context.docSite === 'MANADO_MINAHASA', `got: ${first.context.docSite}`);

  const tempFact = first.facts.find(f => f.kind === 'TEMPERATURE');
  check(
    '"MMR 30°C" terikat ke site dari context dokumen',
    tempFact?.site === 'MANADO_MINAHASA' && tempFact?.fromContext === true,
    `got: site=${tempFact?.site}, fromContext=${tempFact?.fromContext}`
  );
}

// TEST 6 — UNKNOWN (nilai tidak dikarang)
console.log('\n=== TEST 6 — UNKNOWN / NEED VALUE ===');
{
  const st = parseRawOperationalReport('MMR panas.');
  const mmrRow = st.siteCondition.find(r => /mmr/i.test(r.roomName));
  const noFakeNumbers =
    st.siteCondition.every(r => r.temperatureC === null || /mmr/i.test(r.roomName)) &&
    (mmrRow === undefined || mmrRow.temperatureC === null);
  check('"MMR panas." tidak menghasilkan angka suhu karangan', noFakeNumbers, `mmr temp: ${mmrRow?.temperatureC}`);
  check(
    'Terlaporkan sebagai REQUIRES CONTEXT / NEED VALUE',
    (st.requiresContext?.length ?? 0) > 0,
    `requiresContext: ${JSON.stringify(st.requiresContext)}`
  );
}

// BONUS — natural free-form (Requirement #6)
console.log('\n=== BONUS — FREE-FORM INPUT ===');
{
  const cases: Array<[string, number]> = [
    ['Hari ini MMR agak panas sekitar 30 derajat.', 30],
    ['Di Manado Minahasa MMR suhunya 30.', 30],
    ['Tadi saya cek, MMR MaMi temperature 30°C.', 30],
    ['CLS MaMi MMR 30C.', 30],
    ['Suhu MMR sekarang 30.', 30]
  ];
  for (const [input, expected] of cases) {
    const facts = extractFactsFromText(input).facts.filter(f => f.kind === 'TEMPERATURE');
    check(
      `"${input}" -> temp ${expected}`,
      facts.some(f => f.value === expected),
      `got: ${JSON.stringify(facts.map(f => f.value))}`
    );
  }
}

// BONUS — provinsi optical: tidak ada lagi default fixture
console.log('\n=== BONUS — OPTICAL TANPA DEFAULT ===');
{
  const st = parseRawOperationalReport(
    'OPTICAL POWER:\nDavao Line 1 : TX +13.2 dBm | RX +2.6 dBm'
  );
  check(
    'Hanya Davao L1 terisi; Davao L2/Guam tetap NO DATA',
    st.optical.seaUsChannels[0].txPower === 13.2 &&
      st.optical.seaUsChannels[1].txPower === null &&
      st.optical.seaUsChannels[2].txPower === null,
    `got: ${JSON.stringify(st.optical.seaUsChannels.map(c => c.txPower))}`
  );
  const rx = st.optical.seaUsChannels[0].rxPower ?? 0;
  check('RX +2.6 dBm (dalam band normal NOC) -> NORMAL', rx >= -35 && rx <= 3.5);
}

console.log(`\n===========================================`);
console.log(`HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

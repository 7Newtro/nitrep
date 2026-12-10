/**
 * Semantic Engine Test Suite (Requirement #29, #58-#72)
 * Menguji: typo tolerance, entity canonical, unknown room, contradiction,
 * team-specific session, angka-kata, unit disambiguation.
 * Jalankan: npm run test:semantic
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import {
  extractFactsFromText,
  normalizeNumberWords,
  extractThirdPartyStatus
} from '../src/parser/semantic/naturalLanguageExtractor';
import { resolveSite } from '../src/parser/vocabulary/siteRegistry';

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
// A. SITE CANONICAL RESOLUTION (#5, #18, #58, #59)
// -------------------------------------------------------------
console.log('\n=== A. SITE CANONICAL RESOLUTION ===');
{
  const variants: Array<[string, string]> = [
    ['Kauditan', 'CLS_KAUDITAN'],
    ['CLS Kauditan', 'CLS_KAUDITAN'],
    ['CLS KDT', 'CLS_KAUDITAN'],
    ['KDT', 'CLS_KAUDITAN'],
    ['Kauditan CLS', 'CLS_KAUDITAN'],
    ['MMR Kaudtan 31C', 'CLS_KAUDITAN'], // typo dgn context evidence (#59)
    ['kauditan.', 'CLS_KAUDITAN']
  ];
  for (const [input, expected] of variants) {
    const evidence = /\d|mmr|suhu|temp/i.test(input) ? 1 : 0;
    const res = resolveSite(input, evidence);
    check(
      `"${input}" -> ${expected}`,
      res.siteId === expected,
      `got ${res.siteId} (${res.method}, conf ${res.confidence.toFixed(2)})`
    );
  }

  // Fuzzy TANPA evidence tidak boleh memaksa (#65)
  const noEvidence = resolveSite('abc def', 0);
  check('Fuzzy tanpa context evidence -> NONE (tidak mengarang)', noEvidence.siteId === null);
}

// -------------------------------------------------------------
// B. TYPO RECOVERY END-TO-END (#59, #60)
// -------------------------------------------------------------
console.log('\n=== B. TYPO RECOVERY ===');
{
  const facts = extractFactsFromText('MMR Kaudtan 31C').facts.filter(f => f.kind === 'TEMPERATURE');
  check(
    '"MMR Kaudtan 31C" -> site KAUDITAN (typo dipulihkan)',
    facts.some(f => f.site === 'KAUDITAN' && f.value === 31),
    `got: ${JSON.stringify(facts.map(f => ({ site: f.site, v: f.value })))}`
  );
}

// -------------------------------------------------------------
// C. ANGKA-KATA (#21)
// -------------------------------------------------------------
console.log('\n=== C. NUMBER WORD NORMALIZATION ===');
{
  const n1 = normalizeNumberWords('suhunya tiga puluh satu');
  check('"tiga puluh satu" -> 31', n1.value === 31, `got ${n1.value}`);
  const n2 = normalizeNumberWords('dua puluh lima derajat');
  check('"dua puluh lima" -> 25', n2.value === 25, `got ${n2.value}`);

  const facts = extractFactsFromText('MMR Kauditan suhunya tiga puluh satu').facts.filter(f => f.kind === 'TEMPERATURE');
  check(
    '"MMR Kauditan suhunya tiga puluh satu" -> temp 31',
    facts.some(f => f.value === 31 && f.site === 'KAUDITAN'),
    `got: ${JSON.stringify(facts.map(f => f.value))}`
  );
}

// -------------------------------------------------------------
// D. UNIT DISAMBIGUATION (#71): "MMR 31%" BUKAN temperature
// -------------------------------------------------------------
console.log('\n=== D. UNIT DISAMBIGUATION ===');
{
  const facts = extractFactsFromText('MMR Kauditan 31%').facts.filter(f => f.kind === 'TEMPERATURE');
  check('"MMR 31%" TIDAK dianggap temperature', facts.length === 0, `got: ${JSON.stringify(facts)}`);
}

// -------------------------------------------------------------
// E. CONTRADICTION DETECTION (#27)
// -------------------------------------------------------------
console.log('\n=== E. CONTRADICTION DETECTION ===');
{
  const res = extractFactsFromText('MMR CLS Kauditan 31°C. MMR CLS Kauditan 24°C.');
  check(
    'Nilai kontradiktif pada entity sama -> CONFLICT terdeteksi',
    res.conflicts.length === 1 && res.conflicts[0].valueA === 31 && res.conflicts[0].valueB === 24,
    `got: ${JSON.stringify(res.conflicts)}`
  );

  const st = parseRawOperationalReport('MMR CLS Manado Minahasa 31°C. MMR CLS Manado Minahasa 24°C.');
  check(
    'Parser membawa conflicts ke state dashboard',
    (st.conflicts?.length ?? 0) === 1,
    `got: ${JSON.stringify(st.conflicts)}`
  );
}

// -------------------------------------------------------------
// F. TEAM-SPECIFIC SESSION (#14, #15): security only
// -------------------------------------------------------------
console.log('\n=== F. TEAM-SPECIFIC / SESSION ISOLATION ===');
{
  // Generate penuh dulu, lalu session baru security-only TANPA merge
  const full = parseRawOperationalReport('MMR CLS Kauditan 31°C. Davao Line 1 TX +13.2 dBm RX +2.6 dBm');
  const secOnly = parseRawOperationalReport('Tidak ada pekerjaan pihak ketiga.', undefined);
  check(
    'Session baru (tanpa merge): suhu lama TIDAK terbawa',
    secOnly.siteCondition.every(r => r.temperatureC === null)
  );
  check(
    'Session baru: optical lama TIDAK terbawa',
    secOnly.optical.seaUsChannels.every(c => c.txPower === null)
  );
  check('Security-only tetap menghasilkan third-party status', secOnly.thirdPartyActivity?.status === 'NO_ACTIVITY');
  void full;
}

// -------------------------------------------------------------
// G. UNKNOWN ROOM (#22, #23, #66): tidak dibuang, masuk dynamic slot
// -------------------------------------------------------------
console.log('\n=== G. UNKNOWN ROOM / DYNAMIC ENTITY ===');
{
  const st = parseRawOperationalReport('Temperatur Battery Room C 24°C di CLS Kauditan.');
  const has24 = st.siteCondition.some(r => r.temperatureC === 24);
  check('Unknown room "Battery Room C" TIDAK dibuang (nilai 24 masuk)', has24, 
    `rooms: ${JSON.stringify(st.siteCondition.filter(r => r.temperatureC !== null).map(r => ({ n: r.roomName, t: r.temperatureC })))}`);
}

// -------------------------------------------------------------
// H. RANDOM ORDER (#12): urutan diacak -> semantic sama
// -------------------------------------------------------------
console.log('\n=== H. RANDOM ORDER INDEPENDENCE ===');
{
  const a = extractFactsFromText('Security aman. MMR Kauditan 31C. Genset standby.');
  const b = extractFactsFromText('Genset standby. Security aman. MMR Kauditan 31C.');
  const tempA = a.facts.find(f => f.kind === 'TEMPERATURE')?.value;
  const tempB = b.facts.find(f => f.kind === 'TEMPERATURE')?.value;
  const genA = a.facts.find(f => f.kind === 'GENSET_STATUS')?.unit;
  const genB = b.facts.find(f => f.kind === 'GENSET_STATUS')?.unit;
  check('Urutan diacak -> temperature sama', tempA === tempB && tempA === 31, `A:${tempA} B:${tempB}`);
  check('Urutan diacak -> genset status sama', genA === genB && genA === 'STANDBY', `A:${genA} B:${genB}`);
}

// -------------------------------------------------------------
// I. FREE-FORM VARIATIONS (#63): semua bermakna sama
// -------------------------------------------------------------
console.log('\n=== I. SEMANTIC EQUIVALENCE ===');
{
  const cases = [
    'MMR 31°C Kauditan',
    'suhu MMR Kauditan 31C',
    'MMR Kauditan suhunya 31 derajat',
    '31°C di MMR Kauditan',
    'temperature MMR Kauditan 31',
    'MMR Kauditan temp: 31 C'
  ];
  for (const c of cases) {
    const facts = extractFactsFromText(c).facts.filter(f => f.kind === 'TEMPERATURE');
    check(
      `"${c}" -> temp 31 @ KAUDITAN`,
      facts.some(f => f.value === 31 && f.site === 'KAUDITAN'),
      `got: ${JSON.stringify(facts.map(f => ({ v: f.value, s: f.site })))}`
    );
  }
}

// -------------------------------------------------------------
// J. NEGATION tetap utuh (regresi)
// -------------------------------------------------------------
console.log('\n=== J. NEGATION REGRESSION ===');
{
  check('"Tidak ada pekerjaan pihak ke-3" -> NO', extractThirdPartyStatus('Tidak ada pekerjaan pihak ke-3.')?.thirdPartyPresent === false);
  check('"Terdapat aktivitas pihak ketiga" -> YES', extractThirdPartyStatus('Terdapat aktivitas pihak ketiga.')?.thirdPartyPresent === true);
}

console.log(`\n===========================================`);
console.log(`SEMANTIC HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

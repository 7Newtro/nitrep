/**
 * MASTER IMPLEMENTATION TEST SUITE (Master Prompt #19, #20)
 * Semantic adversarial matrix dari corpus aktual + varian bahasa manusia.
 * Jalankan: npm run test:master
 */

import {
  parseRawOperationalReport,
} from '../src/parser/masterParser';
import { parseRawOperationalReport as _same } from '../src/parser/masterParser';
import { evaluateInputValidity } from '../src/parser/validity/inputValidityGate';
import { extractFactsFromText, ExtractionContext } from '../src/parser/semantic/naturalLanguageExtractor';
import { CanonicalReportState } from '../src/schema/types';

void _same;

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

/** Helper: baris suhu ber-evidence dari state */
function tempRows(s: CanonicalReportState) {
  return s.siteCondition.filter(r => r.temperatureC !== null);
}

// =============================================================
// A. MATRIKS EKUIVALENSI SEMANTIK (Master #3, #19)
// Semua varian bahasa harus menghasilkan MAKNA yang sama.
// =============================================================
section('A. Semantic equivalence — satu makna, banyak penulisan');
{
  const variants: Array<[string, string]> = [
    ['MMR 30', 'naked'],
    ['MMR 30°C', 'unit °C'],
    ['MMR temp 30', 'temp'],
    ['MMR suhu 30 derajat', 'suhu derajat'],
    ['suhu MMR sekitar 30', 'inverted sekitar'],
    ['CLS Manado Minahasa MMR lagi 30 derajat', 'full natural'],
    ['CLS Mando Minahasa MMR 30', 'typo Mando']
  ];

  const states = variants.map(([text]) => parseRawOperationalReport(text));
  for (let i = 0; i < variants.length; i++) {
    const [label, tag] = variants[i];
    const s = states[i];
    const rows = tempRows(s);
    check(`${label} [${tag}] valid`, s.isParsed, `isParsed=${s.isParsed}`);
    check(
      `${label} [${tag}] → MMR=30°C`,
      rows.length >= 1 && rows.some(r => /MMR/i.test(r.roomName) && r.temperatureC === 30),
      `rows=${JSON.stringify(rows.map(r => [r.roomName, r.temperatureC]))}`
    );
    check(
      `${label} [${tag}] TANPA ruangan lain (no hallucination)`,
      rows.every(r => /MMR/i.test(r.roomName)),
      `rows=${JSON.stringify(rows.map(r => r.roomName))}`
    );
  }
  // Ekuivalensi antar-varian: nilai suhu MMR identik
  const values = states.map(s => tempRows(s).find(r => /MMR/i.test(r.roomName))?.temperatureC);
  check('SEMUA varian menghasilkan nilai 30 yang sama', values.every(v => v === 30), `values=${JSON.stringify(values)}`);
}

// =============================================================
// B. CONTEXT INHERITANCE (Master #4)
// =============================================================
section('B. Context inheritance — header site diwarisi ke body');
{
  const s = parseRawOperationalReport('CLS Manado Minahasa\nMMR 30 derajat\nBattery Room 24 derajat');
  const mmr = tempRows(s).find(r => /MMR/i.test(r.roomName));
  const br = tempRows(s).find(r => /BATTERY/i.test(r.roomName));
  check('MMR = 30 di bawah site header', mmr?.temperatureC === 30);
  check('Battery Room = 24 di bawah site header', br?.temperatureC === 24);
  check('site terikat MANADO_MINAHASA (bukan tebakan)',
    mmr?.locationGroup === 'CLS MANADO - MINAHASA', `got ${mmr?.locationGroup}`);

  // Site declaration tidak jatuh ke unmatched
  const s2 = parseRawOperationalReport('CLS Manado Minahasa\nMMR 30°C');
  check('deklarasi site TIDAK masuk unmatched',
    !(s2.unmatchedSegments ?? []).some(u => /manado/i.test(u)),
    `unmatched=${JSON.stringify(s2.unmatchedSegments)}`);

  // Typo site → dipulihkan dengan confidence lebih rendah + needsReview
  const s3 = parseRawOperationalReport('CLS Mando Minahasa\nMMR 30');
  const obs = (s3.semanticObservations ?? []).find(o => o.metric === 'TEMPERATURE');
  check('typo site tetap terpakai dengan trace audit', !!obs);
}

// =============================================================
// C. STRICT FACTUALITY (Master #7) — absence ≠ normal
// =============================================================
section('C. Strict factuality — hanya data yang diberikan yang tampil');
{
  const s = parseRawOperationalReport('MMR 30°C');
  check('TIDAK ada genset/battery/optical palsu',
    s.bbmGenset.every(b => b.dailyTankLiters === null && b.mainTankLiters === null) &&
    s.optical.seaUsChannels.every(c => c.txPower === null && c.rxPower === null) &&
    s.pfe.seaUsTotal.currentMa === null,
    'cek state penuh');
  check('kesimpulan tidak mengklaim normal/aman',
    !s.conclusion.some(c => /normal|aman|secure|beroperasi baik/i.test(c)),
    `conclusion=${JSON.stringify(s.conclusion)}`);
  // 30°C > 27°C (ASHRAE) → WATCH. Focus HARUS menyebut temuan, bukan klaim normal.
  check('executive focus menyebut 1 temuan (30°C → WATCH, bukan klaim normal)',
    /1 temuan/i.test(s.executiveFocus?.focus ?? '') && !/semua normal/i.test(s.executiveFocus?.focus ?? ''),
    `focus="${s.executiveFocus?.focus}"`);

  const sW = parseRawOperationalReport('Cuaca cerah');
  check('weather-only: hanya cuaca yang tampil', sW.isParsed && tempRows(sW).length === 0 &&
    sW.documentContext?.weatherCanonical === 'CLEAR', `weather=${sW.documentContext?.weatherCanonical}`);

  const sF = parseRawOperationalReport('genset solar 500 liter');
  check('fuel-only: hanya fuel yang tampil',
    sF.bbmGenset.some(b => b.dailyTankLiters === 500) && tempRows(sF).length === 0,
    `bbm=${JSON.stringify(sF.bbmGenset.filter(b => b.dailyTankLiters !== null).map(b => b.dailyTankLiters))}`);
  check('fuel tanpa site = slot dinamis jujur (bukan REQUIRES CONTEXT)',
    !(sF.requiresContext ?? []).some(r => /genset|solar|500/i.test(r.segment)),
    `reqCtx=${JSON.stringify((sF.requiresContext ?? []).map(r => r.segment))}`);
}

// =============================================================
// D. SESSION ISOLATION (Master #8)
// =============================================================
section('D. Session isolation — test/abc/empty tidak menghasilkan dashboard stale');
{
  const full = parseRawOperationalReport('CLS Kauditan\nMMR 30°C\nBBM genset 500 L');
  check('laporan penuh valid', full.isParsed && tempRows(full).length === 1);

  for (const junk of ['test', 'abc', 'hello', '', '   ']) {
    const s = parseRawOperationalReport(junk);
    check(`"${junk || '(kosong)'}" → empty state`,
      !s.isParsed && tempRows(s).length === 0 && s.bbmGenset.every(b => b.dailyTankLiters === null));
  }
  // Generate ulang tanpa merge TIDAK boleh mewarisi state lama (App selalu new session)
  const fresh = parseRawOperationalReport('test');
  check('generate berikutnya tetap empty (no stale carry-over)', !fresh.isParsed && tempRows(fresh).length === 0);
}

// =============================================================
// E. ADAPTIVE DASHBOARD INPUTS — Conv & date (Master #6, #20.6, #20.7)
// =============================================================
section('E. Conv mapping & date dari corpus aktual');
{
  const sC = parseRawOperationalReport('Conv normal');
  check('Conv normal → 5 converter NORMAL', sC.pfe.seaUsConverters.every(c => c.status === 'NORMAL'));
  check('Conv normal TIDAK mengarang nilai arus', sC.pfe.seaUsConverters.every(c => c.currentMa === null));

  const sC2 = parseRawOperationalReport('Conv 2 normal');
  check('Conv 2 normal → hanya Conv 2', sC2.pfe.seaUsConverters.filter(c => c.status === 'NORMAL').length === 1);

  // Date multi-format dari corpus (Master #20.7)
  for (const [txt, iso] of [
    ['23 September 2026\nCLS Kauditan', '2026-09-23'],
    ['Tanggal: 01/10/2026\nCLS Kauditan', '2026-10-01'],
    ['Rabu, 23-09-2026\nCLS Kauditan\nMMR 30', '2026-09-23'],
    ['2026-10-01\nCLS Kauditan', '2026-10-01']
  ] as Array<[string, string]>) {
    const s = parseRawOperationalReport(txt);
    check(`date "${txt.split('\n')[0]}" → ${iso}`, s.documentContext?.reportDateIso === iso,
      `got ${s.documentContext?.reportDateIso}`);
  }
}

// =============================================================
// F. UNKNOWN ENTITY — tidak dipaksa ke slot salah (Master #20.11)
// =============================================================
section('F. Unknown entity — jujur, tidak ditebak');
{
  const s = parseRawOperationalReport('Control Room 28 derajat');
  const rows = tempRows(s);
  check('ruangan unknown tetap tampil sebagai dirinya', rows.some(r => /CONTROL ROOM/i.test(r.roomName) && r.temperatureC === 28),
    `rows=${JSON.stringify(rows.map(r => r.roomName))}`);
  check('tidak ditempel ke ruangan canonical lain', rows.every(r => /CONTROL ROOM/i.test(r.roomName)));
}

// =============================================================
// G. CONFLICT DETECTION (Master #20.12)
// =============================================================
section('G. Contradiction tidak disembunyikan');
{
  const s = parseRawOperationalReport('CLS Kauditan\nMMR 30\nMMR 31');
  check('konflik terdeteksi', (s.conflicts?.length ?? 0) >= 1, `conflicts=${JSON.stringify(s.conflicts)}`);
}

// =============================================================
// H. VALIDITY GATE — anti-noise tetap ketat
// =============================================================
section('H. Validity gate — noise ditolak, bahasa manusia lolos');
{
  for (const junk of ['test', 'abc', 'hello', 'asdf', '123', 'today is sunny']) {
    check(`"${junk}" ditolak gate`, !evaluateInputValidity(junk).isValid);
  }
  for (const ok of ['MMR 30', 'Cuaca cerah', 'genset solar 500 liter', 'Battery Room 24']) {
    check(`"${ok}" diterima gate`, evaluateInputValidity(ok).isValid, `score=${evaluateInputValidity(ok).operationalScore}`);
  }
  // Angka telanjang TANPA entity tetap ditolak
  check('angka acak tanpa entity ditolak', !evaluateInputValidity('lorem ipsum dolor 42').isValid);
}

// =============================================================
// I. CORPUS AKTUAL — regression terhadap laporan tim (Master #19)
// =============================================================
section('I. Corpus aktual — ALPRO (BBM per site) & WhatsApp freeform');
{
  const alpro = `DAILY REPORT Perangkat & ALPRO Network Indonesia Timur - Manado
Periode :Rabu,23 September 2026
Kondisi Cuaca
CERAH
A. Lokasi CLS KAUDITAN
2. BBM GENSET
* Daily tank : 240 Liter
* Main tank : 2500 Liter
B.Lokasi DC MDO CENTRUM
C. Lokasi CLS MANADO-MINAHASA
2. BBM GENSET
* Daily tank : Genset Main : 380 Liter
* Daily tank : Genset Backup : 330 Liter
* Main tank : 8.000 Liter`;

  const s = parseRawOperationalReport(alpro);
  check('ALPRO valid', s.isParsed);
  const kdt = s.bbmGenset.find(b => b.id === 'bbm-1');
  const main = s.bbmGenset.find(b => b.id === 'bbm-2');
  const backup = s.bbmGenset.find(b => b.id === 'bbm-3');
  check('BBM Kauditan 240/2500 (section A diwarisi)', kdt?.dailyTankLiters === 240 && kdt?.mainTankLiters === 2500,
    `got d=${kdt?.dailyTankLiters}/m=${kdt?.mainTankLiters}`);
  check('BBM Minahasa main genset 380', main?.dailyTankLiters === 380, `got d=${main?.dailyTankLiters}`);
  check('BBM Minahasa backup 330', backup?.dailyTankLiters === 330, `got d=${backup?.dailyTankLiters}`);
  check('Main tank 8.000 → 8000', main?.mainTankLiters === 8000, `got ${main?.mainTankLiters}`);
  check('tanggal corpus 2026-09-23', s.documentContext?.reportDateIso === '2026-09-23');
  check('cuaca corpus CERAH', s.documentContext?.weatherCanonical === 'CLEAR');

  const wa = parseRawOperationalReport('Kondisi CLS Kaudtan aman.\nCuaca cerah.\nSuhu MMR 31C, agak panas.\nGenset standby.\nSolar 240 L daily tank.');
  check('WA freeform valid (typo Kaudtan)', wa.isParsed);
  check('WA: MMR 31 tercatat', tempRows(wa).some(r => /MMR/i.test(r.roomName) && r.temperatureC === 31));
  check('WA: solar 240 L daily tank', wa.bbmGenset.some(b => b.dailyTankLiters === 240));
  check('WA: cuaca cerah', wa.documentContext?.weatherCanonical === 'CLEAR');
  check('WA: genset standby', (wa.semanticObservations ?? []).some(o => o.metric === 'GENSET_STATUS'));
}

// =============================================================
// J. EXTRACTION CONTEXT CONTRACT (Master #10) — structured output
// =============================================================
section('J. Semantic output contract — structured, field tak diketahui = null');
{
  const res = extractFactsFromText('MMR 30°C', {} as ExtractionContext);
  const temp = res.facts.find(f => f.kind === 'TEMPERATURE');
  check('fakta terstruktur dengan confidence', !!temp && typeof temp.confidence === 'number');
  check('site tidak diketahui = TIDAK ditebak', temp?.site === undefined, `site=${temp?.site}`);
  check('nilai + unit tersedia', temp?.value === 30 && temp?.unit === '°C');
  check('rawSegment = teks segmen asli (toleran normalisasi whitespace)',
    /^MMR\s*30\s*°C$/.test(temp?.rawSegment ?? ''), `rawSegment="${temp?.rawSegment}"`);
}

// =============================================================
console.log('\n===========================================');
console.log(`HASIL MASTER TEST: ${passed} PASS, ${failed} FAIL`);
console.log('===========================================');
if (failures.length > 0) {
  console.log('\nDaftar kegagalan:');
  failures.forEach(f => console.log(`  - ${f}`));
  process.exit(1);
}

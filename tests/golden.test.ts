/**
 * V2 SEMANTIC GOLDEN TESTS (Req #41, #42, #43, #56)
 * Jalankan: npx tsx tests/golden.test.ts
 *
 * Prinsip:
 * - Input → expected semantic output (golden cases).
 * - Random ORDER invariance: semua variasi urutan harus setara (Req #2, #18).
 * - TYPO tolerance: kaudtan/kuditan → CLS_KAUDITAN (Req #19).
 * - 'test' / input acak → empty (Req #20, #21).
 * - Session isolation (Req #22): generate berurutan tidak saling menular.
 * - No-hallucination: nilai tak dilaporkan tetap null.
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { normalizeDateToIso, isoToDisplay, extractDocumentContext } from '../src/parser/semantic/documentContext';
import { createEmptyReportState } from '../src/schema/types';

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
// GOLDEN CASE 1 (Req #42 / #56) — input canonical
// -------------------------------------------------------------
console.log('\n=== GOLDEN 1 — CLS Kauditan + BBM + Conv + MMR (canonical order) ===');
{
  const st = parseRawOperationalReport(
    'CLS Kauditan\n01 Oktober 2026\nCuaca berawan\n\nBBM genset 500L\nConv normal\nMMR 31°C'
  );
  check('site = CLS KAUDITAN', st.documentContext?.siteId === 'CLS_KAUDITAN', `got ${st.documentContext?.siteId}`);
  check('date ISO = 2026-10-01', st.documentContext?.reportDateIso === '2026-10-01', `got ${st.documentContext?.reportDateIso}`);
  check('weather = CLOUDY', st.documentContext?.weatherCanonical === 'CLOUDY', `got ${st.documentContext?.weatherCanonical}`);
  check('metadata.weather memuat BERAWAN', /BERAWAN/i.test(st.metadata.weather), `got "${st.metadata.weather}"`);
  const kdt = st.bbmGenset.find(b => b.id === 'bbm-1');
  check('BBM genset Kauditan daily = 500 L', kdt?.dailyTankLiters === 500, `got ${kdt?.dailyTankLiters}`);
  check('section BBM tampil (visibility)', st.visibility?.showBbmGenset === true);
  const conv = st.pfe.seaUsConverters;
  check('Conv status NORMAL (semua converter)', conv.every(c => c.status === 'NORMAL'), `got ${conv.map(c => c.status).join(',')}`);
  check('section PFE tampil', st.visibility?.showPfeSeaUs === true);
  const mmr = st.siteCondition.find(r => /mmr/i.test(r.roomName) && r.locationGroup === 'CLS KAUDITAN');
  check('MMR Kauditan = 31°C', mmr?.temperatureC === 31, `got ${mmr?.temperatureC}`);
  check('TANPA REQUIRES CONTEXT (context tersedia)', (st.requiresContext?.length ?? 0) === 0, JSON.stringify(st.requiresContext));
  // V2: 31°C > band ASHRAE 18-27°C = WATCH -> MONITORING (data-correct, bukan bug);
  // yang dilarang adalah ALERT tanpa bukti. Verifikasi invariant:
  check(
    'executiveFocus status data-correct (NORMAL/MONITORING, bukan ALERT kosong)',
    st.executiveFocus?.overallStatus === 'NORMAL' || st.executiveFocus?.overallStatus === 'MONITORING',
    `got ${st.executiveFocus?.overallStatus}`
  );
  check(
    'executiveFocus konsisten dgn status ruangan (31°C WATCH -> MONITORING + exception)',
    st.executiveFocus?.overallStatus === 'MONITORING'
      ? st.executiveFocus.exceptions.some(e => /MMR/i.test(e))
      : true,
    JSON.stringify(st.executiveFocus?.exceptions)
  );
  check(
    'executiveFocus menyebut BBM 500 L',
    st.executiveFocus?.keyObservations.some(o => /500/.test(o) && /L/.test(o)) === true,
    JSON.stringify(st.executiveFocus?.keyObservations)
  );
}

// -------------------------------------------------------------
// GOLDEN 2 (Req #18/#56) — RANDOM ORDER: semantic state harus SETARA
// -------------------------------------------------------------
console.log('\n=== GOLDEN 2 — Random order invariance (Req #18) ===');
{
  const variants = [
    '31°C\nConv normal\n500 L BBM genset\nberawan\n01 Oktober 2026\nCLS Kauditan',
    'CLS Kauditan\n500 liter\nMMR 31\n01/10/2026\nConv normal\nberawan\nBBM genset',
    'berawan\ngenset bbm 500L\nkaudtan\nconv normal\nmmr suhu 31c\n01 okt 2026'
  ];
  for (let i = 0; i < variants.length; i++) {
    const st = parseRawOperationalReport(variants[i]);
    check(`[${i + 1}] site = CLS KAUDITAN`, st.documentContext?.siteId === 'CLS_KAUDITAN', `got ${st.documentContext?.siteId}`);
    check(`[${i + 1}] date = 2026-10-01`, st.documentContext?.reportDateIso === '2026-10-01', `got ${st.documentContext?.reportDateIso}`);
    check(`[${i + 1}] weather = CLOUDY`, st.documentContext?.weatherCanonical === 'CLOUDY', `got ${st.documentContext?.weatherCanonical}`);
    const kdt = st.bbmGenset.find(b => b.id === 'bbm-1');
    check(`[${i + 1}] BBM Kauditan = 500 L`, kdt?.dailyTankLiters === 500, `got ${kdt?.dailyTankLiters}`);
    const mmr = st.siteCondition.find(r => /mmr/i.test(r.roomName) && r.locationGroup === 'CLS KAUDITAN');
    check(`[${i + 1}] MMR = 31°C`, mmr?.temperatureC === 31, `got ${mmr?.temperatureC}`);
    check(`[${i + 1}] Conv = NORMAL`, st.pfe.seaUsConverters.every(c => c.status === 'NORMAL'));
    check(`[${i + 1}] tanpa REQUIRES CONTEXT`, (st.requiresContext?.length ?? 0) === 0, JSON.stringify(st.requiresContext));
  }
}

// -------------------------------------------------------------
// GOLDEN 3 (Req #19) — TYPO
// -------------------------------------------------------------
console.log('\n=== GOLDEN 3 — Typo tolerance ===');
{
  for (const site of ['Kaudtan', 'Kaudittan', 'Kauditan', 'KDT', 'CLS KDT']) {
    const st = parseRawOperationalReport(`${site}\nBBM genset 300 L`);
    const kdt = st.bbmGenset.find(b => b.id === 'bbm-1');
    check(`"${site}" -> CLS_KAUDITAN`, st.documentContext?.siteId === 'CLS_KAUDITAN', `got ${st.documentContext?.siteId}`);
    check(`"${site}" -> BBM 300 L masuk Kauditan`, kdt?.dailyTankLiters === 300, `got ${kdt?.dailyTankLiters}`);
  }
  for (const temp of ['31c', '31 C', '31 derajat', 'temprature 31']) {
    const st = parseRawOperationalReport(`MMR kaudtan ${temp}`);
    const mmr = st.siteCondition.find(r => /mmr/i.test(r.roomName));
    check(`"${temp}" -> suhu 31`, mmr?.temperatureC === 31, `got ${mmr?.temperatureC}`);
  }
}

// -------------------------------------------------------------
// GOLDEN 4 (Req #20/#21/#56) — UNKNOWN & STALE STATE
// -------------------------------------------------------------
console.log('\n=== GOLDEN 4 — Unknown input & stale state isolation ===');
{
  const full = parseRawOperationalReport(
    'CLS Kauditan\n01 Oktober 2026\nBBM genset 500L\nConv normal\nMMR 31°C'
  );
  check('full report ter-parsed', full.isParsed === true);

  const st = parseRawOperationalReport('hello');
  check('"hello" -> tidak parsed', st.isParsed === false);
  check('"hello" -> empty state (bukan dashboard lama)', st.bbmGenset.every(b => b.dailyTankLiters === null));
  const st2 = parseRawOperationalReport('abc');
  check('"abc" -> tidak parsed', st2.isParsed === false);
  const st3 = parseRawOperationalReport('xyz');
  check('"xyz" -> tidak parsed', st3.isParsed === false);

  // Session isolation: security only TIDAK membawa CME/optical dari state sebelumnya
  const merged = parseRawOperationalReport(
    'CLS Kauditan Building Security Report\nKondisi aman dan kondusif.',
    full
  );
  check('security-only: optical tetap kosong (tidak menular)', merged.optical.seaUsChannels.every(c => c.txPower === null));
  check(
    'security-only: MMR tidak membawa 31°C dari report lama saat NEW session',
    parseRawOperationalReport('CLS Kauditan Building Security Report\nKondisi aman.', undefined).siteCondition.every(r => r.temperatureC === null)
  );
}

// -------------------------------------------------------------
// GOLDEN 5 (Req #22/#49) — SESSION ID
// -------------------------------------------------------------
console.log('\n=== GOLDEN 5 — Session isolation (REPORT_SESSION_ID) ===');
{
  const a = parseRawOperationalReport('MMR CLS Manado Minahasa 30°C');
  const b = parseRawOperationalReport('MMR CLS Manado Minahasa 30°C');
  check('session id ada', !!a.sessionMetadata?.sessionId && !!b.sessionMetadata?.sessionId);
  check('session id BERBEDA antar generate', a.sessionMetadata!.sessionId !== b.sessionMetadata!.sessionId);
  const merged = parseRawOperationalReport('BBM genset 200 L', a);
  check('merge mode: sourceSessionId = session lama', merged.sessionMetadata?.sourceSessionId === a.sessionMetadata!.sessionId, JSON.stringify(merged.sessionMetadata));
}

// -------------------------------------------------------------
// GOLDEN 6 (Req #9) — DATE NORMALIZER
// -------------------------------------------------------------
console.log('\n=== GOLDEN 6 — Date normalizer multi-format -> ISO ===');
{
  const cases: Array<[string, string]> = [
    ['01/10/2026', '2026-10-01'],
    ['01-10-2026', '2026-10-01'],
    ['01 October 2026', '2026-10-01'],
    ['1 October 2026', '2026-10-01'],
    ['01 Okt 2026', '2026-10-01'],
    ['Kamis, 1 Oktober 2026', '2026-10-01'],
    ['Tanggal: 23 September 2026', '2026-09-23'],
    ['Hari/Tanggal: Kamis, 01/10/26', '2026-10-01'],
    ['2026-10-01', '2026-10-01']
  ];
  for (const [input, expected] of cases) {
    const r = normalizeDateToIso(input);
    check(`"${input}" -> ${expected}`, r?.iso === expected, `got ${r?.iso}`);
  }
  check('"MMR 31" TIDAK dianggap tanggal (no-hallucination)', normalizeDateToIso('MMR 31°C') === null);
  check('isoToDisplay -> "01 October 2026"', isoToDisplay('2026-10-01') === '01 October 2026');
}

// -------------------------------------------------------------
// GOLDEN 7 (Req #10) — WEATHER VOCABULARY
// -------------------------------------------------------------
console.log('\n=== GOLDEN 7 — Weather semantic entity ===');
{
  const cases: Array<[string, string]> = [
    ['cuaca cerah', 'CLEAR'],
    ['Cerah Berawan', 'PARTLY_CLOUDY'],
    ['berawan', 'CLOUDY'],
    ['mendung', 'OVERCAST'],
    ['hujan deras', 'HEAVY_RAIN'],
    ['gerimis', 'DRIZZLE'],
    ['angin kencang', 'WINDY'],
    ['weather cloudy', 'CLOUDY']
  ];
  for (const [input, expected] of cases) {
    const ctx = extractDocumentContext(input);
    check(`"${input}" -> ${expected}`, ctx.weather === expected, `got ${ctx.weather}`);
  }
  const st = parseRawOperationalReport('CLS Kauditan\nCuaca Cerah Berawan');
  check('metadata weather = KONDISI CUACA CERAH BERAWAN', /CERAH BERAWAN/i.test(st.metadata.weather), `got "${st.metadata.weather}"`);
}

// -------------------------------------------------------------
// GOLDEN 8 (Req #6, #26) — REQUIRES CONTEXT hanya bila context benar2 absen
// -------------------------------------------------------------
console.log('\n=== GOLDEN 8 — REQUIRES CONTEXT hanya bila benar-benar ambigu ===');
{
  const st1 = parseRawOperationalReport('SITE: CLS Kauditan\n\nBBM genset 500 L');
  check('header SITE + body tanpa site -> TIDAK requires context', (st1.requiresContext?.length ?? 0) === 0, JSON.stringify(st1.requiresContext));
  const kdt1 = st1.bbmGenset.find(b => b.id === 'bbm-1');
  check('site = CLS_KAUDITAN dari header', st1.documentContext?.siteId === 'CLS_KAUDITAN');
  check('BBM 500 L masuk slot Kauditan', kdt1?.dailyTankLiters === 500, `got ${kdt1?.dailyTankLiters}`);

  const st2 = parseRawOperationalReport('Suhu 30°C.');
  check(
    'tanpa site sama sekali -> REQUIRES CONTEXT (masih, jujur)',
    (st2.requiresContext?.length ?? 0) > 0,
    JSON.stringify(st2.requiresContext)
  );
  // V2.1 Master #1/#5: data valid TIDAK dibuang — tampil di baris dinamis jujur,
  // BUKAN ditempel ke site/ruangan canon mana pun (tebakan).
  check('suhu 30 TIDAK ditempel ke site/ruangan canon (hanya baris dinamis jujur)',
    st2.siteCondition
      .filter(r => r.locationGroup !== 'SITE TIDAK DISEBUT')
      .every(r => r.temperatureC === null) &&
    st2.siteCondition.some(r => r.locationGroup === 'SITE TIDAK DISEBUT' && r.temperatureC === 30),
    JSON.stringify(st2.siteCondition.filter(r => r.temperatureC !== null))
  );
}

// -------------------------------------------------------------
// GOLDEN 9 (Req #8) — CONV semantic
// -------------------------------------------------------------
console.log('\n=== GOLDEN 9 — Conv status ===');
{
  const st1 = parseRawOperationalReport('Conv 2 unit normal.');
  check('"Conv 2 unit normal" -> Conv 2 = NORMAL', st1.pfe.seaUsConverters[1]?.status === 'NORMAL', `got ${st1.pfe.seaUsConverters[1]?.status}`);
  check('Conv lain tidak berubah status (tetap NO_DATA)', st1.pfe.seaUsConverters[0]?.status === 'NO_DATA');

  const st2 = parseRawOperationalReport('Conv normal');
  check('"Conv normal" (tanpa nomor) -> semua NORMAL', st2.pfe.seaUsConverters.every(c => c.status === 'NORMAL'));

  const st3 = parseRawOperationalReport('Conv 3 fault.');
  check('"Conv 3 fault" -> ABNORMAL', st3.pfe.seaUsConverters[2]?.status === 'ABNORMAL');
}

// -------------------------------------------------------------
// GOLDEN 10 (Req #28/#29/#53) — EXECUTIVE FOCUS no-hallucination
// -------------------------------------------------------------
console.log('\n=== GOLDEN 10 — Executive focus tanpa false conclusion ===');
{
  const st = parseRawOperationalReport('BBM genset 500L');
  const focus = st.executiveFocus!;
  check('overallStatus NORMAL (data ada, tanpa anomali)', focus.overallStatus === 'NORMAL', `got ${focus.overallStatus}`);
  check(
    'focus TIDAK mengklaim genset healthy',
    !/healthy|sehat penuh|fully/i.test(focus.focus),
    focus.focus
  );
  check(
    'keyObservations memuat BBM 500 L',
    focus.keyObservations.some(o => /500\s*L/.test(o)),
    JSON.stringify(focus.keyObservations)
  );
  check('exceptions kosong (tidak ada bukti exception)', focus.exceptions.length === 0);

  const st2 = parseRawOperationalReport('hello');
  check('input tak valid: TIDAK ada executiveFocus karangan', st2.isParsed === false);
}

// -------------------------------------------------------------
// GOLDEN 11 (Req #50/#26) — Debug banner tidak di node export
// -------------------------------------------------------------
console.log('\n=== GOLDEN 11 — requiresContext = needsReview flag (internal) ===');
{
  const st = parseRawOperationalReport('Suhu 30°C.');
  const rc = st.requiresContext ?? [];
  check('requiresContext punya needsReview flag (audit internal)', rc.every(f => f.needsReview === true));
}

// -------------------------------------------------------------
// STALE ACROSS FULL -> SECURITY ONLY (Req #21 step 3)
// -------------------------------------------------------------
console.log('\n=== GOLDEN 12 — Full report -> security only ===');
{
  const sec = parseRawOperationalReport(
    'CLS Kauditan Building Security Report 1\nKondisi aman dan kondusif.\nCCTV 16/16 online.'
  );
  check('security report ter-parsed', sec.isParsed === true);
  check('TIDAK membawa CME/BBM dari laporan lain', sec.bbmGenset.every(b => b.dailyTankLiters === null));
  check('optical kosong', sec.optical.iggChannels.every(c => c.txPower === null));
  void createEmptyReportState;
}

console.log(`\n===========================================`);
console.log(`GOLDEN V2 HASIL: ${passed} PASS, ${failed} FAIL`);
console.log(`===========================================`);
process.exit(failed > 0 ? 1 : 0);

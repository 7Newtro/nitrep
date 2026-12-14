/**
 * DASHBOARD REGRESSION TEST — hasil analisa ulang laporan NIT Manado
 * (Desember 2026)
 *
 * Mengunci 5 bug yang ditemukan dari teks laporan nyata:
 *  1. Tanggal "Period : Wednesday Desember 09 , 2026" tidak muncul (—).
 *  2. Kolom Unit (Working | Standby) SITE CONDITION kosong (—).
 *  3. Ikon BMH/OSP: pekerjaan terencana dianggap NORMAL, tidak konsisten
 *     dengan aktivitas pihak ke-3.
 *  4. Edit manual PFE -> seluruh converter berubah merah (evaluasi tanda arus).
 *  5. Span loss DWDM belum dihitung otomatis.
 *
 * Jalankan: npm run test:regressions
 */

import { parseRawOperationalReport } from '../src/parser/masterParser';
import { recomputeThresholdStatuses } from '../src/parser/rules/thresholdReactive';
import { computeSpanLossDb } from '../src/parser/rules/opticalMath';
import {
  evaluateThresholdValue,
  resolveThreshold,
  setUserThresholdOverride,
  removeUserThresholdOverride
} from '../src/parser/rules/thresholdEngine';
import { createEmptyReportState } from '../src/schema/types';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ❌ FAIL: ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

// =============================================================
// 1. TANGGAL DARI FORMAT "Period : Wednesday Desember 09 , 2026"
// =============================================================
section('1. Tanggal laporan');

{
  const text = [
    'DAILY REPORT Perangkat & ALPRO',
    'Network Indonesia Timur - Manado',
    'Period : Wednesday Desember 09 , 2026',
    '===========================',
    'Weather',
    '🌞Clear',
    '===========================',
    'OSP SEA-US',
    'Line 1 Davao (FP0110)',
    '* TX : +13.2 dBm',
    '* RX : +2.6 dBm 🆗'
  ].join('\n');
  const s = parseRawOperationalReport(text);
  check('Tanggal hari/bulan/tahun terisi (bukan "—")', s.metadata.reportDayDate === '09 December 2026', `got ${s.metadata.reportDayDate}`);
  check('documentContext.reportDateIso = 2026-12-09', s.documentContext?.reportDateIso === '2026-12-09', String(s.documentContext?.reportDateIso));
}

// =============================================================
// 2. UNIT AC (Working | Standby) DI SITE CONDITION
// =============================================================
section('2. Unit AC site condition');

{
  const text = [
    'A. Lokasi CLS KAUDITAN',
    '* R. SEA-US',
    'PAC 2 (Working) | PAC 1 (Standby) 20°C',
    'C. Lokasi CLS MANADO-MINAHASA',
    '* R. Rectifier A',
    'SPLIT AC A (Working) | SPLIT AC B (Standby) 22°C'
  ].join('\n');
  const s = parseRawOperationalReport(text);
  const seaUs = s.siteCondition.find(r => r.roomName === 'R. SEA-US');
  const rectA = s.siteCondition.find(r => r.roomName === 'R. Rectifier A');
  check('R. SEA-US unit = PAC 2 (Working) | PAC 1 (Standby)', seaUs?.unitAc === 'PAC 2 (Working) | PAC 1 (Standby)', String(seaUs?.unitAc));
  check('R. Rectifier A unit terisi (bukan "—")', rectA?.unitAc === 'SPLIT AC A (Working) | SPLIT AC B (Standby)', String(rectA?.unitAc));
  check('R. Rectifier A punya grup site CLS MANADO - MINAHASA', rectA?.locationGroup === 'CLS MANADO - MINAHASA', String(rectA?.locationGroup));
}

// =============================================================
// 3. SEVERITY BMH / OSP SECURITY
// =============================================================
section('3. BMH & OSP security');

{
  const text = [
    'BMH SEA-US : 🆗 (BIR).',
    'SEA-US :',
    '* Line 1 : ⚒️Ada pekerjaan pihak ke-3',
    '* Line 2 : ⚒️ Perbaikan drainase',
    'IGG :',
    '* Line 1 : ⚒️ Perbaikan pedestal 250 - 500 meter',
    '* Line 2 : ⚒️ Perbaikan drainase',
    'OSP Telin :',
    '* Seg 1 : 🆗 tanpa aktivitas pihak ke-3',
    '* Seg 3 : ⚒️Ada pekerjaan pihak ke-3'
  ].join('\n');
  const s = parseRawOperationalReport(text);
  const statusOf = (name: string) => s.bmhSecurity.find(b => b.itemName === name)?.status;

  check('BMH SEA-US (🆗) = NORMAL', statusOf('BMH SEA-US') === 'NORMAL', String(statusOf('BMH SEA-US')));
  check('SEA-US Line 1 (pihak ke-3) = MONITORING', statusOf('SEA-US Line 1') === 'MONITORING', String(statusOf('SEA-US Line 1')));
  check('SEA-US Line 2 (perbaikan drainase) = MONITORING', statusOf('SEA-US Line 2') === 'MONITORING', String(statusOf('SEA-US Line 2')));
  check('IGG Line 1 (perbaikan pedestal) = MONITORING', statusOf('IGG Line 1') === 'MONITORING', String(statusOf('IGG Line 1')));
  check('IGG Line 2 (perbaikan drainase) = MONITORING', statusOf('IGG Line 2') === 'MONITORING', String(statusOf('IGG Line 2')));
  check('OSP Telin Seg 1 (tanpa aktivitas) = NORMAL', statusOf('OSP Telin Seg 1') === 'NORMAL', String(statusOf('OSP Telin Seg 1')));
  check('OSP Telin Seg 3 (pihak ke-3) = MONITORING', statusOf('OSP Telin Seg 3') === 'MONITORING', String(statusOf('OSP Telin Seg 3')));
  check('Third-party activity terdeteksi dari item', s.thirdPartyActivity?.status === 'DETECTED', String(s.thirdPartyActivity?.status));
}

// =============================================================
// 4. EDIT MANUAL PFE TIDAK MEMBUAT SEMUA CONVERTER MERAH
// =============================================================
section('4. Threshold reaktif PFE (tanda arus)');

{
  const state = createEmptyReportState();
  state.isParsed = true;
  state.pfe.seaUsTotal.currentMa = -1198.7;
  state.pfe.seaUsTotal.status = 'NORMAL';
  state.pfe.seaUsConverters.forEach((c, i) => {
    c.currentMa = 1200 - i;
    c.voltageV = 280 + i;
    c.status = 'NORMAL';
  });

  // Simulasi handleUpdateField: nilai converter diedit (positif, seperti
  // laporan: "+1200"), lalu seluruh status AUTO direkonsiliasi.
  const edited = JSON.parse(JSON.stringify(state));
  edited.pfe.seaUsConverters[0].currentMa = 1201;
  const { next, changedPaths } = recomputeThresholdStatuses(edited);

  check('Converter 1201 mA (positif) tetap NORMAL', next.pfe.seaUsConverters[0].status === 'NORMAL', String(next.pfe.seaUsConverters[0].status));
  check('Tidak ada converter yang menjadi merah setelah edit', next.pfe.seaUsConverters.every(c => c.status === 'NORMAL'), JSON.stringify(next.pfe.seaUsConverters.map(c => c.status)));
  check('Total PFE -1198.7 tetap NORMAL', next.pfe.seaUsTotal.status === 'NORMAL', String(next.pfe.seaUsTotal.status));
  check('Tidak ada path status berubah pada edit wajar', changedPaths.length === 0, changedPaths.join(', '));

  // Arus di luar band (magnitudo 900 mA) HARUS tetap terdeteksi abnormal.
  const outOfBand = JSON.parse(JSON.stringify(state));
  outOfBand.pfe.seaUsConverters[1].currentMa = 900;
  const { next: after } = recomputeThresholdStatuses(outOfBand);
  check('Converter 900 mA keluar band = ALERT (bukan NORMAL)', after.pfe.seaUsConverters[1].status === 'ALERT', String(after.pfe.seaUsConverters[1].status));
}

// =============================================================
// 5. SPAN LOSS DWDM DIHITUNG OTOMATIS
// =============================================================
section('5. Span loss DWDM');

{
  check('Line 1 MDO->PNK: 16.8 - 0.13 = 16.67 dB', computeSpanLossDb(16.8, 0.13) === 16.67, String(computeSpanLossDb(16.8, 0.13)));
  check('Line 1 PNK->MDO: 17 - 2.58 = 14.42 dB', computeSpanLossDb(17, 2.58) === 14.42, String(computeSpanLossDb(17, 2.58)));
  check('Line 2 MDO->PNK: 16.8 - (-8.03) = 24.83 dB', computeSpanLossDb(16.8, -8.03) === 24.83, String(computeSpanLossDb(16.8, -8.03)));
  check('TX null -> span loss null (tanpa angka karangan)', computeSpanLossDb(null, -8.03) === null);
  check('RX null -> span loss null', computeSpanLossDb(16.8, null) === null);

  const s = parseRawOperationalReport([
    'DWDM 6500 PNK-MDO',
    'Line 1 (Working)🆗',
    'From MDO - To PNK',
    '* RX : +0.13 dBm',
    '* TX : +16.8 dBm'
  ].join('\n'));
  const ch = s.optical.dwdmChannels[0];
  check('Parse DWDM: span loss kanal pertama = 16.67', computeSpanLossDb(ch.txPower, ch.rxPower) === 16.67, `${ch.txPower}/${ch.rxPower}`);
}

// =============================================================
// 6. AMBANG SPAN LOSS (CONFIGURABLE) + RUJUKAN
// =============================================================
section('6. Ambang span loss');

{
  const rule = resolveThreshold({ parameter: 'SPAN_LOSS' });
  check('Default warning max = 24 dB', rule.warning.max === 24, String(rule.warning.max));
  check('Default critical max = 25 dB', rule.critical.max === 25, String(rule.critical.max));
  check('Rujukan default menyebut Cisco Span Loss', /Cisco NCS 1010\/1014 Spans? Loss/i.test(rule.referenceName), rule.referenceName);

  check('16.67 dB = NORMAL', evaluateThresholdValue(16.67, { parameter: 'SPAN_LOSS' })?.status === 'NORMAL');
  check('24.83 dB = WATCH (di atas target 24, masih dalam budget 25)', evaluateThresholdValue(24.83, { parameter: 'SPAN_LOSS' })?.status === 'WATCH');
  check('25.13 dB = ALERT (di atas budget 25)', evaluateThresholdValue(25.13, { parameter: 'SPAN_LOSS' })?.status === 'ALERT');
  check('Span loss null tidak menghasilkan evaluasi', evaluateThresholdValue(null, { parameter: 'SPAN_LOSS' }) === null);

  // Override operator harus berlaku dan bisa dikembalikan ke AUTO.
  try {
    setUserThresholdOverride({
      parameter: 'SPAN_LOSS',
      warning: { min: null, max: 15 },
      critical: { min: null, max: 20 }
    });
    const custom = resolveThreshold({ parameter: 'SPAN_LOSS' });
    check('Override operator aktif (USER_OVERRIDE)', custom.source === 'USER_OVERRIDE', custom.source);
    check('Dengan override, 16.67 dB = WATCH', evaluateThresholdValue(16.67, { parameter: 'SPAN_LOSS' })?.status === 'WATCH');
    check('Dengan override, 24.83 dB = ALERT', evaluateThresholdValue(24.83, { parameter: 'SPAN_LOSS' })?.status === 'ALERT');
  } finally {
    removeUserThresholdOverride('SPAN_LOSS');
  }
  check('RESET ke AUTO mengembalikan default 24/25', (() => {
    const back = resolveThreshold({ parameter: 'SPAN_LOSS' });
    return back.source === 'GLOBAL_DEFAULT' && back.warning.max === 24 && back.critical.max === 25;
  })());
}

// =============================================================
// HASIL
// =============================================================
console.log('\n===========================================');
console.log(`DASHBOARD REGRESSIONS: ${passed} PASS, ${failed} FAIL`);
console.log('===========================================');
if (failed > 0) {
  console.log('Failures:');
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exitCode = 1;
}

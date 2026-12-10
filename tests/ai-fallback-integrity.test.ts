/**
 * AI FALLBACK INTEGRITY TEST (Batch 1 — P0)
 *
 * Membuktikan bahwa fallback chat deterministik:
 *  1. TIDAK memuat angka/lokasi hasil karangan (regresi dari audit AUD-01).
 *  2. HANYA menjawab dari reportSummary sesi laporan.
 *  3. Menjawab jujur "tidak tersedia" bila laporan tidak memuat data.
 *  4. Tidak membocorkan identitas model/provider ke klien.
 *
 * Jalankan: npm run test:ai-fallback
 */

import { readFileSync } from 'fs';
import { generateGroundedAnswer, NO_SESSION_DATA_REPLY } from '../server/deterministicAnswer';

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

/** Nilai karangan yang dulu ada di server.ts — TIDAK BOLEH muncul lagi. */
const FORBIDDEN_VALUES = ['10.800', '10,800', '10800', '19.5', '16/16', '1200', '04:15', '72 jam', '150 L'];

function hasForbiddenValue(text: string): string | null {
  const lower = text.toLowerCase();
  for (const value of FORBIDDEN_VALUES) {
    if (lower.includes(value.toLowerCase())) return value;
  }
  return null;
}

// =============================================================
// 1. TANPA LAPORAN → TIDAK ADA ANGKA / DATA KARANGAN
// =============================================================
section('1. Tanpa laporan aktif');

{
  const emptyInputs: unknown[] = [undefined, null, {}, { metadata: {} }];
  for (const input of emptyInputs) {
    const reply = generateGroundedAnswer('Bagaimana status optik dan genset?', input);
    check(
      `Ringkasan kosong (${JSON.stringify(input)}) → jawaban "belum ada laporan"`,
      reply === NO_SESSION_DATA_REPLY,
      reply.slice(0, 120)
    );
    check(`Ringkasan kosong (${JSON.stringify(input)}) → tidak ada digit sama sekali`, !/\d/.test(reply), reply);
  }
}

// =============================================================
// 2. PERTANYAAN CEPAT DRAWER → TIDAK ADA NILAI KARANGAN
// =============================================================
section('2. Pertanyaan cepat UI tidak memicu nilai karangan');

{
  const summary = {
    metadata: { reportDayDate: 'Rabu, 10 Desember 2026' },
    executiveSummary: {
      seaUsStatus: 'NORMAL',
      iggStatus: 'NO_DATA',
      sitePowerStatus: 'MONITORING',
      sitePowerNote: 'Pemantauan tegangan grid dilaporkan operator.'
    },
    optical: {
      seaUsChannels: [
        { id: 'sea-1', name: 'Davao Line 1', txPower: 13.2, rxPower: 2.6, status: 'NORMAL' },
        { id: 'sea-2', name: 'Davao Line 2', txPower: null, rxPower: null, status: 'NO_DATA' }
      ]
    },
    siteCondition: [
      { locationGroup: 'CLS KAUDITAN', roomName: 'R. NMS', temperatureC: 31, status: 'ABNORMAL' }
    ],
    bbmGenset: [{ id: 'bbm-1', locationName: 'CLS Kauditan', dailyTankLiters: 500, mainTankLiters: 8000 }],
    bmhSecurity: [{ id: 'bmh-1', itemName: 'BMH SEA-US', statusText: 'Berkunci aman', status: 'NORMAL' }],
    conclusion: ['Seluruh pekerjaan mengikuti SOP.']
  };

  const quickQuestions = [
    'Kenapa status PLN masih monitoring?',
    'Apakah suhu Kauditan sesuai guidance ASHRAE?',
    'Dari mana rujukan ambang batas RX dan TX optik?',
    'Kenapa nilai PUE tidak dapat dihitung?',
    'Berapa jam estimasi ketahanan solar genset saat ini?',
    'Bagaimana kondisi BMH dan patroli?'
  ];

  for (const question of quickQuestions) {
    const reply = generateGroundedAnswer(question, summary);
    const forbidden = hasForbiddenValue(reply);
    check(`Tidak ada nilai karangan untuk: "${question}"`, forbidden === null, forbidden ? `memuat ${forbidden}` : reply.slice(0, 160));
    check(`Jawaban tidak kosong untuk: "${question}"`, reply.trim().length > 20, reply);
  }
}

// =============================================================
// 3. GROUNDING: HANYA NILAI DARI REPORT SUMMARY
// =============================================================
section('3. Grounding nilai laporan');

{
  const summary = {
    siteCondition: [
      { locationGroup: 'CLS KAUDITAN', roomName: 'R. NMS', temperatureC: 31, status: 'ABNORMAL' },
      { locationGroup: 'CLS MANADO - MINAHASA', roomName: 'R. MMR', temperatureC: 24, humidityPct: 55, status: 'NORMAL' }
    ]
  };
  const reply = generateGroundedAnswer('Bagaimana suhu ruangan?', summary);
  check('Suhu 31 dari laporan muncul', reply.includes('31'), reply);
  check('Suhu 24 dari laporan muncul', reply.includes('24'), reply);
  check('Kelembapan 55 dari laporan muncul', reply.includes('55'), reply);
  check('Ruangan yang tidak dilaporkan tidak dikarang', !/Battery Room|Data Center/i.test(reply), reply);
}

{
  const summary = {
    bbmGenset: [{ locationName: 'CLS Kauditan', dailyTankLiters: 500, mainTankLiters: 8000 }]
  };
  const reply = generateGroundedAnswer('Berapa volume solar genset?', summary);
  check('Volume daily tank 500 L muncul', reply.includes('500'), reply);
  check('Volume main tank 8000 L muncul', reply.includes('8.000') || reply.includes('8000'), reply);

  const runtime = generateGroundedAnswer('Berapa jam ketahanan solar genset?', summary);
  check('Runtime dinyatakan tidak dapat dihitung tanpa data konsumsi', /tidak dapat dihitung/i.test(runtime), runtime);
  check('Runtime tidak mengarang 72 jam', !/72/.test(runtime), runtime);
}

{
  const summary = {
    optical: {
      seaUsChannels: [
        { name: 'Davao Line 1', txPower: 13.2, rxPower: 2.6, status: 'NORMAL' },
        { name: 'Guam Line 1', txPower: null, rxPower: null, status: 'NO_DATA' }
      ],
      dwdmChannels: [{ direction: 'MDO -> PNK', lineGroup: 'Line 1 (Working)', txPower: 1.5, rxPower: -12.4, status: 'NORMAL' }]
    }
  };
  const reply = generateGroundedAnswer('Bagaimana nilai RX dan TX optik?', summary);
  check('TX 13.2 muncul', reply.includes('13.2'), reply);
  check('RX 2.6 muncul', reply.includes('2.6'), reply);
  check('Kanal tanpa nilai tidak dicantumkan', !reply.includes('Guam Line 1'), reply);
  check('Rujukan standar disebut sebagai nama, bukan angka', /ITU-T G\.650\.3/.test(reply), reply);
  check('Tidak ada band dBm karangan', !/-35|-40|\+10|\+16/.test(reply), reply);
}

{
  const summary = {
    executiveSummary: {
      sitePowerStatus: 'MONITORING',
      sitePowerNote: 'Fluktuasi tegangan grid dilaporkan pada shift malam.'
    }
  };
  const reply = generateGroundedAnswer('Kenapa status PLN masih monitoring?', summary);
  check('Status catudaya dari laporan muncul', /MONITORING/i.test(reply), reply);
  check('Catatan operator muncul apa adanya', reply.includes('Fluktuasi tegangan grid'), reply);
}

{
  const summary = {
    bmhSecurity: [{ itemName: 'BMH SEA-US', statusText: 'Berkunci aman', status: 'NORMAL' }],
    onDuty: { nitManado: ['Petugas A'], patroli: ['Petugas B'] }
  };
  const reply = generateGroundedAnswer('Bagaimana kondisi BMH dan patroli?', summary);
  check('Status BMH dari laporan muncul', reply.includes('Berkunci aman'), reply);
  check('Personil on duty dari laporan muncul', reply.includes('Petugas A') && reply.includes('Petugas B'), reply);
}

// =============================================================
// 4. PUE = PENJELASAN DEFINISIONAL, BUKAN NILAI
// =============================================================
section('4. PUE');

{
  const reply = generateGroundedAnswer('Kenapa nilai PUE tidak dapat dihitung?', {
    executiveSummary: { sitePowerStatus: 'NORMAL' }
  });
  check('Menyebut ISO/IEC 30134-2', reply.includes('ISO/IEC 30134-2'), reply);
  check('Tidak mengarang nilai PUE', !/PUE\s*[:=]?\s*\d/i.test(reply), reply);
}

// =============================================================
// 5. TIDAK ADA REGRESI LITERAL DI SUMBER SERVER
// =============================================================
section('5. Regresi sumber server');

{
  const serverSource = readFileSync('server.ts', 'utf8');
  const answerSource = readFileSync('server/deterministicAnswer.ts', 'utf8');

  check('server.ts tidak lagi memuat fungsi fallback lama', !/generateDeterministicAnswer/.test(serverSource));
  check('server.ts tidak memuat nilai solar karangan', !/10[.,]?800/.test(serverSource));
  check('server.ts tidak memuat suhu karangan 19.5', !/19\.5/.test(serverSource));
  check('server.ts tidak memuat CCTV 16/16', !/16\/16/.test(serverSource));
  check('server.ts tidak mengirim modelUsed ke klien', !/modelUsed/.test(serverSource));
  check('Modul jawaban tidak memuat nilai operasional literal', hasForbiddenValue(answerSource) === null, String(hasForbiddenValue(answerSource)));
}

// =============================================================
// HASIL
// =============================================================
console.log('\n===========================================');
console.log(`AI FALLBACK INTEGRITY: ${passed} PASS, ${failed} FAIL`);
console.log('===========================================');
if (failed > 0) {
  console.log('Failures:');
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exitCode = 1;
}

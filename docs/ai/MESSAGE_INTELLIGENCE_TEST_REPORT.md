# MESSAGE_INTELLIGENCE_TEST_REPORT.md — Hasil Pengujian

## 1. Suite Baru
- `tests/message-intelligence.test.ts` — 50 assertions, PASS.
- Script: `npm run test:message-intelligence`.

## 2. Cakupan
A. Context-free: pesan satu kalimat, 1-2 kata, tanpa site, tanpa waktu, tanpa status, typo/singkatan.
B. Context-aware: follow-up, koreksi, perubahan status, event baru, dua event serupa site berbeda, ambigu.
C. Adversarial: istilah teknis menyerupai site, angka menyerupai suhu, nama perangkat menyerupai aktivitas, negasi, rencana vs kejadian, informasi bertentangan.
D. Dashboard: fakta lengkap, parsial, belum terverifikasi, diperbarui, tidak boleh diagregasi.

## 3. Hasil
- message-intelligence: 50/50 PASS.
- semantic: 29/29 PASS.
- semantic-corpus: 790/790 PASS.
- blind-eval: 20/20 PASS.
- fuzz-corpus: 4000/0 FAIL.
- tsc --noEmit: bersih.
- vite build: OK (sebelumnya).

## 4. Keterbatasan
- Corpus sintetis provisional; akurasi 100% tidak diklaim dari corpus yang belum direview independen.
- PLN power-chain full timeline aggregation belum diimplementasi.
- BMH/OSP multi-site guard belum diimplementasi.
- sectionCoverage/structureWarnings belum divisualisasikan di dashboard.
- Pre-existing e2e failures tetap terbuka/tidak terkait.
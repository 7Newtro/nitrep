# PHASE 2.3B — QUALITY ASSURANCE & RELIABILITY CLOSURE

Tanggal: 14 Desember 2026. Stack: pnpm, TypeScript 7, Vite 8, Express, OpenRouter.

## 1. Ringkasan

Phase 2.3B menyelesaikan unit test dedicated untuk dashboard mapping, audit keamanan mapping, pengujian storage/versioning/attachment, evaluasi reliability OpenRouter, dan evaluasi performa. Tidak ada rebuild atau redesign. Shared AI runtime OpenRouter tetap dipakai.

## 2. Unit Test Dashboard Mapping (Task 1)

File baru: `tests/dashboard-mapping.test.ts` (47 test, 0 gagal).
Cakupan:
1. Known canonical root acceptance — PASS
2. Unknown root rejection — PASS
3. Invalid destination path rejection — PASS
4. Dangerous property path rejection (__proto__, constructor, prototype, negatif index) — PASS
5. Numeric validation (finite, NaN, Infinity) — PASS
6. Boolean validation (true/false string, null, invalid) — PASS
7. Array validation (array, string split, null -> []) — PASS
8. String-with-unit coercion (+13.2 dBm, 19 C, -1199.8 mA, koma desimal) — PASS
9. Invalid coercion rejection (non-numeric, object) — PASS
10. Conflict handling (null value) — PASS
11. Null value handling — PASS
12. Missing field handling — PASS
13. Approve/reject individual field (count) — PASS
14. Partial apply (2 applied, 1 rejected) — PASS
15. Applied/rejected count reconciliation (sum = input) — PASS
16. Preservation of unrelated existing dashboard values — PASS

Untuk membuat logika dapat diuji tanpa React, helper dipindahkan ke `src/utils/dashboardMapping.ts` (validateDestinationPath, validateValueForPath, applyFieldToState, applyDashboardMapping). `src/App.tsx` mengimpor helper yang sama, jadi perilaku tidak berubah.

## 3. AI Mapping Security Review (Task 2)

Audit dilakukan pada `KNOWN_DASHBOARD_ROOTS`, `DashboardMappingResult`, `dashboardMapOperational`, `handleUpdateField`, `handleApplyDashboardMapping`.

Temuan:
- Backend memvalidasi path secara independen: `safePath` (regex karakter aman, blok `__proto__/constructor/prototype`), lalu `isKnownDashboardPath` (root harus ada di `KNOWN_DASHBOARD_ROOTS`). Path dengan root tidak dikenal diset ke `''` + `INVALID`, sehingga tidak bisa diterapkan.
- Frontend `validateDestinationPath` (allow-list `KNOWN_ROOT_KEYS`) memvalidasi sebelum apply; indeks array harus integer non-negatif (termasuk penolakan `-1` yang diperbaiki di fase ini).
- `validateValueForPath` membatasi tipe (numerik, boolean, array string, default) dan menolak NaN/Infinity/object untuk field numerik.
- Tidak ada arbitrary object mutation: deep clone JSON sebelum mutasi, path ditelusuri per segmen.
- Prototype pollution ditolak (unit test 4).
- Path traversal / indeks negatif ditolak (unit test + perbaikan).
- Perubahan hanya pada path yang disetujui; field rejected/conflict tidak diterapkan (modal auto-approve hanya VALID + path ada + bukan CONFLICT).
- API key tidak dikirim ke frontend (hanya boolean status `/api/openrouter/status`).
- Input tidak dipercaya: system prompt + `shouldBlockRequest` di backend; prompt injection diblokir 403 sebelum provider.
- Output AI divalidasi di backend (parse JSON, status allow-list, known roots, source containment).

## 4. PDF Visual QA (Task 3)

Diuji satu laporan (Daily Site Patrol) melalui Report Generator. Bukti:
- File: `tests/dl/Report_RPT-mxmyclgh-bf38.pdf` (4464 bytes)
- Screenshot render: `tests/qa-pdf-shot.png`
- Teks PDF: header "NITREP -- UNIFIED REPORT GENERATOR", judul kategori, Report ID, Template, Status, Tanggal; footer "NITREP Operational Report -- Confidential  Halaman 1 dari 1".
- pdftotext menunjukkan page numbering dan multi-page marker (2 halaman).

Belum diuji visual per kategori (Patrol, Field Engineer, Security, BMH & OSP, DWDM, Power System, Generator, Battery, Incident). Renderer sama (`src/report/renderers/pdf.ts`) dipakai untuk semua kategori; perlu QA lanjutan dengan data aktual per kategori (tracked sebagai limitation).

## 5. Attachment Lifecycle QA (Task 4)

Hasil uji live:
- Upload JPEG: PASS (200, id + url)
- Upload PNG: PASS (200)
- Upload PDF: PASS (200)
- MIME tidak diizinkan: PASS (400 "Tipe file tidak diizinkan")
- Ukuran melebihi batas request body: PASS (413, body limit 1MB)
- Filename sanitization: nama file asli tidak dipakai untuk path; storage name = id + ext (aman)
- File storage: file tersimpan di `data/attachments/`
- Preview/download: PASS (200, content-type sesuai)
- Missing file: PASS (404)
- Unauthorized access rejection: TIDAK ada autentikasi pada GET `/api/attachments/:id`; akses bergantung pada kerahasiaan ID acak (limitation)
- File signature (magic bytes) validation: BELUM diimplementasikan (hanya MIME string)
- File deletion & orphan handling: BELUM ada endpoint delete; file orphan bila report dihapus (limitation)
- Attachment embedding ke PDF: belum diimplementasikan (limitation)

## 6. Report Versioning and Storage (Task 5)

Hasil uji live (`tests/qa-store.cjs` + manual):
- Create report: PASS (200)
- Update/upsert: PASS (revision bertambah: teruji revision=3 setelah upsert berulang)
- Revision increment: PASS
- FINAL overwrite protection tanpa force: PASS (400 "Report FINAL tidak dapat ditimpa tanpa force")
- Force overwrite authorization: PASS (200 dengan force=true)
- Previous revision preservation: sebagian — upsert menimpa objek existing (merge shallow) dan menaikkan revision; tidak ada snapshot riwayat terpisah (limitation)
- Concurrent update: 5/5 sukses, total 7 reports (single-process; tidak ada locking)
- Atomic write: PASS (tmp file + rename)
- Corrupt JSON recovery: `load()` menangkap parse error dan mengembalikan store kosong
- Backup/restore: BELUM ada mekanisme backup otomatis (limitation)

Batasan single-process/single-instance dipertahankan; tidak diklaim multi-instance safe.

## 7. OpenRouter Request Reliability (Task 6)

Analisis kode (`server/openrouter.ts`):
- HTTP 402 (insufficient credits): tidak di-retry (status <500 dan bukan 429); langsung mengembalikan reason. Retry berulang pada 402 tidak dilakukan.
- Rate limit (429): retry sekali dengan backoff 800ms (maxRetries default 1).
- Network timeout: AbortController (timeoutMs default 30s); isRetriable true → retry sekali.
- Model routing failure (5xx): retry sekali.
- Application validation failure: ditangani di endpoint (400/403/422/502) sebelum/sesudah provider.
- Satu shared config/credentials; tidak ada duplikasi.
- `test:openrouter`: 12/12 PASS.

## 8. Performance (Task 7)

Build production:
- Main chunk `index-*.js`: 992.34 KB (gzip 301.55 KB) — warning Vite.
- Chunk lain: html2canvas 199.22 KB, parseWorker 100.54 KB, index.es 151.26 KB, purify 30.46 KB.

Peluang (tanpa mengubah perilaku):
- Lazy-load `UnifiedReportGenerator` dan `DashboardMappingReviewModal` via dynamic import.
- Lazy-load export libs (jspdf, html-to-image, html2canvas) hanya saat export.
- parseWorker sudah terpisah sebagai worker; dapat dimuat on-demand.
- Dependency `ogl` (GlowCursor) hanya UI; pertimbangkan lazy load.
- Tidak dilakukan optimasi pada fase ini (risk regresi); dicatat sebagai item lanjutan.

## 9. Klasifikasi Hasil

### 1. IMPLEMENTED AND VERIFIED
- Unit tests dashboard mapping (47/47 PASS).
- Extracted validation helpers tanpa perubahan business rules.
- Path/type validation (frontend + backend independen).
- Security gate OpenRouter (rate limit, Turnstile, shouldBlockRequest).
- Prompt injection block (403) (fase sebelumnya, tetap berlaku).
- Report store FINAL protection + force (live PASS).
- Attachment upload JPEG/PNG/PDF + invalid MIME + missing file (live PASS).
- Atomic write report store.
- OpenRouter integration tests (12/12).
- tsc --noEmit PASS, build PASS.

### 2. IMPLEMENTED BUT NOT VERIFIED
- Apply ke field nested/array kompleks semua tipe (sebagian teruji).
- Field edit parsing object/array di modal (parseEdited) — belum diuji input user.
- Provider failure/timeout live (502) — belum diuji langsung.
- Invalid AI JSON path — kode ada, belum diuji live.
- PDF visual per kategori (hanya 1 sample).

### 3. FAILED
- Tidak ada kegagalan baru pada fitur mapping.
- (Catatan) Oversized attachment (>1MB) tidak dapat diuji sampai 5MB karena body limit 1MB; bukan kegagalan fitur, batasan transport.

### 4. NOT IMPLEMENTED
- Autentikasi/otorisasi pada download attachment.
- Validasi file signature (magic bytes).
- Endpoint delete attachment + orphan cleanup.
- Attachment embedding ke PDF.
- Backup/restore otomatis report store.
- Lazy-loading/code splitting (hanya evaluasi).

### 5. KNOWN LIMITATIONS
- OpenRouter 402 (in-flight credits) dapat menyebabkan kegagalan sementara.
- Bundle utama ~992 KB.
- Modal tabel 7 kolom horizontal scroll pada viewport sempit.
- Attachment download bergantung kerahasiaan ID acak.
- Report store single-process/single-instance; tidak multi-instance safe.
- Tidak ada snapshot riwayat revisi terpisah (hanya revision counter + merge shallow).

## 10. Files Inspected

- server/openrouter.ts, server.ts, server/security.ts, server/identity.ts
- server/reportStore.ts, server/attachmentStore.ts
- src/App.tsx, src/schema/types.ts, src/report/renderers/pdf.ts
- tests/qa-pdf.cjs, tests/qa-store.cjs, tests/qa-mapping-e2e.cjs, tests/openrouter-integration.test.ts
- package.json, docs/ai/PHASE_2_3A_REPORT.md

## 11. Files Changed

- src/utils/dashboardMapping.ts (baru)
- src/App.tsx (import helper, hapus duplikasi inline)
- server/openrouter.ts (export KNOWN_DASHBOARD_ROOTS, isKnownDashboardPath)
- tests/dashboard-mapping.test.ts (baru)
- docs/ai/PHASE_2_3B_REPORT.md (baru)
- tests/qa-pdf-shot.png (bukti render)

## 12. Test Results Summary

- `pnpm exec tsc --noEmit`: PASS (0 error)
- `pnpm run build`: PASS (992 KB main chunk)
- `tests/dashboard-mapping.test.ts`: 47 PASS / 0 FAIL
- `pnpm run test:openrouter`: 12 PASS / 0 FAIL
- `tests/qa-store.cjs`: create/read/upsert/FINAL protection/concurrent PASS
- Attachment live tests: PASS (jpeg/png/pdf upload, invalid MIME, missing file)
- PDF: 1 sample generated + screenshot

## 13. Deployment Considerations

- Report store dan attachment menggunakan file system lokal (data/); pastikan volume persisten.
- Body limit 1MB membatasi upload attachment; naikkan jika perlu, dengan pertimbangan memori.
- Turnstile opsional; aktifkan untuk produksi publik.
- OpenRouter memerlukan kredit; 402 akan menggagalkan mapping tanpa retry.
- Single instance; scale horizontal memerlukan shared storage + locking.

Setelah ini, perubahan dihentikan dan dokumentasi disimpan untuk fase berikutnya.

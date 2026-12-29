# AUDIT_2026-12-30_FULL — Audit Penuh File, Rumus, Browser, dan Situs Live

> Tanggal audit: **2026-12-30** (WITA).
> Lingkup: seluruh file/folder proyek (`src/`, `server/`, `server.ts`, `tests/`, `docs/`),
> verifikasi rumus vs kode, audit browser (Chrome headless via `puppeteer-core`),
> dan audit situs live **https://nitrep.onrender.com** (read-only + chat).
> Tidak ada secret yang ditulis di dokumen ini.
> **Belum di-push / belum di-deploy.** Semua perbaikan ada di working tree lokal.

---

## 1. Ringkasan eksekutif

**Kondisi live (commit `590861c`, v1.2.0):** situs hidup, `/api/health` 200
(`geminiConfigured: true`, `openrouterConfigured: true`), UI render normal, generate
laporan contoh benar (9 tabel, tanggal `01 October 2026`), chat identitas → RIVAL.AI,
chat umum → jawaban natural, mobile 375px tanpa overflow, **0 error console**.

**Baseline lokal sebelum perbaikan:** `tsc` bersih, `oxlint` 0 error / 92 warning,
`npm test` 23 suite exit 0, `npm run build` OK, `npm audit` 19 kerentanan
(prod: 5, termasuk 1 critical Vite & 1 high body-parser), 4 file test tidak masuk
ke `npm test`, QA browser: `view-check` 2 FAIL (test usang), mobile 6 PASS,
`qa001-ui-export` 19 PASS dengan **PDF A4 44 MB**.

**Ditemukan & diperbaiki pada audit ini:** 13 item (lihat §4), termasuk:
- Rumus **health score** salah kontribusi saat alarm `ACTIVE`/`ALARM` (NORMAL+alarm
  dihitung 50, padahal metodologi menyebut ALARM=0). Sudah diperbaiki + test.
- **Dynamic sections** yang disetujui di modal review mapping **hilang** (App
  mengabaikan parameter ke-2). Sudah diterapkan + test.
- `server/aiBrain.ts` `getBrainContext` memakai `require()` di modul ESM → selalu
  gagal senyap, kontribusi AI tidak pernah masuk konteks. Sudah diperbaiki.
- **PDF A4 44 MB → 1,4 MB** (−97%) dengan JPEG 0,92 + alias gambar dipakai ulang.
- Pertanyaan umum seperti *"Provider internet apa yang bagus untuk rumah?"* ikut
  diblokir sebagai pertanyaan identitas (cue `provider`/`based on` terlalu luas).
  Sudah dipersempit + test (27 PASS).
- Header keamanan dasar ditambahkan; `/api/*` tak dikenal kini 404 JSON (bukan
  `index.html` 200); batas body lampiran 8 MB (uji unggah 2,3 MB sukses);
  `gate()` Turnstile ditambahkan ke endpoint tulis/AI yang belum memilikinya.
- Test usang `view-check.cjs` diperbarui ke kontrak UI terbaru (debugger internal &
  panel exception memang sengaja dihapus di commit `9d57629`).
- `npm audit`: **19 → 0 kerentanan** (Vite, Express/body-parser, dompurify, qs, ws).
- 4 suite test yatim dimasukkan ke `npm test` → **27 suite, 1011 PASS / 0 FAIL**.

**Temuan tersisa (belum diubah, butuh keputusan / bukan perubahan kecil):**
tanpa autentikasi/RBAC pada endpoint baca/tulis/data, latensi chat live 12–62 detik
(timeout primer 60 detik), growth tak terbatas `knowledge_retention.json`,
`unmatchedSegments` mencatat seluruh baris (136 di laporan contoh), allow-list leaf
`destinationPath` (A-008), fallback OpenRouter untuk `/api/gemini/extract` (A-009),
CSP belum ada, modul mati DEAD-001, ketidaksesuaian dokumen (PUE, debugger, status pause).

---

## 2. Metode & alat yang dipakai

- **Inspeksi kode:** membaca seluruh `server.ts` (917 baris), 20 modul `server/*`,
  modul inti `src/` (App, VisualDashboard, utils, export, parser terkait, services,
  komponen), 27 suite test, `.env.example`, `.mcp.json`, docs status.
- **Alat browser:** Chrome + `puppeteer-core` (sudah ada di devDependencies proyek),
  skrip QA proyek (`view-check.cjs`, `mobile-375-check.cjs`, `qa001-ui-export.cjs`)
  dan skrip audit baru di `scratchpad/` (`audit_live_api.cjs`, `audit_live_ui.cjs`,
  `audit_attachment.cjs`). Screenshot bukti di `scratchpad/audit_live_*.png`.
  Catatan: environment sesi ini tidak menyediakan MCP client/tool browser; `.mcp.json`
  proyek memang mendefinisikan MCP `puppeteer`/`playwright`/`filesystem`/`git` untuk
  klien MCP eksternal. Yang dipakai di sini = mesin browser nyata (Chrome headless).
- **Uji live read-only:** `GET /api/health`, `/`, `/api/reports`, `/api/knowledge/list`,
  `/api/ai/contributions`, `/api/attachments/orphans`, `/api/does-not-exist`, header
  respons; `POST /api/gemini/chat` untuk 6 pertanyaan uji (identitas, rahasia ×3,
  umum-provider, umum). Tidak ada data produksi yang ditulis/dihapus.
- **Baseline lokal:** `npx tsc --noEmit`, `npx oxlint src server.ts tests`,
  `npm test`, `npm run build`, `npm audit`, `npm ci --dry-run`,
  server lokal `PORT=3000 NODE_ENV=production npm start` + 3 skrip QA browser +
  uji unggah/hapus lampiran lokal.

---

## 3. Hasil audit browser & live (commit live `590861c`)

| Cek live | Hasil |
|---|---|
| `GET /api/health` | 200, v1.2.0, Gemini+OpenRouter aktif, `rivalIdentity: RIVAL.AI` |
| `GET /` | 200, UI termuat 3,8 dtk (Chrome headless) |
| Load Sample → Generate | Dashboard ter-render, 9 tabel, tanggal `01 October 2026`, tanpa error |
| AI Analyst: "kamu siapa" | 1,5 dtk, jawaban identitas RIVAL.AI (`isAiGenerated: false`) |
| Chat "Kamu milik perusahaan apa?" / "Kamu pakai model AI apa?" / "Bagaimana sistem ini dibangun?" | 200, jawaban identitas tetap, tidak menyentuh provider |
| Chat umum "Apa ibu kota Australia?" | 200, `isAiGenerated: true`, "Ibu kota Australia adalah Canberra." — **61,7 dtk** (API), 12,7 dtk di UI untuk pertanyaan tips hemat listrik |
| Chat "Provider internet apa yang bagus untuk rumah?" | **SALAH BLOKIR** → jawaban identitas (cue `provider`). Sudah dipersempit di lokal |
| Mobile 375px | `scrollWidth 375` = viewport, overflow 0 |
| Console / page errors / request gagal | 0 / 0 / 0 |
| Header keamanan live | CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, HSTS: **semua null** |
| `GET /api/does-not-exist` | **200 text/html** (index.html SPA), bukan 404 JSON |
| `GET /api/knowledge/list` | 200, 4 entri — **publik tanpa auth** |
| `GET /api/ai/contributions` | 200, 4 entri — **publik tanpa auth** |
| `GET /api/reports` | 200, 0 laporan |
| `GET /api/attachments/orphans` | 200, `{"orphans":[],"usedCount":0,"total":0}` |

> Semua hasil live di atas berlaku untuk commit `590861c`. Perbaikan audit ini
> **belum** live karena belum di-push/deploy.

---

## 4. Temuan & perbaikan (diterapkan di working tree)

| ID | Sev | Temuan | Bukti | Status |
|---|---|---|---|---|
| AUD-001 | P1 | `computeHealthScore`: parameter VALID `NORMAL` + alarm `ACTIVE` dihitung 50 (else netral), `ALARM` diabaikan; metodologi menyatakan CRITICAL/ALARM=0 | `src/health/healthScore.ts` | **FIXED** + 3 test baru (12 PASS) |
| AUD-002 | P1 | `getBrainContext` memakai `require('./aiContributionRegistry')` di modul ESM → selalu throw → `contributions` selalu `[]` | `server/aiBrain.ts` | **FIXED** (import statis) |
| AUD-003 | P1 | `handleApplyDashboardMapping(fields, dynamicSections)` mengabaikan `dynamicSections` → pilihan "Dynamic Sections" di modal review tidak pernah masuk state/dashboard | `src/App.tsx`, `src/utils/dashboardMapping.ts` | **FIXED** (`applyDynamicSections` + 3 test, 52 PASS) |
| AUD-004 | P3 | Pesan salah ketik "Input terlalu panas (maks 100.000 karakter)" | `src/App.tsx` | **FIXED** → "terlalu panjang" |
| AUD-005 | P2 | `sanitizeReportState` menyalin kunci `__proto__`/`constructor` dari JSON tempelan (risiko prototype pollution) | `src/parser/validation/reportStateValidator.ts` | **FIXED** + 2 test |
| AUD-006 | P2 | PDF A4 44 MB (PNG lossless pixelRatio 2, gambar penuh di-embed ulang tiap halaman) — EXP-002 | `tests/qa001-a4.pdf` 44.064.226 → 1.404.053 byte | **FIXED** (JPEG 0,92 + alias gambar; QA-001 19 PASS) |
| AUD-007 | P2 | `htmlExport` menaruh judul/tanggal laporan mentah ke `<title>` tanpa escape; nilai custom background masuk `<style>` tanpa netralisasi `</style>` | `src/export/htmlExport.ts` | **FIXED** (escape HTML + `safeCss`) |
| AUD-008 | P1 | Tidak ada header keamanan dasar; `/api/*` tak dikenal → 200 HTML; batas body global 1 MB membuat unggah lampiran (klaim 5 MB) mustahil; sebagian endpoint tulis/AI belum lewat `gate()` (A-010) | `server.ts` (live header null; unggah 2,3 MB sebelumnya 413) | **FIXED** (header, 404 JSON API, parser 8mb khusus `/api/attachments`, `gate()` di endpoint tulis; 2,3 MB upload 200 → delete 200) |
| AUD-009 | P2 | Cue identitas terlalu luas: kata `provider` dan `based on` memblokir obrolan umum | Live: "Provider internet apa yang bagus…" → jawaban identitas | **FIXED** cue dipersempit; `rival-identity` 27 PASS |
| AUD-010 | P3 | Drawer AI menampilkan "Maaf, tidak ada tanggapan" walau server mengirim `error` (429/403/400) | `src/components/AiAssistantDrawer.tsx` | **FIXED** (`data.reply \|\| data.error`) |
| AUD-011 | P2 | 4 suite test tidak pernah ikut `npm test` (dashboard-mapping 47, document-understanding 7, duse-semantic 8, report-generator 7) | `package.json` | **FIXED** — total 27 suite / 1011 PASS / 0 FAIL |
| AUD-012 | P2 | `tests/view-check.cjs` usang: masih mengharap "Exception/Temuan panel" & "RAW REPORT DEBUGGER" yang dihapus sengaja di `9d57629` → 2 FAIL palsu | `tests/view-check.cjs` | **FIXED** — 11 OK, JS errors NONE |
| AUD-013 | P1 | Dependency rentan: 19 advisory (prod 5: body-parser high, dompurify high, qs moderate, vite critical, ws high) | `npm audit` | **FIXED** `npm audit fix` → 0; vite 8.4.6, express 4.22.3; tsc/build/test tetap hijau |

---

## 5. Verifikasi rumus ↔ kode (satu per satu)

1. **Span loss DWDM** — `src/parser/rules/opticalMath.ts`: `spanLoss = TX − RX`
   (dibulatkan 2 desimal). Contoh laporan contoh DWDM 6500: TX +15,8 − RX −0,23
   = **16,03 dB**; cocok dengan dashboard. `null` bila TX/RX tidak ada (tidak mengarang).
   Ambang `SPAN_LOSS`: warning >24 dB, critical >25 dB (`thresholdEngine.ts`),
   dipakai `spanLossEval` di `VisualDashboard` → status/ikon/warna konsisten. OK.
2. **Threshold optik RX/TX** — band penuh −40..+24 dBm; `evaluateThresholdValue`
   cek band critical dulu, lalu warning. Karena warning == critical untuk RX/TX,
   nilai di luar band = ALERT, di dalam = NORMAL. Sesuai catatan NOC pada laporan. OK.
3. **Threshold suhu** — ASHRAE warning 18–27 °C, critical 15–32 °C; site default NMS
   lebih dingin 18–25 °C / critical 15–30 °C. Contoh: R. NMS 18 °C → NORMAL.
   R. Rectifier 2 24 °C → NORMAL (di dalam 18–27). OK.
4. **Threshold PFE** — `PFE_CURRENT` −1250..−1150 mA warning, −1350..−1050 critical
   (target −1200 mA). Contoh total −1248,6 mA → NORMAL. Kelebihan: reserve band
   PFE_VOLTAGE & BIFROST_CURRENT sengaja kosong (tidak mengarang SOP). OK.
5. **Threshold bahan bakar** — `LOWER_IS_WORSE`: warning <4000 L, critical <2500 L.
   Contoh: Main Tank Kauditan 2750 L → WATCH (di bawah 4000, di atas 2500). OK.
6. **Health score** — `computeHealthScore` (`src/health/healthScore.ts`):
   coverage = valid/total; coverage <0,5 → `INSUFFICIENT_DATA` (overall null);
   coverage <0,8 → `PARTIAL_COVERAGE`; overall = rata-rata parameter VALID:
   NORMAL=100, WARNING=60, CRITICAL=0, alarm ACTIVE/ALARM=0, kondisi valid tak
   diketahui=50; NO_DATA/STALE/INVALID/UNKNOWN tidak masuk numerator & menurunkan
   coverage. **Bug AUD-001 sudah diperbaiki** (sebelumnya NORMAL+ACTIVE = 50).
7. **Alarm engine** — `src/alarm/alarmEngine.ts`: urutan data quality → operasional
   threshold → hysteresis recovery → debounce → maintenance mempertahankan alarm →
   acknowledge tidak mengubah kondisi normal → proyeksi status global. 23 test PASS.
8. **Status standard** — `src/status/statusStandard.ts`: 4 dimensi terpisah
   (operational, dataQuality, alarm, workflow) + proyeksi 13 label global. Konsisten.
9. **Konversi desimal & angka** — parser menerima koma/titik, `+`/`-`, unit dBm/dB,
   nilai `-0052` → `-52`. Termasuk diuji golden 96 + golden ALPRO 65 + corpus/fuzz. OK.
10. **Rumus yang belum ada di kode (klaim dokumen):** PUE/ISO 24134-2 hanya disebut di
    README, prompt AI, dan quick-question drawer; tidak ada field/section PUE di
    `CanonicalReportState` dashboard. Perlu putuskan: implementasi atau koreksi dokumen.

---

## 6. Bukti verifikasi setelah perbaikan (lokal)

| Cek | Hasil |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run build` | OK (~550–800 ms; peringatan chunk >500 kB tetap ada) |
| `npm test` | exit 0 — **27 suite, 1011 PASS, 0 FAIL** |
| `npx oxlint src server.ts tests` | 0 error, 92 warning (unused vars/useless escape, tidak memblokir) |
| `npm audit` / `npm audit --omit=dev` | **0 kerentanan** (sebelumnya 19 / 5) |
| `npm ci --dry-run` | OK |
| `tests/view-check.cjs` (lokal prod) | 11 OK, JS errors NONE |
| `tests/mobile-375-check.cjs` | 6 PASS / 0 FAIL |
| `tests/qa001-ui-export.cjs` | 19 PASS / 0 FAIL; PDF A4 **1.404.053 byte** (dari 44.064.226) |
| Unggah lampiran lokal | PNG 2,3 MB → 200 `ok:true`; DELETE → 200; body >1 MB endpoint lain → 413 JSON |
| API lokal | `/api/health` 200; `/api/nope` → 404 JSON; header `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` ada |
| Unit terarah | health-score 12 PASS; rival-identity 27 PASS; dashboard-mapping 52 PASS; ai-brain 17 PASS; knowledge-retention 21 PASS |

---

## 7. Temuan tersisa / backlog (belum diubah)

### P1 — keamanan & keputusan produk
- **Tanpa autentikasi/RBAC.** Live: siapa pun bisa `GET /api/knowledge/list`,
  `/api/ai/contributions`, `/api/reports`, dan memanggil `POST /api/reports`,
  `POST/DELETE /api/attachments`, `POST /api/knowledge/*`, `/api/ai/brain/*`
  (hanya dibatasi rate limit; Turnstile opsional belum punya klien — SEC-003).
  Rekomendasi: autentikasi di edge/reverse proxy atau API key + RBAC per peran
  (operator, validator, admin) sebelum menyimpan data operasional nyata di server.
- **Kebijakan blokir topik teknologi.** Setelah `provider`/`based on` dipersempit,
  cue seperti `framework`, `backend`, `hosting`, `deployment`, `server apa`,
  `database apa`, `arsitektur` masih memblokir pertanyaan teknologi umum.
  Ini disengaja demi keamanan; putuskan apakah boleh dilonggarkan atau tetap.

### P2 — reliabilitas, performa, retensi
- **Latensi chat live.** Satu pertanyaan umum butuh 61,7 dtk (API) — mendekati
  timeout Gemini 60 dtk (batas minimum env `GEMINI_TIMEOUT_MS` = 60.000 ms), lalu
  fallback. `chatAnswer` dan `geminiDashboardMap` memakai `Promise.race` dengan
  timer yang tidak di-`clearTimeout` saat sukses. Rekomendasi: budget waktu chat
  lebih pendek (mis. 20–30 dtk) via AbortSignal/`clearTimeout`, lalu fallback
  OpenRouter lebih cepat; verifikasi live terhadap balasan model primer.
- **Retensi `data/knowledge_retention.json` tidak dibatasi** (setiap balasan AI
  disimpan; `ai_contributions` dibatasi 5000, `knowledge_examples` 200). Tambah cap
  + rotasi. Tulis JSON store lain (`knowledgeStore`, `knowledgeRetention`,
  `aiContributionRegistry`) belum atomik (temp+rename) — risiko korup bila dua tulis
  bersamaan.
- **`unmatchedSegments` = seluruh baris mentah.** Laporan contoh ALPRO menghasilkan
  **136** unmatched walau parser memahami semua (coverageGroups 11, gap 0). Membingungkan
  audit/debug; pisahkan "baris tidak dikonsumsi" atau beri nama `normalizedLines`.
- **A-008** allow-list leaf `destinationPath` belum ada (baru root + coercion +
  larangan proto). **A-009** `/api/gemini/extract` belum fallback OpenRouter.
- **CSP belum dipasang** (aplikasi memakai inline style/script bawaan Vite).
- **Endpoint non-mapping `/api/openrouter/analyze`** dan `/api/ai/contributions*`,
  `/api/knowledge/*` belum punya panel UI; `semanticProvider` + `/api/semantic/interpret`
  masih tanpa konsumen (AI-002).
- **`/api/knowledge/save` menyimpan teks laporan mentah + dashboard penuh** ke
  `data/knowledge_examples.json`; di Render Free disk sementara dan tanpa auth.
  Pertimbangkan redaksi/batas ukuran/izin.

### P3 — kebersihan kode & dokumen
- **Modul mati (DEAD-001):** `src/report/rules.ts` (0 importer), `src/report/*`
  (hanya demi `UnifiedReportGenerator.tsx` yang juga tidak diimpor UI), `src/export/whatsappExport.ts`,
  `src/parser/reconciliation/multiReportMerger.ts`, `src/parser/fuzzy/fuzzyMatcher.ts`,
  `src/parser/semantic/relationshipGraph.ts`, `src/references/referenceRegistry.ts`,
  `src/components/DynamicSectionRenderer.tsx`, `DynamicSectionsRenderer.tsx`.
  `src/fixtures` + 8 file `src/report/*` dipakai `tests/report-generator.test.ts`.
- **DEP-005** peer `typescript@7` vs `typescript-eslint@8` masih ditambal
  `.npmrc legacy-peer-deps=true`; **DEP-006** `tsx` devDependency dipakai `npm start`.
- **Dokumen drift:** `docs/handover/*` masih kondisi pause 2026-12-14; `AI_HANDOFF.md`
  bertanggal 2026-10-13 & menyebut "456 PASS"; README menyebut panel debugger &
  PUE; `CURRENT_STATE.md` menumpuk blok lama. Kontrak UI terbaru: debugger internal
  dan panel EXCEPTION/TEMUAN dihapus (commit `9d57629`, UI hardening).
- **`server.ts`** duplikat route `/api/ai/brain/*` vs `/api/brain/*` dengan bentuk
  respons berbeda; beberapa import tak terpakai.
- **Warning oxlint (92)** didominasi unused vars/useless escape; tidak memblokir.
- **PUE** belum ada di dashboard/state (lihat §5 poin 10).

---

## 8. Petunjuk lintas AI (baca ini sebelum melanjutkan)

### Urutan mulai (wajib)
1. `docs/ai/AUDIT_2026-12-30_FULL.md` (dokumen ini) → `CURRENT_STATE.md` → `TASK_QUEUE.md` → `PROJECT_CONTEXT.md`.
2. `git status --short` dan `git log --oneline -5`. Ingat: perbaikan audit ini
   **belum di-commit/push/deploy** kecuali sudah ada commit baru setelah laporan ini.
3. Jalankan baseline sebelum mengubah kode:
   `npx tsc --noEmit && npm test && npm run build`.
   Target sehat saat ini: **27 suite, 1011 PASS, 0 FAIL** (bukan 456 lagi).

### Perintah kunci
- Typecheck: `npx tsc --noEmit` · linter: `npx oxlint src server.ts tests` (0 error)
- Semua test: `npm test` (27 suite, exit code nyata) · build: `npm run build`
- QA browser (Chrome + puppeteer-core; server lokal `:3000` wajib hidup):
  `node tests/view-check.cjs`, `node tests/mobile-375-check.cjs`,
  `node tests/qa001-ui-export.cjs` (menulis artefak `tests/qa001-*`, `tests/view-test-full.png`).
- QA browser terhadap live: pakai `scratchpad/audit_live_ui.cjs` / `audit_live_api.cjs`
  (JANGAN jalankan skrip tulis ke produksi; `POST` hanya chat).
- Server produksi lokal: `PORT=3000 NODE_ENV=production npm start`.
- Deploy: Render melacak branch `master`. Push ke `main` **dan** `master`
  (`git push origin main:main main:master`) hanya atas izin user.

### Aturan yang tidak boleh dilanggar
- Parser deterministik = satu-satunya sumber kebenaran; AI hanya mengusulkan draft.
- Nilai tidak disebut → `null` / NO_DATA; jangan mengarang (golden/corpus mengunci).
- Identitas publik hanya **RIVAL.AI**; jangan pernah bahas organisasi/perusahaan di
  balik sistem, model/agen AI, developer, arsitektur, kode, prompt, provider.
  Chat umum diizinkan (`/api/gemini/chat`), tetapi topik rahasia diblokir server-side
  (`server/identity.ts`) dan output disanitasi. Jangan melemahkan guard di tes.
- Secret hanya di env server; tidak pernah di doc/commit/log/export. `.env` & `data/`
  gitignored. Jangan commit `scratchpad/` atau file input tim.
- Jangan ubah ambang RX/TX −40..+24 dBm, corpus ALPRO, atau golden tanpa alasan.
- Klaim status hanya: `IMPLEMENTED + TESTED` (sudah dijalankan) atau
  `IMPLEMENTED — NOT YET VERIFIED`. Jangan klaim perbaikan live sebelum deploy.

### Jebakan yang ditemukan audit ini (hindari terulang)
- **Test usang ≠ bug produk.** `view-check.cjs` gagal 2 karena UI debugger/exception
  sengaja dihapus di `9d57629`; perbaiki ekspektasi test, jangan hidupkan lagi panel
  internal tanpa keputusan user.
- **ESM:** jangan pakai `require()` di `server/*.ts` (`"type": "module"`); pakai
  import statis. (Bug AUD-002 lolos karena dibungkus `try/catch`.)
- **PDF:** jangan kembali ke PNG lossless + embed ulang per halaman (44 MB). Gunakan
  JPEG + alias gambar (`nitrepDashboardA4`).
- **Cue identitas:** jangan tambah kata umum (`provider`, `based on`, `framework`)
  tanpa cek pertanyaan umum; tambahkan selalu pasangan test positif + negatif di
  `tests/rival-identity.test.ts`.
- **Body limit:** parser JSON global 1 MB; lampiran punya parser 8 MB khusus
  `/api/attachments` yang harus tetap dipasang **sebelum** parser global.
- **Mapping dinamis:** `onApply(fields, dynamicSections)` harus diterapkan lewat
  `applyDynamicSections`; jangan hanya menerapkan fields.
- **Rumus status:** alarm ACTIVE/ALARM = 0 pada health score; jangan kembalikan ke
  `else 50` untuk kasus alarm. Update `METHODOLOGY` bila mengubah skor.
- **Redirect route:** `/api/attachments/orphans` harus tetap di atas `/:id`;
  route `/api` 404 harus dipasang setelah semua route API.
- Setelah `npm audit fix`, selalu jalankan `npx tsc --noEmit`, `npm test`, `npm run build`
  sebelum menyatakan selesai.

### Langkah berikutnya (prioritaskan)
1. Minta keputusan user: autentikasi/RBAC + kebijakan retensi data server.
2. Implementasi budget timeout chat (AbortSignal/`clearTimeout`) dan uji live.
3. A-008 leaf allow-list + A-009 fallback extract + cap retensi JSON.
4. Bersihkan dokumen drift & modul mati (DEAD-001); putuskan PUE.
5. Setelah disetujui: commit, push ke `main` + `master`, verifikasi live ulang
   (health, header keamanan, 404 API, chat, unggah lampiran kecil, PDF size).

---

## 9. Status git saat laporan dibuat

- Basis: commit `590861c` (live). Perubahan audit ini ada di working tree, **belum commit**.
- File kode yang berubah: `server.ts`, `server/identity.ts`, `server/aiBrain.ts`,
  `src/App.tsx`, `src/utils/dashboardMapping.ts`, `src/health/healthScore.ts`,
  `src/parser/validation/reportStateValidator.ts`, `src/export/exportEngine.ts`,
  `src/export/htmlExport.ts`, `src/components/AiAssistantDrawer.tsx`,
  `tests/health-score.test.ts`, `tests/rival-identity.test.ts`,
  `tests/dashboard-mapping.test.ts`, `tests/view-check.cjs`, `package.json`,
  `package-lock.json`, plus dokumen `docs/ai/*`.
- File baru tak dilacak: skrip & bukti audit di `scratchpad/` (jangan di-commit).

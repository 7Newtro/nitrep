# CHANGELOG.md — Perubahan Kode Penting

> Format: DATE · TASK ID · SUMMARY · FILES CHANGED · WHAT · WHY · TEST RESULT.
> Entry 2026-10-03/04/05 di-commit pada 2026-10-05 (GIT-001 selesai).

---

## 2026-12-11 · RELEASE v1.2.0 · Ambang span loss + edit manual yang benar-benar tersimpan

**Files:**
- `src/version.ts` (**BARU**) — satu sumber versi (`APP_VERSION = '1.2.0'`).
- `server.ts` — `/api/health` mengembalikan `version`.
- `src/dashboard/VisualDashboard.tsx` — footer menampilkan `v1.2.0`; kolom Span Loss DWDM berwarna dari threshold; path edit SITE CONDITION/BMH memakai indeks array; status icon BMH/SITE/PFE BIFROST/kanal optik dapat diklik; TX/RX disimpan numerik (tanpa `+` palsu).
- `src/parser/rules/thresholdEngine.ts` — parameter `SPAN_LOSS` (default warning > 24 dB, critical > 25 dB; Cisco NCS 1010/1014, FiberMall, Cisco ONS 15454).
- `src/parser/rules/thresholdReactive.ts` — BIFROST mengevaluasi PU1+PU2 (terburuk) termasuk battery voltage.
- `src/components/DashboardSettingsPanel.tsx` — editor threshold Span Loss DWDM.
- `tests/dashboard-regressions.test.ts` — 35 assert (termasuk ambang span loss + override/reset).
- `package.json`, `package-lock.json` — versi `1.2.0`.

**Changed:** Status span loss kini transparan dan dapat dikonfigurasi; edit manual pada suhu, Unit AC, teks/ikon BMH, BIFROST, serta TX/RX DWDM/SEA-US tidak lagi tertimpa atau memunculkan tanda `+` yang salah.

**Why:** Temuan operator saat memakai dashboard v1.1.x — nilai edit kembali ke hasil generate dan status tidak mengikuti perubahan.

**Test:** `npx tsc --noEmit` CLEAN; `npm test` = **590 PASS / 0 FAIL**; `npm run build` OK.

---

## 2026-12-11 · BATCH 1 · Integritas fallback AI, identitas rate limit, hapus AI browser, konsolidasi dependency

**Files:**
- `server/deterministicAnswer.ts` (**BARU**) — fallback chat ter-grounding: jawaban hanya dari `reportSummary`, tanpa nilai/lokasi literal, jujur bila data tidak ada.
- `server.ts` — `generateDeterministicAnswer` dihapus; memakai `generateGroundedAnswer`; `app.set('trust proxy', 1)`; respons chat tidak lagi mengirim `modelUsed`.
- `server/security.ts` — limiter memakai `req.ip` (bukan `x-forwarded-for` mentah); `createRateLimit()` diekspor; variabel tak terpakai dibuang.
- `src/components/AiAssistantDrawer.tsx` — tampilan `Model:` dihapus; pesan error jaringan tidak lagi mengklaim status operasional.
- `src/services/aiEngine.ts`, `src/ai/semanticAiWorker.ts` (**DIHAPUS**) — model embedding ±30 MB dari CDN tanpa konsumen.
- `src/App.tsx` — pemanggilan `initAiEngine()` dihapus.
- `tests/ai-fallback-integrity.test.ts` (**BARU**, 45 assert); `tests/rate-limit.test.ts` (**BARU**, 16 assert).
- `tests/v2.test.ts` — import & 2 assert khusus `aiEngine` dihapus; invarian deterministik tetap diuji (79 → 77).
- `package.json` — script `test` agregat + `test:ai-fallback` + `test:rate-limit`.
- `.npmrc` (**BARU**) — `legacy-peer-deps=true` (peer `typescript-eslint@8` vs `typescript@7`).
- `pnpm-workspace.yaml`, `bun.lock`, `pnpm-lock.yaml` (**DIHAPUS**) — npm jadi satu-satunya package manager.

**Changed:** Fallback AI tidak lagi menyajikan data karangan (regresi AUD-01). Rate limit tidak dapat di-bypass lewat header XFF palsu. Generate tidak lagi mengunduh model 30 MB dari CDN. Build/install deterministik dengan satu lockfile.

**Why:** Batch 1 audit — integritas data operasional, keamanan kuota, performa/privasi, dan reproducibility.

**Test:** `npx tsc --noEmit` CLEAN; `npm run build` OK (927.89 kB, tanpa chunk semanticAiWorker);
`npm test` = **555 PASS / 0 FAIL** (validation 31, fixture 19, semantic 29, semantic2 35, realtalk 25,
golden 96, golden-alpro 65, v2 77, master 77, gemini-hardening 40, ai-fallback 45, rate-limit 16);
`npm ci --dry-run` OK; production-mode lokal `/api/health` 200 + root 200.

**Catatan kompromi:** `.npmrc` `legacy-peer-deps=true` adalah solusi sementara; rencana permanen di
`TASK_QUEUE.md` DEP-005. `tsx` tetap devDependency (DEP-006).

---

## 2026-10-13 · PHASE-4 · Salinan deployment tersanitasi (riwayat Git baru) — tanpa push/deploy

**Files:** salinan `V27-DEPLOY` (root-commit `c967d50`, 101 file): 7 fixture corpus SINTETIS baru,
`src/fixtures/sampleReports.ts` (MASTER_SAMPLE → sintetis), `tests/{golden-alpro,realtalk,fixture}.test.ts`
(nilai expected direbasis — jumlah & jenis assertion IDENTIK), docs salinan.

**Changed:** Salinan terpisah TANPA `.git` asli, corpus31 laporan asli, 15 screenshot, `REPORT_ANALYSIS.md`.
Fixture mempertahankan struktur/typo/hierarchy/keanekaragaman kasus; mengganti seluruh nilai teknis,
tanggal, ticket, koordinat GPS, plat, dan identitas personil (PII — termasuk status "Sakit").
Riwayat Git baru bersih (tidak ada commit memuat data asli/secret). Project asli V27 TIDAK diubah
(insiden kecil: artefak path-relatif pernah terbentuk di asli → terdeteksi via `git status` →
dihapus, tree kembali bersih 100%).

**Why:** Perintah user — repo GitHub Private tidak boleh membawa data operasional asli maupun
riwayat yang memuatnya; test tetap berfungsi penuh tanpa mengurangi assertion.

**Test (di salinan):** 9 suite **456 PASS / 0 FAIL** + hardening **40/40**; `tsc` CLEAN; build OK;
`npm start` production → `/api/health` **200**; secret scan 0; PII scan 0.

---

## 2026-10-13 · PHASE-3 · Persiapan lokal untuk deploy (audit only, tanpa push/deploy)

**Files:** `docs/ai/DEPLOYMENT_GUIDE.md` (§0 dirapikan: `NODE_VERSION=22.23.1` ber-bukti, keputusan **TANPA** `render.yaml`, bukti `NODE_ENV` runtime-only Render = `npm ci` aman, start `NODE_ENV=production npm start`, health `/api/health` 200), `docs/ai/{CURRENT_STATE,TASK_QUEUE}.md`.

**Changed:** Audit A–D fase 3: git bersih HEAD=`375abeb`, **belum ada remote**; Node lokal v22.23.1 (tersuji dgn 456+40 test) vs default Render baru **24.21.0** (docs `node-version`) → wajib set `NODE_VERSION=22.23.1`; `tsx` devDependency **aman** karena Render set `NODE_ENV=production` runtime-only (docs `environment-variables`); runtime mode production teruji: health **200**, root 200, bind `0.0.0.0`; secret scan tracked files **0 match**, `.env*`/log bersih. **Temuan keputusan user:** 31 file laporan operasional asli + 15 screenshot QA ter-track di repo (aman hanya bila repo Private; golden test bergantung `Load Sample.txt`). Tidak ada push, tidak ada key, tidak ada deploy.

**Why:** Perintah user — audit & rekomendasi saja; berhenti menunggu konfirmasi.

**Test:** hanya pemeriksaan ulang (tanpa ubah kode): health/root 200 via `NODE_ENV=production npm start`; test suite tidak dijalankan ulang karena tidak ada perubahan kode sejak baseline Phase 2 (456 PASS + 40/40, `tsc` clean, build OK).

---

## 2026-10-13 · PHASE-2 · Audit kesiapan deployment (keputusan Render Free) — tanpa deploy

**Files:** `docs/ai/DEPLOYMENT_GUIDE.md` (§0 baru: keputusan berbasis bukti + tabel perbandingan + draft `render.yaml` + langkah manual; §7 lama ditandai referensi), `docs/ai/{CURRENT_STATE,AI_HANDOFF,TASK_QUEUE}.md`.

**Changed:** Audit runtime dari kode (Express Node penuh: fs/sendFile statis, 4 API routes, tanpa SSR/DB/FS-write, env: PORT/NODE_ENV/GEMINI_*/TURNSTILE_*/RATE_LIMIT_*) + riset docs resmi 2026-10-13 (Render free 750 jam/bln, sleep 15 menit; Cloud Run butuh billing account; Workers 100k req/hari tapi Express tidak kompatibel tanpa porting; static Pages tak bisa API). Keputusan: **Render Free** — TIDAK ada perubahan kode/file konfigurasi yang dipasang, tidak ada dependency, tidak ada key, tidak ada deploy.

**Why:** Perintah user — Tahap 2 hanya readiness audit; berhenti sebelum perubahan besar.

**Test:** baseline rerun penuh: 9 suite 456 PASS/0 FAIL, hardening 40/40, build OK, tsc CLEAN.

---

## 2026-10-13 · PHASE-1 · Audit project + baseline + secret hygiene (tanpa perubahan fitur)

**Files:** `tests/gemini-hardening.test.ts` (hanya hygiene: literal dummy AIza-mention dibangun via concat — asersi redaksi UTUH), `docs/ai/{CURRENT_STATE,TEST_LOG}.md` (blok PHASE-1).

**Changed:** Audit lengkap phase-1 (git/branch/checkpoint; struktur aktual Vite+React+Express+server modul; `.gitignore`/`.env*`/bundle; scan histori commit) + baseline penuh: 9 suite 456 PASS, hardening 40/40, tsc CLEAN, lint:ox 0 err, build OK, bundel-scan 0 secret. Tidak ada dependency baru, tidak ada deploy, tidak ada perubahan semantic engine/dashboard.

**Why:** Perintah user — Tahap 1 saja sebelum lanjut; hygiene: hilangkan false-positive scanner pada literal dummy di test.

**Test:** lihat `TEST_LOG.md` blok "PHASE-1 AUDIT BASELINE" — semua hijau; checkpoint aman.

---

## 2026-10-13 · GEM-002 · Hardening Gemini backend + siap deployment gratis

**Files:**
- `server/gemini.ts` (**BARU**) — konfigurasi server-side env (`GEMINI_API_KEY/_MODEL/_ENABLED/_TIMEOUT_MS/_MAX_INPUT_CHARS/_MAX_OUTPUT_TOKENS/_MAX_RETRIES`), scope guard, structured output native SDK (`responseMimeType`+`responseSchema`, `@google/genai@2.24.0`), timeout AbortController + retry ≤1 (429/5xx), validator ketat (entity allow-list, enum type, clamp confidence, evidence `sourceSpan` harus substring teks asli), redaksi secret di log/error
- `server/security.ts` (**BARU**) — rate limit per-IP fixed window (bucket per limiter), Cloudflare Turnstile opsional dengan server-side verification fail-closed
- `server.ts` — refactor ke dua module di atas; kontrak endpoint & response TIDAK berubah (chat/extract/interpret/health); body limit 1MB; handler error JSON (perbaiki 413 yang sebelumnya bocorkan HTML stack path internal); `geminiConfigured` kini berarti key ada DAN di-enable; regex scope +`kelembapan`
- `tests/gemini-hardening.test.ts` (**BARU**) — 40 assert: scope non-report, switch privasi, validator anti-hallucination, redaksi secret
- `package.json` — script `test:gemini-hardening`
- `.env.example` — placeholder semua env (ganti template lama berisi `MY_GEMINI_API_KEY`)
- `docs/ai/DEPLOYMENT_GUIDE.md` — audit deployment gratis (Cloud Run default; Render free; static Pages/Vercel/Workers tidak答疑 tanpa arsitektur berubah) + smoke test sintetis + rollback

**Changed:**
Backend Gemini kini: model stab-terverifikasi (`gemini-3.8-flash` — dicek ke docs resmi, bukan asumsi), output tervalidasi keras (nilai tanpa evidence dibuang, entity haram diharamkan), switch privasi `GEMINI_ENABLED` (production default OFF — laporan tak dikirim ke Google sampai kebijakan disetujui), akses endpoint AI digate rate limit + Turnstile opsional, dan tetap local-first (tanpa key semuanya 503 graceful).

**Why:**
Permintaan user: integrasi Gemini aman (key secret server-side, bukan chatbot umum, fallback lokal tetap hidup) + siapkan deployment gratis tanpa rewrite project.

**Test:**
`test:gemini-hardening` 40 PASS/0 FAIL; smoke integrasi live (health 200, interpret tanpa-key 503 graceful, non-report 422, chat fallback deterministik, rate limit 20→429, body>1MB 413 JSON); 9 suite regression 456 PASS/0 FAIL; tsc clean; `lint:ox` 0 error; build OK; bundel-scan `dist/`+`src/` 0 match secret; view-check 10/10 JS errors NONE.

---

## 2026-10-10 · BUG-010/GLOW · Fix GlowCursor tidak pernah tampil

**Files:**
- `src/components/GlowCursor.tsx` — (1) listener `pointerenter` → `pointerover` (+ `pointerInside` di-set di `updatePointer`); (2) `pointData` Float32Array → plain Array
- `tests/glow-cursor-check.cjs`, `tests/glow-full-check.cjs` (BARU — QA glow permanen)
- `docs/ai/DEBUG_LOG.md` BUG-010, `TEST_LOG.md`, `CURRENT_STATE.md`

**Changed:**
Dua root cause: `pointerenter` tidak bubble → fade selalu 0; ogl 1.0.11
menolak Float32Array untuk uniform array (uPoints tak pernah terkirim ke GPU,
100+ warning). Trail kini terender, fade saat idle, tetap tidak ikut export.

**Why:**
User melaporkan efek tidak muncul; audit headless mengkonfirmasi kanvas
berubah piksel 0 byte.

**Test:**
glow-full-check 5 PASS; glow-cursor-check byte-compare berbeda (terender);
9 suite 456 PASS; tsc clean.

---

## 2026-10-10 · AUDIT · Re-verifikasi poin 20–24 Improvement 2 (tanpa perubahan kode)

**Files:** hanya `docs/ai/TEST_LOG.md` (blok audit baru) — TIDAK ada perubahan src.

**Changed:**
Audit bukti aktual (bukan klaim) untuk poin #20 GlowCursor, #21 Load Sample,
#22 AI architecture, #23 SemanticProvider, #24 regression. Semua DONE + TESTED.
Perbedaan corpus-vs-fixture yang minor (trailing tab di file corpus) dicatat
sebagai catatan, bukan bug.

**Why:**
User minta semua poin dicek ulang; aturan task DONE (TASK_QUEUE) melarang
implementasi ulang tanpa perubahan persalahan.

**Test:**
tsc clean; 9 suite 456 PASS / 0 FAIL; QA-001 19/19; mobile 6/6.

---

## 2026-10-08 · UI-001 · Fix overflow horizontal mobile 375px (51px → 0)

**Files:**
- `src/App.tsx` — grup tombol export toolbar: `flex items-center space-x-2` →
  `+ flex-wrap gap-y-2 min-w-0`
- `src/dashboard/VisualDashboard.tsx` — footer banner: `flex items-center` →
  `+ flex-wrap justify-center max-w-full`; blok Manado `+ shrink-0`
- `src/components/WhatsAppExportModal.tsx` — footer banner modal `+ flex-wrap gap-1`
- `tests/mobile-375-check.cjs` (BARU — QA mobile permanen, 4 state × overflow check)

**Changed:**
Dua sumber overflow horizontal di 375px: (1) Right Controls toolbar export
(~390px melebihi viewport, tanpa wrap); (2) footer banner 4 kata korporat.
Keduanya kini wrap ke baris baru, bukan melebarkan dokumen.

**Why:**
Di ponsel/laptop window sempit, dokumen menggulir horizontal 51px — layout
mobile kini benar-benar 1 kolom tanpa geser samping.

**Test:**
`node tests/mobile-375-check.cjs` → 6 PASS / 0 FAIL (scrollWidth 375 == viewport
di semua state); tsc clean; validation 31, semantic2 35, golden-alpro 65 hijau.

---

## 2026-10-08 · QA-001 · Verifikasi visual UI & export otomatis (19 PASS)

**Files:**
- `tests/qa001-ui-export.cjs` (BARU — QA permanen: tema, font scale, dirty state, WhatsApp komposisi, A4 PDF, Cetak, .exporting)
- `tests/qa001-*.{png,pdf}` (bukti fisik: komposisi 1920×1108, PDF A4 2 hal.)
- `docs/ai/{TASK_QUEUE,TEST_LOG,CURRENT_STATE,CHANGELOG}.md`

**Changed:**
Menambah QA otomatis headless Chrome yang mengintersepsi download (anchor click
untuk data URL + URL.createObjectURL untuk jsPDF save yang pakai
MouseEvent dispatch). Menandai QA-001 & QA-002 DONE; membuka EXP-002
(optimasi ukuran PDF 31 MB → <5 MB).

**Why:**
QA-001 butuh bukti fisik export (bukan hanya "tidak error") — PNG/PDF kini
di-validasi magic bytes + ukuran + dimensi.

**Test:**
`node tests/qa001-ui-export.cjs` → 19 PASS / 0 FAIL; tsc clean; 9 suite tak
tersentuh (tidak ada perubahan src).

---

## 2026-10-05 · QA-001a · View check headless + favicon fix

**Files:** `tests/view-check.cjs` (**baru** — QA view permanen via puppeteer-core:
render, kolom 2, Generate/Load Sample, Next Fokus editorial, Exception panel,
debugger, dirty pill, tema → screenshot `tests/view-test-full.png`), `index.html` (favicon SVG inline).
**Changed:** Perbaiki path Chrome (forward slash), tambah favicon inline.
**Why:** QA-001 sebagian (view terverifikasi headless); 404 favicon bersih dari console.
**Test:** `node tests/view-check.cjs` → **10/10 OK, JS errors NONE**.

## 2026-10-04 · IMP2-001 · Semantic engine v2: observasi non-numerik (Improvement 2 #1–#7)

**Files:**
- `src/schema/types.ts` — `ObservationType` (QUANTITATIVE/STATUS/INCIDENT/CONDITION/FINDING/HAZARD/ACTION/PERSONNEL), `SemanticObservation.{observationType,site,room,reason}`, `ExecutiveFocus.exceptionItems`.
- `src/parser/semantic/naturalLanguageExtractor.ts` — `FactKind` baru (INCIDENT, CONDITION, FINDING, HAZARD, ACTION, STATUS, EQUIPMENT_REFERENCE), vocabulary + ekstraksi berlapis (`extractIncidentFact`, `extractConditionFact`, `extractHazardFact`, STATUS multi-unit, EQUIPMENT_REFERENCE), label map, room-heading guard.
- `src/parser/semantic/dashboardRegistry.ts` — **baru**: schema registry semantic type → section/card/visualization.
- `src/parser/validity/inputValidityGate.ts` — terima input kualitatif pendek (skor cue kualitatif).

**Changed:** Pipeline ekstraksi kini berlapis: cue makna (kebakaran/bahaya/kotor/monitoring/working) + konteks site/room/equipment, bukan hanya angka.
**Why:** Laporan tim banyak berisi temuan tanpa angka; "NEED VALUE" menolak informasi valid.
**Test:** `semantic2` 35 PASS baru; full regresi 9 suite hijau; tsc bersih.

## 2026-10-04 · IMP2-002 · Exception/Temuan bertipe + Next Fokus editorial

**Files:** `src/parser/masterParser.ts` (OBSERVATION_META tipe baru, `buildSemanticObservations` + observationType/site/room/reason, `buildExecutiveFocus` exception dari incident/hazard/finding/condition), `src/parser/semantic/actionTitle.ts` (**baru** — judul dari cue kalimat nyata), `src/dashboard/VisualDashboard.tsx` (NEXT FOKUS render `01/02/03` compact + badge, Exception panel bertipe).
**Changed:** Panel Exception diisi dari tipe semantik (bukan semua observasi); Next Fokus editorial.
**Why:** Req #13/#14 — hierarchy rapi tanpa hallucinate action.
**Test:** golden-alpro 65 PASS (asersi exception fault tetap match), golden 96 PASS.

## 2026-10-04 · IMP2-003 · Threshold reaktif AUTO/CUSTOM/RESET

**Files:** `src/parser/rules/thresholdReactive.ts` (**baru** — `recomputeThresholdStatuses` non-mutasi + `collectManualStatusPaths`), `src/parser/rules/thresholdEngine.ts` (override hooks), `src/App.tsx` (handler recompute setelah edit nilai, auto recompute saat threshold berubah).
**Changed:** Edit nilai → status/icon/warna ikut berubah; path `.status` override manual dilewati (CUSTOM) dan bisa di-RESET TO AUTO.
**Why:** Req #9 — override user tidak boleh rusak oleh recalculation tanpa alasan.
**Test:** demo runtime: RX -41 → ALERT; CUSTOM bertahan; RESET → ALERT. 9 suite hijau.

## 2026-10-04 · IMP2-004 · Export: A4 PDF, Cetak, Pilih Bagian, bersih

**Files:** `src/export/exportEngine.ts` (fungsi A4 PDF jspdf langsung download), `src/App.tsx` (tombol A4 PDF / "Cetak" → `window.print`), `src/components/WhatsAppExportModal.tsx` (state `selectedParts`/`partOrder`, `handleExportComposition` 1 gambar, checkbox Pilih Bagian + reorder ↑↓, font scale `.wa-capture --wafs`), `src/index.css` (`.exporting` sembunyikan edit marker; print CSS).
**Changed:** Export tidak lagi menangkap DOM dashboard apa adanya; container capture off-screen terpisah.
**Why:** Req #10/#11/#12 — PNG/PDF/print bersih, tanpa marker/debug/glow.
**Test:** tsc + presence check (demo 8 poin); visual QA = TASK QA-001 (belum).

## 2026-10-04 · IMP2-005 · Layout 2 kolom, debugger, dirty state, tema, font, glow

**Files:** `src/App.tsx` (LEFT raw+debugger / RIGHT dashboard, state `saveState` + debugger collapsible, toolbar dirty pill + Reset Presentation + preset font), `src/dashboard/VisualDashboard.tsx`, `src/components/DashboardSettingsPanel.tsx` (tab threshold AUTO/CUSTOM/RESET, font scale diperluas), `src/components/GlowCursor.tsx` + `.css` (**baru**), `src/index.css`.
**Changed:** Desktop split layout; debugger trace `span→context→entity→type→target→confidence→reason`; 10 tema; font Small→WhatsApp Large; GlowCursor overlay dari resource `mouse/` (lib `ogl` ditambahkan ke dependencies).
**Why:** Req #15–#20.
**Test:** tsc; `package.json` script `test:semantic2` ditambahkan.

## 2026-10-04 · IMP2-006 · SemanticProvider abstraction (backend)

**Files:** `src/services/semantic/semanticProvider.ts` (**baru** — kontrak + Local + Gemini + `interpretWithFallback`), `server.ts` (route `POST /api/semantic/interpret`: scope guard, prompt structured JSON, sanity filter type, 503 bila key kosong).
**Changed:** AI kini punya kontrak tunggal; key tetap server-side; tanpa key → fallback lokal graceful.
**Why:** Req #22/#23 — arsitektur `local engine + AI fallback`, bukan chatbot.
**Test:** curl endpoint → HTTP 503 graceful; 9 suite hijau.

## 2026-10-04 · IMP2-007 · Fix regresi semantic kecil

**Files:** `src/parser/semantic/naturalLanguageExtractor.ts`, `src/parser/masterParser.ts`.
**Changed:** (1) "Conv 3 fault" tidak lagi tersedot ekstraktor INCIDENT; (2) destinasi FUEL kembali ke kontrak v2; (3) equipment BMH tidak menyerap kata kondisi ("bmh kotor" → equip `BMH`, bukan `BMH KOTOR`); (4) heading "Rectifier 1" = context bukan data; EQUIPMENT_REF dibatasi PAC/AC.
**Why:** Regresi dari penambahan tipe baru — bug nyata saat jalankan 9 suite.
**Test:** full 9 suite hijau + tsc (456 PASS total).

## 2026-10-03 · IMP1-001..018 · Improvement 1 (V27) — ringkas

**Files besar:** `src/parser/recovery/textRecovery.ts` (separation `[ \t]` — fix baris tergabung lintas newline), `src/parser/masterParser.ts` (IGG scope, PFE multi-pair + V, On Duty, deriveSemanticNextFocus, consumed-lines), `naturalLanguageExtractor.ts` (heading/room/fuel guards), `thresholdEngine.ts` (band -40/+24), `App.tsx` + `VisualDashboard.tsx` + `WhatsAppExportModal.tsx` + `DashboardSettingsPanel.tsx` (always-editable, manualEdits persist, subtitle, Exception panel, UI cleanup), `src/fixtures/sampleReports.ts` (corpus ALPRO), `tests/golden-alpro.test.ts` (**baru**, 65 assert).
**Why:** 18 poin requirement Improvement 1.
**Test:** 8 suite hijau + tsc; golden ALPRO baru 65 PASS.

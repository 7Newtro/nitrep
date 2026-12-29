# TASK_QUEUE.md — Backlog Terstruktur

> Format: ID | PRIORITY | STATUS | TITLE. Status: `TODO` `IN_PROGRESS` `BLOCKED` `DONE` `SUPERSEDED`.
> **Jangan kerjakan task DONE kecuali ada regression.** Requirement baru → catat di sini SEBELUM implementasi.
> Terakhir diperbarui: **2026-10-13** (PHASE-4 salinan deploy tersanitasi DONE — root-commit c967d50, menunggu persetujuan push)

Prioritas: **P0** critical · **P1** high · **P2** normal · **P3** polish

---

## BACKLOG

### AUDIT-001 · P0 · DONE LOKAL (verifikasi hanya; tidak mengubah logika bisnis lain) (2026-12-30)
**Title:** Audit penuh file/folder, rumus, browser, dan situs live + perbaikan temuan
**Description:** Laporan `docs/ai/AUDIT_2026-12-30_FULL.md`. Perbaikan: health score alarm = 0; `aiBrain` import statis; dynamic sections mapping diterapkan; sanitasi key proto; PDF A4 1,4 MB; escape HTML export; header keamanan + API 404 JSON + body lampiran 8 MB + `gate()` endpoint tulis; cue `provider`/`based on` dipersempit; drawer menampilkan error; 4 suite test masuk `npm test`; `view-check.cjs` diperbarui; `npm audit fix` 0 kerentanan.
**Files:** lihat CHANGELOG 2026-12-30.
**Acceptance:** tsc 0; 27 suite 1011 PASS; build OK; QA browser hijau; audit 0. — **DIPENUHI LOKAL; BELUM PUSH/DEPLOY**

### AUD-101 · P1 · TODO
**Title:** Autentikasi/RBAC dan kebijakan retensi data server
**Description:** Endpoint baca/tulis (`/api/reports`, `/api/knowledge/*`, `/api/ai/contributions*`, `/api/attachments` POST/DELETE, `/api/ai/brain/*`) terbuka tanpa auth (hanya rate limit). Putuskan API key/reverse-proxy auth/RBAC + batas retensi `knowledge_retention.json` dan redaksi `/api/knowledge/save`. Butuh keputusan user.
**Files:** `server.ts`, `server/security.ts`, `server/knowledgeRetention.ts`, `docs/ai/DEPLOYMENT_GUIDE.md`.
**Acceptance:** akses tanpa kredensial ditolak; data tidak bocor; test regresi hijau.

### AUD-102 · P2 · TODO
**Title:** Budget timeout chat + pembersihan timer
**Description:** Live chat umum bisa 61,7 dtk karena timeout Gemini 60 dtk (min env) sebelum fallback; `Promise.race` tidak `clearTimeout` saat sukses (`chatAnswer`, `geminiDashboardMap`). Pakai AbortSignal/clearTimeout dan budget chat lebih pendek; verifikasi live terhadap model primer.
**Files:** `server/gemini.ts`, `server.ts`.
**Acceptance:** jawaban live < 30 dtk; fallback tetap bekerja; test hijau.

### AUD-103 · P2 · TODO
**Title:** Leaf allow-list `destinationPath` (A-008) + fallback OpenRouter untuk `/api/gemini/extract` (A-009)
**Description:** Validasi leaf & bentuk array/objek per path kanonikal; fallback extract ke OpenRouter bila Gemini gagal.
**Files:** `src/utils/dashboardMapping.ts`, `server.ts`, `server/gemini.ts`, `tests/dashboard-mapping.test.ts`.
**Acceptance:** path non-kanonik ditolak; extract tetap jalan saat Gemini mati; suite hijau.

### AUD-104 · P2 · TODO
**Title:** Pisahkan `unmatchedSegments` dari baris terpakai + atomic JSON store
**Description:** Sample ALPRO melaporkan 136 unmatched walau semua terpahami; pisahkan/beri nama field yang benar. `knowledgeStore`, `knowledgeRetention`, `aiContributionRegistry` tulis langsung (bukan temp+rename).
**Files:** `src/parser/masterParser.ts`, `server/*Store.ts`, `server/knowledgeRetention.ts`, `server/aiContributionRegistry.ts`.
**Acceptance:** jumlah unmatched mencerminkan baris tak terpakai; tulis JSON atomik; test hijau.

### AUD-105 · P3 · TODO
**Title:** Sinkronkan dokumen drift, PUE, dan hapus modul mati (DEAD-001)
**Description:** Perbaiki `docs/handover/*`, `AI_HANDOFF.md`, README (debugger, PUE, 456 PASS), putuskan PUE di dashboard atau hapus klaim; hapus modul tanpa importer.
**Files:** `docs/**`, `README.md`, modul DEAD-001.
**Acceptance:** dokumen cocok dengan UI/kontrak; grep importer 0 untuk modul dihapus; suite hijau.

### AI-003 · P0 · DONE (2026-12-18)
**Title:** Chat natural lintas provider (Gemini → OpenRouter → deterministik) + audit AI/agent
**Description:** Memperbaiki chat yang selalu jatuh ke template deterministik saat Gemini mati; menambah riwayat percakapan 8 turn; mengizinkan pertanyaan lanjutan berkonteks; prompt natural; output chat 1024 token; fallback lintas provider untuk dashboard mapping; balasan Gemini tercatat di knowledge/contribution registry; route orphans diperbaiki; nama model tidak dikirim di `/api/report/generate`. Panduan Render & audit lengkap ditulis.
**Files:** `server/gemini.ts`, `server/openrouter.ts`, `server.ts`, `server/knowledgeRetention.ts`, `server/aiBrain.ts`, `src/components/AiAssistantDrawer.tsx`, `docs/ai/{AI_MODEL_AGENT_AUDIT,RENDER_ACTIVATION_GUIDE,CHANGELOG,CURRENT_STATE,TASK_QUEUE,DEBUG_LOG,DEFECT_REGISTER}.md`, `.env.example`
**Acceptance:** tsc bersih; `npm test` exit 0; build OK; smoke lokal lolos; panduan Render lengkap tanpa secret. — **DIPENUHI (offline; live menunggu env Render)**

### B1-001 · P0 · DONE (2026-12-11)
**Title:** Hapus data karangan dari fallback chat AI
**Description:** `server.ts` `generateDeterministicAnswer` mengembalikan angka literal (solar 10.800 L, suhu 19.5 °C, CCTV 16/16, PFE 1200 mA) tanpa membaca laporan. Diganti `server/deterministicAnswer.ts` yang hanya menjawab dari `reportSummary`; `modelUsed` dihapus dari API + UI; pesan error jaringan netral. Test `tests/ai-fallback-integrity.test.ts` (45 assert) mengunci: tanpa laporan → tanpa angka; nilai hanya dari laporan; tidak ada literal lama.
**Files:** `server/deterministicAnswer.ts` (BARU), `server.ts`, `src/components/AiAssistantDrawer.tsx`, `tests/ai-fallback-integrity.test.ts` (BARU)
**Acceptance:** 45 PASS + seluruh suite lama hijau + `tsc` bersih. — **DIPENUHI**

### B1-002 · P1 · DONE (2026-12-11)
**Title:** Rate limit memakai identitas klien tepercaya
**Description:** Sebelumnya limiter membaca `x-forwarded-for` mentah (bisa dipalsukan). Sekarang `app.set('trust proxy', 1)` + `req.ip`; `createRateLimit()` diekspor untuk test. Test `tests/rate-limit.test.ts` (16 assert) membuktikan XFF berbeda pada IP sama tetap 429 dan bucket antar-IP terisolasi.
**Files:** `server.ts`, `server/security.ts`, `tests/rate-limit.test.ts` (BARU)
**Acceptance:** 16 PASS + endpoint lain tidak berubah. — **DIPENUHI**

### B1-003 · P1 · DONE (2026-12-11)
**Title:** Hapus AI engine browser yang tidak terpakai
**Description:** `initAiEngine()` dipanggil setiap Generate (mengunduh ±30 MB `Xenova/multilingual-e5-small` dari CDN) tetapi `classifySegmentsWithAi` tidak pernah dikonsumsi. Modul + worker dihapus; chunk `semanticAiWorker` tidak lagi dihasilkan build.
**Files:** `src/services/aiEngine.ts` (DIHAPUS), `src/ai/semanticAiWorker.ts` (DIHAPUS), `src/App.tsx`, `tests/v2.test.ts` (2 assert modul dihapus; invarian tetap)
**Acceptance:** nol referensi; build tanpa chunk worker; suite hijau. — **DIPENUHI**

### B1-004 · P1 · DONE (2026-12-11)
**Title:** Satu package manager + gerbang test agregat
**Description:** `pnpm-workspace.yaml`, `bun.lock`, `pnpm-lock.yaml` dihapus; npm + `package-lock.json` jadi acuan. `npm test` menjalankan 12 suite berantai dengan exit code nyata. `.npmrc` `legacy-peer-deps=true` diperlukan agar `npm ci` tidak ERESOLVE (lihat DEP-005).
**Files:** `package.json`, `.npmrc` (BARU), lockfile (dihapus/dipertahankan), `docs/ai/*`
**Acceptance:** `npm ci --dry-run` OK; `npm test` 555 PASS exit 0. — **DIPENUHI**

### DEP-005 · P1 · TODO
**Title:** Selesaikan konflik peer TypeScript 7 vs typescript-eslint 8
**Description:** `typescript-eslint@8` mensyaratkan peer `typescript >=4.8.4 <6.1.0`, proyek memakai `^7.0.2`. Saat ini ditambal `.npmrc legacy-peer-deps=true`. Opsi permanen: (a) turunkan TS ke versi yang didukung, (b) naikkan typescript-eslint ke versi yang mendukung TS 7, (c) hapus eslint/typescript-eslint (tidak dipakai script apa pun; `lint` = tsc, `lint:ox` = oxlint) — pilih setelah verifikasi `tsc` + build + suite.
**Files:** `package.json`, `.npmrc`, `.eslintrc`/`eslint.config.js`
**Acceptance:** `npm ci` tanpa `legacy-peer-deps` berhasil; `tsc` + build + `npm test` hijau.

### DEP-006 · P2 · TODO
**Title:** Hilangkan ketergantungan runtime pada devDependency `tsx`
**Description:** `start` = `tsx server.ts` sementara `tsx` ada di devDependencies; `npm ci --omit=dev` akan mematikan server. Opsi: pindahkan `tsx` ke dependencies, atau compile `server.ts` ke `dist-server/` saat build. Pindah versi lock perlu regenerasi (lihat DEP-005).
**Files:** `package.json`, `package-lock.json`, `docs/ai/DEPLOYMENT_GUIDE.md`
**Acceptance:** `NODE_ENV=production npm start` jalan tanpa devDependencies; health 200.

### AI-002 · P2 · TODO
**Title:** Putuskan nasib `semanticProvider` + `/api/semantic/interpret`
**Description:** `src/services/semantic/semanticProvider.ts` (253 baris) dan endpoint `/api/semantic/interpret` tidak punya konsumen; dokumentasi lama menyebutnya sebagai arsitektur utama. Pilih: hidupkan di pipeline fallback ambigu (dengan validasi parser yang sama) atau hapus beserta route + perbarui dokumentasi.
**Files:** `src/services/semantic/semanticProvider.ts`, `server.ts`, `docs/ai/PROJECT_ARCHITECTURE.md`
**Acceptance:** pilihan terdokumentasi; nol kode mati; suite hijau.

### SEC-003 · P1 · TODO
**Title:** Konsistenkan Turnstile (server fail-closed vs klien belum ada)
**Description:** Mengisi `TURNSTILE_SECRET_KEY` saat ini akan memblokir SEMUA endpoint AI (403) karena frontend tidak pernah mengirim `x-turnstile-token`. Pilih: implementasi widget klien + verifikasi, atau tandai eksplisit belum didukung + peringatan startup + field health.
**Files:** `server/security.ts`, `server.ts`, `src/`, `.env.example`, `docs/ai/DEPLOYMENT_GUIDE.md`
**Acceptance:** perilaku terdokumentasi dan tidak menimbulkan outage tak terduga.

### DEAD-001 · P2 · TODO
**Title:** Bersihkan modul mati yang tersisa
**Description:** `src/export/whatsappExport.ts` (stub tanpa capture), `src/parser/reconciliation/multiReportMerger.ts`, `src/parser/fuzzy/fuzzyMatcher.ts`, `src/parser/semantic/relationshipGraph.ts`, `src/references/referenceRegistry.ts` — nol importer. Hapus setelah verifikasi grep + suite hijau; perbarui dokumentasi.
**Files:** file tersebut + `docs/ai/PROJECT_ARCHITECTURE.md` + `docs/AI_DECISION.md`
**Acceptance:** grep importer 0; `tsc` + build + suite hijau.

### GEM-002 · P1 · DONE (2026-10-13)
**Title:** Hardening Gemini backend (secure integration + siap deployment gratis)
**Description:** Requirement user: integrasi Gemini AMAN via backend + persiapan deployment gratis. Yang dilakukan: (1) modul `server/gemini.ts` — config env (`GEMINI_API_KEY/_MODEL/_ENABLED/_TIMEOUT_MS/_MAX_INPUT_CHARS/_MAX_OUTPUT_TOKENS/_MAX_RETRIES`), retry ≤1 (429/5xx), timeout AbortController 20s, cap input 20.000 chars, output 2.048 tokens, structured output native SDK (`responseMimeType` + `responseSchema`, `@google/genai@2.24.0`), validator ketat (allow-list site/room/equipment, enum type, clamp confidence, **evidence requirement**: `sourceSpan` harus substring teks asli — nilai tanpa evidence dibuang), redaksi secret di log/error; (2) `server/security.ts` — rate limit per-IP fixed window (bucket per limiter, fix bug counter berbagi), Turnstile opsional server-side verification (fail-closed); (3) `server.ts` — refactor ke modul, kontrak endpoint & response TIDAK berubah, body 1MB, handler 412→413-500 **JSON** (sebelumnya bocorkan HTML stack path internal — find/perbaiki), `GEMINI_ENABLED` = sakelar privasi (production default OFF sampai kebijakan data disetujui); (4) model terngkap: `gemini-3.8-flash` **terverifikasi stable** di `ai.google.dev/gemini-api/docs/models` (2026-10-13) — bukan asumsi; regex scope +"kelembapan" spell varian; (5) test baru `tests/gemini-hardening.test.ts` (40 assert: scope non-report, switch privasi, validator, redaksi secret) + smoke integrasi live (503 graceful tanpa key, 422 scope, fallback deterministik chat, rate limit 20→429, 413 JSON); (6) audit deployment gratis di `DEPLOYMENT_GUIDE.md` §7 (Cloud Run recommended; Render free opsou; static Pages & Vercel & Workers peringatan wajar); (7) `.env.example` baru placeholder all safe.
**Dependency:** — (tanpa key, app tetap local-first)
**Files:** `server/gemini.ts` (BARU), `server/security.ts` (BARU), `server.ts` (refactor), `tests/gemini-hardening.test.ts` (BARU), `package.json` (script test), `.env.example`, `docs/ai/{DEPLOYMENT_GUIDE,CHANGELOG,TEST_LOG,CURRENT_STATE,TASK_QUEUE,AI_HANDOFF}.md`
**Acceptance:** frontend hanyaan memanggil backend; key tidak pernah keluar server (bundel-scan `dist/`+`src/` 0 match `GEMINI_API_KEY|AIza|generativelanguage`); non-report ditolak sebelum Gemini (40 test + smoke 422); rate limit hidup (20/min → 429); local engine tetap jalan penuh tanpa key (503 graceful); 9 suite regression 456 PASS — no break — view-check 10/10. — **DIPENUHI 2026-10-13**

### AI-001 · P2 · BLOCKED (tetap, diperbarui 2026-10-13)
**Title:** Aktifkan GeminiSemanticProvider end-to-end
**Description:** Infrastructure sekarang: `isGeminiReady()` = key ada DAN `GEMINI_ENABLED=true`. Tanpa key → hardening 40 PASS + fallback lokal penuh. Untuk aktivasi: (a) `GEMINI_API_KEY=<SERVER_SECRET>` di env/secret manager; (b) **keputusan privasi perusahaan**: switch `GEMINI_ENABLED=true` hanya setelah kebijakan penggunaan data Google (free-tier) & izin dikonfirmasi — uji dulu pakai data sintetis; (c) smoke test §6 DEPLOYMENT_GUIDE.
**Dependency:** API key + konfirmasi kebijakan data (saat ini dua-duanya belum ada)
**Files:** `.env` (user), `server/gemini.ts`, `server.ts`, `src/services/semantic/semanticProvider.ts`
**Acceptance:** input ambigu → fallback AI mengisi draft observation (di-translate & validasi parser frontend); tanpa key tetap 503 graceful. — **MENUNGGU USER**

### DEP-004 · P1 · DONE (2026-10-13) — PHASE-4
**Title:** Salinan deployment tersanitasi (tanpa data asli, riwayat Git baru)
**Description:** Salinan terpisah `V27-DEPLOY` (di luar project asli): tanpa `.git` asli, corpus 31 laporan asli, 15 screenshot, `docs/REPORT_ANALYSIS.md`, log. 7 fixture sintetis dibuat (format/typo/hierarchy identik; nilai teknis, tanggal, ticket, GPS, plat, nama personil semua milik sendiri — pemetaan di `TEST_LOG.md` blok SANITIZED DEPLOY FIXTURE). `MASTER_SAMPLE` diganti. Assertion direbasis (jumlah & jenis identik) pada `golden-alpro`, `realtalk`, `fixture`. Riwayat baru: root-commit `c967d50`, 101 file, tanpa remote, secret/PII scan 0.
**Files:** 7 txt fixture, `src/fixtures/sampleReports.ts`, `tests/{golden-alpro,realtalk,fixture}.test.ts`, docs (di salinan).
**Acceptance:** 9 suite 456 PASS + hardening 40/40, tsc clean, build OK, health 200, tree asli utuh (git status kosong). — **DIPENUHI 2026-10-13**

### GIT-002 · P2 · IN_PROGRESS (menunggu konfirmasi user — PHASE-2 selesai 2026-10-13)
**Title:** Deploy gratis via **Render Free** (keputusan Tahap 2; Cloud Run = cadangan bila butuh no-sleep)
**Description:** Audit kesiapan deploy selesai (bukti: DEPLOYMENT_GUIDE §0): stack = Vite SPA + Express Node penuh (tanpa SSR/DB/FS-write, export client-side) → Render kompatibel penuh tanpa perubahan kode; Workers/Vercel/Pages butuh porting/adapter — ditolak. Render Free: 750 jam/bln, sleep 15 menit, bandwidth 5 GB, $0, tanpa kartu. Konfigurasi required: TIDAK ADA file wajib (opsional render.yaml draft di §0); env NODE_VERSION=22; JANGAN isi GEMINI_API_KEY/GEMINI_ENABLED pada deploy pertama; catatan runtime: jangan `npm ci --omit=dev` (tsx devDep = runtime).
**Dependency:** ~~keputusan data laporan asli~~ SELESAI via DEP-004 (salinan tersanitasi — corpus asli TIDAK perlu masuk repo). Tersisa: akun GitHub + Render (manual user) + konfirmasi push.
**Files:** TIDAK ada file konfigurasi baru (render.yaml tidak jadi — dashboard cukup); salinan = `V27-DEPLOY`.
**Acceptance:** health 200 + smoke test §9 semuanya jujur + tanpa secret; bukti URL live (belum sampai sini).

### GIT-001 · P0 · DONE (2026-10-05)
**Title:** Commit seluruh perubahan Improvement 1 + 2
**Description:** Sejak baseline `136233c` semua kerja belum di-commit (17 modified + 13 untracked). Risiko kehilangan kerja bila sesi/PC bermasalah. **Selesai:** 1 commit menggabungkan Improvement 1+2, memory system docs/ai/, QA view-check, corpus. Secret-scan bersih sebelum commit.
**Dependency:** —
**Files:** seluruh perubahan di `git status`
**Acceptance:** `git status` bersih setelah commit; message conventional (`feat(semantic): ...`, `fix(export): ...`). JANGAN commit secret (`.env` sudah di-ignore).

### QA-001 · P1 · DONE (2026-10-08)
**Title:** Verifikasi visual UI & export di browser
**Description:** Terverifikasi otomatis via headless Chrome (`tests/qa001-ui-export.cjs`, 19 PASS / 0 FAIL) + bukti fisik: PNG komposisi WA 1920×1108, PDF A4 2 halaman, screenshot tema/font. Temuan: PDF 31 MB (pixelRatio 2 × dashboard panjang) → dicatat jadi EXP-002 (P3).
**Dependency:** GIT-001 (opsional), `npm run dev`
**Files:** `tests/qa001-ui-export.cjs` (baru, QA permanen), bukti `tests/qa001-*.{png,pdf}`
**Acceptance:** 8 poin Improvement 2 terverifikasi otomatis; checklist interaksi manusia tersisa minimal (lihat `docs/ai/TEST_LOG.md` §5). — **DIPENUHI 2026-10-08**

### EXP-002 · P3 · TODO
**Title:** Optimasi ukuran A4 PDF export (~31 MB → target <5 MB)
**Description:** `exportDashboardA4Pdf` memakai toPng pixelRatio 2 + PNG lossless untuk dashboard panjang → PDF 31 MB. Opsi: pixelRatio adaptif, JPEG quality 0.9, atau kompresi jsPDF.
**Dependency:** —
**Files:** `src/export/exportEngine.ts`
**Acceptance:** PDF tetap terbaca jelas di print; ukuran <5 MB; QA-001 tetap hijau.

### QA-002 · P2 · DONE (2026-10-08)
**Title:** E2E browser test untuk export & tema
**Description:** Terwujud sebagai `tests/qa001-ui-export.cjs` (menggantikan `browser.e2e.cjs` yang usang — asumsinya pre-Improvement-2): menangkap 1 gambar komposisi WA, A4 PDF (blob hook), print, tema, font scale, dirty state.
**Dependency:** QA-001
**Files:** `tests/qa001-ui-export.cjs`
**Acceptance:** Test berjalan hijau (19 PASS), artefak tersimpan. — **DIPENUHI 2026-10-08**

### AI-001 · P2 · BLOCKED
**Title:** Aktifkan GeminiSemanticProvider end-to-end
**Description:** Isi `GEMINI_API_KEY` di `.env` → uji `/api/semantic/interpret` mengembalikan observations JSON valid untuk input ambigu. Jangan pasang Gemini ke seluruh app sebelum semantic contract stabil (keputusan DEC-007).
**Dependency:** API key tersedia (saat ini kosong)
**Files:** `.env`, `server.ts`, `src/services/semantic/semanticProvider.ts`
**Acceptance:** input ambigu → fallback AI mengisi draft observation; tanpa key tetap 503 graceful.

### SEM-001 · P2 · TODO
**Title:** Perkaya vocabulary semantic dari corpus
**Description:** Jalankan `npm run analyze:reports` untuk update `docs/REPORT_ANALYSIS.md`, tambah alias typo berulang ke knowledge layer bila ditemukan pola baru.
**Dependency:** —
**Files:** `src/parser/vocabulary/*`, `docs/REPORT_ANALYSIS.md`
**Acceptance:** 9 suite tetap hijau; analisis corpus diperbarui.

### UI-001 · P3 · DONE (2026-10-08)
**Title:** Review responsif mobile layout 2 kolom
**Description:** Ditemukan & diperbaiki overflow horizontal 51px di 375px: (1) grup tombol export toolbar kanan tanpa flex-wrap → `flex-wrap gap-y-2 min-w-0`; (2) footer banner 4 kata (INTEGRITY·…) tanpa wrap → `flex-wrap max-w-full` di VisualDashboard + WA modal footer. Struktur layout (grid-cols-1 lg:grid-cols-12) sudah benar sejak awal.
**Dependency:** QA-001 (DONE)
**Files:** `src/App.tsx`, `src/dashboard/VisualDashboard.tsx`, `src/components/WhatsAppExportModal.tsx`, `tests/mobile-375-check.cjs` (baru, QA permanen)
**Acceptance:** scrollWidth == 375 di 4 state (landing, dashboard, modal WA, settings) — 6 PASS / 0 FAIL; tsc clean; regresi validation/semantic2/golden-alpro hijau. — **DIPENUHI 2026-10-08**

### DOC-001 · P3 · DONE
**Title:** Memory system (docs/ai/)
**Description:** 12 file konteks permanen agar AI/CLI baru bisa lanjut tanpa chat history. README dapat pointer §0.
**Files:** `docs/ai/*`, `README.md`
**Acceptance:** 12 file terisi kondisi nyata (bukan template kosong); README menunjuk AI_HANDOFF.md. — **DIPENUHI 2026-10-04**

---

## HISTORY (DONE — disimpan, jangan diulang)

| ID | Pri | Title | When |
|---|---|---|---|
| IMP1-001..018 | P1 | Improvement 1 (V27): 18 poin parser/UI/threshold/golden | 2026-10-03 |
| SEM-100 | P1 | Tipe observasi non-numerik + registry | 2026-10-04 |
| SEM-101 | P1 | Ekstraksi berlapas + binding context | 2026-10-04 |
| SEM-102 | P1 | Validity gate menerima input kualitatif | 2026-10-04 |
| SEM-103 | P1 | Test wajib 4 input (`tests/semantic2.test.ts`) | 2026-10-04 |
| SEM-104 | P1 | Dashboard schema registry + action title | 2026-10-04 |
| EXP-100 | P1 | Threshold reaktif AUTO/CUSTOM/RESET (`thresholdReactive.ts`) | 2026-10-04 |
| EXP-101 | P1 | A4 PDF langsung + Cetak print dialog | 2026-10-04 |
| EXP-102 | P1 | WhatsApp Pilih Bagian Export + 1 gambar | 2026-10-04 |
| EXP-103 | P1 | Edit marker/debugger/GlowCursor keluar dari export | 2026-10-04 |
| UI-100 | P1 | Layout 2 kolom + debugger collapsible | 2026-10-04 |
| UI-101 | P2 | Dirty state Unsaved/Saving/Saved + Reset Presentation | 2026-10-04 |
| UI-102 | P2 | Next Fokus editorial 01/02/03 | 2026-10-04 |
| UI-103 | P2 | 10 tema profesional + font scale Small→WhatsApp Large | 2026-10-04 |
| UI-104 | P2 | GlowCursor dari resource `mouse/` (ogl, overlay UI-only) | 2026-10-04 |
| AI-100 | P1 | SemanticProvider abstraction (Local/Gemini server-side) | 2026-10-04 |
| QA-100 | P1 | Regresi 9 suite + tsc — semua hijau | 2026-10-04 |

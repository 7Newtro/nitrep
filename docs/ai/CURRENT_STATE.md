# CURRENT_STATE.md — Kondisi Project SAAT INI

> **File paling penting.** Baca ini untuk tahu apa yang harus dilakukan.
> Update SETIAP akhir sesi dan SETIAP checkpoint milestone.
> Terakhir diperbarui: **2026-12-11** (BATCH 1 selesai)

---

```
CURRENT PHASE    : BATCH 1 — INTEGRITAS & STABILISASI (DONE, 2026-12-11)
CURRENT OBJECTIVE: MENUNGGU ARAHAN USER untuk Batch 2 (lihat NEXT EXACT ACTION)
STATUS           : STABLE — 12 suite 555 PASS / 0 FAIL, tsc CLEAN, build OK,
                   production-mode lokal: /api/health 200 + root 200
```

## BATCH 1 (2026-12-11) — DONE + VERIFIED

Berbasis audit eksternal (AUD-01, AUD-03, AUD-04, AUD-06/07). Tidak ada perubahan pada
parser, threshold band, fixture/corpus, atau asersi golden.

1. **AUD-01 (P0) — fallback chat tidak lagi mengarang data.** `server.ts` tidak lagi memuat
   `generateDeterministicAnswer` dengan angka literal. Modul baru `server/deterministicAnswer.ts`
   HANYA menjawab dari `reportSummary` sesi; menjawab jujur bila data tidak ada. `modelUsed`
   dihapus dari respons dan dari UI drawer; pesan error jaringan tidak lagi mengklaim status.
   Test baru `tests/ai-fallback-integrity.test.ts` (45 assert).
2. **AUD-04 (P1) — identitas rate limit benar.** `app.set('trust proxy', 1)`; limiter memakai
   `req.ip` (bukan XFF mentah). `createRateLimit()` diekspor untuk test. Test baru
   `tests/rate-limit.test.ts` (16 assert, termasuk bukti XFF tidak bisa dipakai bypass).
3. **AUD-03 (P1) — AI browser 30 MB dihapus.** `src/services/aiEngine.ts` + `src/ai/semanticAiWorker.ts`
   dihapus (nol konsumen; `classifySegmentsWithAi` tidak pernah dipanggil). Pemanggilan
   `initAiEngine()` di `App.tsx` dihapus. Build tidak lagi menghasilkan chunk `semanticAiWorker`.
4. **AUD-06/07 (P1) — dependency manager tunggal.** `pnpm-workspace.yaml` dan `bun.lock` dihapus;
   `pnpm-lock.yaml` dihapus; **npm** = satu-satunya (`package-lock.json`). `.npmrc` menambahkan
   `legacy-peer-deps=true` karena peer `typescript-eslint@8` tidak mendukung TS 7 (tanpa flag ini
   `npm ci` GAGAL — termasuk pada build Render). Script `npm test` agregat ditambahkan.
5. **Konsekuensi test:** `tests/v2.test.ts` 79 → 77 assert (2 assert khusus modul AI yang dihapus;
   invarian deterministik tetap diuji). Total: **555 PASS** (sebelumnya 456 + 40).

**Bukti verifikasi (dijalankan 2026-12-11):** `npx tsc --noEmit` bersih; `npm run build` OK
(chunk utama 927.89 kB, tanpa chunk semanticAiWorker); `npm test` 555 PASS exit 0;
`npm ci --dry-run` OK dengan `.npmrc`; `NODE_ENV=production PORT=3100 npm start` → health 200, root 200.

**Belum dikerjakan (tetap TODO):** DEP-005 (peer typescript-eslint vs TS 7), DEP-006 (`tsx` masih
runtime devDependency), AI-002 (semanticProvider + `/api/semantic/interpret` masih mati), SEC-003
(Turnstile belum punya klien), dead modules lain (whatsappExport stub, dll.), a11y, security headers,
PDF size, auth/persistence.

---

### Riwayat fase sebelumnya

```
CURRENT PHASE    : PHASE-4 SELESAI — SALINAN DEPLOY TERSANITASI "V27-DEPLOY" root-commit c967d50 (2026-10-13)
CURRENT OBJECTIVE: MENUNGGU PERSETUJUAN user sebelum buat repo GitHub Private / push (belum ada remote)
STATUS           : STABLE — salinan hijau penuh: 9 suite 456 PASS, hardening 40/40, tsc clean, build OK, health 200, secret/PII scan 0
```

> **CATATAN SALINAN INI:** repo ini adalah snapshot DEPLOYMENT — corpus 31 laporan asli,
> 15 screenshot QA, dan `docs/REPORT_ANALYSIS.md` TIDAK ikut; fixture = 7 file sintetis
> (format identik, nilai/identitas diganti — pemetaan: `TEST_LOG.md` blok
> "SANITIZED DEPLOY FIXTURE"). Riwayat Git BARU (root-commit), tanpa commit lama.
> Project asli (V27) tidak berubah — memory & corpus asli tetap di sana.

> **Untuk AI/CLI baru:** jangan memulai task baru tanpa arahan user.
> Baca urutan startup di `AI_HANDOFF.md`, lalu tunggu instruksi.
> Jika user memberi requirement baru → catat dulu ke `TASK_QUEUE.md` (non-trivial).

## COMPLETED

**Improvement 1 (V27) — 18 poin, DONE + TESTED:**
- Parser fix lintas-newline (textRecovery separation `[ \t]`), heading guard,
  room leak, IGG scope-based, PFE multi-pair + sign-agnostic, On Duty contains-based,
  Next Fokus semantic (`deriveSemanticNextFocus`), consumed-lines site condition.
- Threshold RX/TX band **-40..+24 dBm**; PFE current -1350..-1050.
- UI: always-editable, manualEdits persist lintas regenerate, Exception/Temuan
  panel, subtitle baru, AI status disembunyikan.
- Load Sample = corpus ALPRO asli; test `test:golden-alpro` (65 assert).

**Improvement 2 — 24 poin, DONE + TESTED (2026-10-04):**
- **SEM (semantic):** tipe observasi non-numerik `INCIDENT/CONDITION/HAZARD/
  FINDING/ACTION/STATUS/EQUIPMENT_REFERENCE` + `ObservationType` di types.ts;
  ekstraksi berlapis multi-cue di `naturalLanguageExtractor.ts`; dashboard schema
  registry `src/parser/semantic/dashboardRegistry.ts`; action title editorial
  `src/parser/semantic/actionTitle.ts`; validity gate menerima input kualitatif.
- **TEST wajib 4 input** (`tests/semantic2.test.ts`, 35 PASS): MMR/PAC reference,
  kebakaran→INCIDENT, kelembapan→HAZARD tanpa % karangan, BMH kotor→FINDING.
- **EXP (export):** A4 PDF langsung download (jspdf), "Cetak" → print dialog,
  WhatsApp **Pilih Bagian Export** (checkbox + reorder ↑↓ + 1 gambar komposisi),
  font scale export via `--wafs`, edit marker disembunyikan saat export
  (`.exporting` di index.css), debugger/GlowCursor tidak ikut export.
- **UI:** layout desktop LEFT raw report / RIGHT dashboard, debugger collapsible
  (span→context→entity→type→target→confidence→reason), dirty state
  Unsaved/Saving/Saved, Reset Presentation, Next Fokus editorial `01/02/03`,
  10 tema profesional, font scale Small→WhatsApp Large, GlowCursor (ogl) overlay.
- **AI:** `src/services/semantic/semanticProvider.ts` (LocalSemanticProvider +
  GeminiSemanticProvider) + endpoint backend `/api/semantic/interpret`
  (key server-side, structured JSON, graceful 503 → fallback lokal).

## IN PROGRESS

- (tidak ada — lihat TASK_QUEUE untuk backlog TODO)

## BLOCKED

- **Aktifasi Gemini (AI-001/GEM-002.f) masih menunggu keputusan dua hal dari user:**
  (1) `GEMINI_API_KEY` di env/secret manager (belum ada); (2) **switch privasi**
  `GEMINI_ENABLED=true` — mewakili konfirmasi kebijakan penggunaan data Google
  & izin perusahaan. Tanpa keduanya, LocalSemanticProvider bekerja penuh
  (BUKAN bug — arsitektur local-first; teks laporan TIDAK dikirim ke Google).

## KNOWN BUGS

- Tidak ada bug aktif yang diketahui (per 2026-10-05).
- QA-001 SEBAGIAN: view terverifikasi headless (`tests/view-check.cjs` → 10/10 OK,
  JS errors NONE, 2026-10-05); interaksi manual (export/PDF/print/theme/threshold)
  masih perlu dilihat manusia — checklist di `docs/ai/TEST_LOG.md` §5.
- Favicon 404 sudah diperbaiki (SVG inline di `index.html`).

## NEXT EXACT ACTION

```
STATUS: PHASE-4 (salinan deploy tersanitasi) SELESAI 2026-10-13 — LIHAT SALINAN INI.
Lokasi salinan: <DRIVE>:\My Project\Dashboard NIT Reporting\V27-DEPLOY (di luar project asli).
root-commit: c967d50 (riwayat BERSIH — tanpa laporan/screenshot/secret dalam satu commit manapun).
VERIFIED: 9 suite 456 PASS | hardening 40/40 | tsc CLEAN | build OK | /api/health 200
          | secret scan 0 | PII scan 0 | 7 fixture sintetis | 101 file ter-commit | remote BELUM ada.

MENUNGGU PERSETUJUAN user sebelum langkah berikut:
1. Buat repo GitHub Private (manual user) → `git remote add` → `git push -u master` (Phase 5).
2. Setelah itu: Render Web Service per DEPLOYMENT_GUIDE §0/§5 (NODE_VERSION=22.23.1,
   build `npm ci && npm run build`, start `NODE_ENV=production npm start`, health `/api/health`,
   TANPA GEMINI_API_KEY / GEMINI_ENABLED pada deploy pertama).

Catatan penting salinan: `node_modules` hanya JUNCTION lokal (tidak ikut git) —
pada mesin lain jalankan `npm ci` sebelum test/build.
```

## LAST SUCCESSFUL TEST

```
DATE : 2026-10-10 (BUG-010 glow fix)
CMD  : node tests/glow-full-check.cjs + 9 suite + npx tsc --noEmit
RESULT: glow 5/5 PASS (render, idle fade, hidden saat export, luar dashboard,
  no JS errors) | 9 suite 456 PASS | tsc CLEAN
DATE : 2026-10-10 (audit poin 20–24)
CMD  : npx tsc --noEmit + npm run test:semantic2
       + node tests/qa001-ui-export.cjs + node tests/view-check.cjs
RESULT: semantic2 35 PASS | QA-001 19/19 | view 10/10 | tsc CLEAN
  Audit proof for poin 20–24: TEST_LOG.md blok "AUDIT RE-VERIFICATION"
DATE : 2026-10-08 (UI-001 mobile 375px)
CMD  : node tests/mobile-375-check.cjs + npx tsc --noEmit
       + regression validation/semantic2/golden-alpro
RESULT: 6 PASS / 0 FAIL — scrollWidth 375 == viewport di 4 state
  (landing, dashboard, modal WA, settings); overflow 51px → 0
  Fix: flex-wrap toolbar export + footer banner (App.tsx, VisualDashboard,
  WhatsAppExportModal); QA tool baru tests/mobile-375-check.cjs
DATE : 2026-10-08 (QA-001)
CMD  : node tests/qa001-ui-export.cjs (headless Chrome, server :3000)
RESULT: 19 PASS / 0 FAIL
  Dashboard ALPRO | Tema Midnight Blue + Dark Industrial | Font 150%
  Editable + Unsaved→Saved | Pilih Bagian Export 2 bagian
  PNG komposisi 1920×1108 (227 KB) | PDF A4 2 halaman (31 MB → EXP-002)
  Cetak → window.print() | .exporting hide marker | no JS errors
DATE : 2026-10-05
CMD  : npx tsc --noEmit + 9 suite via npm run test:*
       + node tests/view-check.cjs (headless view QA)
RESULT:
  validation 31 PASS | fixture 19 PASS | semantic 29 PASS
  semantic2 35 PASS  | real 25 PASS    | golden 96 PASS
  golden-alpro 65 PASS | v2 79 PASS    | master 77 PASS
  TOTAL: 456 PASS, 0 FAIL — tsc CLEAN
VIEW : 10/10 OK, JS errors NONE (screenshot: tests/view-test-full.png)
SERVER: npm run dev → root HTTP 200, /api/health OK
```

## LAST MODIFIED FILES (2026-10-04, belum di-commit)

Modified: `package.json`, `server.ts`, `src/App.tsx`,
`src/components/{DashboardSettingsPanel,WhatsAppExportModal}.tsx`,
`src/dashboard/VisualDashboard.tsx`, `src/export/exportEngine.ts`,
`src/fixtures/sampleReports.ts`, `src/index.css`, `src/parser/masterParser.ts`,
`src/parser/recovery/textRecovery.ts`, `src/parser/rules/thresholdEngine.ts`,
`src/parser/semantic/naturalLanguageExtractor.ts`,
`src/parser/validity/inputValidityGate.ts`, `src/schema/types.ts`
(+ 2026-10-05: `index.html` favicon SVG, `README.md` §0 pointer ke docs/ai)

New: `tests/view-check.cjs` (QA view headless),
`src/components/GlowCursor.{tsx,css}`,
`src/parser/rules/thresholdReactive.ts`,
`src/parser/semantic/{actionTitle,dashboardRegistry}.ts`,
`src/services/semantic/semanticProvider.ts`,
`tests/{golden-alpro,semantic2}.test.ts`,
corpus `contoh inputan laporan tim/Load Sample.txt` (+3 file), `mouse/`

Docs: `docs/ai/*` (memory system ini)

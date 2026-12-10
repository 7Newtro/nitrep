# PROJECT_ARCHITECTURE.md — Arsitektur Aktual

> Sinkron dengan source code (2026-10-04). Jangan dokumentasikan yang belum ada.

---

## 1. FRONTEND (SPA)

- **Apa:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4.
- **Di mana:** `index.html` → `src/main.tsx` → `src/App.tsx` (root, ~860 baris).
- **Input:** textarea RAW REPORT (kolom kiri desktop), tombol Generate / Load Sample / Cetak.
- **Output:** dashboard kanonikal (kolom kanan), panel settings/tools/export.
- **Dependency:** parser via `parseRawOperationalReport`, export engine, html-to-image.
- **Risiko:** `App.tsx` adalah file terbesar — perubahan harus hati-hati (regresi UI).

## 2. BACKEND (Express)

- **Apa:** `server.ts` — dev server (mount Vite middleware), production (serve `dist/`), proxy AI server-side.
- **Port:** 3000 (env `PORT`).
- **API routes:**
  - `GET /api/health` — status + flag `geminiConfigured` (bukan secret).
  - `POST /api/gemini/extract` — fallback ekstraksi AI (field `text`), scope-guard, structured facts.
  - `POST /api/gemini/chat` — asisten pertanyaan operator (scope-guard, ada jawaban deterministik fallback).
  - `POST /api/semantic/interpret` — **SemanticProvider backend** (Improvement 2): raw report → structured observations JSON. 503 bila key kosong.
- **Input/Output:** JSON. Output selalu structured — tidak pernah HTML/template.
- **Dependency:** `@google/genai`, `dotenv`.
- **Risiko:** jangan panggil Gemini tanpa scope guard (kuota/penyalahgunaan).

## 3. SEMANTIC ENGINE (jantung — deterministik lokal)

- **Apa:** memahami teks bebas → `ExtractedFact[]` bertipe.
- **Di mana:**
  - `src/parser/masterParser.ts` (~1650 baris) — pipeline utama `parseRawOperationalReport`.
  - `src/parser/semantic/naturalLanguageExtractor.ts` — `FactKind` (termasuk INCIDENT/CONDITION/HAZARD/FINDING/ACTION/STATUS/EQUIPMENT_REFERENCE), vocabulary, ekstraksi berlapis, `ExtractionContext`.
  - `src/parser/semantic/dashboardRegistry.ts` — schema registry semantic→dashboard target.
  - `src/parser/semantic/actionTitle.ts` — judul action Next Fokus dari cue nyata.
  - `src/parser/vocabulary/siteRegistry.ts` — site/alias canonical.
- **Input:** raw text + `ExtractionContext` (docSite/currentSite/currentRoom).
- **Output:** `CanonicalReportState` (state kanonikal dashboard).
- **Dependency:** textRecovery, validityGate, thresholdEngine.
- **Risiko:** edit di sini paling berdampak — WAJIB jalankan 9 suite test.

## 4. TEXT RECOVERY & VALIDITY

- `src/parser/recovery/textRecovery.ts` — penyelarasan baris; **separation rules pakai `[ \t]`, BUKAN `\s*`** (akar bug lama: baris tergabung lintas newline). Asterisk mid-line hanya `[ \t]+\*[ \t]+`.
- `src/parser/validity/inputValidityGate.ts` — skor validitas input; menerima input kualitatif pendek ("kebakaran cls kauditan") di atas threshold.

## 5. CONTEXT ENGINE

- **Apa:** menentukan site/room/equipment yang sedang dibicarakan per segmen.
- **Di mana:** `extractDocumentContext` (dalam naturalLanguageExtractor) + binding di masterParser.
- **Aturan:** inheritance site level-dokumen HANYA untuk laporan single-site (anti leakage); multi-site per-section. Consumed-lines site condition (`extractSiteConditionFromLines` → Set) mencegah duplikasi.
- **Risiko:** kebocoran konteks antar-room/site = bug historis — jangan longgarkan guard.

## 6. THRESHOLD ENGINE

- `src/parser/rules/thresholdEngine.ts` — `GLOBAL_DEFAULTS`, `THRESHOLD_REGISTRY`, `resolveThreshold`, `evaluateThresholdValue`; user override via localStorage (`setUserThresholdOverride` / `removeUserThresholdOverride`).
- `src/parser/rules/thresholdReactive.ts` (Improvement 2) — `recomputeThresholdStatuses(state, manualStatusPaths)` **murni/non-mutasi**: recompute semua status (siteCondition, optical, PFE); path `.status` yang di-override manual DILEWATI (CUSTOM), sehingga override tidak rusak; `collectManualStatusPaths`.
- **Band RX/TX: -40..+24 dBm** (warning di -35/-44 dsb. per registry).
- **Risiko:** jangan ubah band tanpa sign-off user (kontrak dikunci golden test).

## 7. STATE MANAGEMENT

- **State kanonikal:** `CanonicalReportState` (`src/schema/types.ts`) — hasil parser, regenerate setiap Generate.
- **Presentation state:** `manualEdits: Record<string, unknown>` di `src/App.tsx` — persist lintas regenerate (di-apply via `applyManualEdits`; direset hanya oleh handleClear/handleRebuildFromReport) + `editedPaths` untuk status override.
- **Dirty state:** `saveState: Unsaved → Saving → Saved`, tombol Reset Presentation.
- **Semantic vs presentation terpisah** — jangan dicampur (keputusan DEC-004).
- **Storage:** session-only (tidak ada DB) — lihat `docs/ASSUMPTIONS.md` §4.

## 8. DASHBOARD (Visual)

- `src/dashboard/VisualDashboard.tsx` (~1350 baris) — kartu, badge selalu clickable, panel EXCEPTION/TEMUAN, NEXT FOKUS editorial (`01/02/03`), scope pill.
- `src/components/DashboardSettingsPanel.tsx` — tab tema (10 tema), font (Small→WhatsApp Large), threshold (AUTO/CUSTOM/RESET TO AUTO), visibility section.
- **Theme:** `DashboardTheme` union di `src/schema/types.ts` (PROFESSIONAL, ENGINEERING, LIGHT, DARK, MONO, CUSTOM, REFERENCE_EXECUTIVE, REFERENCE_ENGINEERING, DARK_INDUSTRIAL, dst).
- **Risiko:** render besar — jangan inline logika semantic di sini; baca state saja.

## 9. EXPORT SYSTEM

- `src/export/exportEngine.ts` — **A4 PDF** (jspdf, langsung download), PNG (html-to-image, pixelRatio 2).
- `src/components/WhatsAppExportModal.tsx` — segmented (per part) + **Pilih Bagian Export** (checkbox, reorder ↑↓, komposisi 1 gambar via `handleExportComposition`), font scale export `.wa-capture { --wafs }`, container capture off-screen terpisah dari DOM dashboard.
- **Print:** tombol "Cetak" → `window.print()` + print CSS (`src/index.css`).
- **Export-clean:** `body.exporting` (CSS `src/index.css`) menyembunyikan edit marker/handles; debugger & GlowCursor tidak ikut (GlowCursor fixed overlay + `pointer-events: none`, render di luar konten yang di-capture).

## 10. AI PROVIDER (abstraksi)

> **STATUS 2026-12-11 (Batch 1):** `semanticProvider.ts` BELUM terhubung ke aplikasi
> (nol importer). Endpoint `/api/semantic/interpret` juga belum punya konsumen.
> Jalur AI yang benar-benar hidup hanya `/api/gemini/extract` (dipakai `aiExtraction.ts`).
> Keputusan hidupkan/hapus: `TASK_QUEUE.md` AI-002.

- `src/services/semantic/semanticProvider.ts` — kontrak `SemanticProvider { name, isAvailable(), interpret() }`.
  - `LocalSemanticProvider` — wrap `extractFactsFromText`, selalu tersedia, primer.
  - `GeminiSemanticProvider` — POST `/api/semantic/interpret` (server-side), output `SemanticInterpretation { observations[], unresolved[], provider }`.
  - `interpretWithFallback()` — lokal dulu; AI hanya bila ambigu/low-confidence, hasilnya DRAFT yang tetap divalidasi parser.
- `src/services/aiExtraction.ts` — fallback ekstraksi lama (JSON → kalimat kanonik → re-parse; tetap satu jalur validasi).
- **Risiko:** jangan import SDK Gemini di frontend; jangan tampilkan status AI di UI.

## 11. GLOW CURSOR (UI only)

- `src/components/GlowCursor.tsx` + `.css` — WebGL trail via `ogl` (diadaptasi dari resource `mouse/`), overlay fullscreen fixed, `pointer-events: none`. Hanya efek browser — tidak ikut export/print.

## 12. STORAGE & DEPLOYMENT

- **Storage:** session-only, tanpa database. Sesi = state React + localStorage (threshold override/font/theme).
- **Deployment:** build statis `dist/` + `server.ts` (Node). Detail: `docs/ai/DEPLOYMENT_GUIDE.md`.

## 13. FALLBACK CHAT DETERMINISTIK (Batch 1)

- `server/deterministicAnswer.ts` — `generateGroundedAnswer(question, reportSummary)`.
  Murni, tanpa I/O, dipakai `/api/gemini/chat` saat Gemini tidak aktif atau gagal.
  Hanya menyusun jawaban dari `reportSummary` (optical, siteCondition, bbmGenset,
  bmhSecurity, onDuty, executiveSummary, conclusion). Tidak ada nilai/lokasi literal;
  bila data tidak ada → jawaban jujur "tidak tersedia". Dikunci `tests/ai-fallback-integrity.test.ts`.
- Rate limit: `app.set('trust proxy', 1)` + `req.ip` (`server/security.ts`), bukan XFF mentah.
  Dikunci `tests/rate-limit.test.ts`.

## 14. PIPELINE END-TO-END

```
raw text → textRecovery → validityGate → segmentReportText
  → extractDocumentContext (site/room level dokumen)
  → ekstraksi berlapis per segmen (FACT + INCIDENT/CONDITION/HAZARD/FINDING/ACTION/STATUS/REF)
  → konflik/validator range + binding site  → CanonicalReportState
  → buildExecutiveFocus (Exception bertipe) + deriveSemanticNextFocus
  → applyManualEdits (presentation) → recomputeThresholdStatuses (AUTO/CUSTOM)
  → VisualDashboard render → export (PNG/PDF/Print) via container bersih
```

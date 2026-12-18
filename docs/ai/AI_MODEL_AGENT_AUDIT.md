# AI_MODEL_AGENT_AUDIT.md — Audit Lintas Model AI & Agent

> Tanggal audit: **2026-12-18**.
> Lingkup: seluruh modul AI server (`server/*`), endpoint AI di `server.ts`,
> pemanggil frontend (`src/App.tsx`, `src/components/*`, `src/services/*`), dan
> koneksi data (`data/*.json`).
> Tidak ada secret yang ditulis di dokumen ini.
> Status verifikasi: offline test + build + smoke lokal. Panggilan live ke
> Gemini/OpenRouter **tidak dijalankan** pada audit ini.

---

## 1. Ringkasan eksekutif

- Baseline sebelum perubahan: `npx tsc --noEmit` bersih, `npm test` exit 0
  (23 suite), `npm run build` OK.
- Ditemukan dan diperbaiki pada audit ini:
  1. Chat `/api/gemini/chat` tidak pernah mencoba OpenRouter saat Gemini mati/gagal
     → jawaban selalu template deterministik walau OpenRouter aktif.
  2. UI tidak mengirim riwayat percakapan; pertanyaan lanjutan ditolak scope guard.
  3. Prompt chat terlalu kaku dan batas output kecil (Gemini 512, OpenRouter 400 token).
  4. Mapping dashboard tidak punya fallback lintas provider.
  5. `/api/report/generate` mengembalikan nama model ke klien.
  6. Route `/api/attachments/orphans` tertimpa `/api/attachments/:id` (404 palsu).
  7. Balasan Gemini tidak tercatat di contribution registry / knowledge retention.
- Backlog yang belum dieksekusi dicatat di §7 (tidak diubah agar arsitektur yang
  sudah disepakati tetap utuh).

---

## 2. Peta alur AI / agent (setelah perbaikan)

| Alur | Entry point | Provider / model | Fallback | Dipakai UI? | Status |
|---|---|---|---|---|---|
| AI Operational Analyst chat | `POST /api/gemini/chat` | Gemini (`GEMINI_MODEL`, default `gemini-3.8-flash`) | OpenRouter (`OPENROUTER_MODEL`, default `openrouter/auto`) → deterministik `generateGroundedAnswer` | Ya (`AiAssistantDrawer.tsx`) | Aktif; diuji offline + smoke guard |
| OpenRouter chat langsung | `POST /api/openrouter/chat` | OpenRouter | Deterministik | Tidak langsung (API tersedia) | Aktif |
| Dashboard mapping (Gemini) | `POST /api/gemini/analyze` task `dashboard_mapping` | Gemini | OpenRouter `dashboardMapOperational` | Ya (`App.tsx` → `runGeminiMapping`) | Aktif; diuji offline |
| Dashboard mapping (OpenRouter) | `POST /api/openrouter/analyze` task `dashboard_mapping` | OpenRouter + Document Understanding | Gemini `geminiDashboardMap` | Tidak langsung (API tersedia) | Aktif |
| AI Analysis terstruktur | `POST /api/openrouter/analyze` | OpenRouter (`ANALYSIS_SYSTEM`) | Tidak ada (503/502) | Tidak ada pemanggil di `src/` | Tersedia, belum dikonsumsi UI |
| Document Understanding | `POST /api/openrouter/document-understand` + internal mapping | OpenRouter (`documentUnderstanding.ts`) | Tidak ada | Dipanggil internal oleh mapping OpenRouter | Tersedia |
| Fact extraction | `POST /api/gemini/extract` | Gemini (`EXTRACTION_PROMPT`) | Parser deterministik lokal | Ya (`src/services/aiExtraction.ts`) | Aktif; fallback lokal |
| Semantic interpret | `POST /api/semantic/interpret` | Gemini (`SEMANTIC_PROMPT`) | 503 → LocalSemanticProvider | Tidak ada konsumen di `src/` (AI-002) | Belum dieksekusi |
| Narrative report | `POST /api/report/generate` | OpenRouter (`reportGenerator.ts`) | `deterministicNarrative` | Ya (`UnifiedReportGenerator.tsx`) | Aktif; nama model tidak lagi dikirim |
| AI Brain / knowledge | `/api/ai/brain/*`, `/api/brain/*`, `/api/knowledge/*` | Deterministik lokal (tanpa LLM) + retrieval | — | Sebagian (`/api/knowledge/save` di `App.tsx`; service `aiBrain.ts` ada) | Aktif; panel UI belum ada |
| Contribution registry | `/api/ai/contributions*` | Local JSON | — | Tidak ada pemanggil di `src/` | Tersedia |
| Identity guard | Semua endpoint chat/analyze/mapping | Deterministik server (`identity.ts`) | — | Otomatis | Aktif |

### Urutan guard yang tetap dipertahankan

`rate limit → Turnstile (opsional) → shouldBlockRequest (secret/injection) →
isIdentityQuestion (jawab RIVAL.AI) → scope guard (khusus /api/gemini/chat) →
provider AI → validasi output/sanitasi → fallback deterministik`.

Tidak ada perubahan pada kontrak: parser deterministik tetap sumber kebenaran,
AI hanya mengusulkan, identitas publik tetap RIVAL.AI, switch privasi default
production tetap OFF bila env tidak diisi.

---

## 3. Koneksi data / penyimpanan

| Data | File | Ditulis oleh | Dibaca oleh | Catatan |
|---|---|---|---|---|
| Contoh few-shot | `data/knowledge_examples.json` | `server/knowledgeStore.ts` (`appendKnowledgeExample`) | `buildFewShotBlock` (Gemini), `getBrainContext` | Maks 200 entri; dipanggil saat generate di `App.tsx` |
| Knowledge retention | `data/knowledge_retention.json` | `server/knowledgeRetention.ts` | retrieval, brain, API `/api/knowledge/*` | Siklus: raw → proposed → validated/rejected → operational_fact; user correction |
| Kontribusi AI | `data/ai_contributions.json` | `server/aiContributionRegistry.ts` | `/api/ai/contributions*`, `getBrainContext` | Maks 5000 entri; output diredaksi |
| Laporan | `data/reports.json` | `server/reportStore.ts` | `/api/reports*`, orphan attachment | Upsert by `identity.reportId`; report FINAL butuh `force` |
| Lampiran | `data/attachments/` | `server/attachmentStore.ts` | `/api/attachments/:id` | Validasi MIME + magic bytes + batas ukuran; ID 24-hex |
| Error logs | `data/error_logs.json` | (sudah ada, diuji `tests/data-storage.test.ts`) | test/QA | Tidak diubah |

Semua penyimpanan adalah flat JSON lokal. Di Render Free filesystem bersifat
sementara (lihat `RENDER_ACTIVATION_GUIDE.md` §6).

---

## 4. Perubahan lintas model / agent pada audit ini

| # | File | Perubahan | Alasan |
|---|---|---|---|
| 1 | `server/gemini.ts` | `chatAnswer` menerima `history`; memakai `systemInstruction` + `contents` multi-turn; prompt diubah ke bahasa natural; batas output chat 512 → 1024; tipe `ChatHistoryTurn` diekspor | Percakapan natural & pertanyaan lanjutan dipahami |
| 2 | `server/openrouter.ts` | Default `DEFAULT_MAX_OUTPUT_TOKENS` 400 → 1024 | Jawaban chat tidak terpotong |
| 3 | `server.ts` | Helper `parseChatHistory`, `historyHasOperationalContext`, `cleanChatReply`, `runOpenRouterChat`, `runDashboardMapping` | Satu jalur chat lintas provider; guard & logging konsisten |
| 4 | `server.ts` | `/api/gemini/chat`: Gemini → OpenRouter → deterministik; scope guard mengizinkan pertanyaan lanjutan bila riwayat operasional | Fallback berfungsi; percakapan lanjutan tidak 422 |
| 5 | `server.ts` | `/api/openrouter/chat` memakai helper yang sama + menerima `history` | Menghindari duplikasi; riwayat ikut dipakai |
| 6 | `server.ts` | `/api/gemini/analyze` & `/api/openrouter/analyze` mapping memakai `runDashboardMapping` (fallback lintas provider); respons tanpa nama model | Mapping tetap jalan bila satu provider mati |
| 7 | `server.ts` | Balasan Gemini chat dicatat ke `addRawResponse` + `proposeKnowledge` + `recordContribution`; kegagalan Gemini dicatat sebagai failure | Jejak audit lintas provider lengkap |
| 8 | `server.ts` | Route `/api/attachments/orphans` dipindah sebelum `/api/attachments/:id` | Memperbaiki route yang tertimpa |
| 9 | `server.ts` | `/api/report/generate` tidak lagi mengembalikan `model` / `reason` ke klien | Tidak membocorkan nama model/provider |
| 10 | `server/knowledgeRetention.ts` | `KnowledgeProvenance.source` menerima `'gemini'`; `addRawResponse` menerima `source` | Provenance Gemini tidak lagi tercatat sebagai OpenRouter |
| 11 | `server/aiBrain.ts` | Tipe `storeRawResponse` diselaraskan (`source?: 'openrouter' \| 'gemini'`) | Typecheck |
| 12 | `src/components/AiAssistantDrawer.tsx` | Mengirim 8 pesan terakhir sebagai `history` | Pertanyaan lanjutan dipahami server/model |

Tidak ada perubahan pada: parser, threshold band, golden corpus, aturan status/
alarm/health, identitas RIVAL.AI, switch privasi, atau kontrak local-first.

---

## 5. Temuan bug & status

| ID | Severity | Temuan | Status |
|---|---|---|---|
| A-001 | P1 | Chat tidak fallback ke OpenRouter saat Gemini mati/gagal; selalu template | **FIXED** |
| A-002 | P1 | Riwayat chat tidak dikirim; pertanyaan lanjutan ditolak 422 | **FIXED** |
| A-003 | P2 | Prompt chat kaku; batas output chat kecil (Gemini 512, OpenRouter 400) | **FIXED** |
| A-004 | P2 | Mapping dashboard tidak fallback lintas provider | **FIXED** |
| A-005 | P2 | `/api/report/generate` membocorkan nama model ke klien | **FIXED** |
| A-006 | P2 | `/api/attachments/orphans` tertimpa route `/:id` → 404 | **FIXED** |
| A-007 | P3 | Balasan Gemini tidak masuk contribution registry/knowledge provenance | **FIXED** |
| A-008 | P2 | Validasi `destinationPath` hanya level root; leaf non-kanonik masih diterima | **OPEN** (rekomendasi diagnostik, belum diubah) |
| A-009 | P2 | `/api/gemini/extract` belum punya fallback OpenRouter | **OPEN** |
| A-010 | P2 | Beberapa endpoint tulis knowledge belum melalui `gate()` Turnstile | **OPEN** (terkait SEC-003) |
| A-011 | P2 | Scope guard chat menolak pertanyaan non-operasional pertama (tanpa riwayat) | **BY DESIGN** (kontrak MASTER #13) |

---

## 6. Verifikasi yang dijalankan

| Cek | Hasil |
|---|---|
| `npx tsc --noEmit` | PASS (exit 0) |
| `npm test` (23 suite) | PASS (exit 0), semua suite `0 FAIL` |
| `npm run build` | PASS (exit 0, ~850 ms; peringatan chunk >500 kB tetap ada) |
| Smoke produksi lokal (`PORT=3100 NODE_ENV=production npm start`) | `/api/health` 200 (`geminiConfigured:false`, `openrouterConfigured:true`); `/api/attachments/orphans` 200; `/api/gemini/chat` non-operasional 422; pertanyaan identitas → RIVAL.AI |
| Uji live Gemini/OpenRouter | **TIDAK dijalankan** (tidak ada `GEMINI_API_KEY`; menghindari biaya/pemanggilan eksternal saat audit) |

Suite yang dijalankan dalam `npm test` antara lain: validation 31, fixture 19,
semantic 29, semantic2 35, real 25, golden 96, golden-alpro 65, v2, master 77,
gemini-hardening 40, ai-fallback 45, rate-limit 16, dashboard-regressions 35,
message-intelligence 50, data-storage 154, openrouter 12, identity 17,
knowledge-retention 21, status-standard 17, alarm-engine 23, health-score 9,
ai-contribution-registry 14, ai-brain 17.

---

## 7. Yang belum dieksekusi (backlog / temuan)

### 7.1 Operasional / deploy (butuh aksi user di Render)

- Isi `GEMINI_API_KEY` + `GEMINI_ENABLED=true` di Render (atau set `false` bila
  ingin Gemini cadangan saja).
- Isi/verifikasi `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENROUTER_ENABLED=true`.
- Verifikasi live chat & fallback dengan data sintetis (langkah di
  `RENDER_ACTIVATION_GUIDE.md` §5).
- Pastikan kredit OpenRouter cukup (diagnostik sebelumnya mencatat HTTP 402).
- Putuskan penyimpanan persisten (`data/` hilang di Render Free).

### 7.2 Kode / arsitektur (belum diubah, tetap backlog)

- **AI-001 / AI-002:** `/api/semantic/interpret` dan `src/services/semantic/semanticProvider.ts`
  belum punya konsumen di frontend.
- **A-008:** allow-list leaf `destinationPath` (rekomendasi
  `CHAT_TO_DASHBOARD_ROOT_CAUSE_DIAGNOSTIC.md` §9) belum diterapkan.
- **A-009:** fact extraction Gemini belum fallback OpenRouter.
- **SEC-003:** widget Turnstile client belum ada; `TURNSTILE_SECRET_KEY` jangan diisi.
- **DEP-005:** konflik peer TypeScript 7 vs typescript-eslint 8 (ditambal `.npmrc`).
- **DEP-006:** `tsx` masih devDependency tetapi dipakai `npm start`.
- **DEAD-001:** modul mati tersisa (stub `whatsappExport`, beberapa modul parser).
- **EXP-002:** PDF export ~31 MB.
- **SEM-001:** perkaya vocabulary dari corpus (`npm run analyze:reports`).
- **Frontend wiring:** panel brain cycle, kandidat knowledge, validasi/reject,
  koreksi engineer, central alarm engine, health score ke dashboard/laporan.
- **RBAC / autentikasi user:** belum ada.
- **Orkestrasi continuous intelligence end-to-end + browser verification.**
- **E2E / live AI test:** belum ada test otomatis yang memanggil provider nyata.
- **Endpoint `/api/openrouter/analyze` (non-mapping)** belum dikonsumsi UI.
- **Endpoint `/api/ai/contributions*`** belum ada panel UI.
- **`docs/handover/*`** masih menggambarkan kondisi pause 2026-12-14; belum
  diperbarui untuk audit 2026-12-18 (lihat `CURRENT_STATE.md` di docs/ai).

---

## 8. Risiko & catatan

- `openrouter/auto` dapat memilih model reasoning: lambat + token besar + rawan
  output terpotong/402. Atur `OPENROUTER_MODEL` ke model cepat non-reasoning
  yang tersedia di akun Anda bila perlu.
- Render Free cold start ±1 menit setelah idle; jangan menyamakan ini dengan
  lambatnya AI.
- Fallback otomatis hanya pada kegagalan/ketidaktersediaan provider, bukan pada
  penilaian kualitas jawaban.
- Semua test AI berjalan offline dengan mock/env dummy; perilaku live bergantung
  pada key, kuota, dan ketersediaan provider.

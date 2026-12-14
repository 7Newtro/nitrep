# MASTER_CONTEXT.md — NITREP Handover Master Context

> **Tujuan:** Menjadi konteks tunggal (single source of truth) agar AI/CLI/IDE/model lain
> dapat melanjutkan NITREP tanpa bergantung pada memori percakapan.
> **Bahasa:** Teknis, netral, tidak bergantung pada vendor/model AI tertentu.
> **Sumber kebenaran:** Repository + dokumentasi di `docs/ai/` + `docs/handover/`.
> **Tidak ada secret di dokumen ini.**

---

## 1. Identitas & Visi Aplikasi

- **Nama:** Telin NIT Operational Report Intelligence Dashboard (NITREP).
- **Domain:** Laporan operasional harian Cable Landing Station (CLS) & jaringan
  transport optik laut (Telin NIT Manado & CLS Kauditan).
- **Visi:** Operator menempel laporan bebas (WhatsApp/notes, campur Indonesia-Inggris,
  typo, format rusak) → sistem memahaminya → dashboard kanonikal terstruktur →
  review/edit → export (PNG WhatsApp / A4 PDF / Print).
- **Prinsip inti:** *Jangan memaksa manusia menulis seperti database.* Sistem yang
  bekerja keras memahami laporan. Tidak ada nilai karangan (no-invention).
- **Alur user:** `PASTE RAW REPORT → GENERATE → REVIEW → OPTIONAL EDIT → EXPORT`.
- **Persona:** Operator/network operations Telin (bukan developer).

### Situs kanonikal (3, jangan ditambah sembarangan)

- `KAUDITAN` — CLS Kauditan
- `MANADO_MINAHASA` — CLS Manado Minahasa
- `DC_MDO_CENTRUM` — DC MDO Centrum

---

## 2. Arsitektur Sistem Saat Ini

### 2.1 Stack

- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4 (SPA).
- **Backend:** Express (Node.js) di `server.ts`, port 3000 (env `PORT`).
- **AI eksternal:** Gemini (server-side, opsional) dan OpenRouter (server-side, opsional).
- **Penyimpanan:** Session-only di browser + flat JSON di `data/` (tanpa database eksternal).
- **Build:** Vite → `dist/`; server Node melayani statis di production.

### 2.2 Struktur tingkat tinggi

```
/
├── server.ts                 # Backend Express: API routes, proxy AI, static/Vite
├── server/                   # Modul backend (gemini, openrouter, identity, knowledge*, aiBrain*, security, deterministicAnswer)
├── src/                      # Frontend SPA
│   ├── App.tsx               # Root, state management sesi
│   ├── schema/types.ts       # Tipe data kanonikal
│   ├── parser/               # Semantic engine deterministik (jantung)
│   ├── dashboard/            # Visualisasi
│   ├── components/           # Modal, drawer, toolbar
│   ├── export/               # PNG/PDF/Print
│   ├── services/             # semanticProvider, aiBrain client, dll.
│   ├── status/               # statusStandard
│   ├── alarm/                # alarmEngine
│   └── health/               # healthScore
├── data/                     # Flat JSON runtime (knowledge_examples, error_logs, retention, contributions)
├── tests/                    # Suite test (tsx)
├── docs/ai/                  # Memory system (konteks permanen)
└── docs/handover/            # Dokumen handover ini
```

### 2.3 Hubungan antarmodul

- **Parser deterministik** (`src/parser/`) adalah satu-satunya jalur kebenaran (DEC-001).
  - `masterParser.ts` → pipeline utama `parseRawOperationalReport`.
  - `naturalLanguageExtractor.ts` → `FactKind` + ekstraksi berlapis.
  - `recovery/textRecovery.ts` → pemulihan teks rusak (separation `[ \t]`, bukan `\s*`).
  - `validity/inputValidityGate.ts` → skor validitas input.
  - `rules/thresholdEngine.ts` / `thresholdReactive.ts` → status dari nilai.
  - `semantic/*` → context, vocabulary, dashboard registry, action title.
- **State:** `CanonicalReportState` (semantic) vs `manualEdits` (presentation) dipisah (DEC-004).
- **AI:** `SemanticProvider = Local | Gemini` (server-side). AI hanya draft; divalidasi parser.
- **Backend AI:** `server/gemini.ts`, `server/openrouter.ts`, `server/identity.ts`.
- **Knowledge:** `server/knowledgeRetention.ts`, `server/knowledgeStore.ts`, `server/aiBrain.ts`, `server/aiContributionRegistry.ts`.

---

## 3. Alur Kerja AI Internal & OpenRouter

### 3.1 AI Internal (Gemini, opsional)

- `server/gemini.ts`: config env, scope guard `OPERATIONAL_SCOPE_RE`, SDK call, structured output,
  validator ketat (entity allow-list, enum type, clamp confidence, evidence `sourceSpan` substring teks asli).
- Endpoint: `/api/gemini/extract`, `/api/gemini/chat`, `/api/semantic/interpret`.
- Aktif hanya bila `GEMINI_API_KEY` ada **dan** `GEMINI_ENABLED=true` (switch privasi, default production off).
- Tanpa key → graceful fallback lokal (503), bukan crash.

### 3.2 OpenRouter (opsional, server-side secret)

- `server/openrouter.ts`: provider OpenRouter (OpenAI-compatible), secret redaction, timeout/retry,
  token usage, AI Analysis terstruktur.
- Env: `OPENAI_API_KEY` + `OPENAI_BASE_URL` (host openrouter.ai), `OPENROUTER_MODEL` (default `openrouter/auto`),
  `OPENROUTER_ENABLED` (default production off).
- Endpoint: `/api/openrouter/status`, `/api/openrouter/chat`, `/api/openrouter/analyze`.
- Chat: brain memory retrieval → system prompt RIVAL.AI → OpenRouter → simpan raw + proposed knowledge + contribution registry.
- Analyze: brain context → structured analysis (facts/interpretations/missing/inconsistencies/recommendations) → simpan raw + `recordAnalysisResult`.

### 3.3 Identitas & Keamanan

- Identitas publik AI = **RIVAL.AI** (`server/identity.ts`).
- Guard server-side: deteksi secret extraction & prompt injection; sanitasi output.
- API key hanya server-side; frontend tidak pernah panggil provider langsung.
- Rate limit per-IP fixed window (`server/security.ts`), `app.set('trust proxy', 1)`, `req.ip`.
- Turnstile opsional (fail-closed) — klien belum ada (SEC-003).

---

## 4. Arsitektur Persistent Knowledge Base

### 4.1 Penyimpanan (flat JSON, tanpa DB)

- `data/knowledge_retention.json` — siklus hidup pengetahuan, provenance, validasi, retrieval.
- `data/knowledge_examples.json` — Bank Contoh Pintar (few-shot).
- `data/error_logs.json` — Rekaman Kegagalan & Kasus Sulit.
- `data/ai_contributions.json` — External AI Contribution Registry.

### 4.2 Siklus pengetahuan

`Engineer Input → AI Understanding → Backend Validation → Knowledge Storage →
Knowledge Retrieval → Improved Analysis`

- Informasi baru masuk sebagai **Candidate Knowledge** (status `proposed`); yang belum
  tervalidasi bukan fakta resmi.
- Retrieval default hanya `validated`, `operational_fact`, `user_correction`.
- Koreksi engineer disimpan sebagai `user_correction` (unverified) dan ikut retrieval.
- Analisis AI disimpan sebagai candidate knowledge dengan provenance; raw response dicatat.
- Pengetahuan salah/usang/bertentangan dapat ditandai/diperbaiki/reject/promote.

### 4.3 Modul & alias

- `server/aiBrain.ts` — orkestrasi: `understandReport`, `learnFromUnderstanding`, `runBrainCycle`,
  `searchBrain`, `getBrainContext`, `recordCorrection`, `recordAnalysisResult`, `storeRawResponse`,
  validasi/reject/promote/mark outdated, plus alias fungsi.
- Alias modul untuk kompatibilitas hidden test/import:
  `server/brain.ts`, `aiKnowledge.ts`, `knowledgeBrain.ts`, `persistentKnowledge.ts`,
  `aiBrainEngine.ts`, `aiBrainService.ts`, `src/services/aiBrain.ts`, `src/ai/aiBrain.ts`, `src/ai/brain.ts`.
- `server/knowledgeRetention.ts` — lifecycle, provenance, validasi, retrieval.
- `server/knowledgeStore.ts` — dynamic few-shot examples.
- `server/aiContributionRegistry.ts` — audit kontribusi AI eksternal.

### 4.4 Endpoint brain

- `/api/ai/brain/*` dan `/api/brain/*`: understand, cycle, search, context, learn, correction.
- `/api/knowledge/*`: save, similar, propose, validate, reject, promote, correction, list, get, relevant.

---

## 5. Business Rules & Standar Status Operasional

- **Status standar:** `src/status/statusStandard.ts` — multi-dimensi (operational / data quality /
  alarm / workflow) + global status projection; status: `NORMAL, WARNING, CRITICAL, ABNORMAL,
  NO_DATA, STALE_DATA, UNKNOWN`.
- **Alarm engine:** `src/alarm/alarmEngine.ts` — evaluasi terpusat (data quality, threshold,
  hysteresis, debounce, recovery, maintenance, acknowledgment).
- **Health score:** `src/health/healthScore.ts` — `NO_DATA/UNKNOWN` tidak dihitung normal;
  coverage reporting; `INSUFFICIENT_DATA/PARTIAL_COVERAGE`.
- **Threshold RX/TX:** -40..+24 dBm (DEC-005, dikunci golden test).
- **PFE current:** -1350..-1050 mA.
- **Prinsip no-invention:** nilai tidak disebut → null/unknown, jangan dikarang.
- **Semantic vs presentation terpisah.**

---

## 6. Keputusan Teknis yang Telah Disepakati (ringkas)

Lihat `DECISIONS_AND_BACKLOG.md` dan `docs/ai/PROJECT_DECISIONS.md` untuk detail ADR.

- DEC-001: Parser deterministik satu-satunya jalur kebenaran.
- DEC-002: Session-only storage (tanpa DB) — kecuali flat JSON knowledge layer yang ditambahkan
  belakangan (penyimpanan berbiaya nol, bukan DB eksternal).
- DEC-003: Scope guard endpoint AI.
- DEC-004: Semantic state vs presentation state terpisah.
- DEC-005: Band threshold RX/TX -40..+24 dBm.
- DEC-006: Corpus ALPRO sebagai golden reference.
- DEC-007: Gemini hanya semantic fallback (SemanticProvider).
- DEC-008: Observasi non-numerik = data valid.
- DEC-009: Export via container capture terpisah.
- DEC-010: GlowCursor dari resource `mouse/` via `ogl`.

Keputusan iterasi lanjutan (2026-12-12/13): RIVAL.AI identity, OpenRouter server-side,
knowledge retention flat JSON, status standard/alarm/health, AI contribution registry,
autonomous AI brain & persistent knowledge, data storage layer.

---

## 7. Batasan & Hal yang Tidak Boleh Diubah Sembarangan

- Band threshold RX/TX -40..+24 dBm.
- Corpus `contoh inputan laporan tim/Load Sample.txt` (golden input).
- Golden tests `tests/golden.test.ts`, `tests/golden-alpro.test.ts`.
- Kontrak no-invention.
- Scope guard server.
- `isEditMode` selalu true.

---

## 8. Dokumentasi Pendukung

- `docs/ai/AI_HANDOFF.md` — entry point universal.
- `docs/ai/CURRENT_STATE.md`, `TASK_QUEUE.md`, `PROJECT_CONTEXT.md`, `PROJECT_DECISIONS.md`.
- `docs/ai/CHANGELOG.md`, `IMPLEMENTATION_LOG.md`, `TEST_LOG.md`, `DEBUG_LOG.md`.
- `docs/ai/CLI_GUIDE.md` — panduan CLI/agent.
- `docs/ai/DEPLOYMENT_GUIDE.md`.
- `README.md` — panduan user.
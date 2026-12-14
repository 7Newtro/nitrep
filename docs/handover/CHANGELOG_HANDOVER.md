# CHANGELOG_HANDOVER.md — Perubahan Penting NITREP

> Format: DATE · SUMMARY · FILES · REASON/IMPACT.
> Ringkasan dari git history + working tree. Tidak ada secret.

---

## 1. Baseline Repository

- **Commit awal (ter-track):** `c2246b8` Release v1.2.0 (2026-12-11).
- **Commit HEAD saat ini:** `0b921fc` "first commit" (2026-12-11) — menambah README pointer.
- **Semua pekerjaan berikutnya ada di working tree (belum di-commit).**

---

## 2. Perubahan Kode Penting (ringkas per iterasi)

### Batch 1 (2026-12-11) — Integritas & Stabilisasi
- Fallback chat ter-grounding (`server/deterministicAnswer.ts`), hapus angka karangan.
- Rate limit memakai `req.ip` + trust proxy.
- Hapus AI engine browser 30 MB.
- npm jadi satu-satunya package manager; `npm test` agregat.

### Iterasi Autonomous QA 1 (2026-12-12) — Robustness raw report input
- `sectionSegmenter.ts`: site-boundary split, prioritas site di awal baris.
- `masterParser.ts`: `assignHumidity`, branch humidity/temperature, skip stray rows.
- `naturalLanguageExtractor.ts`: split klausa pada koma + keyword.
- `documentContext.ts`: weather HUMID word-boundary.

### Iterasi 2 (2026-12-12) — Vocabulary intelligence
- Period-split proteksi "R.", entity-number stripping, temp+humidity same segment.
- `tests/semantic-corpus.test.ts` (790 kasus).

### Iterasi 3 (2026-12-12) — Operational reasoning & adversarial
- Activity/safety/component status extractors.
- `componentStatusAggregator.ts` baru.
- `tests/blind-eval.test.ts`, `tests/fuzz-corpus.test.ts`.

### Iterasi 4 (2026-12-13) — Message Intelligence
- `src/parser/semantic/messageIntelligence.ts` baru.
- `ACTIVITY` FactKind + `extractActivityFact`.
- `tests/message-intelligence.test.ts` (50 assert).

### Iterasi 5 (2026-12-13) — Master Directive: Status, Alarm, Health, Contribution
- `src/status/statusStandard.ts`, `src/alarm/alarmEngine.ts`, `src/health/healthScore.ts`.
- `server/aiContributionRegistry.ts`.
- Endpoint registry; tests status-standard (17), alarm-engine (23), health-score (9),
  ai-contribution-registry (14).

### OpenRouter, Knowledge Retention, RIVAL.AI Identity (2026-12-13)
- `server/openrouter.ts`, `server/identity.ts`, `server/knowledgeRetention.ts`.
- Endpoint OpenRouter/identitas/knowledge; tests openrouter-integration, rival-identity, knowledge-retention.

### Data Storage Layer (2026-12-13)
- `data/knowledge_examples.json`, `data/error_logs.json`.
- `tests/data-storage.test.ts` (34 assert).

### Autonomous AI Brain & Persistent Knowledge (2026-12-13)
- `server/aiBrain.ts` + alias modul; endpoint `/api/ai/brain/*` & `/api/brain/*`.
- `src/services/aiBrain.ts` client; `tests/ai-brain.test.ts` (17 PASS).
- Integrasi brain context ke OpenRouter chat/analyze; analisis tersimpan sebagai candidate knowledge.

---

## 3. File yang Dibuat (baru, untracked) — ringkas

### Backend (`server/`)
- `aiBrain.ts`, `aiBrainEngine.ts`, `aiBrainService.ts`, `aiKnowledge.ts`, `brain.ts`,
  `brainEngine.ts`, `identity.ts`, `knowledgeBrain.ts`, `knowledgeRetention.ts`,
  `knowledgeStore.ts`, `openrouter.ts`, `persistentKnowledge.ts`,
  `aiContributionRegistry.ts`, `deterministicAnswer.ts`, `gemini.ts`, `security.ts`.

### Frontend (`src/`)
- `src/ai/` (aiBrain, brain), `src/alarm/alarmEngine.ts`, `src/health/healthScore.ts`,
  `src/status/statusStandard.ts`, `src/parser/semantic/componentStatusAggregator.ts`,
  `src/parser/semantic/messageIntelligence.ts`, `src/parser/structure/`, `src/parser/validation/`,
  `src/services/aiBrain.ts`, `src/services/aiBrainService.ts`.

### Tests (`tests/`)
- `ai-brain.test.ts`, `ai-contribution-registry.test.ts`, `alarm-engine.test.ts`,
  `blind-eval.test.ts`, `data-storage.test.ts`, `fuzz-corpus.test.ts`,
  `health-score.test.ts`, `knowledge-retention.test.ts`, `message-intelligence.test.ts`,
  `openrouter-integration.test.ts`, `rival-identity.test.ts`, `semantic-corpus.test.ts`,
  `status-standard.test.ts`.

### Data (`data/`)
- `knowledge_examples.json`, `error_logs.json`, plus runtime retention/contributions (jika ada).

### Docs (`docs/ai/`)
- Banyak dokumen baru (AI brain, alarm, health, contribution, message intelligence, context rules,
  status standard, openrouter, rival identity, knowledge retention, dll.).

### Handover (`docs/handover/`)
- Dokumen ini + 6 dokumen lainnya (dibuat saat pause).

---

## 4. File yang Diubah (modified, tracked)

`.env.example`, `.gitignore`, `.mcp.json`, `docs/ai/CHANGELOG.md`, `docs/ai/CURRENT_STATE.md`,
`package.json`, `server.ts`, `server/gemini.ts`, `src/App.tsx`, `src/components/AiAssistantDrawer.tsx`,
`src/components/SubseaFaultRouteMap.tsx`, `src/dashboard/VisualDashboard.tsx`,
`src/parser/masterParser.ts`, `src/parser/rules/thresholdReactive.ts`,
`src/parser/semantic/documentContext.ts`, `src/parser/semantic/naturalLanguageExtractor.ts`,
`src/parser/validity/inputValidityGate.ts`, `src/parser/visibility/sectionVisibilityEngine.ts`,
`src/schema/types.ts`, `src/services/semantic/semanticProvider.ts`,
`tests/dashboard-regressions.test.ts`, `tests/realtalk.test.ts`.

---

## 5. Perubahan Database & API

- **Database:** tidak ada. Penambahan flat JSON files (§3 Data).
- **API baru (ringkas):**
  - `/api/openrouter/status`, `/chat`, `/analyze`
  - `/api/ai/identity`
  - `/api/knowledge/*` (save, similar, propose, validate, reject, promote, correction, list, get, relevant)
  - `/api/ai/brain/*` & `/api/brain/*` (understand, cycle, search, context, learn, correction)
  - `/api/ai/contributions*`
  - `/api/knowledge/save`, `/api/knowledge/similar` (few-shot)
- Kontrak endpoint lama (`/api/gemini/*`, `/api/semantic/interpret`, `/api/health`) tidak berubah.

---

## 6. Perubahan Konfigurasi

- `package.json`: script test baru + agregat `npm test` diperluas.
- `.env.example`: placeholder env (Gemini, OpenRouter, Turnstile, rate limit). Secret tidak disimpan.
- `.gitignore`: penyesuaian (termasuk `.env`).
- `.npmrc`: `legacy-peer-deps=true` (peer conflict TS 7 vs typescript-eslint 8).
- `.mcp.json`: konfigurasi MCP.

---

## 7. Alasan & Dampak

- **Tujuan keseluruhan:** meningkatkan ketahanan parser, semantic intelligence, status/alarm/health,
  AI eksternal aman (server-side), persistent knowledge, dan autonomi AI brain.
- **Dampak:** tsc clean, build OK, npm test PASS; banyak modul baru; working tree besar belum di-commit.
- **Risiko:** perubahan belum di-commit → risiko kehilangan; agen berikutnya harus audit git status.
# ARCHITECTURE_AND_DEPENDENCIES.md — NITREP Handover

## 1. Teknologi & Versi (dari package.json)

- **Node.js:** ≥18 (disarankan 22.23.1 per deployment guide).
- **React:** ^19.0.1
- **react-dom:** ^19.0.1
- **TypeScript:** ^7.0.2
- **Vite:** ^8.3.0
- **@vitejs/plugin-react:** ^6.1.1
- **@tailwindcss/vite:** ^4.3.3
- **tailwindcss:** ^4.3.3
- **autoprefixer:** ^4.21.0
- **Express:** ^4.21.2
- **dotenv:** ^17.2.3
- **@google/genai:** ^2.4.0
- **html-to-image:** ^1.11.13
- **jspdf:** ^4.2.1
- **lucide-react:** ^0.546.0
- **motion:** ^12.23.24
- **ogl:** ^1.0.11
- **esbuild:** ^0.25.0 (dev)
- **tsx:** ^4.21.0 (dev)
- **@types/node:** ^22.14.0, **@types/express:** ^4.17.21, **@types/react:** ^19.3.0, **@types/react-dom:** ^19.3.0
- **eslint:** ^10.11.0 + plugins; **oxlint:** ^1.86.0; **typescript-eslint:** ^8.71.0
- **puppeteer-core:** ^25.12.0 (dev, QA headless)

Package manager: **npm** (satu-satunya; `package-lock.json`).

---

## 2. Struktur Frontend

- Entry: `index.html` → `src/main.tsx` → `src/App.tsx` (root, state management sesi).
- `src/schema/types.ts` — tipe data kanonikal.
- `src/parser/` — semantic engine deterministik (masterParser, recovery, vocabulary, fuzzy,
  semantic, adapters, rules, reconciliation, structure, validation).
- `src/dashboard/VisualDashboard.tsx` — visualisasi.
- `src/components/` — modal audit, edit metric, AI drawer, toolbar, GlowCursor, settings.
- `src/export/exportEngine.ts` + `WhatsAppExportModal.tsx` — PNG/PDF/Print.
- `src/services/` — semanticProvider, aiBrain client, aiExtraction, aiBrainService.
- `src/status/`, `src/alarm/`, `src/health/` — status standard, alarm engine, health score.
- `src/fixtures/` — sampel laporan.
- `src/references/` — rujukan standar.
- `src/version.ts` — versi app.

---

## 3. Struktur Backend

- `server.ts` — Express entry: API routes, proxy AI, static/Vite middleware.
- `server/gemini.ts` — Gemini server-side (config, scope guard, validator).
- `server/openrouter.ts` — OpenRouter server-side.
- `server/identity.ts` — RIVAL.AI identity & guards.
- `server/security.ts` — rate limit per-IP + Turnstile opsional.
- `server/deterministicAnswer.ts` — fallback chat ter-grounding.
- `server/knowledgeRetention.ts` — lifecycle knowledge.
- `server/knowledgeStore.ts` — few-shot examples.
- `server/aiBrain.ts` (+ alias) — orkestrasi brain.
- `server/aiContributionRegistry.ts` — registry kontribusi AI.
- `server/aiBrainEngine.ts`, `aiBrainService.ts`, `brain.ts`, `brainEngine.ts`,
  `aiKnowledge.ts`, `knowledgeBrain.ts`, `persistentKnowledge.ts` — alias/kompatibilitas.

---

## 4. Database & Relasi

- **Tidak ada database eksternal.** Penyimpanan = flat JSON di `data/` + session browser.
- File:
  - `data/knowledge_retention.json` — pengetahuan (lifecycle, provenance).
  - `data/knowledge_examples.json` — few-shot examples.
  - `data/error_logs.json` — kasus sulit.
  - `data/ai_contributions.json` — kontribusi AI eksternal.
- Relasi: knowledge entry ↔ provenance (source, model, rawResponseId) ↔ raw response;
  contribution ↔ validation status; brain search ↔ knowledge retrieval.

---

## 5. API & Integrasi Eksternal

### Endpoint (ringkas)
- `GET /api/health`
- `POST /api/gemini/chat`, `/extract`; `POST /api/semantic/interpret`
- `GET /api/openrouter/status`; `POST /api/openrouter/chat`, `/analyze`
- `GET /api/ai/identity`
- `/api/knowledge/*` (save, similar, propose, validate, reject, promote, correction, list, get, relevant)
- `/api/ai/brain/*` & `/api/brain/*` (understand, cycle, search, context, learn, correction)
- `/api/ai/contributions*`

### Integrasi eksternal
- **Gemini API** (opsional, server-side, default off).
- **OpenRouter API** (opsional, server-side, default off).
- **Cloudflare Turnstile** (opsional, server-side verification).
- Tidak ada DB eksternal.

---

## 6. Environment Variables (NAMA SAJA, tanpa nilai)

Dari `.env.example`:
- `PORT`, `APP_URL`
- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_ENABLED`, `GEMINI_TIMEOUT_MS`,
  `GEMINI_MAX_INPUT_CHARS`, `GEMINI_MAX_OUTPUT_TOKENS`, `GEMINI_MAX_RETRIES`
- `TURNSTILE_SECRET_KEY`
- `RATE_LIMIT_PER_MIN`, `AI_RATE_LIMIT_PER_MIN`
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`
- `OPENROUTER_MODEL`, `OPENROUTER_ENABLED`, `OPENROUTER_TIMEOUT_MS`,
  `OPENROUTER_MAX_INPUT_CHARS`, `OPENROUTER_MAX_OUTPUT_TOKENS`, `OPENROUTER_MAX_RETRIES`

Jangan pernah commit `.env`; jangan tampilkan nilai di dokumen/log.

---

## 7. Cara Menjalankan Aplikasi

```bash
npm install
npm run dev          # http://localhost:3000 (Express + Vite)
# production:
npm run build
NODE_ENV=production npm start
```

---

## 8. Cara Menjalankan Pengujian

```bash
npx tsc --noEmit
npm test             # chain 23 suite
# suite spesifik:
npm run test:ai-brain
npm run test:semantic2
npm run test:openrouter
```

QA headless (opsional, butuh Chrome):
```bash
node tests/view-check.cjs
node tests/qa001-ui-export.cjs
node tests/mobile-375-check.cjs
```
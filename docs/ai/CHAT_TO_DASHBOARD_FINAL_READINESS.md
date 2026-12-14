# Chat-to-Dashboard Final Readiness Audit (Offline)

Date: 2026-12-14.

## 1. Scope and method

This audit is offline only. It does not call OpenRouter. It does not consume API credits. It adds no feature, changes no architecture, and increases no token limit.

Evidence used:

- Code inspection of `server/openrouter.ts`, `server/documentUnderstanding.ts`, `server.ts`, `src/App.tsx`, `src/utils/dashboardMapping.ts`, `src/components/DashboardMappingReviewModal.tsx`.
- Existing automated tests: `tests/document-understanding.test.ts`, `tests/duse-semantic-cases.test.ts`, `tests/dashboard-mapping.test.ts`, `tests/openrouter-integration.test.ts`, `tests/ai-fallback-integrity.test.ts`.
- Full test suite: `npm test` (exit code 0).
- Type check: `pnpm exec tsc --noEmit` (pass).
- Production build: `pnpm run build` (pass).
- Offline mock verification: `scratchpad/verify_audit.ts` (20 pass, 0 fail). This script mocks `fetch` so no network call or credit is used.
- Existing CLS Kauditan artifacts: `scratchpad/full_result2.json` and `scratchpad/dm_result2.json`.

## 2. Verification matrix

| # | Requirement | Classification | Evidence |
|---|---|---|---|
| 1 | Dashboard mapping uses `maxTokens=16384` in the outgoing OpenRouter request. | Verified offline only | `server/openrouter.ts` calls `callOpenRouterChat(messages, { json: true, maxTokens: 16384, temperature: 0 })`. `server/documentUnderstanding.ts` uses the same value. Mock verification captured `max_tokens === 16384` for both calls. |
| 2 | Document Understanding and Dashboard Mapping handle reasoning tokens and content separately. | Verified offline only | `callOpenRouterChat` reads `message.content` and `completion_tokens_details.reasoning_tokens` as separate values. Empty content with `finish_reason: length` or `reasoningTokens > 0` is classified as truncation; otherwise as empty output. Mock verification confirmed both cases. |
| 3 | HTTP 402 is classified as credit exhaustion, not token exhaustion. | Verified offline only | `callOpenRouterChat` returns a distinct credit error when `resp.status === 402`. Mock verification returned a reason containing "kredit" and not the truncation message. |
| 4 | Timeout, empty response, refusal, token exhaustion, and malformed JSON remain distinct failure categories. | Verified offline only | Code paths return distinct reasons: timeout (`OpenRouter timeout...`), empty choices (`choices kosong`), refusal (`menolak`), truncation (`terpotong`), empty output (`output kosong`), malformed JSON (`JSON valid`), credit (`kredit`). Mock verification exercised all categories: 20 pass, 0 fail. |
| 5 | Failed or incomplete AI responses cannot mutate `CanonicalReportState`. | Verified | On `!res.ok`, `handleAnalyzeAndMapToDashboard` shows an error notification and returns before storing a result. Fields are applied only through `handleApplyDashboardMapping` after explicit user approval. `applyFieldToState` validates path and value. |
| 6 | Dynamic Sections require human approval. | Verified | Document IR sets `approvalStatus` to `pending` by default. The review modal lists sections with checkboxes and applies only checked sections when the user clicks APPLY. Unchecked sections are not applied. |
| 7 | Original report text and source references remain preserved. | Verified | `validateDocumentIR` preserves `originalText` and maps `sourceReferences`. Artifacts `full_result2.json` and `dm_result2.json` retain `originalText` and per-item `sourceText`. |
| 8 | No partial result is silently presented as a complete analysis. | Verified offline only | Failed calls return `{ ok: false, reason }` and apply nothing. Successful responses carry `missingInformation` and `conflicts`. Apply counts reconcile (`applied + rejected === input length`). |
| 9 | Existing fallback behavior cannot invent operational facts. | Verified | `tests/ai-fallback-integrity.test.ts`: 45 pass, 0 fail. Deterministic fallback answers only from report summary and states "tidak dapat dihitung" when data is missing. |
| 10 | No secrets or API credentials appear in logs or frontend code. | Verified | `grep` of `src` and logs found no API key patterns. `server/openrouter.ts` redacts secrets and never sends the key to the frontend. `.env` is gitignored. Redaction test passed. |

## 3. Test and build results

- `tests/document-understanding.test.ts`: 7 pass, 0 fail.
- `tests/duse-semantic-cases.test.ts`: 8 pass, 0 fail.
- `tests/dashboard-mapping.test.ts`: 47 pass, 0 fail.
- `tests/openrouter-integration.test.ts`: 12 pass, 0 fail.
- `tests/ai-fallback-integrity.test.ts`: 45 pass, 0 fail.
- Full suite `npm test`: exit code 0.
- Type check `pnpm exec tsc --noEmit`: pass.
- Production build `pnpm run build`: pass.
- Offline mock verification `scratchpad/verify_audit.ts`: 20 pass, 0 fail.

## 4. CLS Kauditan artifact inspection

Artifacts inspected:

- `scratchpad/full_result2.json`: Document Understanding result for the 330-character CLS Kauditan benchmark.
- `scratchpad/dm_result2.json`: Dashboard Mapping result for the same benchmark.

Findings:

- Document IR preserves `originalText` (331 characters) and includes 9 source references, one per source sentence.
- Document IR contains 6 dynamic sections, all with `approvalStatus: pending`: Battery room, Generator room, ATS, CCTV, APAR, Security note.
- Each item carries `originalLabel`, `extractedValue`, `sourceText`, `sourceLocation`, `confidence`, and `validationStatus`.
- Measurements (temperature, CCTV counts, APAR counts) and operational states (AC, generator, PLN, ATS, CCTV, APAR) are present with source text.
- Unresolved items are preserved (date, time, personnel, weather, meaning of "Mancarli", APAR total ambiguity, leak location, follow-up).
- Dashboard mapping contains 21 fields. EXPLICIT fields have `sourceText` values that are contained in the input text.
- NOT_REPORTED fields use `sourceText` "Tidak disebut dalam laporan", value `null`, and validation status `NOT_CONFIGURED`. They are not applied as facts.
- Conflicts list is empty for this benchmark.
- The attached `documentIR` has the same 6 pending dynamic sections and preserved `originalText`.

Source fact traceability examples:

| Source fact | Document IR | Dashboard mapping |
|---|---|---|
| AC pertama ON | Item `AC pertama` = ON, sourceText "AC pertama ON" | Field `ac1Status` = "ON", sourceText "AC pertama ON" |
| AC kedua standby | Item `AC kedua` = standby | Field `ac2Status` = "standby" |
| Temperature 21.5°C | Measurement Temperature = 21.5 | Field `temperatureC` = 21.5 |
| Ada kebocoran kecil di saluran pendingin | Item Kebocoran = kecil | Field `coolantLeak` = source sentence |
| Generator OFF karena PLN normal | Operational state Generator OFF | Field `generatorStatus` = "OFF" |
| ATS motorized normal | Item ATS = Motorized (Normal) | Field `atsStatus` = "normal" |
| CCTV 21 display, 3 tidak tampil | Operational state CCTV | Fields `cctvDisplayCount` = 21, `cctvNotDisplayCount` = 3 |
| APAR 8 unit, 1 tekanan rendah | Operational state APAR | Fields `aparCount` = 8, `aparLowPressureCount` = 1 |
| Catatan security: Mancarli | Unresolved item preserved | Field `securityNote` = "Mancarli" |

Conclusion: source facts can be traced from the original report text through Document IR items and source references into dashboard mapping fields. The AI does not set final operational status; status fields are derived later by deterministic threshold rules in the frontend.

## 5. Live verification pending due to HTTP 402

These items need a successful live OpenRouter call. They were not completed because credits were exhausted:

- Full CLS Kauditan dashboard mapping at the new 16384 budget. The old 8192 budget failed with `finish_reason: length` and 0 content. The new budget is supported by the 16384 document-understanding success and the mock verification, but a live mapping run at 16384 is still pending.
- Long patrol report (2494 characters) document understanding and dashboard mapping at any budget. All attempts returned HTTP 402 before model execution.
- End-to-end dynamic section rendering and follow-up correction flow in the browser.

## 6. Known limitations

- OpenRouter credits can be exhausted by repeated large requests. When this happens, the API returns HTTP 402 before model execution.
- The routed reasoning model can consume the full output budget with reasoning tokens. The 16384 budget reduces this risk but does not remove it.
- Very long reports may need more than 16384 output tokens. This is not verified and is not solved by the current change.
- Latency is high for large reports (about 30 seconds observed).
- Single instance only.
- In the review modal, all dynamic sections are checked by default. The user must still click APPLY, but a careless click can apply all of them.
- NOT_REPORTED fields carry the placeholder source text "Tidak disebut dalam laporan". The server-side containment check reclassifies only EXPLICIT fields, so these fields keep `NOT_CONFIGURED` status by design.

## 7. Audit conclusion

The Chat-to-Dashboard implementation is ready for offline use. All 10 required audit points are either verified or verified offline. No code change was made during this audit. The only remaining work is live verification after OpenRouter credits are available, plus the future items listed in section 6. STOP after this audit. No further development phase is started.
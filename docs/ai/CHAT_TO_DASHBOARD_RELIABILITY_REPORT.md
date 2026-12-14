# Chat-to-Dashboard Reliability Report

## 1. Scope
Reliability fix for the long-input OpenRouter empty-response issue in the Chat-to-Dashboard flow. No architecture redesign. Existing provider, Document IR, dynamic sections, review modal, and dashboard rules are reused.

## 2. Root cause
Diagnostic calls to OpenRouter (model routed by `openrouter/auto` to `deepseek/deepseek-v4.1-flash-1017`) returned HTTP 200 with `finish_reason: length` and `content: null`. The model is a reasoning model; with the previous `max_tokens` of 4096, all completion tokens were consumed by reasoning tokens, leaving zero tokens for JSON content.

Evidence (redacted):
- Request: full CLS Kauditan benchmark (331 chars) with the Document Understanding system prompt and full IR schema.
- Before fix: HTTP 502, reason "OpenRouter mengembalikan output kosong.", 0 bytes content.
- Raw provider response: `completion_tokens: 4096`, `completion_tokens_details.reasoning_tokens: 4096`, `finish_reason: length`, `content: null`.
- Dashboard mapping before fix: same empty response, HTTP 502.

This is an output-token-exhaustion failure, not an HTTP error, parse error, or provider outage.

## 3. Changes made
### server/openrouter.ts
- `DEFAULT_MAX_OUTPUT_TOKENS`: 2048 -> 8192.
- `DEFAULT_TIMEOUT_MS`: 30000 -> 60000.
- `callOpenRouterChat` success `content` slice: 16000 -> 32000.
- `callOpenRouterChat` result type now carries `finishReason`.
- Empty-response classification:
  - missing choices -> "OpenRouter mengembalikan choices kosong."
  - refusal -> "OpenRouter menolak permintaan: ..."
  - `finish_reason: length` or reasoning tokens present -> "OpenRouter output terpotong: budget token output habis (kemungkinan reasoning tokens)."
  - otherwise -> "OpenRouter mengembalikan output kosong."
- `dashboardMapOperational`: `maxTokens` 4096 -> 8192; input slice 12000 -> 16000.

### server/documentUnderstanding.ts
- `understandDocument`: `maxTokens` 4096 -> 16384; input slice 12000 -> 16000.
- No automatic retry to an unaffordable 32768 budget; truncation returns a clear error.

### Safe failure behavior
- Empty/truncated responses still return `{ ok: false, reason }` and never apply to the dashboard.
- Original input preserved; client shows the error; retry is allowed.

## 4. Test results
Controlled inputs (Document Understanding endpoint):
- A. Short input "AC 1 ON" (6 chars): HTTP 200, valid IR, 1 dynamic section. (verified before and after)
- B. Medium input "Laporan Patroli Gedung" (491 chars): HTTP 200, 3 dynamic sections, unresolved 1, completion 10825 tokens.
- C. Full benchmark CLS Kauditan (331 chars): HTTP 200, 7 dynamic sections, unresolved items present, completion 10635 tokens. Before fix: HTTP 502 empty.
- D. Long input "Patrol Report" (2493 chars): HTTP 502, reason "Output token budget exhausted / credits" (documented limitation; see section 6).

Dashboard mapping endpoint (full benchmark): HTTP 200, 21 fields, documentIR present.

## 5. Quality checks
- `pnpm exec tsc --noEmit`: PASS.
- `pnpm run build`: PASS.
- `tests/document-understanding.test.ts`: 7 PASS / 0 FAIL.
- `tests/duse-semantic-cases.test.ts`: 8 PASS / 0 FAIL.
- `tests/dashboard-mapping.test.ts`: 47 PASS / 0 FAIL.
- `pnpm run test:openrouter`: 12 PASS / 0 FAIL.
- Browser E2E `tests/qa-mapping-e2e.cjs`: 21 PASS / 0 FAIL (desktop, tablet, mobile).

## 6. Remaining limitations
- Very long reports (thousands of characters with many sections) can exceed the 16384 output-token budget or the available OpenRouter credits. In that case the endpoint returns a clear error and applies nothing. Chunked processing with parent/subsection preservation and deduplication is recommended future work.
- Latency is high for large reports (30-40s) because the routed model uses reasoning tokens.
- AI output quality depends on the routed model.
- Single instance only.

## 7. Implemented vs unverified
Implemented and verified:
- Empty-response classification and safe failure.
- Full CLS Kauditan benchmark success (document understand + dashboard mapping).
- Medium report success.
- TypeScript and production build.
- Unit tests and browser E2E.

Implemented but not verified:
- Complex/long report success beyond documented limitation.
- Follow-up correction end-to-end flow (still prompt-assisted).

Not implemented:
- Automatic chunking for very long reports.
- Automated orphan cleanup scheduling.
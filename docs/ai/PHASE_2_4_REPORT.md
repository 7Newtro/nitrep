# Phase 2.4 Report — Document Understanding & Semantic Mapping Engine (DUSE)

## 1. Architecture audit
- Audit document: `docs/ai/PHASE_2_4_ARCHITECTURE_AUDIT.md`.
- Existing architecture preserved: shared OpenRouter runtime, dashboard mapping task, review modal, canonical state, allow-list roots.
- No new AI provider, credentials, RBAC, DB migration, or threshold changes.

## 2. Root cause of previous mapping failures
- Flat field mapping assumed fixed canonical roots.
- No intermediate document representation.
- Unknown sections risked loss or incorrect mapping.
- Prompt was extraction-oriented, not document-structure-oriented.

## 3. New Document IR schema
- `src/schema/documentIR.ts`: `DocumentIR`, `DynamicSection`, `DocumentIRItem`, `createEmptyDocumentIR`.
- Optional `dynamicSections` added to `CanonicalReportState`.
- Optional `documentIR` added to `DashboardMappingResult`.

## 4. Files created and modified
Created:
- `src/schema/documentIR.ts`
- `server/documentUnderstanding.ts`
- `docs/ai/PHASE_2_4_ARCHITECTURE_AUDIT.md`
- `tests/document-understanding.test.ts`
- `tests/duse-semantic-cases.test.ts`
- `docs/ai/PHASE_2_4_REPORT.md`

Modified:
- `server/openrouter.ts` (DocumentIR type, documentIR in result, understandDocument integration)
- `server.ts` (import + `/api/openrouter/document-understand` endpoint)
- `src/schema/types.ts` (optional dynamicSections)
- `src/App.tsx` (lazy loading)
- `src/components/DashboardMappingReviewModal.tsx` (IR display)

## 5. AI shared-runtime verification
- `understandDocument` uses `callOpenRouterChat` from existing `server/openrouter.ts`.
- No new provider or credential.
- Endpoint gated by existing rate limit, Turnstile gate, identity guard.
- Live OpenRouter call not executed in this environment; classified as implemented but not verified.

## 6. Semantic reasoning test results
- `tests/duse-semantic-cases.test.ts`: 8 PASS / 0 FAIL.
- Cases preserve unresolved facts (temperature 59, Mancarli, APAR total ambiguity).
- No automatic operational status assignment in IR validation.

## 7. Dynamic section test results
- `tests/document-understanding.test.ts`: 7 PASS / 0 FAIL.
- Original text preserved; dynamic section and item labels preserved; unknown type fallback.

## 8. Dashboard compatibility
- Existing canonical fields remain authoritative.
- New `dynamicSections` is optional.
- Lazy loading reduced main chunk: 992.34 KB -> 915.76 KB (gzip 301.55 KB -> 283.87 KB).
- TypeScript check PASS; build PASS.

## 9. Security findings
- No secret exposure changes.
- Attachment hardening from Phase 2.3C remains in place.
- AI output is schema-validated via `validateDocumentIR`.
- No arbitrary object mutation beyond validated fields.

## 10. Benchmark expected versus actual
- Benchmark report input not live-run through OpenRouter in this session.
- Expected: 100% preservation of factual statements, 0 fabricated facts, 0 silent loss.
- Actual in offline validation: preservation of provided IR fields and unresolved items.
- Live benchmark remains to be run.

## 11. Classifications
1. IMPLEMENTED AND VERIFIED:
   - Document IR schema and validation.
   - Document understanding module.
   - Semantic case tests.
   - Lazy loading bundle reduction.
2. IMPLEMENTED BUT NOT VERIFIED:
   - Live OpenRouter document understanding.
   - Live benchmark expected vs actual.
   - Dynamic section rendering in dashboard UI beyond review modal.
3. FAILED: none.
4. NOT IMPLEMENTED:
   - Full nested dynamic section dashboard renderer.
   - Automated orphan cleanup scheduling.
5. KNOWN LIMITATIONS:
   - AI output quality depends on model.
   - No multi-instance safety.
   - No live benchmark in this session.

## 12. Recommended next steps
- Run live benchmark with CLS Kauditan report and variants.
- Add E2E review of dynamic sections.
- Add report-store tests for dynamicSections persistence.

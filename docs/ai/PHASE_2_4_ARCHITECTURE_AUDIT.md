# Phase 2.4 Architecture Audit — Document Understanding & Semantic Mapping Engine (DUSE)

## Current architecture
- Frontend: React + CanonicalReportState (`src/schema/types.ts`).
- Deterministic parser pipeline produces dashboard state.
- AI Operational Analyst and Dashboard Mapping both use shared OpenRouter runtime (`server/openrouter.ts`, `callOpenRouterChat`).
- Dashboard Mapping endpoint: `/api/openrouter/analyze` with `task=dashboard_mapping`.
- Mapping result validated server-side (`dashboardMapOperational`) and reviewed in `DashboardMappingReviewModal`.
- Apply flow uses `src/utils/dashboardMapping.ts` allow-list roots and threshold recompute.

## Existing limitations
- Mapping is field-oriented and assumes fixed canonical roots.
- `DashboardMappingResult` stores flat fields only; no intermediate document representation.
- Unknown but meaningful sections can be lost or forced into unrelated fields.
- AI prompt focuses on keyword/field extraction rather than document structure.
- Review modal shows fields but not nested sections, unresolved facts, or unmapped content.
- `CanonicalReportState` has no generic dynamic section container.

## Root causes
- No Document IR between raw text and dashboard destination paths.
- No semantic reasoning layer for context-dependent facts.
- No support for arbitrary heading/section/item nesting in mapping output.
- Existing known-root allow-list is correct for safety but limits dynamic content.

## Required schema changes
- Add `src/schema/documentIR.ts` with `DocumentIR`, `DynamicSection`, `DocumentIRItem`.
- Add optional `dynamicSections?: DynamicSection[]` to `CanonicalReportState`.
- Add optional `documentIR` to `DashboardMappingResult`.
- Keep existing canonical fields authoritative.

## Compatibility risks
- Dynamic sections must not overwrite existing canonical fields.
- Lazy-loaded modals must remain functionally equivalent.
- Report store/report generator expect existing CanonicalReportState shape; new field is optional.
- Bundle size changes must not break mobile.

## Recommended implementation sequence
1. Architecture audit (this document).
2. Document understanding layer (`server/documentUnderstanding.ts`).
3. Document IR validation and preservation tests.
4. Semantic mapping integration into `dashboardMapOperational`.
5. Review UI exposure of IR/unresolved/dynamic sections.
6. Regression, security, benchmark tests.

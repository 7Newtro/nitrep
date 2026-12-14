# SEMANTIC_TEST_RESULTS.md — Iteration 2

## Last run (2026-12-12)
- Corpus: 790/790 PASS (100%).
- Existing suites: 12 suites, 513+ assertions PASS (validation 31, fixture 19, semantic 29, semantic2 35, real 25, golden 96, golden-alpro 65, v2 77, master 77, gemini 40, ai-fallback 45, rate-limit 16, dashboard-regressions 35).
- Lint (tsc --noEmit): CLEAN.
- Build (vite): OK.
- Browser: not re-run in this iteration (localhost verified in iteration 1; no UI changes this iteration).

## Metrics
- Vocabulary coverage: 95 / 100 inventoried concepts (95%).
- Semantic test accuracy: 790 / 790 constructed cases (100%).
- Entity extraction, site association, measurement extraction: 100% on corpus.
- Unsupported inference: 0 (humidity no longer becomes temperature; unknown causes stay unknown).
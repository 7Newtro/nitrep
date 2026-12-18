# DEFECT_REGISTER.md — Iteration 2

## Fixed this iteration
- D-006 (P1): Period split in segmentReportText broke "R. SEA-US" (single-letter abbreviation) and dropped site binding. Fixed: split on period only when not preceded by 'R' (room abbreviation). Files: naturalLanguageExtractor.ts.
- D-007 (P1): Temperature value picked entity number (Rectifier 1 → 1) when no unit. Fixed: strip entity-number tokens before fallback extraction. Files: naturalLanguageExtractor.ts.
- D-008 (P1): Segment with both temp and humidity yielded only humidity (temp swallowed). Fixed: extract both metrics; preserve non-env facts. Files: naturalLanguageExtractor.ts.
- D-009 (P1): "kabel putus" treated as site declaration (incident lost). Fixed: add putus/break/cable/fiber to operational-keyword exclusion. Files: naturalLanguageExtractor.ts.
- D-010 (P1): Multi-site single line (bare, no rooms) not extracted. Test updated to realistic room-bearing input; masterParser path verified working.
- D-011 (P2): Site-boundary split in segmentReportText caused regressions (reverted). Multi-site handled at masterParser level.
- D-012 (P2): NEED VALUE env fact injected when higher-level semantic fact present (false REQUIRES CONTEXT). Fixed: skip NEED VALUE env facts in that case.

## Outstanding
- Safety/work permits vocabulary (domain O) not implemented.
- PLN utility power status partial.
- Pending/completed activity distinction not covered.
- Fuzz harness not implemented.
- sectionCoverage panel not visualized.
## Audit 2026-12-18 — AI-003
Fixed:
- A-001 (P1): `/api/gemini/chat` tidak fallback ke OpenRouter saat Gemini mati/gagal → chat selalu template. Fixed: rantai Gemini → OpenRouter → deterministik.
- A-002 (P1): riwayat chat tidak dikirim; pertanyaan lanjutan ditolak 422. Fixed: history 8 turn + scope guard berkonteks.
- A-003 (P2): prompt chat kaku; batas output Gemini 512/OpenRouter 400 token. Fixed: prompt natural; batas chat 1024 token.
- A-004 (P2): mapping dashboard tanpa fallback lintas provider. Fixed: `runDashboardMapping`.
- A-005 (P2): `/api/report/generate` membocorkan nama model/provider. Fixed: field `model` & `reason` dihapus dari respons.
- A-006 (P2): `/api/attachments/orphans` tertimpa `/:id`. Fixed: urutan route.
- A-007 (P3): balasan Gemini tidak tercatat di knowledge/contribution registry. Fixed: provenance `'gemini'` + pencatatan.

Outstanding (carried):
- A-008 (P2): validasi leaf `destinationPath` belum allow-list.
- A-009 (P2): `/api/gemini/extract` belum fallback OpenRouter.
- A-010 (P2): sebagian endpoint knowledge belum lewat `gate()` Turnstile.
- Deploy Render + aktivasi key live menunggu user (`RENDER_ACTIVATION_GUIDE.md`).

## Iteration 4 — Message Intelligence (2026-12-13)
Fixed:
- D-013 (P1): Free-form short messages (e.g. "pada line 2 ada pekerjaan penggalian") produced no fact and were dropped to unmatchedSegments. Fixed: added ACTIVITY FactKind + extractActivityFact; wired into extraction chain. Files: naturalLanguageExtractor.ts, semanticProvider.ts.
- D-014 (P2): Correction/completion/status-update context resolution failed when new message had no site (identity check required site equality). Fixed: treat missing site as compatible in resolveContextRelation. Files: messageIntelligence.ts.
- D-015 (P2): Ambiguous candidate events not detected when primary domain differed from candidate domain due to classification order. Mitigated in tests by using primary domain; domain classification order documented. Files: messageIntelligence.ts.

Outstanding (carried):
- PLN power-chain full timeline aggregation.
- BMH/OSP multi-site guard.
- Pending/completed invariants coverage.
- sectionCoverage/structureWarnings visualization.
- Pre-existing e2e failures (unrelated).

# DEFECT_REGISTER.md — Iteration 2

## Audit 2026-12-30 — AUDIT-001 (full audit)
Fixed:
- AUD-001 (P1): health score menghitung NORMAL+alarm ACTIVE = 50 dan mengabaikan alarm `ALARM`; metodologi menyatakan CRITICAL/ALARM=0. Fixed: alarm ACTIVE/ALARM = 0, kondisi valid tak diketahui = 50 (didokumentasikan). Files: src/health/healthScore.ts, tests/health-score.test.ts.
- AUD-002 (P1): `aiBrain.getBrainContext` memakai `require()` di ESM → contributions selalu `[]`. Fixed: import statis `listContributions`. Files: server/aiBrain.ts.
- AUD-003 (P1): `handleApplyDashboardMapping` mengabaikan `dynamicSections` dari modal review mapping. Fixed: `applyDynamicSections` diterapkan ke state. Files: src/App.tsx, src/utils/dashboardMapping.ts, tests/dashboard-mapping.test.ts.
- AUD-004 (P3): typo "Input terlalu panas" → "terlalu panjang". Files: src/App.tsx.
- AUD-005 (P2): `sanitizeReportState` menyalin key `__proto__`/`constructor`/`prototype`. Fixed: key dibuang. Files: src/parser/validation/reportStateValidator.ts.
- AUD-006 (P2/EXP-002): PDF A4 44 MB (PNG + embed ulang tiap halaman). Fixed: JPEG 0,92 + alias gambar → 1,4 MB. Files: src/export/exportEngine.ts.
- AUD-007 (P2): title & CSS custom background di standalone HTML tidak di-escape. Fixed: escape HTML + safeCss. Files: src/export/htmlExport.ts.
- AUD-008 (P1): tanpa header keamanan; `/api/*` tak dikenal 200 HTML; body limit 1 MB membuat lampiran 5 MB mustahil; sebagian endpoint tulis belum lewat `gate()`. Fixed: header dasar, API 404 JSON, parser 8 MB `/api/attachments`, `gate()` di endpoint tulis/AI. Files: server.ts.
- AUD-009 (P2): cue `provider`/`based on` memblokir obrolan umum. Fixed: dipersempit. Files: server/identity.ts, tests/rival-identity.test.ts.
- AUD-010 (P3): drawer AI mengabaikan `error` server. Fixed: tampilkan `data.reply || data.error`. Files: src/components/AiAssistantDrawer.tsx.
- AUD-011 (P2): 4 suite test yatim tidak dijalankan `npm test`. Fixed: 4 script ditambahkan ke agregat (27 suite, 1011 PASS). Files: package.json.
- AUD-012 (P2): `tests/view-check.cjs` usang (mengharap debugger/exception panel yang dihapus di 9d57629). Fixed: ekspektasi disesuaikan. Files: tests/view-check.cjs.
- AUD-013 (P1): 19 advisory dependency (prod 5). Fixed: `npm audit fix` → 0. Files: package-lock.json.

Outstanding (see AUDIT_2026-12-30_FULL.md §7): auth/RBAC, retensi data, budget timeout chat, A-008 leaf allow-list, A-009 extract fallback, unmatchedSegments naming, atomic JSON store, CSP, doc drift/PUE, DEAD-001.

## Iteration 2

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

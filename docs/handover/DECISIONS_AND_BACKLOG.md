# DECISIONS_AND_BACKLOG.md — NITREP Handover

## 1. Keputusan Final (jangan ubah tanpa evaluasi)

- DEC-001: Parser deterministik satu-satunya jalur kebenaran.
- DEC-002: Session-only storage (tanpa DB eksternal); flat JSON knowledge layer adalah penyimpanan
  berbiaya nol, bukan DB.
- DEC-003: Scope guard endpoint AI.
- DEC-004: Semantic state vs presentation state terpisah.
- DEC-005: Band threshold RX/TX -40..+24 dBm.
- DEC-006: Corpus ALPRO sebagai golden reference.
- DEC-007: Gemini hanya semantic fallback (SemanticProvider).
- DEC-008: Observasi non-numerik = data valid.
- DEC-009: Export via container capture terpisah.
- DEC-010: GlowCursor dari resource `mouse/` via `ogl`.
- Identitas publik AI = RIVAL.AI.
- Default model OpenRouter = `openrouter/auto`.
- Privacy switch default production OFF, development ON bila key ada.
- AI (OpenRouter) hanya mengusulkan; backend NITREP otoritas validasi/status/threshold/alarm/persistensi.
- Retrieval default hanya `validated`, `operational_fact`, `user_correction`.
- Koreksi engineer = `user_correction` (unverified).
- Analisis AI = candidate knowledge dengan provenance.

---

## 2. Keputusan yang Masih Terbuka

- DEP-005: konflik peer TypeScript 7 vs typescript-eslint 8.
- DEP-006: `tsx` devDependency tapi dipakai runtime.
- AI-002: nasib `semanticProvider` + `/api/semantic/interpret` (hidupkan atau hapus).
- SEC-003: Turnstile client vs server fail-closed.
- DEAD-001: bersihkan modul mati.
- EXP-002: optimasi ukuran PDF.
- Aktivasi Gemini/OpenRouter production (AI-001) — butuh key + kebijakan data.
- Deploy (GIT-002) — butuh persetujuan user.
- Wiring frontend brain/alarm/health — pilihan UX.

---

## 3. Prioritas Pekerjaan Berikutnya (disarankan)

P0/P1:
1. Audit working tree (git diff/diff --cached) sebelum edit apapun.
2. Pastikan baseline hijau (tsc + npm test).
3. Putuskan nasib modul mati & peer dependency (DEP-005/DEAD-001).
4. Implementasi Turnstile client atau tandai tidak didukung (SEC-003).

P2:
5. Wiring frontend panel brain cycle, kandidat knowledge, validasi/reject, koreksi.
6. Wiring central alarm engine & health score ke dashboard/widget/laporan.
7. Orkestrasi continuous intelligence end-to-end + browser verification.

P3:
8. Optimasi PDF (EXP-002).
9. Role-based access control (jika auth tersedia).

---

## 4. Risiko Teknis

- Working tree besar & campuran (staged/unstaged/untracked) → risiko menimpa/kehilangan kerja.
- Banyak alias modul → risiko duplikasi/import salah.
- Env/switch privasi production default OFF → jangan aktifkan tanpa kebijakan data.
- Golden tests mengunci perilaku → perubahan sembarangan menyebabkan regresi.
- Peer dependency conflict → `npm ci` tanpa flag bisa gagal.
- `tsx` devDep → `npm ci --omit=dev` mematikan server.
- Turnstile server fail-closed → risiko outage jika diisi tanpa klien.
- Data runtime (`data/`) untracked → risiko kehilangan state.

---

## 5. Hal yang Tidak Boleh Diubah Tanpa Evaluasi

- Band threshold RX/TX -40..+24 dBm.
- Corpus `contoh inputan laporan tim/Load Sample.txt`.
- Golden tests `tests/golden.test.ts`, `tests/golden-alpro.test.ts`.
- Kontrak no-invention.
- Scope guard server.
- `isEditMode` selalu true.
- Identitas publik RIVAL.AI & guard kerahasiaan.
- Retrieval default (validated/operational_fact/user_correction).
- Aturan: AI hanya mengusulkan; backend otoritas.

---

## 6. Referensi Lengkap

- `docs/ai/TASK_QUEUE.md` — backlog terstruktur.
- `docs/ai/PROJECT_DECISIONS.md` — ADR lengkap.
- `docs/ai/DEFECT_REGISTER.md` — defect register.
- `docs/ai/DEPLOYMENT_GUIDE.md` — deployment.
- `docs/ai/CLI_GUIDE.md` — prosedur CLI/agent.
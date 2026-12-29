# CLI_GUIDE.md — Panduan CLI / AI Agent (apa pun)

> Project ini TIDAK bergantung pada memory satu CLI. Semua konteks permanen ada
> di repository. Bekerja di Freebuff, Claude Code, Gemini CLI, Codex, VS Code,
> terminal biasa — semua memakai prosedur yang sama.
> Terakhir diperbarui: 2026-12-30 (audit penuh AUDIT-001)

> **Baru mulai?** Baca `docs/ai/AUDIT_2026-12-30_FULL.md` §8 "Petunjuk lintas AI" dulu.
> Baseline sehat terbaru: **27 suite test, 1011 PASS / 0 FAIL** (bukan 456).

---

## 1. START (wajib, urutan sama untuk semua CLI)

```bash
# baca berurutan:
docs/ai/AI_HANDOFF.md
docs/ai/CURRENT_STATE.md
docs/ai/TASK_QUEUE.md
docs/ai/PROJECT_CONTEXT.md

# lalu inspeksi git & kode:
git status
git log --oneline -10
```

**JANGAN berasumsi ada konteks percakapan sebelumnya.** Lanjut HANYA dari
CURRENT_STATE / TASK_QUEUE.

## 2. INSPECT STATE

```bash
git status --short                 # apa yang berubah
npm run lint                        # tsc --noEmit (typecheck)
ls tests/                           # suite test
cat docs/ai/CURRENT_STATE.md        # fase, next action, last test
```

Peta cepat: arsitektur → `docs/ai/PROJECT_ARCHITECTURE.md`; keputusan lama →
`docs/ai/PROJECT_DECISIONS.md`; bug → `docs/ai/DEBUG_LOG.md`.

## 3. RUN TEST

```bash
npx tsc --noEmit
npm run test:semantic2          # test Improvement 2 (input wajib)
npm test                        # 27 suite sekaligus, exit code nyata
npm run build
```

Sehat = **27 suite, 1011 PASS / 0 FAIL**, `tsc` bersih, `npm audit` 0 kerentanan.
**Wajib hijau sebelum mengklaim selesai.**

QA browser (butuh Chrome + server lokal `:3000`):
`node tests/view-check.cjs` (11 OK), `node tests/mobile-375-check.cjs` (6 PASS),
`node tests/qa001-ui-export.cjs` (19 PASS; PDF A4 ±1,4 MB).

## 4. CONTINUE DARI CHECKPOINT

```bash
cat docs/ai/CURRENT_STATE.md     # → NEXT EXACT ACTION / STATUS: INTERRUPTED
cat docs/ai/TASK_QUEUE.md        # → task TODO prioritas teratas
```

Jika `STATUS: INTERRUPTED` — ada bagian COMPLETED/PARTIALLY/NOT COMPLETED +
FILES INVOLVED + NEXT EXACT ACTION. Lanjuti persis dari situ; jangan ulang
yang sudah COMPLETED.

## 5. BUILD & DEPLOY

```bash
npm run build       # vite build → dist/
npm run dev         # :3000 dev
NODE_ENV=production npm start
```
Detail: `docs/ai/DEPLOYMENT_GUIDE.md`.

## 6. UPDATE DOKUMENTASI (akhir sesi — WAJIB)

Setiap sesi berakhir (token habis / task selesai / pindah CLI), perbarui:

```
docs/ai/CURRENT_STATE.md        ← status + NEXT EXACT ACTION
docs/ai/TASK_QUEUE.md           ← TODO/IN_PROGRESS/DONE
docs/ai/CHANGELOG.md            ← entry perubahan kode
docs/ai/IMPLEMENTATION_LOG.md   ← detail bila perubahan besar
docs/ai/DEBUG_LOG.md            ← bila ada bug diperbaiki
docs/ai/TEST_LOG.md             ← bila test/behavior baru dicatat
```

Format: tanggal ISO `YYYY-MM-DD`, task ID (SEM-/UI-/EXP-/AI-/DEP-/DOC-),
kalimat jelas. Dokumen ≠ source code — cukup yang bermakna.

## 7. MODIFIKASI KODE DENGAN AMAN

1. **Catat dulu** requirement non-trivial ke `TASK_QUEUE.md` (ID + acceptance).
2. Baca file terkait dari TASK_QUEUE → FILES sebelum menyentuh.
3. Edit sesedikit mungkin — **jangan rewrite fitur yang sudah benar**.
4. Komentari **WHY/ASSUMPTION/EDGE CASE**, bukan mengulang nama variabel.
5. Jalankan `npx tsc --noEmit` + suite terkait (semantic-only → `test:semantic2`;
   sentuh parser → **9 suite penuh**).
6. Klaim hanya: `IMPLEMENTED + TESTED` (bila hijau) atau
   `IMPLEMENTED — NOT YET VERIFIED` (belum).
7. Update CHANGELOG + CURRENT_STATE.

### Konvensi penting (jangan dilanggar)

- Satu jalur kebenaran = parser deterministik; AI hanya draft (DEC-001).
- Nilai tidak disebut → null; jangan menebak (kontrak no-invention).
- Threshold RX/TX -40..+24 dBm & corpus ALPRO tidak diubah sembarangan.
- Secret tidak pernah masuk doc/commit/log/export.
- Golden test mengunci perilaku — gagal = regresi, perbaiki kodenya, jangan
  longgarkan asersi tanpa alasan requirement.
- ESM: jangan `require()` di `server/*.ts`; pakai import statis.
- Identitas: cue luas (`provider`, `based on`) pernah memblokir chat umum — uji
  pasangan positif+negatif di `tests/rival-identity.test.ts` setiap menambah cue.
- Health score: alarm ACTIVE/ALARM = 0; jangan dihitung netral 50.
- PDF: tetap JPEG + alias gambar (hindari 44 MB lagi).
- Body limit: parser 8 MB `/api/attachments` wajib sebelum parser global 1 MB.
- Keamanan server: header dasar, API 404 JSON, `gate()` di endpoint tulis.
- Setelah `npm audit fix`: jalankan tsc + `npm test` + build.

## 8. GIT

```bash
git status && git diff
git add <file terkait>            # jangan -A membabi buta bila ada file tak berhubungan
git commit -m "feat(semantic): ..."
# gaya: feat/fix/refactor/test/docs(scope): pesan jelas
# JANGAN commit secret; jangan push tanpa instruksi user.
```

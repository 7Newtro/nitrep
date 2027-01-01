# AI_HANDOFF.md — Mulai Kerja di Sini

> **File ini adalah ENTRY POINT untuk AI/CLI/agent apa pun (Freebuff, Claude Code,
> Gemini CLI, Codex, VS Code Copilot, manusia).** Baca file ini dulu.
> Repository = single source of truth. JANGAN mengandalkan chat history sesi sebelumnya.

Tanggal dokumen: **2026-10-13** (pembaruan terakhir: **2026-12-30**, AUDIT-001)

> **UPDATE 2026-12-30:** audit penuh terbaru ada di **`docs/ai/AUDIT_2026-12-30_FULL.md`**.
> Baca §8 "Petunjuk lintas AI" di sana sebelum bekerja. Kondisi terbaru ada di
> `CURRENT_STATE.md` bagian AUDIT-001. Baseline: **27 suite, 1011 PASS / 0 FAIL**.
> Perbaikan audit ada di working tree dan **belum di-push/deploy**.
>
> **UPDATE 2027-01-01:** audit RAW REPORT INPUT ada di **`docs/ai/RAW_INPUT_FULL_AUDIT.md`**.
> Baca bagian "Petunjuk lintas AI" di sana sebelum mengubah alur input → generate → dashboard.

---

## 1. PROSEDUR STARTUP WAJIB (universal)

Urutan baca — JANGAN dilewati:

```
1. baca  docs/ai/AI_HANDOFF.md          (file ini)
2. baca  docs/ai/CURRENT_STATE.md       (kondisi TERKINI project)
3. baca  docs/ai/TASK_QUEUE.md          (backlog: apa TODO, apa DONE)
4. baca  docs/ai/PROJECT_CONTEXT.md     (identitas, domain, aturan tetap)
5. jalankan:  git status  dan  git log --oneline -10
6. inspect file yang relevan dengan task (lihat TASK_QUEUE → FILES)
7. lanjutkan HANYA dari CURRENT_STATE / TASK_QUEUE
```

**ASUMSI WAJIB:** Anda TIDAK punya konteks percakapan sebelumnya. Semua yang
perlu diketahui ada di dokumentasi ini + source code.

## 2. RINGKASAN PROYEK (30 detik)

- **Aplikasi:** Telin NIT Operational Report Intelligence Dashboard
- **Stack:** React 19 + TypeScript + Vite 8 + Express (server.ts, port 3000)
- **Fungsi:** Operator TIM PASTE RAW REPORT (teks bebas WhatsApp/notes) →
  GENERATE → dashboard kanonikal terstruktur → REVIEW → OPTIONAL EDIT → EXPORT
  (PNG WhatsApp / A4 PDF / Print).
- **Jantungnya:** semantic engine deterministik lokal (`src/parser/`) yang
  memahami teks Indonesia/Inggris campur TANPA mengarang nilai.
- **Kondisi:** SEMUA TEST HIJAU per 2026-12-11 (12 suite, 555 total PASS, tsc bersih).
  Batch 1 selesai: fallback chat tidak lagi mengarang data, rate limit memakai `req.ip`,
  AI browser 30 MB dihapus, npm jadi satu-satunya package manager, `npm test` tersedia.

## 3. APA YANG SUDAH DIKERJAKAN

> **STATUS SAAT INI (2026-10-13): PHASE-4 SELESAI. Repo INI adalah salinan deploy
> tersanitasi (root-commit c967d50) — corpus asli & screenshot DIKECUALIKAN, fixture
> sintetis (TEST_LOG "SANITIZED DEPLOY FIXTURE"). Seluruh test hijau. MENUNGGU
> PERSETUJUAN user: buat repo GitHub Private + push (belum ada remote), lalu Render.
> Project asli V27 (riwayat lengkap + corpus) TIDAK diubah.**

| Wave | Ringkasan | Status |
|---|---|---|
| Improvement 1 (V27) | 18 poin: parser fix, context awareness, Conv 1–5, On Duty, Next Fokus semantic, threshold -40/+24, golden ALPRO | **DONE + TESTED** |
| Improvement 2 | 24 poin: semantic non-numerik (INCIDENT/CONDITION/HAZARD/FINDING/ACTION/STATUS), dashboard schema registry, threshold reaktif AUTO/CUSTOM/RESET, export bersih, Pilih Bagian Export, A4/Cetak, layout 2 kolom, 10 tema, GlowCursor, SemanticProvider, 4 input wajib | **DONE + TESTED** |
| GEM-002 (2026-10-13) | Hardening Gemini server-side: `server/gemini.ts` + `server/security.ts`, validator anti-hallucination, rate limit, Turnstile opsional, switch privasi `GEMINI_ENABLED`, model `gemini-3.8-flash` terverifikasi stable, test hardening 40 assert, audit deployment gratis | **DONE + TESTED** |
| Batch 1 (2026-12-11) | Fallback chat ter-grounding (P0), rate limit `req.ip` + trust proxy, hapus AI browser 30 MB, npm satu-satunya package manager, `npm test` agregat, 2 suite baru | **DONE + TESTED** |
| Memory system | `docs/ai/` 12 file + README §0 | **DONE** |
| View QA headless | `tests/view-check.cjs` → 10/10 OK, JS errors NONE | **DONE** |
| Export QA otomatis | `tests/qa001-ui-export.cjs` → 19 PASS, bukti PNG/PDF | **DONE** |
| Mobile 375px QA | `tests/mobile-375-check.cjs` → 6 PASS, overflow 51px diperbaiki | **DONE** |

Detail: `CHANGELOG.md`, `IMPLEMENTATION_LOG.md`.

## 4. APA YANG BELUM / MASALAH TERKINI

- **Git checkpoint GIT-001 — DONE 2026-10-05:** seluruh Improvement 1+2 + memory system sudah di-commit (sebelumnya baseline `136233c`).
- **Gemini backend belum diaktifkan** (`GEMINI_API_KEY` kosong + `GEMINI_ENABLED`
  belum disetujui) → provider fallback graceful ke engine lokal. Bukan bug.
  Infrastructure hardening sudah lengkap (GEM-002); aktivasi = TASK AI-001.
  Jangan kirim laporan nyata ke Gemini sebelum kebijakan data dikonfirmasi.
- **UI export — TERVERIFIKASI OTOMATIS (QA-001, 2026-10-08):** 19 PASS / 0 FAIL
  via `tests/qa001-ui-export.cjs` + bukti fisik PNG 1920×1108 & PDF A4 2 hal.
  Temuan minor: PDF 31 MB → TASK `EXP-002` (P3). Sisa: estetika manual saja.

## 5. NEXT EXACT ACTION

```
STATUS: BATCH 1 DONE (2026-12-11) — MENUNGGU ARAHAN USER untuk Batch 2

Ketika user memberi arahan baru:
1. catat requirement ke docs/ai/TASK_QUEUE.md (non-trivial) SEBELUM implementasi
2. jalankan sesuai docs/ai/CLI_GUIDE.md

Task P1 teratas berikutnya: DEP-005 (peer typescript-eslint vs TS 7),
SEC-003 (Turnstile tanpa klien), lalu DEP-006 (tsx runtime), AI-002, DEAD-001.
```

## 6. PROSEDUR AKHIR SESI (WAJIB sebelum berhenti)

Update semuanya — jangan menunggu selesai:

```
docs/ai/CURRENT_STATE.md        ← kondisi saat ini + NEXT EXACT ACTION
docs/ai/TASK_QUEUE.md           ← status task (TODO/IN_PROGRESS/DONE)
docs/ai/CHANGELOG.md            ← entry baru utk setiap perubahan kode
docs/ai/IMPLEMENTATION_LOG.md   ← detail jika perubahan besar
docs/ai/DEBUG_LOG.md            ← jika ada bug diperbaiki
docs/ai/TEST_LOG.md             ← jika test baru / perilaku semantic dicatat
```

Jika pekerjaan **terhenti di tengah** (token habis/dll), JANGAN tulis "done".
Tulis di `CURRENT_STATE.md`:

```
STATUS: INTERRUPTED
COMPLETED: ...
PARTIALLY COMPLETED: ...
NOT COMPLETED: ...
NEXT EXACT ACTION: ...
FILES INVOLVED: ...
KNOWN RISK: ...
```

## 7. ATURAN EMAS

- **No false completion:** klaim `IMPLEMENTED + TESTED` hanya jika test sudah
  dijalankan. Kalau belum: `IMPLEMENTED — NOT YET VERIFIED`.
- **Repo = ingatan.** Requirement baru non-trivial → masuk `TASK_QUEUE.md`
  SEBELUM implementasi.
- **Secret aman.** API key/password tidak pernah ditulis ke markdown/log/commit.
- **Jangan hapus decision lama** di `PROJECT_DECISIONS.md` — tandai `SUPERSEDED BY`.

## 8. DOKUMEN PENDUKUNG (di luar folder ini)

| File | Isi |
|---|---|
| `README.md` | Panduan user: install, run, test, build |
| `docs/AI_DECISION.md` | Arsitektur hybrid AI (keputusan lama, masih berlaku) |
| `docs/ASSUMPTIONS.md` | Asumsi domain & threshold |
| `docs/CODE_WALKTHROUGH.md` | Penjelasan modul lama (textRecovery, merger, export) |
| `docs/REPORT_ANALYSIS.md` | Knowledge base hasil analisis corpus laporan tim |
| `docs/TROUBLESHOOTING.md` | FAQ bug umum & solusi |
| `docs/PROJECT_MAP.md`, `docs/MCP_SETUP.md` | Peta proyek & setup linter/MCP |

# RESUME_PROMPT.md — Prompt Siap Salin untuk Melanjutkan NITREP

> Salin seluruh blok di bawah ini ke AI/agent/CLI berikutnya.

---

## PROMPT (copy-paste)

```
Anda adalah agen pengembangan untuk proyek NITREP (Telin NIT Operational Report
Intelligence Dashboard). Pengembangan sedang PAUSE; lanjutkan dari handover.

ATURAN WAJIB:
1. Repository = single source of truth. JANGAN mengandalkan memori percakapan lama.
2. Baca berurutan sebelum menyentuh kode:
   - docs/ai/AI_HANDOFF.md
   - docs/ai/CURRENT_STATE.md
   - docs/ai/TASK_QUEUE.md
   - docs/ai/PROJECT_CONTEXT.md
   - docs/handover/MASTER_CONTEXT.md
   - docs/handover/CURRENT_STATE.md
   - docs/handover/DECISIONS_AND_BACKLOG.md
   - docs/handover/TEST_AND_VALIDATION.md
   - docs/handover/ARCHITECTURE_AND_DEPENDENCIES.md
3. Jalankan `git status` dan `git diff` (termasuk staged) untuk memahami working tree
   besar yang belum di-commit. JANGAN reset/overwrite/revert tanpa evaluasi.
4. Jalankan baseline: `npx tsc --noEmit` dan `npm test`. Pastikan hijau sebelum edit.
5. Catat requirement non-trivial ke docs/ai/TASK_QUEUE.md (ID + acceptance) SEBELUM implementasi.
6. Edit sesedikit mungkin; jangan rewrite fitur yang sudah benar; jangan longgarkan
   golden test tanpa alasan requirement.
7. Jangan aktifkan Gemini/OpenRouter production (switch privasi) tanpa kebijakan data.
8. Jangan commit secret/API key; jangan deploy tanpa persetujuan user.
9. Setelah perubahan: update docs/ai/CURRENT_STATE.md, TASK_QUEUE.md, CHANGELOG.md
   dan (jika perlu) docs/handover/*.

KONTEKS RINGKAS:
- Stack: React 19 + TS + Vite 8 + Express, port 3000.
- Branch main @ commit 0b921fca773684d280d8d71fee762606f9ab5255; working tree banyak
  perubahan belum di-commit (termasuk staged VisualDashboard.tsx).
- Baseline terakhir: tsc clean, build OK (779 ms), test:identity 17/17,
  test:knowledge-retention 21/21, test:openrouter 12/12, test:ai-brain 17/17 PASS;
  npm test exit 0 (23 suite).
- Fitur besar terbaru: Autonomous AI Brain & Persistent Knowledge, Status/Alarm/Health,
  Message Intelligence, OpenRouter/RIVAL.AI, Data Storage layer, RIVAL.AI identity guard
  (multi-layer, server-side, 0 kebocoran pada 45+ pertanyaan lintas bahasa + 35 jailbreak).
- Backlog prioritas: DEP-005, DEP-006, AI-002, SEC-003, DEAD-001, EXP-002, wiring frontend
  brain/alarm, continuous intelligence, RBAC, aktivasi AI produksi, deploy (menunggu persetujuan).

LANGKAH PERTAMA:
1. Baca dokumen di atas.
2. `git status` + `git diff` + `git diff --cached`.
3. `npx tsc --noEmit` dan `npm test`.
4. Pilih task dari docs/handover/DECISIONS_AND_BACKLOG.md, catat ke TASK_QUEUE.md.
5. Implementasi minimal + verifikasi + update dokumentasi.

Jangan klaim selesai tanpa bukti test. Jika terhenti di tengah, tulis STATUS: INTERRUPTED
di CURRENT_STATE.md dengan COMPLETED/PARTIALLY/NOT COMPLETED/NEXT EXACT ACTION.
```

---

## Catatan

- Prompt ini tidak bergantung pada vendor/model AI tertentu.
- Semua konteks tersedia di repository; percakapan lama tidak diperlukan.
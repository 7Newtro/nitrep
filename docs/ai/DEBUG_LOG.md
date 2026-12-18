# DEBUG_LOG.md — Bug Nyata & Perbaikan

> Hanya bug yang benar-benar terjadi. Format: BUG ID · SYMPTOM · REPRODUCTION ·
> ROOT CAUSE · FIX · REGRESSION TEST · STATUS.

---

## BUG-001 · 2026-10-03 · Baris report tergabung lintas newline

- **SYMPTOM:** Data hilang/tercampur; baris report jadi satu potongan aneh.
- **REPRODUCTION:** Laporan multi-baris dengan pemisah spasi/tanda baca tertentu.
- **ROOT CAUSE:** Pola separation di `textRecovery.ts` memakai `\s*` yang ikut
  menelan newline → baris berbeda tergabung.
- **FIX:** Separation rules pakai `[ \t]`; asterisk mid-line hanya `[ \t]+\*[ \t]+`.
- **REGRESSION TEST:** `test:validation` 31, `test:real` 25, `test:golden` 96.
- **STATUS:** FIXED — dikunci golden.

## BUG-002 · 2026-10-03 · IGG channel bocor antar-section

- **SYMPTOM:** Kanal IGG salah tempat / duplikat setelah ganti section.
- **ROOT CAUSE:** `extractIggChannels` tanpa scope line.
- **FIX:** Scope `activeFp + activeLineNo`, reset saat header section lain;
  typo `"*Line"` → tunggu line terisi.
- **REGRESSION TEST:** golden + golden-alpro (14 kanal NORMAL).
- **STATUS:** FIXED.

## BUG-003 · 2026-10-03 · Heading ruangan ikut jadi data

- **SYMPTOM:** "Rectifier 1" jadi observation VALUE/NEED VALUE.
- **ROOT CAISON:** Ekstraktor memperlakukan heading sebagai data.
- **FIX:** `isEntityNumberingOnly` + room heading = **context** (update `currentRoom`)
  bukan data; `lookaheadHasEnvironmentValue` menahan parent heading yang child-nya
  ber-nilai; fuel tak mewarisi room dari parent.
- **REGRESSION TEST:** fixture 19, v2 79.
- **STATUS:** FIXED. (Muncul lagi sebagai regresi 2026-10-04 — lihat BUG-008.)

## BUG-004 · 2026-10-03 · Suhu / site salah bind (Kauditan vs Manado)

- **SYMPTOM:** Suhu masuk site yang salah (poin troubleshooting lama).
- **ROOT CAUSE:** inheritance site level-dokumen berlaku untuk multi-site.
- **FIX:** inheritance HANYA single-site; multi-site per-section/line-based;
  reset `currentRoom` saat ganti site.
- **REGRESSION TEST:** golden-alpro (multi-site ALPRO lolos).
- **STATUS:** FIXED.

## BUG-005 · 2026-10-04 · Validity gate menolak input kualitatif (SEM-102)

- **SYMPTOM:** "kebakaran cls kauditan" → score 0.5 < 1.5 → input ditolak,
  dashboard kosong.
- **REPRODUCTION:** `parseRawOperationalReport('kebakaran cls kauditan')`.
- **ROOT CAUSE:** `inputValidityGate.ts` hanya menskor cue numerik.
- **FIX:** tambah skor cue kualitatif (incident/hazard/finding/action/personnel/
  condition) → threshold efektif bisa tercapai oleh input pendek bermakna.
- **REGRESSION TEST:** `test:semantic2` (35) + seluruh 9 suite hijau.
- **STATUS:** FIXED — TESTED.

## BUG-006 · 2026-10-04 · False conflict site condition

- **SYMPTOM:** conflict suhu muncul padahal bukan konflik (setelah tipe baru ditambah).
- **REPRODUCTION:** jalankan `test:semantic` setelah ekstraktor baru.
- **ROOT CAUSE:** heading "R.NMS" tidak match (room tak ter-update) + heading
  "Rectifier 1" kini jadi EQUIPMENT_REFERENCE → room basi terpakai.
- **FIX:** heading ruangan = context (bukan data); EQUIPMENT_REF dibatasi PAC/AC;
  conflict gate hanya metrik numerik.
- **REGRESSION TEST:** semantic 29, semantic2 35, golden 96.
- **STATUS:** FIXED — TESTED.

## BUG-007 · 2026-10-04 · "Conv 3 fault" tersedot ekstraktor INCIDENT (IMP2-007a)

- **SYMPTOM:** Converter status hilang dari dashboard setelah tipe INCIDENT ada.
- **ROOT CAUSE:** kata "fault" memicu `extractIncidentFact` tanpa guard domain conv.
- **FIX:** guard keyword CONVERTER sebelum dianggap INCIDENT.
- **REGRESSION TEST:** golden 96 (Conv assertions), master 77.
- **STATUS:** FIXED — TESTED.

## BUG-008 · 2026-10-04 · Destinasi FUEL berubah dari kontrak v2 (IMP2-007b)

- **SYMPTOM:** golden test gagal pada destination FUEL setelah OBSERVATION_META diperluas.
- **ROOT CAUSE:** mapping destination FUEL ikut tergeser saat menambah meta tipe baru.
- **FIX:** kembalikan mapping destination FUEL ke format v2.
- **REGRESSION TEST:** golden 96 PASS.
- **STATUS:** FIXED — TESTED.

## BUG-009 · 2026-10-04 · Equipment "BMH KOTOR" (IMP2-007c)

- **SYMPTOM:** `"bmh kotor site kauditan"` → equipment = `BMH KOTOR` (kata kondisi
  menempel nama entity) → label Exception aneh: "kotor pada BMH KOTOR".
- **REPRODUCTION:** `extractFactsFromText('bmh kotor site kauditan')`.
- **ROOT CAUSE:** regex `bmh(?:\s+[a-z\-]+)?` ikut menyerap kata berikutnya.
- **FIX:** designator BMH dibatasi `(?:\s+\d+|\s+[a-d])?` di `extractConditionFact`
  dan `extractHazardFact`.
- **REGRESSION TEST:** semantic2 35 PASS (Finding=DIRTY pada BMH), 9 suite hijau.
- **STATUS:** FIXED — TESTED.

## BUG-010 · 2026-10-10 · GlowCursor tidak pernah tampil (~FB-010 / UI-005)

- **SYMPTOM:** Efek glow cursor tidak muncul sama sekali di browser; kanvas
  WebGL ada (z-40, block) tapi piksel tidak pernah berubah (>100 warning
  console `Active uniform uPoints[0] has not been supplied`).
- **REPRODUCTION:** `node tests/glow-cursor-check.cjs` → screenshot clip region
  identik sebelum/sesudah pointer masuk.
- **ROOT CAUSE (dua lapis):**
  1. `window.addEventListener('pointerenter')` — event `pointerenter` TIDAK
     bubble → tidak pernah terpicu di window → `pointerInside` selamanya
     false → `uFade` selalu 0 → shader discard semua piksel.
  2. ogl 1.0.11 `Program.use()`: uniform array dicek via
     `Array.isArray(uniform.value)` — kode pass **Float32Array** (bukan plain
     Array) → `uPoints` dianggap "not supplied" → titik trail tidak pernah
     dikirim ke GPU (meski fade benar, trail tetap tidak tampil).
- **FIX:** listener `pointerover` (bubble) + `pointerInside = true` di
  `updatePointer`;   `pointData` = plain `new Array(MAX_POINTS*2).fill(0)`
  (GlowCursor.tsx).
- **REGRESSION TEST:** `tests/glow-full-check.cjs` 5 PASS (render✓, idle
  fade✓, hidden saat .exporting✓, di luar node dashboard✓, JS errors none✓);
  9 suite 456 PASS; tsc clean.
- **STATUS:** FIXED — TESTED.

## BUG-011 · 2026-12-18 · Chat tidak fallback ke OpenRouter

- **SYMPTOM:** Saat `GEMINI_API_KEY` kosong, AI Operational Analyst selalu menjawab dengan template deterministik walau `OPENROUTER_ENABLED=true` dan key OpenRouter ada.
- **ROOT CAUSE:** `/api/gemini/chat` langsung memanggil `generateGroundedAnswer()` bila `!isGeminiReady()` dan tidak pernah mencoba OpenRouter.
- **FIX:** Urutan chat Gemini → OpenRouter → deterministik lewat helper `runOpenRouterChat`; berlaku juga untuk `/api/openrouter/chat`.
- **REGRESSION TEST:** `test:openrouter` 12 PASS, `test:ai-fallback` 45 PASS, `test:identity` 17 PASS; smoke lokal.
- **STATUS:** FIXED — TESTED OFFLINE.

## BUG-012 · 2026-12-18 · Riwayat percakapan hilang & pertanyaan lanjutan ditolak

- **SYMPTOM:** Pertanyaan lanjutan seperti "kenapa?" ditolak 422; model tidak tahu konteks pertanyaan sebelumnya.
- **ROOT CAUSE:** `AiAssistantDrawer` hanya mengirim `question` + `reportSummary`; server hanya memeriksa `isOperationalInput(question)`.
- **FIX:** Kirim 8 turn terakhir sebagai `history`; server memvalidasi riwayat dan mengizinkan pertanyaan lanjutan bila riwayat operasional; `chatAnswer` memakai multi-turn `contents`.
- **REGRESSION TEST:** tsc clean; smoke scope guard non-operasional tetap 422.
- **STATUS:** FIXED — TESTED OFFLINE.

## BUG-013 · 2026-12-18 · `/api/attachments/orphans` tertimpa route `:id`

- **SYMPTOM:** `GET /api/attachments/orphans` mengembalikan 404 "Attachment not found".
- **ROOT CAUSE:** Route `/api/attachments/:id` didaftarkan sebelum `/api/attachments/orphans`; Express mencocokkan `:id` lebih dulu.
- **FIX:** Pindahkan route orphans sebelum route `:id`.
- **REGRESSION TEST:** smoke lokal → 200 berisi `orphans`, `usedCount`, `total`.
- **STATUS:** FIXED — TESTED.

## BUG-014 · 2026-12-18 · Nama model/provider bocor di `/api/report/generate`

- **SYMPTOM:** Respons report generator menyertakan field `model` (nama model/provider OpenRouter).
- **ROOT CAUSE:** Endpoint mengembalikan `result.model` / `'deterministic'` dan `reason` error mentah.
- **FIX:** Hapus `model` dan `reason` dari respons; error dicatat di log server; fallback tetap `isAiGenerated:false`.
- **REGRESSION TEST:** tsc clean; build OK; `npm test` exit 0.
- **STATUS:** FIXED — TESTED OFFLINE.

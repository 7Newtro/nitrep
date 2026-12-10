# PROJECT_DECISIONS.md — Architecture Decision Record (ringan)

> Keputusan TIDAK DIHAPUS. Jika berubah, tambahkan `SUPERSEDED BY: DEC-xxx` di
> entry lama. Format: DATE · DECISION · WHY · ALTERNATIVES · IMPACT · STATUS.

---

## DEC-001 · 2026-09-30 · Parser deterministik sebagai satu-satunya jalur kebenaran
- **DECISION:** Semua fakta dashboard divalidasi parser lokal; AI/LLM hanya
  menghasilkan draft yang diconvert ke kalimat kanonik lalu diparse ulang.
- **WHY:** Anti-hallucination — fakta karangan otomatis dibuang validator.
- **ALTERNATIVES:** LLM langsung menulis state dashboard; hybrid tanpa validator.
- **IMPACT:** AI tak bisa menyuntik nilai; tambah biaya konversi per fitur AI.
- **STATUS:** ACTIVE

## DEC-002 · 2026-09-30 · Session-only storage (tanpa database)
- **DECISION:** State hidup di memori browser + localStorage kecil (override).
- **WHY:** Aplikasi satu-arah operator→export; tidak ada kebutuhan multi-user.
- **ALTERNATIVES:** IndexedDB, backend DB.
- **IMPACT:** Riwayat laporan hilang saat refresh; sudah di-accept (`docs/ASSUMPTIONS.md` §4).
- **STATUS:** ACTIVE

## DEC-003 · 2026-10-01 · Scope guard untuk endpoint AI
- **DECISION:** `OPERATIONAL_SCOPE_RE` di server menolak input non-operasional
  SEBELUM menyentuh Gemini (jawaban fallback deterministik tersedia).
- **WHY:** Hemat kuota, anti penyalahgunaan, aplikasi = laporan operasional.
- **ALTERNATIVES:** Tanpa guard (biaya tidak terkontrol); AI menebak sendiri.
- **IMPACT:** Pertanyaan umum di luar domain dibalas jawaban tetap.
- **STATUS:** ACTIVE

## DEC-004 · 2026-10-02 · Pisahkan semantic state vs presentation state
- **DECISION:** `manualEdits` (presentation) di-apply di atas hasil parser;
  regenerate TIDAK menghapus edit user (kecuali Clear/Rebuild).
- **WHY:** Edit visual user tidak boleh hilang oleh perhitungan ulang semantic.
- **ALTERNATIVES:** Simpan hasil parse hasil edit (mengotori state semantic).
- **IMPACT:** `applyManualEdits` harus dipanggil konsisten di semua jalur generate.
- **STATUS:** ACTIVE

## DEC-005 · 2026-10-02 · Band threshold RX/TX = -40..+24 dBm
- **DECISION:** RX/TX optical dinilai pada band -40..+24 dBm (bukan aturan
  lama -35 warning/10..16 tx saja), sign-agnostic untuk PFE current.
- **WHY:** Sesuai standar instruksi NOC + konfirmasi user (Improvement 1 #16).
- **ALTERNATIVES:** Threshold lama; per-parameter penuh via registry.
- **IMPACT:** Dikunci golden test; mengubah = regresi disengaja (wajib sign-off).
- **STATUS:** ACTIVE

## DEC-006 · 2026-10-03 · Corpus laporan ALPRO sebagai golden reference
- **DECISION:** `contoh inputan laporan tim/Load Sample.txt` (laporan asli) =
  input Load Sample & golden test (`test:golden-alpro`, 65 assert).
- **WHY:** Dummy report menyembunyikan bug domain nyata; corpus = knowledge base.
- **ALTERNATIVES:** Report sintetis.
- **IMPACT:** Jangan ganti file; parser harus selalu lolos corpus ini.
- **STATUS:** ACTIVE

## DEC-007 · 2026-10-04 · Gemini hanya sebagai semantic fallback (SemanticProvider)
- **DECISION:** Abstraksi `SemanticProvider = Local | Gemini`; frontend tidak
  pernah panggil Gemini langsung; key server-side; output structured JSON;
  tanpa key → HTTP 503 graceful → fallback lokal. Jangan wiring Gemini ke
  seluruh app sebelum semantic contract stabil.
- **WHY:** Local engine harus tetap bekerja tanpa Gemini; keamanan key; kontrak
  JSON = bisa divalidasi parser.
- **ALTERNATIVES:** SDK langsung di frontend (bocor key); banyak MCP/connector;
  chatbot-driven dashboard.
- **IMPACT:** `server.ts` + `/api/semantic/interpret`; AI hanya untuk resolusi ambigu.
- **STATUS:** ACTIVE

## DEC-008 · 2026-10-04 · Observasi non-numerik = data valid
- **DECISION:** `FactKind` diperluas (INCIDENT/CONDITION/HAZARD/FINDING/ACTION/
  STATUS/EQUIPMENT_REFERENCE); "REQUIRES CONTEXT" hanya bila konteks benar-benar
  tak bisa di-resolve; nilai tidak disebut = null, jangan dikarang.
- **WHY:** Laporan tim banyak berisi temuan/kondisi tanpa angka; menolaknya =
  kehilangan informasi; mengarang = melanggar kejujuran data.
- **ALTERNATIVES:** Hanya numerik (status quo lama); tebak nilai default.
- **IMPACT:** Validity gate diturunkan untuk input kualitatif; exception panel
  kini bertipe.
- **STATUS:** ACTIVE

## DEC-009 · 2026-10-04 · Export via container capture terpisah
- **DECISION:** Semua export (PNG/PDF/print) menangkap container off-screen /
  state final, bukan DOM dashboard apa adanya; `body.exporting` menyembunyikan
  marker; GlowCursor & debugger di luar area capture.
- **WHY:** Export harus bersih seperti hasil final (tanpa marker/debug/glow).
- **ALTERNATIVES:** Klon DOM lalu strip marker (rapuh).
- **IMPACT:** Komponen exportable harus dirender di dalam container capture.
- **STATUS:** ACTIVE

## DEC-010 · 2026-10-04 · GlowCursor dari resource `mouse/` via `ogl`
- **DECISION:** Implementasi GlowCursor diadaptasi dari resource lokal folder
  `mouse/` (react-bits JS-CSS), runtime `ogl` — dipasang sebagai overlay UI-only.
- **WHY:** Pilihan resmi user; kompatibel dependency (tanpa merusak React 19/Vite);
  tidak ikut export.
- **ALTERNATIVES:** `npx shadcn add @react-bits/...` (butuh konfig shadcn yang
  tidak ada di project — ditolak demi stabilitas dependency).
- **STATUS:** ACTIVE

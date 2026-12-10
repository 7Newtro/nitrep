# PROJECT_CONTEXT.md — Identitas & Aturan Project

> Dibaca AI baru TANPA chat history. Jangan diubah kecuali domain berubah.

---

## 1. APLIKASI

- **Nama:** Telin NIT Operational Report Intelligence Dashboard (V27)
- **Tujuan:** Operator TIM menempel laporan operasional harian dalam teks bebas
  (catatan WhatsApp/notes, campur Indonesia-Inggris, typo) → aplikasi memahaminya
  → dashboard kanonikal terstruktur → review/edit → export (PNG/PDF/print).
- **Prinsip inti:** *Jangan memaksa manusia menulis seperti database.*
  Sistem yang bekerja keras memahami laporan.
- **Alur user:** `PASTE RAW REPORT → GENERATE → REVIEW → OPTIONAL EDIT → EXPORT`

## 2. USER / PERSONA

Operator/network operations Telin (PT Telekomunikasi Indonesia International)
NIT Manado — bukan developer. Menempel laporan harian dari lapangan.

## 3. DOMAIN

Laporan operasional harian **Cable Landing Station (CLS)** & jaringan transport
optik laut. Fasilitas fisik, daya, optik, keamanan, lingkungan.

## 4. TERMINOLOGY (kamus resmi)

**Site (3, jangan ditambah sembarangan):**
- `KAUDITAN` → CLS Kauditan (juga disebut "kauditan", "CLS Kauditan")
- `MANADO_MINAHASA` → CLS Manado Minahasa (alias: "manado minahasa", "MMR site")
- `DC_MDO_CENTRUM` → DC MDO Centrum (alias: "centrum", "dc centrum")

**Room (canonical):** `MMR`, `NMS`, `SEA-US`, `RECTIFIER 1/2/A/B`, `BIFROST`,
`DATA CENTER`, `CO-LOCATION`, `R.JOCKEY`, dst. (registry: `src/parser/vocabulary/siteRegistry.ts`)

**Equipment:** `PAC 1/2`, `UPS`, `Genset`, `Battery`, `Rectifier`, `Converter`,
`BMH` (Beach Manhole), `CCTV`, `APAR`, `NMS`.

**Metric & standar:** suhu (°C, standar ASHRAE TC 9.9), kelembapan (%), RX/TX
optical (dBm, band **-40..+24**), PFE current (mA, -1350..-1050), BBM (L),
Conv 1–5 voltage, keamanan (patroli/BMH/CCTV), cuaca (CERAH/HUJAN/BERAWAN),
pihak ke-3 (activity/negasi "nihil").

**Istilah jaringan:** SEA-US (Davao/Guam L1/L2), IGG, DWDM, BIFROST, subsea
cable fault, shunt fault, fiber break, OTDR, NOC/NEC.

## 5. PRINSIP SEMANTIC

1. Observasi **tidak wajib numerik** — status/incident/condition/hazard/finding/
   action/personnel valid tanpa angka.
2. **Analisis berlapis** (document→section→paragraph→sentence→clause→entity→
   meaning→target), bukan keyword-matching satu kata.
3. **JANGAN mengarang nilai**: humidity %, PAC state, severity — kalau tidak
   ditulis, biarkan null/"unknown".
4. **REQUIRES CONTEXT hanya** bila entity/makna benar-benar tak bisa ditentukan
   dari seluruh konteks dokumen. Kalimat bermakna jelas = VALID observation.
5. Istilah rancu → resolve via document context → corpus → domain knowledge →
   (opsional) AI resolution → jika masih ambigu: **unknown, jangan dipaksa**.
6. Satu jalur kebenaran: **parser deterministik**. AI/LLM hanya menghasilkan
   draft yang divalidasi parser yang sama.

## 6. PRINSIP DASHBOARD

- Semantic state (fakta dari report) & presentation state (edit visual user)
  **terpisah** — jangan dicampur.
- Penempatan mengikuti dashboard schema/registry (`dashboardRegistry.ts`):
  section→card→site→room→equipment→metric→visualization.
- Exception/Temuan HANYA dari tipe: incident, hazard, abnormal condition,
  finding, warning, maintenance issue — bukan semua observasi.
- Next Fokus editorial compact (`01 Judul \n kalimat`) — isi dari semantic
  analysis, tanpa hallucinate action.

## 7. PRINSIP EXPORT

- Export = **state terakhir yang terlihat user**, bersih: tanpa edit marker,
  tanpa debug, tanpa GlowCursor, tanpa status AI.
- WhatsApp: font besar/readable; opsional pilih bagian → 1 gambar komposisi.
- A4 PDF → langsung download; Cetak → print dialog browser (tanpa download).

## 8. SECURITY

- **API key hanya server-side** (`.env`, git-ignored). Frontend tidak pernah
  memanggil Gemini langsung.
- Tidak mengekspos: API key, model credential, status internal AI ke UI.
- Jangan tulis secret ke: dokumentasi, commit, log, screenshot, export.
  Placeholder: `GEMINI_API_KEY=<SERVER_SECRET>`.

## 9. ATURAN AI / GEMINI

- Arsitektur: `corpus + domain semantic registry + dashboard schema + LOCAL
  engine + AI fallback` (bukan banyak MCP/connector demi kesan "AI").
- Gemini hanya untuk: `RAW REPORT → semantic interpretation → structured JSON`.
  BUKAN dashboard rendering, BUKAN chatbot (chat endpoint lama hanya untuk
  pertanyaan operator, bukan bagian dari pipeline dashboard).
- Backend abstraction: `SemanticProvider = LocalSemanticProvider |
  GeminiSemanticProvider` (`src/services/semantic/semanticProvider.ts`).
- Tanpa key → graceful fallback ke lokal; jangan pernah gagal crash.

## 10. YANG TIDAK BOLEH DIUBAH (tanpa alasan kuat + update dokumentasi)

- Band threshold RX/TX **-40..+24 dBm** (known-good; user sudah konfirmasi).
- Corpus `contoh inputan laporan tim/Load Sample.txt` = laporan ALPRO ASLI
  (golden input; jangan diganti dummy).
- Test golden: `tests/golden.test.ts`, `tests/golden-alpro.test.ts` — asersinya
  mengunci perilaku; ubah hanya jika requirement eksplisit berubah.
- Kontrak "no invented value" (lihat §5.3) — inti kejujuran aplikasi.
- Scope guard server (`OPERATIONAL_SCOPE_RE`) — laporan saja, bukan chatbot umum.
- `isEditMode` selalu `true` (fitur View/Edit toggle sudah dihapus; jangan dikembalikan).

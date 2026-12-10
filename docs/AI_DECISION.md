> **STATUS 2026-12-11 — KEPUTUSAN INI TIDAK LAGI DITERAPKAN (SUPERSEDED BY BATCH 1).**
> Modul browser embedding `src/ai/semanticAiWorker.ts` dan `src/services/aiEngine.ts` DIHAPUS
> karena tidak pernah dikonsumsi (`classifySegmentsWithAi` nol pemanggil) sementara setiap
> Generate mengunduh model ±30 MB dari CDN. Jalur AI yang hidup sekarang: parser deterministik
> + `/api/gemini/extract` (server-side, opsional). Dokumen ini disimpan sebagai riwayat keputusan;
> jangan dipakai sebagai arsitektur saat ini. Lihat `docs/ai/PROJECT_ARCHITECTURE.md` §10/§13.

# AI DECISION — Production Semantic AI Layer (V2 Req #12, #31, #44–46, #47)

> Keputusan arsitektur AI untuk **Telin NIT Operational Report Intelligence**.
> Constraint mutlak: **FREE · NO PAID API · NO API KEY · SIMPLE DEPLOY · INTERNET · BROWSER EXECUTION PREFERRED**.

---

## 1. Keputusan Produksi (Req #46)

```text
Chosen AI      : Feature-extraction (embedding) multilingual kecil — BUKAN LLM besar
Model          : Xenova/multilingual-e5-small, dtype "q8" (terquantisasi)
Runtime        : Transformers.js v4.0.1 + ONNX Runtime Web, lazy-load dari CDN (jsDelivr)
Why            : Kebutuhan inti aplikasi = entity resolution + context resolution +
                 classification pada segmen ambigu — bukan conversational ability.
                 Deterministic engine sudah terbukti (golden tests) untuk format
                 yang diketahui; AI hanya mengisi celah AMBIGUITY layer (Req #40).
Model size     : ± 30 MB (q8, cached browser) — vs 500 MB+ untuk LLM kecil sekalipun
WebGPU         : Dicoba dulu (device: 'webgpu') — akselerasi bila tersedia
WASM fallback  : WAJIB & otomatis (device: 'wasm') — WebGPU bukan requirement (Req #31)
Browser support: Chrome/Edge/Firefox/Safari modern (WASM universal; WebGPU partial)
First load     : Lazy di GENERATE pertama, NON-BLOCKING — pipeline deterministic
                 tidak pernah menunggu model; UX "↓ Loading model..." (Req #32/#33)
Caching        : Cache API browser internal transformers.js (HF Hub) — first-load
                 hanya sekali per browser
Deployment     : Static hosting biasa (Vite build); TANPA server inference tambahan
API requirement: TIDAK ADA (tanpa API key, tanpa paid API)
Cost           : Rp 0
```

## 2. Perbandingan Opsi (Req #12 — evaluasi aktual)

| Kriteria | **A. Transformers.js + ONNX (DIPILIH)** | B. WebLLM / browser LLM | C. Local WASM inference custom | D. Browser inference lain | E. Server-side free-tier |
|---|---|---|---|---|---|
| Model quality utk extraction | Cukup (embedding + similarity) | Tinggi tapi overkill | Tergantung porting | Variatif | Tinggi |
| Bahasa Indonesia | ✓ (multilingual-e5) | Sebagian model saja | Sulit | Variatif | ✓ |
| Context understanding | ✓ utk classification | ✓✓ | ✗ | Variatif | ✓✓ |
| Typo tolerance | ✓ (embedding robust) | ✓ | ✗ | Variatif | ✓ |
| Inference speed | ms (embedding) | detik–menit | ms | Variatif | detik (+network) |
| Bundle/model size | ± 30 MB q8 | 1–4 GB (!) | kecil | Variatif | 0 (server) |
| RAM requirement | rendah | 4–8 GB (!) | rendah | Variatif | server-side |
| Browser compatibility | universal (WASM) | partial (butuh WebGPU besar) | universal | Variatif | universal |
| WebGPU support | ✓ opsional | ✗ wajib | ✗ | Variatif | n/a |
| Deployment complexity | sangat rendah | tinggi | tinggi (porting) | sedang | butuh server |
| API key requirement | tidak | tidak | tidak | kadang | sering |
| Cost | Rp 0 | Rp 0 | Rp 0 | variatif | free-tier terbatas |
| Privacy (Req #36) | ✓ 100% di browser | ✓ | ✓ | ✓ | ✗ report keluar |

**Keputusan:** Opsi **A**. LLM besar (B) melanggar prinsip Req #13/#45: terlalu berat untuk
first-load publik, dan Ollama/penyedia server dilarang sebagai dependency produksi.
Deterministic engine + model kecil = **hybrid** — terbukti lebih andal (Req #47).

## 3. Arsitektur Hybrid (Req #14, #40)

```text
RAW REPORT
    │
    ▼
Web Worker: parseWorker.ts ──── progres fase NYATA [1]..[8] ──► UI (Req #34/#35/#58)
    │
    ├── DETERMINISTIC ENGINE (selalu jalan, sumber kebenaran)
    │     normalization → context engine → extraction → validation → state
    │
    ├── AI LAYER (lazy, opsional, NON-BLOCKING — Req #39)
    │     semanticAiWorker.ts: Transformers.js q8, WebGPU→WASM
    │     HANYA menyentuh segmen needsReview → saran domain (embedding similarity)
    │     TIDAK PERNAH memutasi state tanpa konfirmasi operator (no-hallucination)
    │
    └── AI gagal (offline/CDN) → status ERROR → deterministic tetap utuh
```

## 4. Trade-off yang Diakui (Req #58 — jujur)

1. **Model tidak pre-load di halaman pertama.** Memaksa unduhan ±30 MB saat open
   halaman itu buruk untuk user; dipilih lazy-init di GENERATE pertama dengan
   indikator `↓ Loading model...`. Trade-off: saran AI belum tersedia pada
   generate pertama bila model belum selesai.
2. **Saran AI tidak otomatis jadi data.** Klasifikasi domain hanya menampilkan
   saran (`needsReview` tetap terpasang) sampai operator memverifikasi.
   Trade-off: sedikit friksi, tetapi nol risiko hallucination (Req #29/#48).
3. **WebGPU tidak dijamin.** Fallback WASM selalu ada; embedding tetap cepat
   karena model kecil.
4. **Node/test environment:** AI layer OFFLINE (tanpa DOM Worker) — test membuktikan
   deterministic output identik dengan/ tanpa AI (`tests/v2.test.ts`).

## 5. Bukti (Req #47 — jangan paksa LLM di mana ia lebih buruk)

- `npx tsx tests/v2.test.ts` — AI gagal → hasil deterministic identik
  (sebelum/sesudah init AI), pipeline fallback = deterministic output.
- `tests/golden.test.ts` — 96 checks deterministic tetap hijau (hybrid ≥ deterministic).
- Indikator UI: `AI ENGINE ● Ready / ◌ Processing / ↓ Loading / deterministic mode` (Req #33).

## 6. Jika kelak perlu upgrade

- Reasoning lebih dalam per segmen: ganti/naikkan model di `src/ai/semanticAiWorker.ts`
  (satu konstanta `MODEL_ID`), tetap q8 + WebGPU→WASM.
- Benchmark via Ollama diperbolehkan sebagai alat dev (Req #45) — BUKAN dependency produksi.

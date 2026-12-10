# TELIN NIT OPERATIONAL REPORT INTELLIGENCE DASHBOARD
### Sistem Intelijen & Rekonstruksi Laporan Operasional Harian Stasiun Kabel Laut & Data Center Telin NIT Manado & CLS Kauditan

---

## 0. AI Memory System (untuk AI/CLI/agent & manusia baru)

Repository ini adalah **single source of truth** — sesi percakapan tidak diperlukan
untuk melanjutkan pekerjaan. Mulai dari **[`docs/ai/AI_HANDOFF.md`](docs/ai/AI_HANDOFF.md)**,
lalu baca `CURRENT_STATE.md` → `TASK_QUEUE.md` → `PROJECT_CONTEXT.md`.
Semua konteks (arsitektur, keputusan, changelog, bug, test, deployment) ada di
[`docs/ai/`](docs/ai/) — panduan lintas-CLI: [`docs/ai/CLI_GUIDE.md`](docs/ai/CLI_GUIDE.md).

---

## 1. Tentang Aplikasi

**Telin NIT Operational Report Intelligence Dashboard** adalah platform intelijen laporan operasional tingkat produksi yang dirancang khusus untuk tim **Network Infrastructure & Telecommunication (NIT)** Telin di Manado dan Kauditan.

Aplikasi ini mengatasi masalah umum dalam pelaporan harian yang dikirimkan via WhatsApp atau berkas log teks:
- **Format Teks Rusak**: Huruf terpisah spasi (`S E A - U S`, `D a v a o L 1`), angka desimal terpecah (`1 3 . 2`), kata yang menempel tanpa spasi (`DavaoL1TX+13.2dBm`), dan koma desimal Indonesia (`+13,2 dBm`).
- **Urutan Acak**: Bagian laporan yang muncul dalam urutan tidak beraturan (misal data bahan bakar mendahului optik).
- **Multi-Dokumen**: Mampu menggabungkan berbagai laporan sekaligus (NIT, Security Kauditan, Security Manado, Patroli OSP/BMH, Kesehatan) dengan deteksi pertentangan data (**Conflict Detection**) tanpa menimpa data sembarangan.
- **Audit Trail Penuh**: Setiap angka memiliki bukti sumber (*provenance*), teks mentah asli (*raw text*), tingkat keyakinan (*confidence score*), dan rujukan standar teknik resmi.
- **Zero-Database MVP**: Seluruh data diproses secara transparan di dalam memory sesi aktif tanpa ketergantungan pada database eksternal.

---

## 2. Fitur Utama

1. **Text Recovery Engine**:
   Pipeline pemulihan teks multi-tahap (Unicode normalization, Spaced character recovery, Merged tokens separation, Indonesian decimal conversion, WhatsApp noise cleanup).
2. **Domain-Specific Adapters**:
   - **Sistem Optik**: SEA-US (Davao L1/L2, Guam L1/L2), IGG (Manado–Batam, Manado–Makassar), DWDM 100G/200G.
   - **PFE (Power Feed Equipment)**: SEA-US PU1/PU2 dan BIFROST (catuan arus konstan 1200 mA dan tegangan tinggi DC).
   - **Lingkungan NMS**: Suhu dan kelembaban dengan perbandingan terhadap panduan internasional **ASHRAE TC 9.9**.
   - **Kelistrikan & Catudaya**: PLN 3-fasa, Rectifier -48V/53.5V, Battery Bank VRLA, UPS 40 kVA, dan indikator kepatuhan **ISO/IEC 30134-2** (PUE Not Computable validation).
   - **Genset & Cadangan Solar**: Tangki induk 12,000 L, kalkulator jam otonom mandiri (~72 jam), dan status kesiapan baterai starter 24V.
   - **Keamanan Gedung**: Shift jaga, daftar personil, CCTV 16/16 aktif, dan kesiapan APAR.
   - **Patroli OSP & BMH**: Pemeriksaan tutup Beach Manhole (BMH), validasi koordinat GPS terverifikasi, dan deteksi ancaman galian liar.
   - **Kesehatan Tim (Privacy-Preserving)**: Agregat kepatuhan sehat 100% tanpa membocorkan data medis sensitif.
3. **Audit Mode Interaktif**:
   Klik pada kartu metrik manapun untuk memeriksa teks mentah asli, metode ekstraksi, confidence score, dan aturan ambang batas.
4. **Manual Override**:
   Operator dapat mengoreksi nilai metrik secara manual dengan tetap mempertahankan nilai asli hasil parsing.
5. **AI Operational Analyst**:
   Asisten penalaran semantik berbasis Gemini yang menjawab pertanyaan operasional operator berdasarkan data kanonikal nyata dengan fallback deterministik otomatis jika offline.
6. **Ekspor Multi-Format**:
   - Gambar beresolusi tinggi (PNG / JPG).
   - Berkas **Standalone HTML** mandiri (100% offline tanpa dependensi server).
   - Cetak PDF native dengan styling khusus bebas scrollbar internal.

---

## 3. Cara Menjalankan Aplikasi

### Kebutuhan Sistem:
- Node.js versi 18 atau lebih baru.
- Port 3000 (default AI Studio preview).

### Langkah Instalasi & Menjalankan:
```bash
# 1. Install dependensi
npm install

# 2. Jalankan server full-stack (Express + Vite)
npm run dev
```

Aplikasi dapat langsung diakses di browser pada:
`http://localhost:3000`

---

## 4. Cara Pengujian & Uji Adversarial (Rule 61)

Aplikasi telah dilengkapi dengan koleksi kasus uji nyata dan varian rusak ekstrem:
1. Klik tombol **Uji Adversarial** pada toolbar atas untuk menguji ketahanan parser terhadap teks yang hurufnya terpisah spasi (`S E A - U S`, `D a v a o L 1`, `T X * 1 3 . 2 d B m`).
2. Atau buka menu **Input / Ingest Laporan** > tab **Koleksi Fixture & Uji Ketahanan**:
   - **Kasus 1**: Laporan Standar Harian Lengkap.
   - **Kasus 2**: Corrupted Spaced Letters & Token Terpecah.
   - **Kasus 3**: Corrupted Merged Words Without Spaces.
   - **Kasus 4**: Indonesian Comma & Reordered Sections.
   - **Kasus 5**: Multi-Report Ingest (Patroli, Security, Kesehatan).

---

## 4b. Regression Test Terpadu

```bash
# Menjalankan seluruh suite (parser, golden, semantic, hardening, integritas fallback, rate limit)
npm test
```

`npm test` gagal (exit != 0) bila ada satu suite gagal. Butuh Chrome hanya untuk skrip QA
headless opsional (`tests/qa001-ui-export.cjs`, `tests/view-check.cjs`, `tests/mobile-375-check.cjs`).

## 5. Build & Kompilasi Produksi

```bash
# Kompilasi TypeScript dan aset Vite
npm run build

# Menjalankan dalam mode produksi
npm start
```

---

## 6. Arsitektur File Proyek

```
/
├── server.ts                    # Backend Express & proxy aman Gemini AI
├── index.html                   # Entry point HTML aplikasi
├── package.json                 # Konfigurasi dependensi & scripts
├── vite.config.ts               # Konfigurasi Vite & Tailwind CSS
├── docs/                        # Dokumentasi teknis lengkap
│   ├── ASSUMPTIONS.md           # Asumsi engineering
│   ├── CODE_WALKTHROUGH.md      # Penjelasan kode baris-demi-baris
│   ├── TROUBLESHOOTING.md       # Panduan penanganan kendala
│   └── PROJECT_MAP.md           # Peta navigasi file pengembang
└── src/
    ├── schema/                  # Definisi skema data kanonikal & tipe data
    ├── parser/
    │   ├── recovery/            # Pipeline pemulihan teks mentah rusak
    │   ├── vocabulary/          # Kamus istilah resmi domain telekomunikasi
    │   ├── fuzzy/               # Levenshtein distance & pencocokan kontekstual
    │   ├── semantic/            # Relationship graph & disambiguasi stasiun
    │   ├── adapters/            # Parser spesifik per domain operasional
    │   ├── rules/               # Threshold engine & aturan batas operasi
    │   └── reconciliation/      # Penggabungan multi-laporan & deteksi konflik
    ├── references/              # Indeks rujukan standar internasional
    ├── fixtures/                # Sampel laporan uji nyata & adversarial
    ├── export/                  # Engine ekspor PNG, HTML offline, & PDF
    ├── dashboard/               # Komponen-komponen visualisasi dashboard
    ├── components/              # Modal Audit, Edit Metric, AI Drawer, Toolbar
    └── App.tsx                  # Komponen utama & state management sesi
```
# nitrep-v1.20

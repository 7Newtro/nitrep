# DOKUMENTASI ASUMSI ENGINEERING (ASSUMPTIONS.md)

Dokumen ini mencatat seluruh asumsi teknis dan operasional yang digunakan dalam perancangan **Telin NIT Operational Report Intelligence Dashboard**.

---

## 1. Domain Operasional & Lokasi Fasilitas
- **Stasiun Pendaratan Kabel (Cable Landing Station / CLS)**:
  - **CLS Kauditan**: Terletak di Minahasa Utara, Sulawesi Utara. Merupakan stasiun pendaratan utama kabel serat optik bawah laut lintas benua **SEA-US** (rute Kauditan–Davao dan Kauditan–Guam) serta transit sistem kabel **BIFROST**.
  - **CLS Manado Minahasa & DC Manado**: Fasilitas interkoneksi dan data center pendukung backbone domestik **IGG (Indonesia Global Gateway)**.
  - **Beach Manhole (BMH) Kauditan**: Titik transisi bawah laut ke rute kabel darat (OSP) pada koordinat nominal `1.365432, 125.086310`.

---

## 2. Asumsi Teknis Perangkat & Ambang Batas (Thresholds)
- **Tingkat Daya Optik SEA-US**:
  - Daya pancar (**TX**): Target operasi nominal berada di rentang **+10.0 s/d +16.0 dBm**. Di bawah +8 dBm atau di atas +18 dBm dikategorikan sebagai alert kritis.
  - Daya terima (**RX**): Target operasi nominal berada di atas **-35.0 dBm** hingga **+3.5 dBm**. Nilai di bawah -40.0 dBm memicu status ALERT (merujuk pada Telin Subsea NOC Optical Standard Instruction).
- **Power Feed Equipment (PFE)**:
  - Arus catuan konstan nominal SEA-US PU1 dan PU2 diasumsikan **1200 mA** dengan tegangan loop sekitar **1845–1850 V DC**.
  - Arus catuan BIFROST nominal sekitar **950 mA** dengan tegangan loop **1420 V DC**.
- **Lingkungan Data Hall & Ruang NMS**:
  - Mengadopsi rujukan internasional **ASHRAE TC 9.9 Thermal Guidelines for Data Processing Environments (5th Edition, Class A1 Recommended)**:
    - Suhu rekomendasi: **18°C s/d 27°C**.
    - Kelembaban udara rekomendasi: **40% s/d 60% RH** (Dew Point 5.5°C s/d 15°C).
- **Cadangan Bahan Bakar Solar & Genset**:
  - Kapasitas total tangki induk diasumsikan **12,000 Liter** (terbagi atas Tangki Harian A dan Tangki Harian B masing-masing 6,000 Liter).
  - Laju konsumsi rata-rata saat genset memikul beban penuh fasilitas diasumsikan sekitar **150 Liter/jam**. Cadangan minimum 72 jam otonom mempersyaratkan ketersediaan solar $\ge$ 10,800 Liter.
- **PUE (Power Usage Effectiveness)**:
  - Berdasarkan standar **ISO/IEC 30134-2**, PUE tidak dapat dihitung (Not Computable) jika meteran daya total fasilitas dan submetering peralatan IT murni tidak dicatat secara terpisah. Oleh karena itu, sistem tidak memaksakan angka perkiraan tanpa boundary data nyata.

---

## 3. Asumsi Penanganan Teks & Format WhatsApp
- Format pesan harian WhatsApp dapat memiliki spasi berlebih antar huruf (`S E A - U S`, `D a v a o`, `1 3 . 2`), kata yang menempel tanpa spasi (`DavaoL1TX+13.2dBm`), tanda desimal koma (`13,2`), atau urutan bagian yang acak.
- Teks yang tidak dapat dipastikan maknanya secara deterministik atau memiliki bukti kontekstual rendah diberi label **AMBIGUOUS** atau **REVIEW REQUIRED** untuk ditinjau oleh operator (prinsip kebenaran data > tebakan otomatis).

---

## 4. Asumsi Penyimpanan Sesi (Session-Only Architecture)
- Sesuai spesifikasi MVP, aplikasi tidak menggunakan database persisten lokal maupun cloud (tanpa PostgreSQL, tanpa SQLite, tanpa localStorage). Seluruh state tersimpan di dalam memory selama sesi browser aktif. Refresh halaman akan mengembalikan data ke kondisi default bersih.

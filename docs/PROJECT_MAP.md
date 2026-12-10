# PETA PENGEMBANGAN APLIKASI (PROJECT_MAP.md)

Dokumen navigasi cepat bagi engineer dan operator untuk mengetahui file mana yang harus dibuka ketika ingin melakukan modifikasi atau perbaikan pada sistem.

---

### 1. Jika ingin memperbaiki Text Recovery (huruf terpisah spasi / token menempel):
👉 Buka file: `src/parser/recovery/textRecovery.ts`
- Fungsi `recoverSpacedCharacters`: Untuk kata-kata yang terpisah spasi (`S E A - U S`).
- Fungsi `recoverSpacedNumbers`: Untuk angka desimal yang terpisah spasi (`1 3 . 2`).
- Fungsi `separateMergedTokens`: Untuk kata yang menempel tanpa spasi (`DavaoL1TX+13.2dBm`).

---

### 2. Jika ingin memperbaiki atau menambah Parser Domain (Optik, Suhu, Genset, Keamanan):
👉 Buka file: `src/parser/masterParser.ts`
- Fungsi `parseRawOperationalReport`: Menangani ekstraksi data optik SEA-US/IGG/DWDM, PFE SEA-US/BIFROST, Site Condition, BBM Genset, Keamanan OSP/BMH, On Duty, dan Kesimpulan.

---

### 3. Jika ingin mengubah Tampilan, Warna, atau Layout Dashboard:
👉 Buka file: `src/dashboard/VisualDashboard.tsx`
- Komponen `VisualDashboard`: Merekonstruksi secara presisi seluruh layout master Contoh 1 Dashboard (Header, 7 kartu Executive Summary, Optical Bar Chart, Tiga Tabel Optik, Tiga Blok PFE & Suhu, Empat Blok BBM & Security & Duty, serta Footer).

---

### 4. Jika ingin mengubah Pengaturan Theme, Background, Font, atau Zoom:
👉 Buka file: `src/App.tsx`
- State `theme`, `background`, `fontFamily`, `zoomLevel`, dan bar kontrol toolbar.

---

### 5. Jika ingin memperbaiki Ekspor (Full PNG, WhatsApp 2x, Standalone HTML, PDF):
👉 Buka folder: `src/export/` dan `src/components/`
- `src/export/htmlExport.ts`: Menghasilkan file Standalone HTML mandiri yang lengkap 100% offline.
- `src/components/WhatsAppExportModal.tsx`: Menangani optimasi gambar tajam untuk smartphone WhatsApp.
- `src/export/exportEngine.ts`: Ekspor gambar Full PNG/JPG dan Print PDF.

---

### 6. Jika ingin mengubah Sampel / Fixture Laporan Default:
👉 Buka file: `src/fixtures/sampleReports.ts`
- `MASTER_SAMPLE_REPORT_TEXT`: Berisi teks mentah laporan lengkap sesuai visual Contoh 1 Dashboard.

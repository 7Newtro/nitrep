# PANDUAN PEMECAHAN MASALAH (TROUBLESHOOTING.md)

Dokumen ini memandu langkah-langkah praktis untuk mendiagnosis dan menyelesaikan kendala teknis pada **Telin NIT Operational Report Intelligence Dashboard**.

---

## 1. Aplikasi Blank / Tampilan Putih Saat Dibuka
- **Gejala (Symptom)**: Halaman browser kosong/putih setelah server dijalankan.
- **Penyebab (Cause)**: Terjadi error runtime JavaScript di frontend sebelum komponen root berhasil dimount, atau file index.html belum memuat main.tsx.
- **Cara Memeriksa (How to Check)**: Buka Developer Tools browser (tekan F12) lalu periksa tab **Console**. Perhatikan pesan error bertanda merah.
- **Cara Memperbaiki (How to Fix)**:
  1. Pastikan server dijalankan dengan `npm run dev` (menjalankan `tsx server.ts`).
  2. Periksa apakah import dependensi lengkap.
  3. Lakukan refresh browser dengan menekan Ctrl+F5 (Clear cache).

---

## 2. Parser Tidak Menemukan Data (Semua Nilai Menjadi "Not Reported")
- **Gejala (Symptom)**: Laporan yang dipaste tidak menghasilkan angka metrik pada kartu dashboard.
- **Penyebab (Cause)**: Format teks terlalu berbeda dari pola yang dikenali atau karakter terbungkus encoding yang tidak standar.
- **Cara Memeriksa (How to Check)**:
  1. Buka modal **Input / Ingest Laporan**.
  2. Klik tombol **Uji Adversarial** untuk memeriksa apakah pipeline recovery berfungsi pada fixture pengujian.
- **Cara Memperbaiki (How to Fix)**:
  1. Pastikan teks laporan menyertakan kata kunci nama link seperti `Davao L1`, `Guam L1`, atau metrik `TX`/`RX`.
  2. Jika format sangat tidak biasa, gunakan fitur **Manual Override** pada metrik terkait atau perbarui kamus di `src/parser/vocabulary/domainDictionary.ts`.

---

## 3. Nilai RX / TX Terbalik atau Salah Ditempatkan
- **Gejala (Symptom)**: Nilai TX muncul pada kolom RX atau sebaliknya.
- **Penyebab (Cause)**: Pemisah baris atau urutan kata kunci dalam teks laporan terbalik (misal `RX +2.6 TX +13.2`).
- **Cara Memeriksa (How to Check)**: Klik kartu metrik yang dicurigai untuk membuka **Audit Mode**, lalu periksa baris **Raw Text in Source**.
- **Cara Memperbaiki (How to Fix)**:
  1. Klik tombol **Manual Override** di dalam Audit Modal untuk membetulkan nilai secara langsung.
  2. Buka `src/parser/adapters/nitAlproParser.ts` dan pastikan regex `TX` dan `RX` memiliki boundary kata yang tepat.

---

## 4. Suhu Masuk ke Site yang Salah (Kauditan vs Manado Minahasa)
- **Gejala (Symptom)**: Suhu 22°C (milik Manado) tertulis sebagai suhu ruang NMS Kauditan.
- **Penyebab (Cause)**: Blok teks laporan menyebutkan angka suhu tanpa header stasiun yang jelas, sehingga parser menggunakan default site aktif.
- **Cara Memeriksa (How to Check)**: Periksa field `env.kauditan.temp` di Data Quality Panel.
- **Cara Memperbaiki (How to Fix)**:
  1. Pastikan teks mencantumkan identitas `Kauditan` atau `Manado` sebelum atau sesudah metrik suhu.
  2. Gunakan fungsi `detectContextSite()` pada `src/parser/semantic/relationshipGraph.ts`.

---

## 5. Ekspor PDF Terpotong di Bagian Bawah
- **Gejala (Symptom)**: Saat dicetak ke PDF via browser print, halaman kedua terpotong atau tabel terputus tidak wajar.
- **Penyebab (Cause)**: Kontainer pembungkus memiliki properti CSS `overflow: hidden` atau `height: 100vh`.
- **Cara Memeriksa (How to Check)**: Periksa style kontainer dashboard `#dashboard-printable-container`.
- **Cara Memperbaiki (How to Fix)**:
  Sesuai Rule 54, kontainer cetak wajib memiliki `height: auto` dan styling khusus `@media print` yang menonaktifkan bayangan dan padding berlebih.

---

## 6. Unduhan Gambar PNG Gagal / Blank
- **Gejala (Symptom)**: Mengklik "Unduh Gambar PNG" tidak memicu unduhan atau gambar berukuran 0 KB.
- **Penyebab (Cause)**: ID elemen kontainer tidak cocok atau terdapat elemen SVG eksternal yang gagal dimuat (CORS).
- **Cara Memeriksa (How to Check)**: Buka tab Console browser dan periksa pesan dari library `html-to-image`.
- **Cara Memperbaiki (How to Fix)**:
  Pastikan elemen memiliki ID `dashboard-printable-container` dan tidak memuat gambar dari domain eksternal tanpa header CORS. Sebagai alternatif instan, gunakan menu **Unduh Standalone HTML** yang 100% offline.

---

## 7. AI Assistant Mengembalikan Pesan Error atau Jawaban Fallback
- **Gejala (Symptom)**: AI Assistant menyatakan "Menampilkan jawaban deterministik" atau API Key error.
- **Penyebab (Cause)**: `GEMINI_API_KEY` belum disetel di panel Secrets AI Studio atau kuota rate limit terlampaui.
- **Cara Memeriksa (How to Check)**:
  1. Buka endpoint `/api/health` di browser untuk memeriksa nilai `geminiConfigured: true/false`.
  2. Periksa log terminal server Express.
- **Cara Memperbaiki (How to Fix)**:
  Sesuai **Rule 68 (AI Failure)**, dashboard tetap bekerja 100% normal dan menyajikan penalaran cerdas berbasis aturan deterministik internal meskipun tanpa koneksi Gemini. Untuk mengaktifkan Gemini cloud reasoning, masukkan API key valid ke variabel `GEMINI_API_KEY`.

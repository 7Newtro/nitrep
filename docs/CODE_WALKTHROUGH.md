# PANDUAN SOURCE CODE SECARA MENDALAM (CODE_WALKTHROUGH.md)

Dokumen ini menjelaskan arsitektur dan logika source code file-per-file serta baris-demi-baris pada modul-modul penting dalam **Telin NIT Operational Report Intelligence Dashboard**.

---

## 1. Modul Text Recovery: `src/parser/recovery/textRecovery.ts`

### TUJUAN FILE:
Memulihkan teks laporan mentah dari WhatsApp atau log sistem yang mengalami kerusakan formatting (huruf terpisah spasi, token menempel tanpa spasi, karakter tak terlihat, atau format desimal koma Indonesia) sebelum dilakukan ekstraksi semantik.

### DEPENDENSI:
Murni fungsi TypeScript standar (tanpa dependensi eksternal), menjamin eksekusi sangat cepat pada browser maupun Node.js.

---

### PENJELASAN LOGIKA BARIS PENTING:

#### Baris 18–30 (`normalizeUnicode`):
```ts
export function normalizeUnicode(input: string): string {
  if (!input) return '';
  return input
    .replace(/\r\n/g, '\n') // Standarisasi newline Windows ke UNIX
    .replace(/\r/g, '\n')   // Standarisasi newline Mac lawas
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // Hapus zero-width space & invisible chars
    .replace(/\u00A0/g, ' ') // Ganti non-breaking space (NBSP) menjadi spasi biasa
    .replace(/[\u2018\u2019]/g, "'") // Ganti curly single quotes
    .replace(/[\u201C\u201D]/g, '"') // Ganti curly double quotes
    .replace(/\u2013|\u2014/g, '-');  // Ganti en-dash dan em-dash ke hyphen
}
```
- **Fungsi**: Membersihkan karakter tak kasat mata (`\u200B`, `\uFEFF`) dan menstandarisasi pemisah baris menjadi `\n`.
- **Kenapa Diperlukan**: Teks yang disalin dari WhatsApp sering kali menyisipkan non-breaking space (`\u00A0`) dan karakter tersembunyi yang membuat pencocokan kata gagal.

#### Baris 36–85 (`recoverSpacedCharacters`):
```ts
const domainPatterns: Array<{ regex: RegExp; replace: string }> = [
  { regex: /S\s+E\s+A\s*[-–—]\s*U\s+S/gi, replace: 'SEA-US' },
  { regex: /D\s+a\s+v\s+a\s+o/gi, replace: 'Davao' },
  ...
];
```
- **Fungsi**: Memulihkan pola huruf kata kunci telekomunikasi yang terpisah spasi per huruf (misal `S E A - U S` menjadi `SEA-US`, `T X` menjadi `TX`, `R X` menjadi `RX`).
- **Bagian yang aman diubah**: Anda dapat menambahkan istilah baru ke array `domainPatterns` jika terdapat perangkat baru di stasiun kabel.

#### Baris 91–130 (`recoverSpacedNumbers`):
```ts
const spacedDecimal = /\b(\d)\s+(\d)\s*([.,])\s*(\d)\b/g;
...
const singleSpacedDecimal = /\b(\d)\s*([.,])\s*(\d)\b/g;
```
- **Fungsi**: Mengubah token numerik yang terpecah seperti `1 3 . 2` atau `2 . 6` menjadi representasi desimal valid `13.2` dan `2.6`.
- **Edge Case**: Memastikan titik koordinat seperti `1 . 3 6 5 4 3 2` direkonstruksi menjadi `1.365432` tanpa merusak angka lain.

#### Baris 136–175 (`separateMergedTokens`):
```ts
{ regex: /(Davao)(L[12])/gi, replace: '$1 $2' },
{ regex: /(TX|RX)\s*([+-]?\d+(?:[.,]\d+)?)/gi, replace: '$1 $2' },
{ regex: /([+-]?\d+(?:[.,]\d+)?)\s*(dBm|dB|mA|V|°C|C|%|L|kVA|Hz|A)\b/gi, replace: '$1 $2' },
```
- **Fungsi**: Memisahkan kata yang menempel tanpa spasi akibat kegagalan transmisi format, contoh: `DavaoL1TX+13.2dBm` dipecah menjadi `Davao L1 TX +13.2 dBm`.

---

## 2. Modul Rekonsiliasi & Deteksi Konflik: `src/parser/reconciliation/multiReportMerger.ts`

### TUJUAN FILE:
Menerima beberapa laporan sekaligus (laporan NIT, laporan keamanan Kauditan, laporan patroli BMH, laporan kesehatan), memetakan ke adapter masing-masing, dan mendeteksi jika terjadi perbedaan fakta numerik (misal Suhu Kauditan di Laporan A = 19.5°C sedangkan Laporan B = 22°C).

### DEPENDENSI:
- `../adapters/nitAlproParser`
- `../adapters/securityParser`
- `../adapters/patrolParser`
- `../adapters/healthParser`
- `../../schema/types`

### LOGIKA PENTING:
- **Deteksi Kategori Laporan**: Memindai kata kunci dalam berkas (`sea-us`, `patroli`, `security`, `kesehatan`) untuk mengarahkan baris teks ke parser adapter yang tepat.
- **Deteksi Konflik (Rule 24)**: Jika dua berkas menyebutkan suhu atau daya yang berbeda, sistem membuat objek `DataConflict` dan mempertahankan bukti dari kedua sumber (Source A vs Source B) agar operator dapat memilih atau mengonfirmasi resolusi yang benar.

---

## 3. Modul Server & Proxy AI: `server.ts`

### TUJUAN FILE:
Titik masuk utama full-stack server berbasis Express yang mengintegrasikan SDK Google GenAI `@google/genai` secara aman di sisi server (mencegah tereksposnya API Key ke client bundle browser) dan menyediakan middleware Vite pada tahap development.

### DEPENDENSI:
- `express`
- `@google/genai`
- `dotenv`
- `vite`

### LOGIKA PENTING:
- **Inisialisasi SDK**: Membaca `process.env.GEMINI_API_KEY`. Jika valid, membuat instance `GoogleGenAI`.
- **Fallback Deterministic (Rule 68)**: Jika API Key tidak tersedia atau koneksi jaringan terputus, endpoint `/api/gemini/chat` tidak akan error, melainkan mengembalikan analisis komprehensif dari knowledge base deterministik internal Telin NIT.

---

## 4. Modul Ekspor Laporan: `src/export/exportEngine.ts`

### TUJUAN FILE:
Menyediakan fitur unduh dashboard ke format gambar beresolusi tinggi (PNG/JPG), file Standalone HTML offline (Rule 53), serta memicu native dialog cetak browser (PDF) dengan layout rapi tanpa scrollbar internal (Rule 54).

### DEPENDENSI:
- `html-to-image` (untuk render elemen DOM ke canvas gambar PNG/JPEG retina)
- Objek native browser `window.print()` dan `Blob` API.

---

## 5. Komponen Audit Mode: `src/components/AuditModal.tsx`

### TUJUAN FILE:
Menampilkan riwayat data (data provenance) saat operator mengklik salah satu angka metrik di dashboard.
- Menampilkan teks mentah asli (RAW text).
- Menampilkan teks hasil rekonstruksi (Reconstructed text).
- Menampilkan persentase confidence score (misal 98%).
- Menampilkan rujukan standar teknik (misal ITU-T G.650.3 atau ASHRAE TC 9.9).
- Menyediakan tombol pintas untuk melakukan **Manual Override** jika data memerlukan penyesuaian oleh engineer yang bertugas.
